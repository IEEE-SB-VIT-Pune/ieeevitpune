import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { Slot } from "@/models/Slot";
import { OpexApplication } from "@/models/OpexApplication";
import { getAdminSessionUser } from "@/lib/session";

const IST_TIMEZONE = "Asia/Kolkata";

function getISTDateKey(dateObj: Date): string {
  // en-CA formats as YYYY-MM-DD, ideal for chronological sorting
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dateObj);
}

function formatSlotDateIST(dateObj: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dateObj);
}

function formatTimeIST(dateObj: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dateObj);
}

function formatTimeRangeIST(startObj: Date, endObj: Date): string {
  return `${formatTimeIST(startObj)} - ${formatTimeIST(endObj)}`;
}

function formatDateTimeIST(dateObj: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dateObj);
}

interface BookingReference {
  slotId: string;
  slotDate: string;
  slotTime: string;
  panel: string;
  allottedBy: "ADMIN" | "STUDENT";
  isAdminAllotted: boolean;
  bookedAt: string | null;
}

interface RawSlotStudent {
  studentId?: { toString(): string } | string;
  studentEmail?: string;
  studentName?: string;
  panel?: number;
  bookedAt?: Date | string;
  allottedBy?: string;
  isAdminAllotted?: boolean;
}

interface RawSlot {
  _id: { toString(): string } | string;
  dateTime: Date | string;
  endDateTime: Date | string;
  students?: RawSlotStudent[];
}

interface RawOpexApplication {
  _id: { toString(): string } | string;
  userId?: { toString(): string } | string;
  fullName?: string;
  branch?: string;
  branchAndDivision?: string;
  contactNumber?: string;
  collegeEmail?: string;
  domains?: string[];
  firstPreference?: string;
  secondPreference?: string;
  thirdPreference?: string;
  aboutAndWhyIeee?: string;
  skillsForDomain?: string;
  ideaOrInitiative?: string;
  additionalThoughts?: string;
  customAnswers?: Record<string, unknown> | null;
  campaign?: string;
  googleSheetSynced?: boolean;
  googleSheetSyncedAt?: Date | string | null;
  createdAt?: Date | string;
}

function normalizeCustomAnswers(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    if (value === null || value === undefined) {
      result[cleanKey] = "";
    } else if (Array.isArray(value)) {
      result[cleanKey] = value.map((item) => String(item)).join(", ");
    } else if (typeof value === "object") {
      result[cleanKey] = JSON.stringify(value);
    } else {
      result[cleanKey] = String(value).trim();
    }
  }
  return result;
}

