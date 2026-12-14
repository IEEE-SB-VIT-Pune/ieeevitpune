import { google } from "googleapis";
import { v4 as uuidv4 } from "uuid";
import nodemailer from "nodemailer";
import connectDB from "@/lib/db";
import { SystemConfig } from "@/models/SystemConfig";

const cleanEnvVar = (val: string | undefined) => {
  if (!val) return "";
  return val.trim().replace(/^"|"$/g, "").replace(/^'|'$/g, "");
};

export type GoogleSheetsAuthMode = "SERVICE_ACCOUNT" | "WEBHOOK" | "OAUTH2" | "NONE";

export interface GoogleSheetsAuthStatus {
  configured: boolean;
  mode: GoogleSheetsAuthMode;
  sheetIdConfigured: boolean;
  serviceAccountEmail?: string;
  diagnostic?: string;
}

export interface GoogleSheetsConnectionTestResult {
  ok: boolean;
  mode: GoogleSheetsAuthMode;
  tabName?: string;
  error?: string;
  serviceAccountEmail?: string;
}

export interface OpexSheetRowInput {
  createdAt?: Date | string | null;
  fullName: string;
  branch?: string;
  branchAndDivision?: string;
  contactNumber: string;
  collegeEmail: string;
  domains: string[];
  firstPreference?: string;
  secondPreference?: string;
  thirdPreference?: string;
  aboutAndWhyIeee?: string;
  skillsForDomain?: string;
  ideaOrInitiative?: string;
  additionalThoughts?: string;
  customAnswers?: Record<string, string> | Map<string, string> | null;
}

