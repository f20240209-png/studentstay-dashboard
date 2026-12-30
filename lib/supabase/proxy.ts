import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return supabaseResponse;
  }

  // Always create per-request (Fluid Compute safe)
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        if (headers) {
          Object.entries(headers).forEach(([headerName, value]) => {
            supabaseResponse.headers.set(headerName, value);
          });
        }
        supabaseResponse.headers.set("Cache-Control", "private, no-store");
      },
    },
  });

  // Verify signature & refresh session via JWKS locally when asymmetric keys are active
  try {
    await supabase.auth.getClaims();
  } catch {
    // Allow unauthenticated guest browsing without disrupting public pages
  }

  return supabaseResponse;
}
