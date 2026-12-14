import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { Event } from "@/models/Event";

const initialEvents = [
  {
    title: "CodeZest'26",
    description:
      "A high-octane competitive coding hackathon challenging logic and speed across multiple divisions, held offline at VIT Pune.",
    category: "Hackathon",
    dateText: "13th March",
    timeText: "Offline",
    venue: "VIT Pune",
    type: "PREVIOUS",
  },
  {
    title: "Gate Smashers — Varun Singla",
    description:
      "An interactive tech talk with Varun Singla, founder of Gate Smashers, covering core CS subjects, AI integration, and core career skills.",
    category: "Tech Talk",
    dateText: "13th March",
    timeText: "1:00 PM",
    venue: "VIT Pune",
    type: "PREVIOUS",
  },
  {
    title: "IEEE DAY 2026 — TECH PE CHARCHA with Love Babbar",
    description:
      "An industry-focused IEEE DAY experience featuring a podcast-style conversation with Love Babbar, practical technology and career insights, and an interactive audience Q&A.",
    category: "IEEE Day",
    dateText: "21 October",
    timeText: "12:00 PM – 3:15 PM",
    venue: "VIT Pune Bibwewadi Campus (Auditorium - Sharad Arena)",
    type: "PREVIOUS",
  },
  {
    title: "Execom Interviews 2026-2027",
    description:
      "Multi-domain Executive Committee recruitment and panel interviews at VIT Pune to induct the IEEE Student Branch leadership and domain teams for Tenure 2026–2027.",
    category: "Recruitment",
    dateText: "Tenure 2026–2027",
    timeText: "Multi-Domain Panels",
    venue: "VIT Pune",
    type: "PREVIOUS",
  },
  {
    title: "OPEX Recruitment (FY Volunteers)",
    description:
      "Join IEEE Student Branch VIT Pune as an OPEX First Year (FY) Volunteer — work behind IEEE events, collaborate with the community, and create real impact across domains.",
    category: "Recruitment",
    dateText: "Applications Open",
    timeText: "FY Volunteers",
    venue: "VIT Pune",
    type: "UPCOMING",
  },
];

export async function GET() {
  try {
    await connectDB();
    
    let dbEvents = await Event.find({}).sort({ createdAt: -1 });
    
    // Auto-seed if database contains zero events
    if (dbEvents.length === 0) {
      await Event.insertMany(initialEvents);
      dbEvents = await Event.find({}).sort({ createdAt: -1 });
    }

    return NextResponse.json({ success: true, events: dbEvents });
  } catch (error: any) {
    console.error("GET /api/events error:", error);
    return NextResponse.json({ success: false, message: "An internal server error occurred" }, { status: 500 });
  }
}