export const OPEX_SHEET_HEADERS = [
  "Timestamp",
  "Full Name",
  "Branch",
  "Contact Number",
  "College Email",
  "Selected Domains",
  "1st Preference",
  "2nd Preference",
  "3rd Preference",
  "About & Why IEEE",
  "Skills for Domain",
  "Idea / Initiative",
  "Additional Thoughts",
  "Custom Answers",
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let oAuth2Client: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let calendar: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let serviceAccountSheets: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let oAuthSheets: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let sheets: any = null;
let serviceAccountEmail: string | undefined;
let serviceAccountDiagnostic: string | undefined;

function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  while (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  return key
    .replace(/\\\\r\\\\n/g, "\n")
    .replace(/\\r\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\\\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .trim();
}

function isValidPemPrivateKey(key: string): boolean {
  return key.includes("-----BEGIN") && key.includes("PRIVATE KEY-----");
}

function tryParseServiceAccountJson(
  raw: string
): { client_email?: string; private_key?: string } | null {
  let unwrapped = raw.trim();
  while (
    (unwrapped.startsWith('"') && unwrapped.endsWith('"')) ||
    (unwrapped.startsWith("'") && unwrapped.endsWith("'"))
  ) {
    unwrapped = unwrapped.slice(1, -1).trim();
  }

  try {
    const parsed = JSON.parse(unwrapped);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {
    // Try base64-encoded JSON
    try {
      const decoded = Buffer.from(unwrapped, "base64").toString("utf8");
      const parsed = JSON.parse(decoded);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      return null;
    }
  }
  return null;
}

function parseServiceAccountCredentials(): {
  credentials: { email: string; key: string } | null;
  email?: string;
  diagnostic?: string;
} {
  const rawJsonEnv = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJsonEnv) {
    const parsed = tryParseServiceAccountJson(rawJsonEnv);
    if (!parsed) {
      return {
        credentials: null,
        diagnostic:
          "GOOGLE_SERVICE_ACCOUNT_JSON could not be parsed as valid JSON or base64-encoded JSON.",
      };
    }

    const jsonEmail = typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
    const jsonKey = typeof parsed.private_key === "string" ? normalizePrivateKey(parsed.private_key) : "";

    if (!jsonEmail || !jsonKey) {
      return {
        credentials: null,
        email: jsonEmail || undefined,
        diagnostic:
          "GOOGLE_SERVICE_ACCOUNT_JSON is missing 'client_email' or 'private_key'.",
      };
    }

    if (!isValidPemPrivateKey(jsonKey)) {
      return {
        credentials: null,
        email: jsonEmail,
        diagnostic:
          "GOOGLE_PRIVATE_KEY is not a valid PEM private key. Copy the full 'private_key' (starting with -----BEGIN PRIVATE KEY-----) from your Service Account JSON key file, not 'private_key_id'.",
      };
    }

    return {
      credentials: { email: jsonEmail, key: jsonKey },
      email: jsonEmail,
    };
  }

  let email = cleanEnvVar(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const rawKeyEnv = process.env.GOOGLE_PRIVATE_KEY?.trim();

  if (rawKeyEnv) {
    // Handle case where user pasted the entire Service Account JSON (or base64 JSON) into GOOGLE_PRIVATE_KEY
    const maybeJson = tryParseServiceAccountJson(rawKeyEnv);
    if (maybeJson && typeof maybeJson.private_key === "string") {
      if (!email && typeof maybeJson.client_email === "string") {
        email = maybeJson.client_email.trim();
      }
      const normalizedJsonKey = normalizePrivateKey(maybeJson.private_key);
      if (!isValidPemPrivateKey(normalizedJsonKey)) {
        return {
          credentials: null,
          email: email || undefined,
          diagnostic:
            "GOOGLE_PRIVATE_KEY is not a valid PEM private key. Copy the full 'private_key' (starting with -----BEGIN PRIVATE KEY-----) from your Service Account JSON key file, not 'private_key_id'.",
        };
      }
      if (!email) {
        return {
          credentials: null,
          diagnostic:
            "GOOGLE_PRIVATE_KEY is set, but GOOGLE_SERVICE_ACCOUNT_EMAIL is missing.",
        };
      }
      return {
        credentials: { email, key: normalizedJsonKey },
        email,
      };
    }

    const normalizedKey = normalizePrivateKey(rawKeyEnv);
    if (!isValidPemPrivateKey(normalizedKey)) {
      return {
        credentials: null,
        email: email || undefined,
        diagnostic:
          "GOOGLE_PRIVATE_KEY is not a valid PEM private key. Copy the full 'private_key' (starting with -----BEGIN PRIVATE KEY-----) from your Service Account JSON key file, not 'private_key_id'.",
      };
    }

    if (!email) {
      return {
        credentials: null,
        diagnostic:
          "GOOGLE_PRIVATE_KEY is set, but GOOGLE_SERVICE_ACCOUNT_EMAIL is missing.",
      };
    }

    return {
      credentials: { email, key: normalizedKey },
      email,
    };
  }

  if (email) {
    return {
      credentials: null,
      email,
      diagnostic:
        "GOOGLE_SERVICE_ACCOUNT_EMAIL is set, but GOOGLE_PRIVATE_KEY is missing.",
    };
  }

  return { credentials: null };
}

// 1. Primary Sheets Auth: Google Service Account (never expires)
try {
  const saResult = parseServiceAccountCredentials();
  serviceAccountEmail = saResult.email;
  serviceAccountDiagnostic = saResult.diagnostic;

  if (saResult.diagnostic) {
    console.warn(`⚠️ [Google Sheets] ${saResult.diagnostic}`);
  }

  if (saResult.credentials) {
    const jwtAuth = new google.auth.JWT({
      email: saResult.credentials.email,
      key: saResult.credentials.key,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    serviceAccountSheets = google.sheets({ version: "v4", auth: jwtAuth });
    sheets = serviceAccountSheets;
    console.log("✅ Google Sheets Service Account client initialized successfully (zero-expiry).");
  }
} catch (error: unknown) {
  const msg = error instanceof Error ? error.message : "Unknown error";
  serviceAccountDiagnostic = `Service Account initialization failed: ${msg}`;
  console.error("❌ Error setting up Google Service Account client:", msg);
}

// 2. Legacy OAuth2 Auth: Calendar + fallback for Sheets
try {
  const clientId = cleanEnvVar(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnvVar(process.env.GOOGLE_CLIENT_SECRET);
  const refreshToken = cleanEnvVar(process.env.GOOGLE_REFRESH_TOKEN);

  if (clientId && clientSecret && refreshToken) {
    oAuth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      "http://localhost:5050"
    );

    oAuth2Client.setCredentials({ refresh_token: refreshToken });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    oAuth2Client.on("tokens", async (tokens: any) => {
      if (tokens.refresh_token) {
        // Keep in-memory only — never write secrets back to disk from the running app
        console.log("🔄 [Google Auth] Received a new refresh token (in-memory only). Update .env.local manually if needed.");
        process.env.GOOGLE_REFRESH_TOKEN = tokens.refresh_token;
      }
      if (tokens.access_token) {
        console.log("🔑 [Google Auth] Access token refreshed silently.");
      }
    });

    calendar = google.calendar({ version: "v3", auth: oAuth2Client });
    oAuthSheets = google.sheets({ version: "v4", auth: oAuth2Client });
    if (!sheets) {
      sheets = oAuthSheets;
    }

    console.log("✅ Google OAuth2 API clients initialized successfully.");
  } else if (!serviceAccountSheets && !cleanEnvVar(process.env.GOOGLE_SHEETS_WEBHOOK_URL)) {
    console.warn("⚠️ Google credentials missing. Running sheets/calendar in MOCK MODE.");
  }
} catch (error: unknown) {
  const msg = error instanceof Error ? error.message : "Unknown error";
  console.error("❌ Error setting up Google OAuth2 API clients:", msg);
  if (!serviceAccountSheets) {
    console.warn("Google integrations falling back to MOCK MODE.");
  }
}

export function getGoogleSheetsAuthStatus(): GoogleSheetsAuthStatus {
  const sheetIdConfigured = Boolean(
    cleanEnvVar(process.env.GOOGLE_OPEX_SHEET_ID) ||
      cleanEnvVar(process.env.GOOGLE_RESPONSE_SHEET_ID)
  );
  const webhookUrl = cleanEnvVar(process.env.GOOGLE_SHEETS_WEBHOOK_URL);

  if (serviceAccountSheets) {
    return {
      configured: sheetIdConfigured,
      mode: "SERVICE_ACCOUNT",
      sheetIdConfigured,
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
      ...(!sheetIdConfigured
        ? {
            diagnostic:
              "Service Account credentials are valid, but GOOGLE_OPEX_SHEET_ID (or GOOGLE_RESPONSE_SHEET_ID) is not set.",
          }
        : {}),
    };
  }
  if (webhookUrl) {
    return {
      configured: true,
      mode: "WEBHOOK",
      sheetIdConfigured,
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
      ...(serviceAccountDiagnostic ? { diagnostic: serviceAccountDiagnostic } : {}),
    };
  }
  if (oAuthSheets) {
    return {
      configured: sheetIdConfigured,
      mode: "OAUTH2",
      sheetIdConfigured,
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
      ...(serviceAccountDiagnostic
        ? { diagnostic: serviceAccountDiagnostic }
        : !sheetIdConfigured
        ? {
            diagnostic:
              "OAuth2 client is configured, but GOOGLE_OPEX_SHEET_ID (or GOOGLE_RESPONSE_SHEET_ID) is not set.",
          }
        : {}),
    };
  }
  return {
    configured: false,
    mode: "NONE",
    sheetIdConfigured,
    ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
    diagnostic:
      serviceAccountDiagnostic ||
      "No Google Sheets credentials configured. Set GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY (or GOOGLE_SERVICE_ACCOUNT_JSON) and GOOGLE_OPEX_SHEET_ID.",
  };
}

export async function testGoogleSheetsConnection(): Promise<GoogleSheetsConnectionTestResult> {
  const status = getGoogleSheetsAuthStatus();
  const spreadsheetId =
    cleanEnvVar(process.env.GOOGLE_OPEX_SHEET_ID) ||
    cleanEnvVar(process.env.GOOGLE_RESPONSE_SHEET_ID);

  if (status.mode === "WEBHOOK") {
    return {
      ok: true,
      mode: "WEBHOOK",
      tabName: "Webhook",
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
    };
  }

  const activeClient = serviceAccountSheets || oAuthSheets;
  if (!activeClient || !spreadsheetId) {
    return {
      ok: false,
      mode: status.mode,
      error:
        status.diagnostic ||
        (!spreadsheetId
          ? "GOOGLE_OPEX_SHEET_ID (or GOOGLE_RESPONSE_SHEET_ID) is not configured."
          : "Google Sheets client is not initialized."),
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
    };
  }

  try {
    const meta = await activeClient.spreadsheets.get({
      spreadsheetId,
      fields: "properties.title,sheets.properties.title",
    });

    const titles: string[] = (meta.data.sheets || [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((s: any) => s?.properties?.title)
      .filter((t: unknown): t is string => typeof t === "string" && t.length > 0);

    const tabName = titles.includes("OPEX_Responses")
      ? "OPEX_Responses"
      : titles.includes("Sheet1")
      ? "Sheet1"
      : titles[0] || "Sheet1";

    return {
      ok: true,
      mode: status.mode,
      tabName,
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
    };
  } catch (err: unknown) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anyErr = err as any;
    const httpStatus = Number(anyErr?.code || anyErr?.response?.status || 0);
    const rawMsg =
      anyErr?.response?.data?.error?.message ||
      (err instanceof Error ? err.message : "Unknown Google Sheets error");

    let friendlyError = rawMsg;
    if (httpStatus === 403 || /permission|caller does not have permission/i.test(rawMsg)) {
      friendlyError = `Permission denied: share the Google Sheet with ${
        serviceAccountEmail || "your Service Account email"
      } as Editor.`;
    } else if (httpStatus === 404 || /not found/i.test(rawMsg)) {
      friendlyError = `Spreadsheet not found: check GOOGLE_OPEX_SHEET_ID (${spreadsheetId}).`;
    } else if (/invalid_grant/i.test(rawMsg)) {
      friendlyError = serviceAccountDiagnostic
        ? `${serviceAccountDiagnostic} (Fallback OAuth2 token also expired: invalid_grant.)`
        : "OAuth2 refresh token expired (invalid_grant). Configure a Google Service Account for zero-expiry sync.";
    } else if (/DECODER routines|PEM|unsupported/i.test(rawMsg)) {
      friendlyError =
        "GOOGLE_PRIVATE_KEY could not be decoded as a PEM key. Re-copy the full 'private_key' (starting with -----BEGIN PRIVATE KEY-----) from your Service Account JSON.";
    }

    return {
      ok: false,
      mode: status.mode,
      error: friendlyError,
      ...(serviceAccountEmail ? { serviceAccountEmail } : {}),
    };
  }
}

function handleGoogleError(actionName: string, error: any) {
  if (error.message && error.message.includes("invalid_grant")) {
    console.warn(`⚠️ [Google Sheets Sync] ${actionName} skipped (invalid_grant). Your GOOGLE_REFRESH_TOKEN has expired or is invalid. Please run: node scratch/get_refresh_token.js to generate a new token.`);
  } else {
    console.error(`❌ [Google Sheets Sync] ${actionName} failed:`, error.message);
  }
}

// Initialize sheet headers
export async function initializeGoogleSheetHeaders() {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheets || !spreadsheetId) return;

  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Sheet1!A1:A1"
    });

    if (!response.data.values || response.data.values.length === 0) {
      const headers = [
        "Timestamp", "Name", "Email", "Phone", "Branch", "Domains", "Interview Date", "Interview Time", "Panel", "Calendar Event ID", "Status"
      ];
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "Sheet1!A1:K1",
        valueInputOption: "RAW",
        requestBody: { values: [headers] }
      });
      console.log("📊 [Google Sheets] Headers initialized in Sheet1 successfully.");
    }
  } catch (error: any) {
    handleGoogleError("Initialize Main Sheet Headers", error);
  }
}

