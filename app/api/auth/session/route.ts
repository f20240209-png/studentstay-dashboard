import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOrigin } from "@/lib/admin-auth";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { buildSnapshotAsync, loadWorkspace, saveWorkspace } from "@/lib/store";
import { claimGuestWorkspaceForUser } from "@/lib/supabase-crm";
import {
  createServerSupabaseClient,
  getAuthenticatedUser,
} from "@/lib/supabase/server";
import { parseJsonBody, sanitizeWorkspaceId } from "@/lib/validation";

const NO_STORE = { "Cache-Control": "private, no-store" };

const claimWorkspaceSchema = z.object({
  action: z.literal("claim_workspace"),
  guestWorkspaceId: z.string().trim().min(1).max(64),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  return NextResponse.json(
    {
      authenticated: Boolean(user),
      user,
    },
    { headers: NO_STORE }
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_STORE }
    );
  }

  const limit = rateLimit(`auth-claim:${clientIp(request)}`, 20, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required to claim a workspace." },
      { status: 401, headers: NO_STORE }
    );
  }

  const parsed = await parseJsonBody(request, claimWorkspaceSchema);
  if (!parsed.ok) return parsed.response;

  const guestId = sanitizeWorkspaceId(parsed.data.guestWorkspaceId);
  const canonicalId = user.defaultWorkspaceId;

  if (guestId !== canonicalId) {
    await claimGuestWorkspaceForUser({
      guestWorkspaceId: guestId,
      targetWorkspaceId: canonicalId,
      userId: user.id,
      userEmail: user.email,
      userName: user.displayName,
    });
  }

  const state = await loadWorkspace(canonicalId, user.id);
  if (user.email && !state.profile.email) {
    state.profile.email = user.email;
    await saveWorkspace(state, user.id);
  }

  return NextResponse.json(
    {
      ok: true,
      workspaceId: canonicalId,
      user,
      snapshot: await buildSnapshotAsync(state),
    },
    { headers: NO_STORE }
  );
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_STORE }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut({ scope: "local" });
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