export async function GET() {
  try {
    const admin = await getAdminSessionUser();
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Administrator access required" },
        { status: 403 }
      );
    }

    await connectDB();

    const [dbOpexRaw, dbSlotsRaw] = await Promise.all([
      OpexApplication.find({}).sort({ createdAt: -1 }).lean(),
      Slot.find({}).lean(),
    ]);

    const dbOpex = dbOpexRaw as unknown as RawOpexApplication[];
    const dbSlots = dbSlotsRaw as unknown as RawSlot[];

    // Cross-reference slot bookings by collegeEmail and userId
    const bookingByEmail = new Map<string, BookingReference>();
    const bookingByUserId = new Map<string, BookingReference>();

    for (const slot of dbSlots) {
      const start = new Date(slot.dateTime);
      const end = new Date(slot.endDateTime);
      const slotId = typeof slot._id === "string" ? slot._id : slot._id.toString();
      const slotDate = Number.isNaN(start.getTime()) ? "Unscheduled" : formatSlotDateIST(start);
      const slotTime =
        Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())
          ? "Unscheduled"
          : formatTimeRangeIST(start, end);

      if (!Array.isArray(slot.students)) continue;

      for (const st of slot.students) {
        const isAdminAllotted = Boolean(st.isAdminAllotted || st.allottedBy === "ADMIN");
        const allottedBy: "ADMIN" | "STUDENT" = isAdminAllotted ? "ADMIN" : "STUDENT";
        const bookedAtDate = st.bookedAt ? new Date(st.bookedAt) : null;
        const bookingInfo: BookingReference = {
          slotId,
          slotDate,
          slotTime,
          panel: `Panel ${st.panel || 1}`,
          allottedBy,
          isAdminAllotted,
          bookedAt:
            bookedAtDate && !Number.isNaN(bookedAtDate.getTime())
              ? bookedAtDate.toISOString()
              : null,
        };

        const emailKey = (st.studentEmail || "").toLowerCase().trim();
        if (emailKey) {
          bookingByEmail.set(emailKey, bookingInfo);
        }

        const uidKey = st.studentId
          ? typeof st.studentId === "string"
            ? st.studentId
            : st.studentId.toString()
          : "";
        if (uidKey) {
          bookingByUserId.set(uidKey, bookingInfo);
        }
      }
    }

    const todayKey = getISTDateKey(new Date());

    const domainCounts: Record<string, number> = {};
    const firstPreferenceCounts: Record<string, number> = {};
    const secondPreferenceCounts: Record<string, number> = {};
    const thirdPreferenceCounts: Record<string, number> = {};
    const branchCounts: Record<string, number> = {};
    const dailyCountsMap: Record<string, number> = {};

    let bookedCount = 0;
    let pendingBookingCount = 0;
    let sheetSyncedCount = 0;
    let todayCount = 0;

    const applicants = dbOpex.map((app) => {
      const id = typeof app._id === "string" ? app._id : app._id.toString();
      const userId = app.userId
        ? typeof app.userId === "string"
          ? app.userId
          : app.userId.toString()
        : "";
      const collegeEmail = (app.collegeEmail || "").toLowerCase().trim();
      const branch = (app.branch || app.branchAndDivision || "").trim() || "Unspecified";
      const domains = Array.isArray(app.domains)
        ? app.domains.map((d) => String(d).trim()).filter(Boolean)
        : [];
      const firstPreference = (app.firstPreference || "").trim();
      const secondPreference = (app.secondPreference || "").trim();
      const thirdPreference = (app.thirdPreference || "").trim();
      const googleSheetSynced = Boolean(app.googleSheetSynced);

      const createdAtDate = app.createdAt ? new Date(app.createdAt) : null;
      const validCreatedAt =
        createdAtDate && !Number.isNaN(createdAtDate.getTime()) ? createdAtDate : null;
      const submittedDate = validCreatedAt ? getISTDateKey(validCreatedAt) : "";
      const submittedAtFormatted = validCreatedAt ? formatDateTimeIST(validCreatedAt) : "N/A";

      const syncedAtDate = app.googleSheetSyncedAt ? new Date(app.googleSheetSyncedAt) : null;
      const googleSheetSyncedAt =
        syncedAtDate && !Number.isNaN(syncedAtDate.getTime()) ? syncedAtDate.toISOString() : null;

      const booking =
        (collegeEmail ? bookingByEmail.get(collegeEmail) : undefined) ||
        (userId ? bookingByUserId.get(userId) : undefined);

      const bookingStatus: "BOOKED" | "PENDING_BOOKING" = booking ? "BOOKED" : "PENDING_BOOKING";

      // Update aggregate counts across ALL OPEX applications
      if (bookingStatus === "BOOKED") {
        bookedCount += 1;
      } else {
        pendingBookingCount += 1;
      }

      if (googleSheetSynced) {
        sheetSyncedCount += 1;
      }

      if (submittedDate) {
        dailyCountsMap[submittedDate] = (dailyCountsMap[submittedDate] || 0) + 1;
        if (submittedDate === todayKey) {
          todayCount += 1;
        }
      }

      for (const domain of domains) {
        domainCounts[domain] = (domainCounts[domain] || 0) + 1;
      }

      if (firstPreference) {
        firstPreferenceCounts[firstPreference] =
          (firstPreferenceCounts[firstPreference] || 0) + 1;
      }
      if (secondPreference) {
        secondPreferenceCounts[secondPreference] =
          (secondPreferenceCounts[secondPreference] || 0) + 1;
      }
      if (thirdPreference) {
        thirdPreferenceCounts[thirdPreference] =
          (thirdPreferenceCounts[thirdPreference] || 0) + 1;
      }

      branchCounts[branch] = (branchCounts[branch] || 0) + 1;

      return {
        id,
        userId,
        fullName: (app.fullName || "").trim() || "N/A",
        collegeEmail: collegeEmail || "N/A",
        contactNumber: (app.contactNumber || "").trim() || "N/A",
        branch,
        branchAndDivision: (app.branchAndDivision || "").trim(),
        domains,
        firstPreference,
        secondPreference,
        thirdPreference,
        aboutAndWhyIeee: (app.aboutAndWhyIeee || "").trim(),
        skillsForDomain: (app.skillsForDomain || "").trim(),
        ideaOrInitiative: (app.ideaOrInitiative || "").trim(),
        additionalThoughts: (app.additionalThoughts || "").trim(),
        customAnswers: normalizeCustomAnswers(app.customAnswers),
        campaign: (app.campaign || "OPEX_FY").trim(),
        googleSheetSynced,
        googleSheetSyncedAt,
        createdAt: validCreatedAt ? validCreatedAt.toISOString() : null,
        submittedDate,
        submittedAtFormatted,
        bookingStatus,
        slotId: booking?.slotId || null,
        slotDate: booking?.slotDate || "Unscheduled",
        slotTime: booking?.slotTime || "Unscheduled",
        panel: booking?.panel || "N/A",
        allottedBy: booking ? booking.allottedBy : "NONE",
        isAdminAllotted: booking ? booking.isAdminAllotted : false,
        bookedAt: booking?.bookedAt || null,
      };
    });

    const dailySubmissions = Object.entries(dailyCountsMap)
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, count]) => ({ date, count }));

    const uniqueDates = dailySubmissions.map((entry) => entry.date);
    const uniqueDomains = Object.keys(domainCounts).sort((a, b) => a.localeCompare(b));
    const uniqueBranches = Object.keys(branchCounts).sort((a, b) => a.localeCompare(b));
    const uniqueFirstPreferences = Object.keys(firstPreferenceCounts).sort((a, b) =>
      a.localeCompare(b)
    );

    const stats = {
      totalApplications: applicants.length,
      bookedCount,
      pendingBookingCount,
      sheetSyncedCount,
      uniqueBranchesCount: uniqueBranches.length,
      todayCount,
      domainCounts,
      firstPreferenceCounts,
      secondPreferenceCounts,
      thirdPreferenceCounts,
      branchCounts,
      dailySubmissions,
      uniqueDates,
      uniqueDomains,
      uniqueBranches,
      uniqueFirstPreferences,
    };

    return NextResponse.json({
      success: true,
      source: applicants.length > 0 ? "LIVE_DATABASE" : "EMPTY",
      stats,
      applicants,
    });
  } catch (error: unknown) {
    console.error("GET /api/admin/interview-analytics error:", error);
    return NextResponse.json(
      { success: false, message: "An internal server error occurred" },
      { status: 500 }
    );
  }
}
