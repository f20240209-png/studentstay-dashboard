import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export type AuthUserSummary = {
  id: string;
  email: string;
  displayName: string;
  isAnonymous: boolean;
  defaultWorkspaceId: string;
};

export function workspaceIdForAuthUser(userId: string): string {
  return `u_${userId.replace(/[^a-fA-F0-9]/g, "")}`;
}

/**
 * Creates a fresh per-request Supabase SSR client (never module-scoped — Fluid Compute safe).
 */
export async function createServerSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot mutate cookies; proxy.ts handles token refresh.
        }
      },
    },
  });
}

function summarizeUser(user: User): AuthUserSummary {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "";

  return {
    id: user.id,
    email: user.email ?? "",
    displayName: rawName || (user.email ? user.email.split("@")[0] : "Guest"),
    isAnonymous: Boolean(user.is_anonymous),
    defaultWorkspaceId: workspaceIdForAuthUser(user.id),
  };
}

/**
 * Server-verified Auth check using getUser() (never trusts raw cookie payload).
 */
export async function getAuthenticatedUser(): Promise<AuthUserSummary | null> {
  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) return null;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;
    return summarizeUser(user);
  } catch {
    return null;
  }
}
