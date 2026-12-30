import { createHash, randomBytes } from "node:crypto";
import { createSupabaseCrmClient, appendAuditLog } from "./supabase-crm";

export type ShareLinkSummary = {
  id: string;
  tokenPrefix: string;
  label: string;
  expiresAt: string;
  revokedAt: string | null;
  viewCount: number;
  lastViewedAt: string | null;
  createdAt: string;
  active: boolean;
};

export function generateShareToken(): {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const rawToken = `sh_${randomBytes(24).toString("hex")}`;
  return {
    rawToken,
    tokenHash: hashShareToken(rawToken),
    tokenPrefix: rawToken.slice(0, 11),
  };
}

export function hashShareToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}

export function isValidShareTokenFormat(rawToken: string): boolean {
  return /^sh_[0-9a-f]{48}$/.test(rawToken.trim());
}

export async function createShareLinkRecord(params: {
  workspaceId: string;
  userId?: string;
  label?: string;
  expiresInDays?: number;
}): Promise<{
  id: string;
  rawToken: string;
  tokenPrefix: string;
  label: string;
  expiresAt: string;
  sharePath: string;
} | null> {
  const supa = createSupabaseCrmClient(params.workspaceId);
  if (!supa) return null;

  const days = Math.min(30, Math.max(1, params.expiresInDays ?? 14));
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const label = (params.label?.trim() || "Parents & Roommates Shortlist").slice(
    0,
    120
  );
  const { rawToken, tokenHash, tokenPrefix } = generateShareToken();

  const { data, error } = await supa
    .from("share_links")
    .insert({
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      workspace_id: params.workspaceId,
      user_id: params.userId ?? null,
      label,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error || !data?.id) return null;

  await appendAuditLog({
    actorType: "student",
    actorId: params.userId ?? params.workspaceId,
    action: "share_link.created",
    entityType: "share_link",
    entityId: String(data.id),
    metadata: { workspaceId: params.workspaceId, tokenPrefix, expiresAt },
  });

  return {
    id: String(data.id),
    rawToken,
    tokenPrefix,
    label,
    expiresAt,
    sharePath: `/s/${rawToken}`,
  };
}

export async function listShareLinksForWorkspace(
  workspaceId: string
): Promise<ShareLinkSummary[]> {
  const supa = createSupabaseCrmClient(workspaceId);
  if (!supa) return [];

  const { data, error } = await supa
    .from("share_links")
    .select(
      "id, token_prefix, label, expires_at, revoked_at, view_count, last_viewed_at, created_at"
    )
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) return [];
  const nowMs = Date.now();

  return data.map((row) => {
    const expiresAt = String(row.expires_at);
    const revokedAt = row.revoked_at ? String(row.revoked_at) : null;
    return {
      id: String(row.id),
      tokenPrefix: String(row.token_prefix),
      label: String(row.label),
      expiresAt,
      revokedAt,
      viewCount: Number(row.view_count ?? 0),
      lastViewedAt: row.last_viewed_at ? String(row.last_viewed_at) : null,
      createdAt: String(row.created_at),
      active: !revokedAt && new Date(expiresAt).getTime() > nowMs,
    };
  });
}

export async function revokeShareLinkRecord(params: {
  linkId: string;
  workspaceId: string;
  actorId: string;
}): Promise<boolean> {
  const supa = createSupabaseCrmClient(params.workspaceId);
  if (!supa) return false;

  const { data, error } = await supa
    .from("share_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", params.linkId)
    .eq("workspace_id", params.workspaceId)
    .select("id, token_prefix")
    .maybeSingle();

  if (error || !data) return false;

  await appendAuditLog({
    actorType: "student",
    actorId: params.actorId,
    action: "share_link.revoked",
    entityType: "share_link",
    entityId: String(data.id),
    metadata: {
      workspaceId: params.workspaceId,
      tokenPrefix: String(data.token_prefix),
    },
  });

  return true;
}

export async function resolveActiveShareLink(rawToken: string): Promise<{
  id: string;
  workspaceId: string;
  label: string;
  expiresAt: string;
  viewCount: number;
} | null> {
  if (!isValidShareTokenFormat(rawToken)) return null;
  const supa = createSupabaseCrmClient();
  if (!supa) return null;

  const tokenHash = hashShareToken(rawToken);
  const { data, error } = await supa
    .from("share_links")
    .select("id, workspace_id, label, expires_at, revoked_at, view_count")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (error || !data) return null;
  if (data.revoked_at) return null;
  if (new Date(String(data.expires_at)).getTime() <= Date.now()) return null;

  const nextCount = Number(data.view_count ?? 0) + 1;
  await supa
    .from("share_links")
    .update({
      view_count: nextCount,
      last_viewed_at: new Date().toISOString(),
    })
    .eq("id", data.id);

  return {
    id: String(data.id),
    workspaceId: String(data.workspace_id),
    label: String(data.label),
    expiresAt: String(data.expires_at),
    viewCount: nextCount,
  };
}