// Google Calendar event creation
export async function createGoogleCalendarEvent(eventDetails: {
  summary: string;
  description: string;
  startTime: string;
  endTime: string;
  attendees: { email: string }[];
}) {
  if (calendar) {
    try {
      const event = {
        summary: eventDetails.summary,
        description: eventDetails.description,
        start: { dateTime: eventDetails.startTime, timeZone: "Asia/Kolkata" },
        end: { dateTime: eventDetails.endTime, timeZone: "Asia/Kolkata" },
        attendees: eventDetails.attendees,
        reminders: {
          useDefault: false,
          overrides: [
            { method: "email", minutes: 24 * 60 },
            { method: "popup", minutes: 30 },
          ],
        },
      };

      const response = await calendar.events.insert({
        calendarId: "primary",
        requestBody: event,
      });

      console.log(`[Google Calendar] Successfully created event. ID: ${response.data.id}`);
      return response.data;
    } catch (err: any) {
      handleGoogleError("Create Calendar Event", err);
    }
  }

  // Mock
  const mockId = `mock_event_${uuidv4().substring(0, 8)}`;
  console.log(`[MOCK Google Calendar] Created event. ID: ${mockId} for:`, eventDetails.attendees);
  return { id: mockId };
}

// Update Calendar event
export async function updateGoogleCalendarEvent(eventId: string, eventDetails: {
  attendees: { email: string }[];
}) {
  if (calendar && eventId && !eventId.startsWith("mock_")) {
    try {
      const currentEvent = await calendar.events.get({
        calendarId: "primary",
        eventId: eventId
      });

      const updatedResource = {
        ...currentEvent.data,
        attendees: eventDetails.attendees
      };

      const response = await calendar.events.update({
        calendarId: "primary",
        eventId: eventId,
        requestBody: updatedResource,
      });

      console.log(`[Google Calendar] Successfully updated event: ${eventId}`);
      return response.data;
    } catch (err: any) {
      handleGoogleError(`Update Calendar Event ${eventId}`, err);
    }
  }

  console.log(`[MOCK Google Calendar] Updated event: ${eventId} with:`, eventDetails.attendees);
  return { id: eventId };
}

