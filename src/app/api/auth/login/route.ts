import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import connectDB from "@/lib/db";
import { User } from "@/models/User";
import { getDefaultJwtExpiry, signJWT } from "@/lib/jwt";

const loginSchema = z.object({
  email: z.string().min(1, "Email is required").email("Invalid email address").lowercase().trim(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  rememberMe: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();

    // 1. Validate fields using Zod
    const validation = loginSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { success: false, errors: validation.error.format() },
        { status: 400 }
      );
    }

    const { email, password, rememberMe } = validation.data;

    // 2. Fetch User and verify status
    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password" },
        { status: 401 }
      );
    }

    // 3. Verify Password (same message for inactive / wrong password to reduce enumeration)
    const isMatch = user.status === "ACTIVE" && (await user.comparePassword(password));
    if (!isMatch) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password" },
        { status: 401 }
      );
    }

    // 4. Generate JWT
    const jwtSecret = process.env.JWT_SECRET?.trim();
    if (!jwtSecret || jwtSecret.length < 32) {
      console.error(
        "❌ [Auth Login] JWT_SECRET is missing or shorter than 32 characters. Configure JWT_SECRET in your environment variables."
      );
      return NextResponse.json(
        { success: false, message: "Server authentication is misconfigured." },
        { status: 500 }
      );
    }

    const payload = {
      id: user._id.toString(),
      role: user.role,
      status: user.status,
    };
    
    // Cookie expiry: remember-me = 30d; otherwise JWT_EXPIRES_IN (default 1d)
    const maxAge = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
    const token = await signJWT(payload, rememberMe ? "30d" : getDefaultJwtExpiry());

    // 5. Update lastLogin
    user.lastLogin = new Date();
    await user.save();

    // 6. Set HTTP-only secure cookie
    const cookieStore = await cookies();
    cookieStore.set("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge,
    });

    const userObj = user.toJSON();

    return NextResponse.json({
      success: true,
      message: "Login successful",
      user: userObj,
    });
  } catch (error: any) {
    console.error("Login error:", error);
    return NextResponse.json(
      { success: false, message: "An internal server error occurred" },
      { status: 500 }
    );
  }
}
