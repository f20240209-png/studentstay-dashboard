import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  normalisePasscode,
  verifySessionToken,
} from "./admin-session";

/**
 * Interim admin gate (Week 0 lockdown). Replaced by Supabase Auth roles + MFA in Weeks 2-4.
 * Fails CLOSED: if HOMIVO_ADMIN_PASSCODE is missing or too short, nobody is admin.
 */
export async function isAdminSession(): Promise<boolean> {
  const passcode = normalisePasscode(process.env.HOMIVO_ADMIN_PASSCODE);
  if (!passcode) return false;
  const jar = await cookies();
  return verifySessionToken(jar.get(ADMIN_COOKIE)?.value, passcode);
}

/** Basic CSRF defence for cookie-authenticated mutations: Origin must match Host. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Returns a response to send back if the caller is NOT an authorised admin, else null. */
export async function guardAdminApi(
  request: Request
): Promise<NextResponse | null> {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers }
      );
    }
  }
  if (!(await isAdminSession())) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers }
    );
  }
  return null;
}