// Delete Calendar event
export async function deleteGoogleCalendarEvent(eventId: string) {
  if (calendar && eventId && !eventId.startsWith("mock_")) {
    try {
      await calendar.events.delete({
        calendarId: "primary",
        eventId: eventId,
      });
      console.log(`[Google Calendar] Successfully deleted event: ${eventId}`);
      return true;
    } catch (err: any) {
      handleGoogleError(`Delete Calendar Event ${eventId}`, err);
    }
  }

  console.log(`[MOCK Google Calendar] Deleted event: ${eventId}`);
  return true;
}

// Sheets Booking Log
export async function logBookingToGoogleSheet(candidate: {
  fullname: string;
  email: string;
  phone_number: string;
  branch: string;
  domain: string[];
}, slot: {
  dateTime: Date | string;
  endDateTime: Date | string;
  googleEventId?: string | null;
}, panel: number) {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheets || !spreadsheetId) {
    console.warn("📊 [Google Sheets Sync] Skipped: Client not initialized or GOOGLE_SHEET_ID missing.");
    return;
  }

  try {
    const range = "Sheet1!A:K";
    const timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const dateStr = new Date(slot.dateTime).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
    const timeStr = `${new Date(slot.dateTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} - ${new Date(slot.endDateTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}`;

    const values = [[
      timestamp,
      candidate.fullname,
      candidate.email,
      candidate.phone_number,
      candidate.branch,
      candidate.domain.join(", "),
      dateStr,
      timeStr,
      `Panel ${panel}`,
      slot.googleEventId || "N/A",
      "BOOKED"
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range,
      valueInputOption: "RAW",
      requestBody: { values }
    });

    console.log(`📊 [Google Sheets Sync] Successfully logged booking for ${candidate.email}`);
  } catch (error: any) {
    handleGoogleError("Log Slot Booking", error);
  }
}

