import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  normalisePasscode,
  verifySessionToken,
} from "./admin-session";
import type { CrmAccessRole } from "./crm-types";
import { createSupabaseCrmClient } from "./supabase-crm";
import { getAuthenticatedUser } from "./supabase/server";

export type CrmAccessContext =
  | {
      allowed: true;
      role: CrmAccessRole;
      actorId: string;
      actorLabel: string;
      partnerIds: string[] | null;
      authMethod: "supabase-auth" | "passcode";
    }
  | {
      allowed: false;
      signedInStudent: boolean;
      studentEmail?: string;
    };

/**
 * Checks whether the current caller has valid backup passcode admin cookie.
 * Fails CLOSED if HOMIVO_ADMIN_PASSCODE is missing or <12 chars.
 */
async function hasValidPasscodeCookie(): Promise<boolean> {
  const passcode = normalisePasscode(process.env.HOMIVO_ADMIN_PASSCODE);
  if (!passcode) return false;
  const jar = await cookies();
  return verifySessionToken(jar.get(ADMIN_COOKIE)?.value, passcode);
}

/**
 * Resolves CRM access using Supabase Auth roles (profiles.role + partner_members)
 * with backup passcode cookie support for admins. Never trusts user_metadata.
 */
export async function getCrmAccessContext(): Promise<CrmAccessContext> {
  // 1. Check server-verified Supabase Auth user first
  const authUser = await getAuthenticatedUser();
  if (authUser) {
    const supa = createSupabaseCrmClient();
    if (supa) {
      const [{ data: profile }, { data: memberships }] = await Promise.all([
        supa
          .from("profiles")
          .select("role, display_name, email")
          .eq("id", authUser.id)
          .maybeSingle(),
        supa
          .from("partner_members")
          .select("partner_id")
          .eq("user_id", authUser.id),
      ]);

      const dbRole = (profile?.role as string | undefined) ?? "student";
      const label =
        (profile?.display_name as string | undefined)?.trim() ||
        authUser.displayName ||
        authUser.email;

      if (dbRole === "admin") {
        return {
          allowed: true,
          role: "admin",
          actorId: authUser.email || authUser.id,
          actorLabel: `${label} (Admin)`,
          partnerIds: null,
          authMethod: "supabase-auth",
        };
      }

      const partnerIds = (memberships ?? []).map((m) => String(m.partner_id));
      if (dbRole === "partner" && partnerIds.length > 0) {
        return {
          allowed: true,
          role: "partner",
          actorId: authUser.email || authUser.id,
          actorLabel: `${label} (Partner)`,
          partnerIds,
          authMethod: "supabase-auth",
        };
      }
    }
  }

  // 2. Fallback to signed admin passcode cookie
  if (await hasValidPasscodeCookie()) {
    return {
      allowed: true,
      role: "admin",
      actorId: "admin-passcode",
      actorLabel: "Admin (Passcode)",
      partnerIds: null,
      authMethod: "passcode",
    };
  }

  return {
    allowed: false,
    signedInStudent: Boolean(authUser && !authUser.isAnonymous),
    studentEmail: authUser?.email || undefined,
  };
}

export async function isAdminSession(): Promise<boolean> {
  const ctx = await getCrmAccessContext();
  return ctx.allowed && ctx.role === "admin";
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

/** Guards admin-only endpoints (returns a 401/403 NextResponse if denied, else null). */
export async function guardAdminApi(
  request: Request
): Promise<NextResponse | null> {
  const res = await guardCrmApi(request, { requireAdmin: true });
  return res.ok ? null : res.response;
}

/** Guards CRM endpoints for either admin or scoped partner roles. */
export async function guardCrmApi(
  request: Request,
  options?: { requireAdmin?: boolean }
): Promise<
  | { ok: true; access: Extract<CrmAccessContext, { allowed: true }> }
  | { ok: false; response: NextResponse }
> {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (!isSameOrigin(request)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Forbidden" },
          { status: 403, headers }
        ),
      };
    }
  }

  const ctx = await getCrmAccessContext();
  if (!ctx.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers }
      ),
    };
  }

  if (options?.requireAdmin && ctx.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Admin access required." },
        { status: 403, headers }
      ),
    };
  }

  return { ok: true, access: ctx };
}
