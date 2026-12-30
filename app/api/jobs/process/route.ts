import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { guardCrmApi } from "@/lib/admin-auth";
import { processDueEnquiryJobs } from "@/lib/job-queue";

function hasValidCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || expected.length < 16) return false;
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const presented = authHeader.slice(7).trim();
  if (presented.length !== expected.length) return false;
  return timingSafeEqual(
    Buffer.from(presented, "utf8"),
    Buffer.from(expected, "utf8")
  );
}

export async function POST(request: Request) {
  if (!hasValidCronSecret(request)) {
    const auth = await guardCrmApi(request, { requireAdmin: true });
    if (!auth.ok) return auth.response;
  }

  const summary = await processDueEnquiryJobs(15);
  return NextResponse.json(
    { ok: true, ...summary, timestamp: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