// Sheets Cancellation Log
export async function logCancellationToGoogleSheet(studentEmail: string, googleEventId?: string | null) {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheets || !spreadsheetId) {
    console.warn("📊 [Google Sheets Sync] Cancellation sync skipped.");
    return;
  }

  try {
    const range = "Sheet1!A:K";
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range
    });

    const rows = response.data.values;
    if (rows && rows.length > 0) {
      let rowIndex = -1;
      for (let i = 0; i < rows.length; i++) {
        const rowEmail = rows[i][2];
        const rowEventId = rows[i][9];
        const rowStatus = rows[i][10];

        const emailMatches = rowEmail && rowEmail.toLowerCase() === studentEmail.toLowerCase();

        let isMatch = false;
        if (googleEventId && googleEventId !== "N/A" && googleEventId !== "null") {
          // Match both email and the exact Calendar Event ID
          isMatch = !!(emailMatches && rowEventId === googleEventId);
        } else {
          // Fall back to matching email and active status if no event ID is provided
          isMatch = !!(emailMatches && rowStatus === "BOOKED");
        }

        if (isMatch) {
          rowIndex = i + 1; // 1-indexed range
          break;
        }
      }

      if (rowIndex !== -1) {
        const updateRange = `Sheet1!K${rowIndex}`;
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: updateRange,
          valueInputOption: "RAW",
          requestBody: { values: [["CANCELLED"]] }
        });
        console.log(`📊 [Google Sheets Sync] Updated row ${rowIndex} to CANCELLED for ${studentEmail}`);
      } else {
        const timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
        await sheets.spreadsheets.values.append({
          spreadsheetId,
          range,
          valueInputOption: "RAW",
          requestBody: {
            values: [[
              timestamp,
              "N/A",
              studentEmail,
              "N/A",
              "N/A",
              "N/A",
              "N/A",
              "N/A",
              "N/A",
              "N/A",
              "CANCELLED"
            ]]
          }
        });
        console.log(`📊 [Google Sheets Sync] Email row not found. Appended CANCELLED row for ${studentEmail}`);
      }
    }
  } catch (error: any) {
    handleGoogleError("Log Slot Cancellation", error);
  }
}

// Initialize response sheet headers
export async function initializeResponseSheetHeaders() {
  const spreadsheetId = process.env.GOOGLE_RESPONSE_SHEET_ID;
  if (!sheets || !spreadsheetId) return;

  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Sheet1!A1:A1"
    });

    if (!response.data.values || response.data.values.length === 0) {
      const headers = [
        "Timestamp", "Name", "Email", "Phone", "GitHub Profile", "LinkedIn Profile", "Branch", "Domain preferences", "Why join IEEE", "Why work in domains", "Skills", "Projects", "Expectations", "Extra Details"
      ];
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "Sheet1!A1:N1",
        valueInputOption: "RAW",
        requestBody: { values: [headers] }
      });
      console.log("📊 [Google Sheets] Headers initialized in Response Sheet successfully.");
    }
  } catch (error: any) {
    handleGoogleError("Initialize Response Sheet Headers", error);
  }
}

