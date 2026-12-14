import { NextResponse } from "next/server";
import { z } from "zod";
import connectDB from "@/lib/db";
import { OpexApplication } from "@/models/OpexApplication";
import { SystemConfig } from "@/models/SystemConfig";
import { getSessionUser } from "@/lib/session";
import { appendOpexToGoogleSheet, checkGoogleTokenStatus } from "@/lib/google";
import {
  DEFAULT_SCHEDULE_WINDOW,
  computeWindowIsLive,
  mergeOpexSettings,
  type ScheduleWindowConfig,
} from "@/lib/recruitment-config";

const opexFormSchema = z
  .object({
    // Section 1: Personal Details
    fullName: z.string().min(1, "Full name is required").trim().max(120),
    branch: z.string().trim().max(150).optional().default(""),
    branchAndDivision: z.string().trim().max(150).optional().default(""),
    contactNumber: z
      .string()
      .min(10, "Contact number must be at least 10 digits")
      .max(20, "Contact number is too long")
      .trim(),
    collegeEmail: z
      .string()
      .min(1, "College Email ID is required")
      .email("Invalid email address")
      .lowercase()
      .trim()
      .max(160),
    // Section 2: Domain Preferences
    domains: z.array(z.string().min(1).max(100)).min(1, "Select at least one domain").max(15),
    firstPreference: z.string().max(100).optional().default(""),
    secondPreference: z.string().max(100).optional().default(""),
    thirdPreference: z.string().max(100).optional().default(""),
    // Section 3: General Questions
    aboutAndWhyIeee: z.string().max(4000).optional().default(""),
    skillsForDomain: z.string().max(4000).optional().default(""),
    ideaOrInitiative: z.string().max(4000).optional().default(""),
    additionalThoughts: z.string().max(4000).optional().default(""),
    // Optional dynamic admin custom questions
    customAnswers: z.record(z.string(), z.string().max(4000)).optional().default({}),
  })
  .refine((data) => (data.branch || data.branchAndDivision).trim().length > 0, {
    message: "Branch is required",
    path: ["branch"],
  });

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Unauthorized: Please log in first" },
        { status: 401 }
      );
    }

    await connectDB();
    const user = session.doc;

    if (user.role !== "USER") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Only regular candidates can apply." },
        { status: 403 }
      );
    }

    const [interviewFormDoc, opexSettingsDoc] = await Promise.all([
      SystemConfig.findOne({ key: "interviewForm" }).lean(),
      SystemConfig.findOne({ key: "opexSettings" }).lean(),
    ]);

    const opexSettings = mergeOpexSettings(
      (opexSettingsDoc as { value?: Record<string, unknown> } | null)?.value
    );

    if (!opexSettings.recruitmentPortalEnabled) {
      return NextResponse.json(
        { success: false, message: opexSettings.closedPortalMessage },
        { status: 400 }
      );
    }

    const formWindow: ScheduleWindowConfig = {
      ...DEFAULT_SCHEDULE_WINDOW,
      ...(((interviewFormDoc as { value?: Partial<ScheduleWindowConfig> } | null)?.value) || {}),
    };

    if (!computeWindowIsLive(formWindow)) {
      return NextResponse.json(
        { success: false, message: opexSettings.closedFormMessage },
        { status: 400 }
      );
    }

    if (opexSettings.blockOnGoogleTokenExpiry) {
      const tokenStatus = await checkGoogleTokenStatus();
      if (tokenStatus.isExpired) {
        return NextResponse.json(
          {
            success: false,
            message:
              "We are experiencing technical issues with our Google Sheets integration. Form submissions are temporarily disabled. Please contact the administrator.",
          },
          { status: 503 }
        );
      }
    }

    if (opexSettings.requireEmailOtp && !user.isEmailVerified) {
      return NextResponse.json(
        { success: false, message: "Verification required: Please verify your email first." },
        { status: 400 }
      );
    }

    const existingApp = await OpexApplication.findOne({ userId: user._id }).lean();
    if (existingApp || user.hasSubmittedOpex) {
      return NextResponse.json(
        { success: false, message: "You have already submitted your OPEX application." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const validation = opexFormSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check your form inputs and try again.",
          errors: validation.error.format(),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Enforce admin-configured limits & required fields
    if (data.domains.length > opexSettings.maxDomainsSelectable) {
      return NextResponse.json(
        {
          success: false,
          message: `You can select a maximum of ${opexSettings.maxDomainsSelectable} domain(s).`,
        },
        { status: 400 }
      );
    }

    if (opexSettings.enablePreferenceRanking) {
      if (!data.firstPreference.trim()) {
        return NextResponse.json(
          { success: false, message: "First Preference is required." },
          { status: 400 }
        );
      }
      if (opexSettings.requireSecondPreference && !data.secondPreference.trim()) {
        return NextResponse.json(
          { success: false, message: "Second Preference is required." },
          { status: 400 }
        );
      }
      if (opexSettings.requireThirdPreference && !data.thirdPreference.trim()) {
        return NextResponse.json(
          { success: false, message: "Third Preference is required." },
          { status: 400 }
        );
      }
    }

    if (opexSettings.requireAboutAndWhyIeee && !data.aboutAndWhyIeee.trim()) {
      return NextResponse.json(
        { success: false, message: `${opexSettings.labelAboutAndWhyIeee} is required.` },
        { status: 400 }
      );
    }
    if (opexSettings.requireSkillsForDomain && !data.skillsForDomain.trim()) {
      return NextResponse.json(
        { success: false, message: `${opexSettings.labelSkillsForDomain} is required.` },
        { status: 400 }
      );
    }
    if (opexSettings.requireIdeaOrInitiative && !data.ideaOrInitiative.trim()) {
      return NextResponse.json(
        { success: false, message: `${opexSettings.labelIdeaOrInitiative} is required.` },
        { status: 400 }
      );
    }
    if (opexSettings.requireAdditionalThoughts && !data.additionalThoughts.trim()) {
      return NextResponse.json(
        { success: false, message: `${opexSettings.labelAdditionalThoughts} is required.` },
        { status: 400 }
      );
    }

    for (const q of opexSettings.customQuestions) {
      if (q.required && !(data.customAnswers[q.id] || "").trim()) {
        return NextResponse.json(
          { success: false, message: `"${q.label}" is required.` },
          { status: 400 }
        );
      }
    }

    const resolvedBranch = (data.branch || data.branchAndDivision).trim();

    const application = new OpexApplication({
      userId: user._id,
      fullName: data.fullName,
      branch: resolvedBranch,
      branchAndDivision: data.branchAndDivision?.trim() || "",
      contactNumber: data.contactNumber,
      collegeEmail: data.collegeEmail,
      domains: data.domains,
      firstPreference: data.firstPreference.trim(),
      secondPreference: data.secondPreference.trim(),
      thirdPreference: data.thirdPreference.trim(),
      aboutAndWhyIeee: data.aboutAndWhyIeee.trim(),
      skillsForDomain: data.skillsForDomain.trim(),
      ideaOrInitiative: data.ideaOrInitiative.trim(),
      additionalThoughts: data.additionalThoughts.trim(),
      customAnswers: data.customAnswers,
      campaign: opexSettings.campaignTag || "OPEX_FY",
      googleSheetSynced: false,
      googleSheetSyncedAt: null,
    });

    await application.save();

    user.hasSubmittedOpex = true;
    await user.save();

    // Non-blocking Google Sheets sync — NEVER fail the student's submission if Sheets is unavailable
    try {
      const syncResult = await appendOpexToGoogleSheet({
        createdAt: application.createdAt,
        fullName: application.fullName,
        branch: application.branch,
        branchAndDivision: application.branchAndDivision,
        contactNumber: application.contactNumber,
        collegeEmail: application.collegeEmail,
        domains: application.domains,
        firstPreference: application.firstPreference,
        secondPreference: application.secondPreference,
        thirdPreference: application.thirdPreference,
        aboutAndWhyIeee: application.aboutAndWhyIeee,
        skillsForDomain: application.skillsForDomain,
        ideaOrInitiative: application.ideaOrInitiative,
        additionalThoughts: application.additionalThoughts,
        customAnswers: application.customAnswers,
      });

      if (syncResult.synced) {
        application.googleSheetSynced = true;
        application.googleSheetSyncedAt = new Date();
        await application.save();
      } else if (syncResult.error) {
        console.warn("[Google Sheets OPEX Sync Skipped/Failed]:", syncResult.error);
      }
    } catch (sheetErr: unknown) {
      const msg = sheetErr instanceof Error ? sheetErr.message : "Unknown error";
      console.error("[Google Sheets OPEX Sync Error]:", msg);
    }

    return NextResponse.json({
      success: true,
      message: "OPEX application submitted successfully!",
      data: application.toJSON(),
    });
  } catch (error: unknown) {
    console.error("POST /api/recruitment/apply error:", error);
    return NextResponse.json(
      { success: false, message: "An internal server error occurred" },
      { status: 500 }
    );
  }
}
