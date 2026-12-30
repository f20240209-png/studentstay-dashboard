import { NextResponse } from "next/server";
import { getEnvironmentHealth } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = getEnvironmentHealth();
  return NextResponse.json(
    {
      ok: health.supabaseConfigured,
      region: health.region,
      database: health.supabaseConfigured ? "supabase-postgres" : "local-fallback",
      aiConfigured: health.geminiConfigured,
      adminConfigured: health.adminPasscodeConfigured,
      timestamp: new Date().toISOString(),
    },
    {
      status: health.supabaseConfigured ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