// Log application response to the response Google Sheet
export async function logResponseToGoogleSheet(application: {
  fullname: string;
  email: string;
  phone_number: string;
  github?: string;
  linkedin?: string;
  branch: string;
  whyPart: string;
  domain: string[];
  whyWork: string;
  skills: string;
  projects?: string;
  expectations?: string;
  vagera?: string;
}) {
  const spreadsheetId = process.env.GOOGLE_RESPONSE_SHEET_ID;
  if (!sheets || !spreadsheetId) {
    console.warn("📊 [Google Sheets Sync] Response sync skipped: Client not initialized or GOOGLE_RESPONSE_SHEET_ID missing.");
    return;
  }

  try {
    // First, ensure headers are initialized
    await initializeResponseSheetHeaders();

    const range = "Sheet1!A:N";
    const timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

    const values = [[
      timestamp,
      application.fullname,
      application.email,
      application.phone_number,
      application.github || "",
      application.linkedin || "",
      application.branch,
      application.domain.join(", "),
      application.whyPart,
      application.whyWork,
      application.skills,
      application.projects || "",
      application.expectations || "",
      application.vagera || ""
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range,
      valueInputOption: "RAW",
      requestBody: { values }
    });

    console.log(`📊 [Google Sheets Sync] Successfully logged application response for ${application.email}`);
  } catch (error: any) {
    handleGoogleError("Log Application Response", error);
  }
}

const initializedOpexTabBySheetId = new Map<string, string>();

function formatCustomAnswers(
  customAnswers: Record<string, string> | Map<string, string> | null | undefined
): string {
  if (!customAnswers) return "";
  const entries: [string, string][] =
    customAnswers instanceof Map
      ? Array.from(customAnswers.entries())
      : typeof customAnswers === "object"
      ? Object.entries(customAnswers)
      : [];

  return entries
    .filter(([, val]) => typeof val === "string" && val.trim().length > 0)
    .map(([key, val]) => `${key}: ${val.trim()}`)
    .join(" | ");
}

async function withExponentialBackoff<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 500
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveAndInitOpexSheetTab(sheetsClient: any, spreadsheetId: string): Promise<string> {
  const cachedTab = initializedOpexTabBySheetId.get(spreadsheetId);
  if (cachedTab) return cachedTab;

  let tabName = "Sheet1";
  try {
    const meta = await sheetsClient.spreadsheets.get({
      spreadsheetId,
      fields: "sheets.properties.title",
    });
    const titles: string[] = (meta.data.sheets || [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((s: any) => s?.properties?.title)
      .filter((t: unknown): t is string => typeof t === "string" && t.length > 0);

    if (titles.includes("OPEX_Responses")) {
      tabName = "OPEX_Responses";
    } else if (titles.includes("Sheet1")) {
      tabName = "Sheet1";
    } else if (titles.length > 0) {
      tabName = titles[0];
    }
  } catch {
    tabName = "Sheet1";
  }

  const headerRange = `'${tabName}'!A1:N1`;
  const existing = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: headerRange,
  });

  if (
    !existing.data.values ||
    existing.data.values.length === 0 ||
    !existing.data.values[0] ||
    existing.data.values[0].length === 0
  ) {
    await sheetsClient.spreadsheets.values.update({
      spreadsheetId,
      range: headerRange,
      valueInputOption: "RAW",
      requestBody: { values: [[...OPEX_SHEET_HEADERS]] },
    });
    console.log(`📊 [Google Sheets] OPEX headers initialized in '${tabName}' successfully.`);
  }

  initializedOpexTabBySheetId.set(spreadsheetId, tabName);
  return tabName;
}

async function postOpexToWebhook(
  webhookUrl: string,
  row: string[],
  app: OpexSheetRowInput
): Promise<void> {
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      headers: [...OPEX_SHEET_HEADERS],
      row,
      application: {
        timestamp: row[0],
        fullName: row[1],
        branch: row[2],
        contactNumber: row[3],
        collegeEmail: row[4],
        domains: app.domains || [],
        firstPreference: row[6],
        secondPreference: row[7],
        thirdPreference: row[8],
        aboutAndWhyIeee: row[9],
        skillsForDomain: row[10],
        ideaOrInitiative: row[11],
        additionalThoughts: row[12],
        customAnswers: row[13],
      },
    }),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(`Webhook responded with HTTP ${response.status}: ${bodyText.slice(0, 200)}`);
  }
}

