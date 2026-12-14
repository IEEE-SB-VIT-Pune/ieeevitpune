import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyJWT } from "./lib/jwt";

function allowFromVerifiedPayload(
  request: NextRequest,
  isAdminRoute: boolean,
  payload: Record<string, unknown>
): NextResponse {
  const payloadId = String(payload.id || "");
  const payloadRole = typeof payload.role === "string" ? payload.role : "USER";
  const payloadStatus = typeof payload.status === "string" ? payload.status : "ACTIVE";

  if (payloadStatus !== "ACTIVE") {
    const response = NextResponse.redirect(
      new URL("/login?error=inactive", request.url)
    );
    response.cookies.delete("token");
    return response;
  }

  if (isAdminRoute && payloadRole !== "ADMIN") {
    return NextResponse.redirect(
      new URL("/dashboard?error=forbidden", request.url)
    );
  }

  const response = NextResponse.next();
  response.headers.set("x-user-id", payloadId);
  response.headers.set("x-user-role", payloadRole);
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtectedRoute =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/recruitment");

  const isAdminRoute = pathname.startsWith("/admin");
  const isLoginRoute = pathname === "/login";

  const token = request.cookies.get("token")?.value;

  if (isProtectedRoute) {
    if (!token) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const payload = await verifyJWT(token);
    if (!payload || !payload.id) {
      const response = NextResponse.redirect(new URL("/login", request.url));
      response.cookies.delete("token");
      return response;
    }

    try {
      const verifyUrl = new URL("/api/auth/verify", request.url);
      const forwardHeaders: Record<string, string> = {
        Cookie: request.headers.get("cookie") || `token=${token}`,
      };
      const vercelBypass = request.headers.get("x-vercel-protection-bypass");
      if (vercelBypass) {
        forwardHeaders["x-vercel-protection-bypass"] = vercelBypass;
      }

      const verifyRes = await fetch(verifyUrl, {
        headers: forwardHeaders,
        cache: "no-store",
      });

      const contentType = verifyRes.headers.get("content-type") || "";
      const isJson = contentType.includes("application/json");

      if (!isJson) {
        // Likely intercepted by Vercel Deployment Protection (HTML) — fall back to verified JWT
        console.warn(
          `[Middleware] /api/auth/verify returned non-JSON (${verifyRes.status}); falling back to verified JWT payload.`
        );
        return allowFromVerifiedPayload(request, isAdminRoute, payload);
      }

      const data = await verifyRes.json();

      if (verifyRes.status >= 500) {
        // Transient server/DB error — do not delete valid cookie, fall back to verified JWT
        console.warn(
          `[Middleware] /api/auth/verify returned ${verifyRes.status}; falling back to verified JWT payload.`
        );
        return allowFromVerifiedPayload(request, isAdminRoute, payload);
      }

      if (data?.valid === false || !verifyRes.ok || !data?.user) {
        const response = NextResponse.redirect(new URL("/login", request.url));
        response.cookies.delete("token");
        return response;
      }

      if (data.user.status !== "ACTIVE") {
        const response = NextResponse.redirect(
          new URL("/login?error=inactive", request.url)
        );
        response.cookies.delete("token");
        return response;
      }

      if (isAdminRoute && data.user.role !== "ADMIN") {
        return NextResponse.redirect(
          new URL("/dashboard?error=forbidden", request.url)
        );
      }

      const response = NextResponse.next();
      response.headers.set("x-user-id", data.user.id);
      response.headers.set("x-user-role", data.user.role);
      return response;
    } catch (err) {
      // Transient Edge -> Serverless fetch error — fall back to cryptographically verified JWT
      console.warn(
        "[Middleware] /api/auth/verify fetch error; falling back to verified JWT payload:",
        err
      );
      return allowFromVerifiedPayload(request, isAdminRoute, payload);
    }
  }

  if (isLoginRoute && token) {
    const payload = await verifyJWT(token);
    if (payload && payload.id && payload.status === "ACTIVE") {
      const fromParam = request.nextUrl.searchParams.get("from");
      const safeFrom =
        fromParam && fromParam.startsWith("/") && !fromParam.startsWith("//")
          ? fromParam
          : null;
      const defaultTarget =
        payload.role === "ADMIN" ? "/dashboard" : "/recruitment";
      return NextResponse.redirect(
        new URL(safeFrom || defaultTarget, request.url)
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/profile/:path*",
    "/admin/:path*",
    "/recruitment",
    "/recruitment/:path*",
  ],
};
