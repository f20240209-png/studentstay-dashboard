import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function safeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/";
  }
  return raw;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = safeRedirectPath(searchParams.get("next"));

  if (code) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const dest = new URL(nextPath, origin);
        dest.searchParams.set("auth", "signed-in");
        return NextResponse.redirect(dest);
      }
    }
  }

  const fallback = new URL("/", origin);
  fallback.searchParams.set("auth", "error");
  return NextResponse.redirect(fallback);
}