export async function appendOpexToGoogleSheet(
  app: OpexSheetRowInput
): Promise<{ synced: boolean; error?: string }> {
  const timestamp = (app.createdAt ? new Date(app.createdAt) : new Date()).toLocaleString(
    "en-IN",
    { timeZone: "Asia/Kolkata" }
  );

  const row: string[] = [
    timestamp,
    app.fullName || "",
    app.branch || app.branchAndDivision || "",
    app.contactNumber || "",
    app.collegeEmail || "",
    Array.isArray(app.domains) ? app.domains.join(", ") : "",
    app.firstPreference || "",
    app.secondPreference || "",
    app.thirdPreference || "",
    app.aboutAndWhyIeee || "",
    app.skillsForDomain || "",
    app.ideaOrInitiative || "",
    app.additionalThoughts || "",
    formatCustomAnswers(app.customAnswers),
  ];

  const spreadsheetId =
    cleanEnvVar(process.env.GOOGLE_OPEX_SHEET_ID) ||
    cleanEnvVar(process.env.GOOGLE_RESPONSE_SHEET_ID);
  const webhookUrl = cleanEnvVar(process.env.GOOGLE_SHEETS_WEBHOOK_URL);

  // 1. Primary: Service Account via Google Sheets API
  if (serviceAccountSheets && spreadsheetId) {
    try {
      await withExponentialBackoff(async () => {
        try {
          const tabName = await resolveAndInitOpexSheetTab(serviceAccountSheets, spreadsheetId);
          await serviceAccountSheets.spreadsheets.values.append({
            spreadsheetId,
            range: `'${tabName}'!A:N`,
            valueInputOption: "RAW",
            insertDataOption: "INSERT_ROWS",
            requestBody: { values: [row] },
          });
        } catch (err) {
          initializedOpexTabBySheetId.delete(spreadsheetId);
          throw err;
        }
      });
      console.log(`📊 [Google Sheets SA] Synced OPEX application for ${app.collegeEmail}`);
      return { synced: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown Service Account Sheets error";
      handleGoogleError("Append OPEX (Service Account)", { message: msg });
      if (!webhookUrl) {
        return { synced: false, error: msg };
      }
      // Fall through to Webhook fallback if configured
    }
  }

  // 2. Fallback: Google Apps Script Webhook
  if (webhookUrl) {
    try {
      await withExponentialBackoff(() => postOpexToWebhook(webhookUrl, row, app));
      console.log(`📊 [Google Sheets Webhook] Synced OPEX application for ${app.collegeEmail}`);
      return { synced: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown Webhook error";
      console.error(`❌ [Google Sheets Webhook] Failed for ${app.collegeEmail}:`, msg);
      if (!oAuthSheets || !spreadsheetId) {
        return { synced: false, error: msg };
      }
      // Fall through to OAuth2 fallback if available
    }
  }

  // 3. Legacy Fallback: OAuth2 via Google Sheets API
  if (oAuthSheets && spreadsheetId) {
    try {
      await withExponentialBackoff(async () => {
        try {
          const tabName = await resolveAndInitOpexSheetTab(oAuthSheets, spreadsheetId);
          await oAuthSheets.spreadsheets.values.append({
            spreadsheetId,
            range: `'${tabName}'!A:N`,
            valueInputOption: "RAW",
            insertDataOption: "INSERT_ROWS",
            requestBody: { values: [row] },
          });
        } catch (err) {
          initializedOpexTabBySheetId.delete(spreadsheetId);
          throw err;
        }
      });
      console.log(`📊 [Google Sheets OAuth2] Synced OPEX application for ${app.collegeEmail}`);
      return { synced: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown OAuth2 Sheets error";
      handleGoogleError("Append OPEX (OAuth2)", { message: msg });
      return { synced: false, error: msg };
    }
  }

  return {
    synced: false,
    error:
      "Google Sheets is not configured. Set GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY (or GOOGLE_SERVICE_ACCOUNT_JSON) and GOOGLE_OPEX_SHEET_ID, or set GOOGLE_SHEETS_WEBHOOK_URL.",
  };
}

let lastTokenCheckTime = 0;
let cachedTokenStatus: { isExpired: boolean; message?: string } | null = null;
let lastEmailSentTime = 0;

async function sendTokenExpiredEmailAlert(errorMessage: string) {
  try {
    // Check if admin has stopped sending token expiration alert emails
    await connectDB();
    const alertConfig = await SystemConfig.findOne({ key: "tokenAlertEmail" });
    if (alertConfig && alertConfig.value === false) {
      console.log("ℹ️ [Alert Mail] Token expiration email alert sending is STOPPED (disabled in Admin Dashboard settings).");
      return;
    }

    const smtpHost = cleanEnvVar(process.env.SMTP_HOST);
    const smtpPort = Number(cleanEnvVar(process.env.SMTP_PORT));
    const smtpSecure = cleanEnvVar(process.env.SMTP_SECURE) === "true";
    const smtpUser = cleanEnvVar(process.env.SMTP_USER);
    const smtpPass = cleanEnvVar(process.env.SMTP_PASS);

    if (!smtpHost || !smtpUser || !smtpPass) {
      console.warn("⚠️ SMTP credentials missing. Skipped sending token expiry alert email.");
      return;
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort || 587,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const recipients = [
      "tokeprathmesh54321@gmail.com",
      "prathmesh.toke24@vit.edu",
      "toke.prathmesh@gmail.com",
      "ieee.sb@vit.edu"
    ];

    await transporter.sendMail({
      from: `"IEEE VIT Pune System Alert" <${smtpUser}>`,
      to: recipients.join(", "),
      subject: "🚨 URGENT: IEEE VIT Pune Google Refresh Token Expired",
      text: `Alert: The Google Refresh Token used by the recruitment website has expired or is invalid. Please run 'node scratch/get_refresh_token.js' in the project directory, generate a new token, and update GOOGLE_REFRESH_TOKEN in your .env.local file. Error details: ${errorMessage}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; border: 2px solid #ef4444; border-radius: 8px;">
          <h2 style="color: #ef4444; margin-top: 0;">🚨 System Alert: Google Refresh Token Expired</h2>
          <p>Dear Administrator,</p>
          <p>This is an automated system alert indicating that the <strong>Google API refresh token</strong> utilized by the IEEE Student Branch VIT Pune Recruitment portal has expired or is invalid.</p>
          <p>Due to this issue, <strong>form submissions and slot bookings on the website have been temporarily disabled</strong> to avoid synchronisation failures and data loss.</p>
          
          <h3 style="color: #1e3a8a;">Resolution Steps:</h3>
          <ol>
            <li>Login to the server/project terminal.</li>
            <li>Run the generation command: <code>node scratch/get_refresh_token.js</code></li>
            <li>Follow the on-screen instructions to authenticate with Google.</li>
            <li>Copy the generated refresh token.</li>
            <li>Update your environment configuration file (<code>.env.local</code> or hosting platform variables):
              <pre style="background: #f4f4f5; padding: 10px; border-radius: 4px; border: 1px solid #e4e4e7;">GOOGLE_REFRESH_TOKEN="your_new_token"</pre>
            </li>
            <li>Restart the application server to apply changes.</li>
          </ol>

          <p><strong>Error Details:</strong> <code>${errorMessage}</code></p>
          
          <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0;" />
          <p style="font-size: 11px; color: #71717a;">This is an automated alert generated by the IEEE VIT Pune portal backend.</p>
        </div>
      `
    });

    console.log("✉️ [Alert Mail] Successfully sent token expiration email alert to all administrators.");
  } catch (mailError: any) {
    console.error("❌ [Alert Mail Error] Failed to send token expiration email:", mailError.message);
  }
}

export async function checkGoogleTokenStatus(): Promise<{ isExpired: boolean; message?: string }> {
  // Zero-expiry Service Account or Webhook auth never expires
  if (serviceAccountSheets || cleanEnvVar(process.env.GOOGLE_SHEETS_WEBHOOK_URL)) {
    return { isExpired: false };
  }

  const now = Date.now();
  if (cachedTokenStatus && (now - lastTokenCheckTime < 30000)) {
    return cachedTokenStatus;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId && !clientSecret && !refreshToken) {
    cachedTokenStatus = { isExpired: false };
    lastTokenCheckTime = now;
    return cachedTokenStatus;
  }

  if (!oAuth2Client) {
    cachedTokenStatus = {
      isExpired: true,
      message: "Google OAuth2 client is not initialized. Please check that GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN are all provided."
    };
    lastTokenCheckTime = now;
    return cachedTokenStatus;
  }

  try {
    const tokenInfo = await oAuth2Client.getAccessToken();
    if (!tokenInfo || !tokenInfo.token) {
      cachedTokenStatus = { isExpired: true, message: "Token retrieval returned empty token." };
    } else {
      cachedTokenStatus = { isExpired: false };
    }
  } catch (error: any) {
    const errMsg = error.message || "";
    if (errMsg.includes("invalid_grant") || errMsg.includes("invalid_request") || errMsg.includes("expired")) {
      cachedTokenStatus = { isExpired: true, message: "invalid_grant" };
    } else {
      // Do not cache or block for transient network errors.
      return { isExpired: false };
    }
  }

  if (cachedTokenStatus.isExpired) {
    const nowMs = Date.now();
    if (nowMs - lastEmailSentTime > 3600000) { // 1 hour throttle
      lastEmailSentTime = nowMs;
      sendTokenExpiredEmailAlert(cachedTokenStatus.message || "invalid_grant").catch(err => {
        console.error("Failed to run sendTokenExpiredEmailAlert:", err);
      });
    }
  }

  lastTokenCheckTime = now;
  return cachedTokenStatus;
}


