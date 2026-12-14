import { NextResponse } from "next/server";
import { Interview } from "@/models/Interview";
import { OpexApplication } from "@/models/OpexApplication";
import { getAdminSessionUser } from "@/lib/session";
import connectDB from "@/lib/db";

export async function GET(request: Request) {
  try {
    const admin = await getAdminSessionUser();
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin required" },
        { status: 403 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(request.url);
    const collection = searchParams.get("collection") || "opex";

    if (collection === "execom") {
      const applicants = await Interview.find({}).sort({ createdAt: -1 }).lean();
      return NextResponse.json({
        success: true,
        collection: "execom",
        count: applicants.length,
        data: applicants,
      });
    }

    const opexApplicants = await OpexApplication.find({}).sort({ createdAt: -1 }).lean();
    return NextResponse.json({
      success: true,
      collection: "opex",
      count: opexApplicants.length,
      data: opexApplicants,
    });
  } catch (error: unknown) {
    console.error("GET /api/recruitment/admin/applicants error:", error);
    return NextResponse.json(
      { success: false, message: "An internal server error occurred" },
      { status: 500 }
    );
  }
}
