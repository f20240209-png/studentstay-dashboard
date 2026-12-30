import { evictWorkspaceFromLocalCache } from "./store";
import { appendAuditLog, createSupabaseCrmClient } from "./supabase-crm";

export type PrivacyActor = {
  userId?: string | null;
  email?: string | null;
  displayName?: string | null;
  workspaceId: string;
};

export type PrivacyExportBundle = {
  schemaVersion: "homivo-privacy-export-v1";
  exportedAt: string;
  jurisdiction: "Australia — Privacy Act 1988 (Cth) & Australian Privacy Principles (APPs)";
  dataRegion: "ap-southeast-2 (Sydney, Australia)";
  actorType: "authenticated" | "guest";
  account: {
    userId: string;
    email: string;
    displayName: string;
    role: string;
    createdAt: string | null;
  } | null;
  workspaces: Record<string, unknown>[];
  preferences: Record<string, unknown>[];
  enquiries: Record<string, unknown>[];
  voiceCalls: Record<string, unknown>[];
  agentMessages: Record<string, unknown>[];
  enquiryJobs: Record<string, unknown>[];
  shareLinks: Record<string, unknown>[];
  activities: Record<string, unknown>[];
};

export type PrivacyDeleteResult = {
  ok: boolean;
  deletedWorkspaces: number;
  revokedShareLinks: number;
  error?: string;
  statusCode?: number;
};

/**
 * APP 12 (Access to Personal Information):
 * Exports every row belonging strictly to the signed-in user (by user_id)
 * or strictly to an unowned guest workspace (user_id IS NULL).
 * Never exports secret token hashes or another user's workspace.
 */
