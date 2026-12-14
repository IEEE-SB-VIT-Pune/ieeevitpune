import { NextResponse } from "next/server";
import { z } from "zod";
import connectDB from "@/lib/db";
import { Interview } from "@/models/Interview";
import { OpexApplication } from "@/models/OpexApplication";
import { Slot } from "@/models/Slot";
import { getSessionUser } from "@/lib/session";
import { SystemConfig } from "@/models/SystemConfig";
import {
  DEFAULT_SCHEDULE_WINDOW,
  computeWindowIsLive,
  mergeOpexSettings,
  type ScheduleWindowConfig,
} from "@/lib/recruitment-config";
import {
  createGoogleCalendarEvent,
  updateGoogleCalendarEvent,
  logBookingToGoogleSheet,
  checkGoogleTokenStatus,
} from "@/lib/google";

const bookSlotSchema = z.object({
  slotId: z.string().min(1, "Slot ID is required"),
});

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ success: false, message: "Unauthorized: Please log in first" }, { status: 401 });
    }

    const body = await request.json();
    const validation = bookSlotSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ success: false, message: "Slot ID is required" }, { status: 400 });
    }

    const { slotId } = validation.data;

    await connectDB();

    // Check slot booking & OPEX configuration
    const [slotBookingDoc, opexSettingsDoc] = await Promise.all([
      SystemConfig.findOne({ key: "slotBooking" }).lean(),
      SystemConfig.findOne({ key: "opexSettings" }).lean(),
    ]);

    const opexSettings = mergeOpexSettings(
      (opexSettingsDoc as { value?: Record<string, unknown> } | null)?.value
    );

    if (opexSettings.blockOnGoogleTokenExpiry) {
      const tokenStatus = await checkGoogleTokenStatus();
      if (tokenStatus.isExpired) {
        return NextResponse.json({
          success: false,
          message: "We are experiencing technical issues with our Google integration. Slot booking is temporarily disabled. Please contact the administrator."
        }, { status: 503 });
      }
    }

    const configVal: ScheduleWindowConfig = {
      ...DEFAULT_SCHEDULE_WINDOW,
      ...(((slotBookingDoc as { value?: Partial<ScheduleWindowConfig> } | null)?.value) || {}),
    };

    const isLive =
      opexSettings.recruitmentPortalEnabled &&
      opexSettings.requireSlotBooking &&
      computeWindowIsLive(configVal);

    if (!isLive) {
      return NextResponse.json({ success: false, message: opexSettings.closedBookingMessage }, { status: 400 });
    }

    const user = session.doc;

    // Check application status (support both OPEX and legacy Execom applications)
    const opexApp = await OpexApplication.findOne({ userId: user._id }).lean();
    const legacyInterview = opexApp ? null : await Interview.findOne({ userId: user._id }).lean();

    if (!opexApp && !legacyInterview && !user.hasSubmittedOpex && !user.hasSubmittedInterview) {
      return NextResponse.json({ success: false, message: "Please complete the recruitment application questionnaire first." }, { status: 400 });
    }

    if (!opexApp && !legacyInterview) {
      return NextResponse.json({ success: false, message: "No recruitment application record found for this profile." }, { status: 404 });
    }

    const candidateInfo = opexApp
      ? {
          fullname: (opexApp as any).fullName,
          email: (opexApp as any).collegeEmail,
          phone_number: (opexApp as any).contactNumber,
          branch: (opexApp as any).branch || (opexApp as any).branchAndDivision || "",
          domain: (opexApp as any).domains || [],
        }
      : {
          fullname: (legacyInterview as any).fullname,
          email: (legacyInterview as any).email,
          phone_number: (legacyInterview as any).phone_number,
          branch: (legacyInterview as any).branch,
          domain: (legacyInterview as any).domain || [],
        };

    // Check existing booking
    const existingBooking = await Slot.findOne({
      "students.studentId": user._id,
      isActive: true,
    });
    if (existingBooking) {
      return NextResponse.json({ success: false, message: "You already have a booked slot. Please cancel it before rescheduling." }, { status: 400 });
    }

    // Fetch Slot details
    let slot = await Slot.findById(slotId);
    if (!slot || !slot.isActive) {
      return NextResponse.json({ success: false, message: "Selected interview slot is unavailable or inactive." }, { status: 404 });
    }

    if (slot.students.length >= slot.maxStudents) {
      return NextResponse.json({ success: false, message: "Selected slot is fully booked." }, { status: 400 });
    }

    // Panel assignment (1-4 concurrency)
    const assignedPanel = (slot.students.length % 4) + 1;

    // Concurrency protection: verify slot size matches our read state to prevent double booking/overbooking
    const updateResult = await Slot.updateOne(
      {
        _id: slotId,
        isActive: true,
        students: { $size: slot.students.length }
      },
      {
        $push: {
          students: {
            studentId: user._id,
            studentName: user.name,
            studentEmail: user.email,
            panel: assignedPanel,
          }
        }
      }
    );

    if (updateResult.modifiedCount === 0) {
      return NextResponse.json({ 
        success: false, 
        message: "Booking conflict: This slot was updated by another candidate. Please try again." 
      }, { status: 409 });
    }

    // Retrieve the updated slot details to sync with Google API
    const updatedSlot = await Slot.findById(slotId);
    if (!updatedSlot) {
      return NextResponse.json({ success: false, message: "Error completing slot booking." }, { status: 500 });
    }
    slot = updatedSlot;

    // Google Calendar Sync
    try {
      if (slot.students.length === 1) {
        // First student booking: create calendar event
        const eventDetails = {
          summary: `${opexSettings.portalTitle} Slot - ${new Date(slot.dateTime).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
          description: `Panel interview slot for ${opexSettings.portalTitle} — IEEE Student Branch VIT Pune.`,
          startTime: new Date(slot.dateTime).toISOString(),
          endTime: new Date(slot.endDateTime).toISOString(),
          attendees: [{ email: user.email }],
        };
        const calEvent = await createGoogleCalendarEvent(eventDetails);
        if (calEvent) {
          slot.googleEventId = calEvent.id;
          await slot.save();
        }
      } else if (slot.googleEventId) {
        // Append candidate attendee email to existing event details
        const eventDetails = {
          attendees: slot.students.map((s: any) => ({ email: s.studentEmail })),
        };
        await updateGoogleCalendarEvent(slot.googleEventId, eventDetails);
      }
    } catch (calErr: any) {
      console.error("[Google Calendar Sync Error]:", calErr.message);
    }

    // Google Sheets Sync
    try {
      await logBookingToGoogleSheet(
        candidateInfo,
        slot,
        assignedPanel
      );
    } catch (sheetErr: any) {
      console.error("[Google Sheets Sync Error]:", sheetErr.message);
    }

    return NextResponse.json({
      success: true,
      message: "Interview slot booked successfully!",
      data: {
        slotId: slot._id.toString(),
        dateTime: slot.dateTime,
        panel: assignedPanel,
      },
    });
  } catch (error: any) {
    console.error("POST /api/recruitment/booking/book error:", error);
    return NextResponse.json({ success: false, message: "An internal server error occurred" }, { status: 500 });
  }
}
