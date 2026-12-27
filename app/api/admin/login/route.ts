import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/admin-auth";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_TTL_SEC,
  createSessionToken,
  normalisePasscode,
  passcodeMatches,
} from "@/lib/admin-session";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_STORE }
    );
  }

  const limit = rateLimit(`admin-login:${clientIp(request)}`, 5, 15 * 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  const passcode = normalisePasscode(process.env.HOMIVO_ADMIN_PASSCODE);
  if (!passcode) {
    return NextResponse.json(
      { error: "Admin access is not configured." },
      { status: 503, headers: NO_STORE }
    );
  }

  let submitted: unknown;
  try {
    const body = (await request.json()) as { passcode?: unknown };
    submitted = body.passcode;
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400, headers: NO_STORE }
    );
  }

  if (
    typeof submitted !== "string" ||
    submitted.length > 200 ||
    !passcodeMatches(submitted, passcode)
  ) {
    return NextResponse.json(
      { error: "Incorrect passcode." },
      { status: 401, headers: NO_STORE }
    );
  }

  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  res.cookies.set({
    name: ADMIN_COOKIE,
    value: createSessionToken(passcode),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SEC,
  });
  return res;
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_STORE }
    );
  }
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  res.cookies.set({
    name: ADMIN_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return res;
}