export async function exportStudentPrivacyBundle(
  actor: PrivacyActor
): Promise<PrivacyExportBundle> {
  const supa = createSupabaseCrmClient(actor.workspaceId);
  const now = new Date().toISOString();

  const emptyBundle: PrivacyExportBundle = {
    schemaVersion: "homivo-privacy-export-v1",
    exportedAt: now,
    jurisdiction:
      "Australia — Privacy Act 1988 (Cth) & Australian Privacy Principles (APPs)",
    dataRegion: "ap-southeast-2 (Sydney, Australia)",
    actorType: actor.userId ? "authenticated" : "guest",
    account: null,
    workspaces: [],
    preferences: [],
    enquiries: [],
    voiceCalls: [],
    agentMessages: [],
    enquiryJobs: [],
    shareLinks: [],
    activities: [],
  };

  if (!supa) {
    return emptyBundle;
  }

  let workspaceIds: string[] = [];

  if (actor.userId) {
    const [profileRes, leadsRes] = await Promise.all([
      supa
        .from("profiles")
        .select("id, email, display_name, role, created_at")
        .eq("id", actor.userId)
        .maybeSingle(),
      supa
        .from("crm_leads")
        .select(
          "workspace_id, student_name, email, student_phone, ai_agent_phone, gender, age, campus, search_mode, group_size, max_weekly_budget, preferred_move_in, preferred_suburbs, lead_stage, created_at, updated_at"
        )
        .eq("user_id", actor.userId),
    ]);

    const profileRow = profileRes.data as {
      id: string;
      email: string | null;
      display_name: string | null;
      role: string | null;
      created_at: string | null;
    } | null;

    emptyBundle.account = {
      userId: actor.userId,
      email: profileRow?.email ?? actor.email ?? "",
      displayName: profileRow?.display_name ?? actor.displayName ?? "",
      role: profileRow?.role ?? "student",
      createdAt: profileRow?.created_at ?? null,
    };

    const leads = (leadsRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.workspaces = leads;
    workspaceIds = leads
      .map((l) => String(l.workspace_id ?? ""))
      .filter(Boolean);
  } else {
    // Guest mode: strictly require user_id IS NULL to prevent IDOR on registered accounts
    const leadRes = await supa
      .from("crm_leads")
      .select(
        "workspace_id, student_name, email, student_phone, ai_agent_phone, gender, age, campus, search_mode, group_size, max_weekly_budget, preferred_move_in, preferred_suburbs, lead_stage, created_at, updated_at"
      )
      .eq("workspace_id", actor.workspaceId)
      .is("user_id", null);

    const leads = (leadRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.workspaces = leads;
    workspaceIds = leads
      .map((l) => String(l.workspace_id ?? ""))
      .filter(Boolean);
  }

  if (workspaceIds.length > 0) {
    const [prefRes, enqRes, callRes, msgRes, jobRes, shareRes, actRes] =
      await Promise.all([
        supa
          .from("student_preferences")
          .select("*")
          .in("workspace_id", workspaceIds),
        supa
          .from("crm_enquiries")
          .select(
            "id, workspace_id, property_id, property_title, suburb, source_portal, weekly_rent, true_weekly_cost, pipeline_stage, created_at, updated_at"
          )
          .in("workspace_id", workspaceIds)
          .order("updated_at", { ascending: false }),
        supa
          .from("crm_voice_calls")
          .select(
            "id, workspace_id, property_id, direction, status, duration_sec, report_headline, transcript_json, created_at"
          )
          .in("workspace_id", workspaceIds)
          .order("created_at", { ascending: false }),
        supa
          .from("agent_messages")
          .select("id, workspace_id, role, content, created_at")
          .in("workspace_id", workspaceIds)
          .order("created_at", { ascending: true }),
        supa
          .from("enquiry_jobs")
          .select(
            "id, workspace_id, property_id, job_type, provider, status, attempts, created_at, completed_at"
          )
          .in("workspace_id", workspaceIds)
          .order("created_at", { ascending: false }),
        supa
          .from("share_links")
          .select(
            "id, workspace_id, label, view_count, expires_at, revoked_at, created_at"
          )
          .in("workspace_id", workspaceIds)
          .order("created_at", { ascending: false }),
        supa
          .from("crm_activities")
          .select("id, workspace_id, activity_type, title, details, created_at")
          .in("workspace_id", workspaceIds)
          .order("created_at", { ascending: false }),
      ]);

    emptyBundle.preferences = (prefRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.enquiries = (enqRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.voiceCalls = (callRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.agentMessages = (msgRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.enquiryJobs = (jobRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.shareLinks = (shareRes.data ?? []) as Record<string, unknown>[];
    emptyBundle.activities = (actRes.data ?? []) as Record<string, unknown>[];
  }

  await appendAuditLog({
    actorType: "student",
    actorId: actor.userId ?? actor.workspaceId,
    action: "privacy.data_exported",
    entityType: "privacy_request",
    entityId: actor.userId ?? actor.workspaceId,
    metadata: {
      workspaceCount: workspaceIds.length,
      enquiryCount: emptyBundle.enquiries.length,
    },
  });

  return emptyBundle;
}

/**
 * APP 11 & 13 (Deletion / De-identification of Personal Information):
 * Permanently deletes all owned workspace leads, preferences, enquiries, voice call transcripts,
 * chat messages, jobs, activities, and revokes all share links.
 * Protects admin accounts from accidental self-lockout.
 */
export async function deleteStudentPrivacyData(
  actor: PrivacyActor
): Promise<PrivacyDeleteResult> {
  const supa = createSupabaseCrmClient(actor.workspaceId);
  evictWorkspaceFromLocalCache(actor.workspaceId);

  if (!supa) {
    return { ok: true, deletedWorkspaces: 1, revokedShareLinks: 0 };
  }

  let targetWorkspaceIds: string[] = [];

  if (actor.userId) {
    const profileRes = await supa
      .from("profiles")
      .select("role")
      .eq("id", actor.userId)
      .maybeSingle();
    const role = (profileRes.data as { role?: string } | null)?.role;
    if (role === "admin") {
      return {
        ok: false,
        deletedWorkspaces: 0,
        revokedShareLinks: 0,
        statusCode: 400,
        error:
          "Admin accounts cannot be self-deleted from the student privacy panel to prevent locking out your CRM.",
      };
    }

    const leadsRes = await supa
      .from("crm_leads")
      .select("workspace_id")
      .eq("user_id", actor.userId);
    targetWorkspaceIds = (
      (leadsRes.data ?? []) as { workspace_id: string }[]
    ).map((r) => r.workspace_id);
  } else {
    // Guest mode: strictly verify user_id IS NULL so guests can never wipe a signed-in user's data
    const leadRes = await supa
      .from("crm_leads")
      .select("workspace_id")
      .eq("workspace_id", actor.workspaceId)
      .is("user_id", null);
    targetWorkspaceIds = (
      (leadRes.data ?? []) as { workspace_id: string }[]
    ).map((r) => r.workspace_id);
  }

  let revokedShareLinks = 0;

  if (targetWorkspaceIds.length > 0) {
    for (const wid of targetWorkspaceIds) {
      evictWorkspaceFromLocalCache(wid);
    }

    const shareCountRes = await supa
      .from("share_links")
      .select("id")
      .in("workspace_id", targetWorkspaceIds);
    revokedShareLinks = (shareCountRes.data ?? []).length;

    // Belt-and-suspenders explicit deletion across child tables before deleting parent crm_leads
    await Promise.all([
      supa.from("share_links").delete().in("workspace_id", targetWorkspaceIds),
      supa.from("enquiry_jobs").delete().in("workspace_id", targetWorkspaceIds),
      supa.from("agent_messages").delete().in("workspace_id", targetWorkspaceIds),
      supa
        .from("student_preferences")
        .delete()
        .in("workspace_id", targetWorkspaceIds),
      supa.from("crm_voice_calls").delete().in("workspace_id", targetWorkspaceIds),
      supa.from("crm_activities").delete().in("workspace_id", targetWorkspaceIds),
      supa.from("crm_enquiries").delete().in("workspace_id", targetWorkspaceIds),
    ]);

    if (actor.userId) {
      await supa
        .from("crm_leads")
        .delete()
        .in("workspace_id", targetWorkspaceIds)
        .eq("user_id", actor.userId);
    } else {
      await supa
        .from("crm_leads")
        .delete()
        .in("workspace_id", targetWorkspaceIds)
        .is("user_id", null);
    }
  }

  if (actor.userId) {
    // De-identify profile PII while retaining minimal tombstone until auth user cleanup
    await supa
      .from("profiles")
      .update({
        display_name: "Deleted User",
        email: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", actor.userId);
  }

  await appendAuditLog({
    actorType: "student",
    actorId: actor.userId ?? "guest-erasure",
    action: "privacy.data_deleted",
    entityType: "privacy_request",
    entityId: actor.userId ?? actor.workspaceId,
    metadata: {
      deletedWorkspaces: targetWorkspaceIds.length,
      revokedShareLinks,
    },
  });

  return {
    ok: true,
    deletedWorkspaces: targetWorkspaceIds.length,
    revokedShareLinks,
  };
}
