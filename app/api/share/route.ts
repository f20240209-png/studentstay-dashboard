import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import {
  createShareLinkRecord,
  listShareLinksForWorkspace,
  revokeShareLinkRecord,
} from "@/lib/share-links";
import { loadWorkspace, saveWorkspace } from "@/lib/store";
import { syncWorkspaceToSupabaseCrm } from "@/lib/supabase-crm";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { parseJsonBody, sanitizeWorkspaceId } from "@/lib/validation";

const NO_STORE = { "Cache-Control": "private, no-store" };

const createShareSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  expiresInDays: z.number().int().min(1).max(30).optional(),
});

const revokeShareSchema = z.object({
  linkId: z.string().uuid("Invalid share link ID"),
});

async function resolveCaller(request: Request) {
  const authUser = await getAuthenticatedUser();
  if (authUser) {
    return {
      workspaceId: authUser.defaultWorkspaceId,
      userId: authUser.id,
    };
  }
  const url = new URL(request.url);
  return {
    workspaceId: sanitizeWorkspaceId(
      request.headers.get("x-workspace-id") || url.searchParams.get("workspaceId")
    ),
    userId: undefined,
  };
}

export async function GET(request: Request) {
  const limit = rateLimit(`share:get:${clientIp(request)}`, 60, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  const { workspaceId } = await resolveCaller(request);
  const links = await listShareLinksForWorkspace(workspaceId);
  return NextResponse.json({ links }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const limit = rateLimit(`share:post:${clientIp(request)}`, 20, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  const parsed = await parseJsonBody(request, createShareSchema);
  if (!parsed.ok) return parsed.response;

  const { workspaceId, userId } = await resolveCaller(request);

  // Ensure the workspace lead row exists in Postgres before attaching a foreign-keyed share link
  const state = await loadWorkspace(workspaceId, userId);
  await saveWorkspace(state, userId);
  await syncWorkspaceToSupabaseCrm(state, {
    userId,
    leadSource: userId ? "Signed-In Student" : "Shared Shortlist Guest",
  });

  const created = await createShareLinkRecord({
    workspaceId,
    userId,
    label: parsed.data.label,
    expiresInDays: parsed.data.expiresInDays,
  });

  if (!created) {
    return NextResponse.json(
      { error: "Could not create a secure share link right now." },
      { status: 500, headers: NO_STORE }
    );
  }

  const links = await listShareLinksForWorkspace(workspaceId);
  return NextResponse.json({ created, links }, { status: 201, headers: NO_STORE });
}

export async function DELETE(request: Request) {
  const limit = rateLimit(`share:del:${clientIp(request)}`, 30, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  const parsed = await parseJsonBody(request, revokeShareSchema);
  if (!parsed.ok) return parsed.response;

  const { workspaceId, userId } = await resolveCaller(request);
  const revoked = await revokeShareLinkRecord({
    linkId: parsed.data.linkId,
    workspaceId,
    actorId: userId ?? workspaceId,
  });

  if (!revoked) {
    return NextResponse.json(
      { error: "Share link not found." },
      { status: 404, headers: NO_STORE }
    );
  }

  const links = await listShareLinksForWorkspace(workspaceId);
  return NextResponse.json({ ok: true, links }, { headers: NO_STORE });
}
