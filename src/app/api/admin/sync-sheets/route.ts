import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { getAdminSessionUser } from "@/lib/session";
import { OpexApplication } from "@/models/OpexApplication";
import {
  appendOpexToGoogleSheet,
  getGoogleSheetsAuthStatus,
  testGoogleSheetsConnection,
} from "@/lib/google";

export async function GET(request: Request) {
  try {
    const admin = await getAdminSessionUser();
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const authStatus = getGoogleSheetsAuthStatus();
    const shouldTest = new URL(request.url).searchParams.get("test") === "1";

    const [totalOpex, syncedCount, connectionTest] = await Promise.all([
      OpexApplication.countDocuments({}),
      OpexApplication.countDocuments({ googleSheetSynced: true }),
      shouldTest ? testGoogleSheetsConnection() : Promise.resolve(undefined),
    ]);
    const unsyncedCount = Math.max(0, totalOpex - syncedCount);

    return NextResponse.json({
      success: true,
      authStatus,
      totalOpex,
      syncedCount,
      unsyncedCount,
      ...(connectionTest ? { connectionTest } : {}),
    });
  } catch (error: unknown) {
    console.error("GET /api/admin/sync-sheets error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch Google Sheets sync status" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const admin = await getAdminSessionUser();
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const authStatus = getGoogleSheetsAuthStatus();
    const unsyncedApps = await OpexApplication.find({
      googleSheetSynced: { $ne: true },
    }).sort({ createdAt: 1 });

    if (unsyncedApps.length === 0) {
      return NextResponse.json({
        success: true,
        syncedNow: 0,
        failedCount: 0,
        remainingUnsynced: 0,
        authStatus,
      });
    }

    if (!authStatus.configured) {
      const configError =
        authStatus.diagnostic ||
        "Google Sheets is not configured. Set Service Account credentials and GOOGLE_OPEX_SHEET_ID (or GOOGLE_SHEETS_WEBHOOK_URL).";
      return NextResponse.json(
        {
          success: false,
          message: configError,
          lastError: configError,
          syncedNow: 0,
          failedCount: unsyncedApps.length,
          remainingUnsynced: unsyncedApps.length,
          authStatus,
        },
        { status: 400 }
      );
    }

    let syncedNow = 0;
    let failedCount = 0;
    let lastError: string | undefined;

    for (const app of unsyncedApps) {
      const result = await appendOpexToGoogleSheet({
        createdAt: app.createdAt,
        fullName: app.fullName,
        branch: app.branch,
        branchAndDivision: app.branchAndDivision,
        contactNumber: app.contactNumber,
        collegeEmail: app.collegeEmail,
        domains: app.domains,
        firstPreference: app.firstPreference,
        secondPreference: app.secondPreference,
        thirdPreference: app.thirdPreference,
        aboutAndWhyIeee: app.aboutAndWhyIeee,
        skillsForDomain: app.skillsForDomain,
        ideaOrInitiative: app.ideaOrInitiative,
        additionalThoughts: app.additionalThoughts,
        customAnswers: app.customAnswers,
      });

      if (result.synced) {
        app.googleSheetSynced = true;
        app.googleSheetSyncedAt = new Date();
        await app.save();
        syncedNow += 1;
      } else {
        failedCount += 1;
        if (result.error) {
          lastError = result.error;
        }
        console.warn(
          `[Admin Sync Sheets] Failed to sync ${app.collegeEmail}:`,
          result.error
        );
      }
    }

    const remainingUnsynced = await OpexApplication.countDocuments({
      googleSheetSynced: { $ne: true },
    });

    return NextResponse.json({
      success: true,
      syncedNow,
      failedCount,
      remainingUnsynced,
      authStatus,
      ...(lastError ? { lastError } : {}),
    });
  } catch (error: unknown) {
    console.error("POST /api/admin/sync-sheets error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to sync applications to Google Sheets" },
      { status: 500 }
    );
  }
}
