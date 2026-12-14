import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { SystemConfig } from "@/models/SystemConfig";
import {
  DEFAULT_SCHEDULE_WINDOW,
  computeWindowIsLive,
  mergeOpexSettings,
  type ScheduleWindowConfig,
} from "@/lib/recruitment-config";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDB();

    const configs = await SystemConfig.find({
      key: { $in: ["interviewForm", "slotBooking", "whatsappLink", "opexSettings"] },
    }).lean();

    const byKey = new Map<string, unknown>();
    configs.forEach((doc: { key: string; value: unknown }) => {
      byKey.set(doc.key, doc.value);
    });

    const interviewFormVal: ScheduleWindowConfig = {
      ...DEFAULT_SCHEDULE_WINDOW,
      ...((byKey.get("interviewForm") as Partial<ScheduleWindowConfig>) || {}),
    };

    const slotBookingVal: ScheduleWindowConfig = {
      ...DEFAULT_SCHEDULE_WINDOW,
      ...((byKey.get("slotBooking") as Partial<ScheduleWindowConfig>) || {}),
    };

    const whatsappLinkVal =
      typeof byKey.get("whatsappLink") === "string"
        ? (byKey.get("whatsappLink") as string)
        : "";

    const opexSettings = mergeOpexSettings(
      byKey.get("opexSettings") as Record<string, unknown> | undefined
    );

    const now = new Date();
    const isInterviewFormCurrentlyLive =
      opexSettings.recruitmentPortalEnabled && computeWindowIsLive(interviewFormVal, now);
    const isSlotBookingCurrentlyLive =
      opexSettings.recruitmentPortalEnabled &&
      opexSettings.requireSlotBooking &&
      computeWindowIsLive(slotBookingVal, now);

    // Public config intentionally omits Google token health — apply/book enforce that server-side
    return NextResponse.json({
      success: true,
      data: {
        interviewForm: {
          ...interviewFormVal,
          isCurrentlyLive: isInterviewFormCurrentlyLive,
        },
        slotBooking: {
          ...slotBookingVal,
          isCurrentlyLive: isSlotBookingCurrentlyLive,
        },
        whatsappLink: whatsappLinkVal,
        opexSettings,
      },
    });
  } catch (error: unknown) {
    console.error("GET /api/recruitment/config error:", error);
    return NextResponse.json(
      { success: false, message: "An internal server error occurred" },
      { status: 500 }
    );
  }
}
