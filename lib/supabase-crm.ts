import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  CrmAccessRole,
  CrmActivityRow,
  CrmAuditLogRow,
  CrmDashboardSnapshot,
  CrmEnquiryRow,
  CrmLeadRow,
  CrmLeadStage,
  CrmPartnerAttribution,
  CrmPartnerRow,
  CrmPartnerTier,
  CrmPipelineStage,
  CrmVoiceCallRow,
} from "./crm-types";
import { resolveSupabaseConfig } from "./env";
import { canTransitionPipelineStage } from "./enquiry-state-machine";
import { getJobQueueSummary } from "./job-queue";
import { getListingsPipelineStats } from "./listings-repo";
import { MELBOURNE_CATALOG } from "./melbourne-catalog";
import type { PortalSource, WorkspaceState } from "./types";
import {
  runSimulatedCancellationCall,
  runSimulatedEnquiryCall,
} from "./voice-simulator";

export const PORTAL_TO_PARTNER_ID: Record<PortalSource, string> = {
  "Stay with KA": "stay-with-ka",
  "Scape Living": "scape-living",
  "Iglu Melbourne": "iglu-melbourne",
  Amberstudent: "amberstudent",
  UniLodge: "unilodge",
  "realestate.com.au": "realestate-au",
  Domain: "domain-au",
  "Flatmates.com.au": "flatmates-au",
};

export const PORTAL_DEFAULT_CPA_AUD: Record<PortalSource, number> = {
  "Stay with KA": 240,
  "Scape Living": 200,
  "Iglu Melbourne": 190,
  Amberstudent: 150,
  UniLodge: 165,
  "realestate.com.au": 60,
  Domain: 60,
  "Flatmates.com.au": 45,
};

export function createSupabaseCrmClient(workspaceId?: string): SupabaseClient | null {
  const cfg = resolveSupabaseConfig();
  if (!cfg) return null;

  const headers: Record<string, string> = {};
  if (workspaceId) {
    headers["x-workspace-id"] = workspaceId;
  }
  if (cfg.serverToken) {
    headers["x-homivo-server-token"] = cfg.serverToken;
  }

  return createClient(cfg.url, cfg.apiKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers },
  });
}

function deriveLeadStage(
  state: WorkspaceState,
  existingStage?: CrmLeadStage
): CrmLeadStage {
  if (
    existingStage === "INSPECTION_BOOKED" ||
    existingStage === "LEASE_SIGNED" ||
    existingStage === "ARCHIVED"
  ) {
    return existingStage;
  }

  const runtimeStates = Object.values(state.propertyStates);
  const shortlisted = runtimeStates.filter((s) => s.stage === "SHORTLISTED").length;
  const activeEnquiries = runtimeStates.filter(
    (s) => s.stage !== "RECOMMENDED"
  ).length;

  if (shortlisted > 0) return "SHORTLIST_READY";
  if (activeEnquiries > 0) return "AI_ENQUIRING";
  if (state.profile.onboarded) return "ONBOARDED";
  return "BROWSING";
}

export function workspaceHasMeaningfulActivity(state: WorkspaceState): boolean {
  return (
    state.profile.onboarded ||
    Object.keys(state.propertyStates).length > 0 ||
    state.chatHistory.length > 0 ||
    state.customListings.length > 0 ||
    state.activityLog.length > 0
  );
}

export async function appendAuditLog(params: {
  actorType: "admin" | "student" | "system";
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supa = createSupabaseCrmClient();
    if (!supa) return;
    await supa.from("audit_log").insert({
      actor_type: params.actorType,
      actor_id: params.actorId.slice(0, 120),
      action: params.action.slice(0, 100),
      entity_type: params.entityType.slice(0, 60),
      entity_id: params.entityId.slice(0, 160),
      metadata: params.metadata ?? {},
    });
  } catch {
    // Non-blocking audit write
  }
}

export async function loadWorkspaceFromSupabase(
  workspaceId: string
): Promise<WorkspaceState | null> {
  const supa = createSupabaseCrmClient(workspaceId);
  if (!supa) return null;

  const [leadRes, prefsRes, messagesRes, enquiriesRes] = await Promise.all([
    supa
      .from("crm_leads")
      .select("workspace_state")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    supa
      .from("student_preferences")
      .select("*")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    supa
      .from("agent_messages")
      .select("id, role, content, executed_actions, referenced_property_ids, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true })
      .limit(100),
    supa
      .from("crm_enquiries")
      .select("property_id, pipeline_stage, verified_weekly_rent, verified_total_weekly_cost, bills_included, cancellation_note")
      .eq("workspace_id", workspaceId),
  ]);

  if (leadRes.error || !leadRes.data?.workspace_state) return null;
  const ws = leadRes.data.workspace_state as WorkspaceState;
  if (!ws || typeof ws !== "object" || !ws.workspaceId) return null;

  // Hydrate normalized student_preferences if present
  if (prefsRes.data) {
    const p = prefsRes.data as Record<string, unknown>;
    ws.preferences = {
      ...ws.preferences,
      searchMode: (p.search_mode as "solo" | "group") || ws.preferences.searchMode,
      groupSize: Number(p.group_size ?? ws.preferences.groupSize),
      searchScope:
        (p.search_scope as "selected-suburbs" | "all-melbourne") ||
        ws.preferences.searchScope,
      campus: (p.campus as WorkspaceState["preferences"]["campus"]) || ws.preferences.campus,
      preferredSuburbs: Array.isArray(p.preferred_suburbs)
        ? (p.preferred_suburbs as string[])
        : ws.preferences.preferredSuburbs,
      maxWeeklyBudget: Number(p.max_weekly_budget ?? ws.preferences.maxWeeklyBudget),
      preferredMoveIn: String(p.preferred_move_in ?? ws.preferences.preferredMoveIn),
      latestMoveIn: String(p.latest_move_in ?? ws.preferences.latestMoveIn),
      minLeaseWeeks: Number(p.min_lease_weeks ?? ws.preferences.minLeaseWeeks),
      maxLeaseWeeks: Number(p.max_lease_weeks ?? ws.preferences.maxLeaseWeeks),
      roomType: (p.room_type as WorkspaceState["preferences"]["roomType"]) || ws.preferences.roomType,
      privateBathroom:
        (p.private_bathroom as WorkspaceState["preferences"]["privateBathroom"]) ||
        ws.preferences.privateBathroom,
      furnished: Boolean(p.furnished ?? ws.preferences.furnished),
      billsIncluded:
        (p.bills_included as WorkspaceState["preferences"]["billsIncluded"]) ||
        ws.preferences.billsIncluded,
      weights: {
        budget: Number(p.weight_budget ?? ws.preferences.weights.budget),
        location: Number(p.weight_location ?? ws.preferences.weights.location),
        bills: Number(p.weight_bills ?? ws.preferences.weights.bills),
        roomAndBath: Number(
          p.weight_room_and_bath ?? ws.preferences.weights.roomAndBath
        ),
        lease: Number(p.weight_lease ?? ws.preferences.weights.lease),
      },
    };
  }

  // Hydrate normalized agent_messages if present
  if (Array.isArray(messagesRes.data) && messagesRes.data.length > 0) {
    ws.chatHistory = messagesRes.data.map((m) => ({
      id: String(m.id),
      role: m.role as "user" | "assistant",
      text: String(m.content),
      createdAt: String(m.created_at),
      executedActions: Array.isArray(m.executed_actions)
        ? (m.executed_actions as string[])
        : undefined,
      referencedPropertyIds: Array.isArray(m.referenced_property_ids)
        ? (m.referenced_property_ids as string[])
        : undefined,
    }));
  }

  // Merge concurrent row-level enquiry updates safely onto propertyStates
  if (Array.isArray(enquiriesRes.data)) {
    for (const row of enquiriesRes.data) {
      const propId = String(row.property_id);
      const existing = ws.propertyStates[propId];
      if (!existing) continue;
      if (row.verified_weekly_rent != null) {
        existing.verifiedWeeklyRent = Number(row.verified_weekly_rent);
      }
      if (row.verified_total_weekly_cost != null) {
        existing.verifiedTotalWeeklyCost = Number(row.verified_total_weekly_cost);
      }
      if (row.cancellation_note) {
        existing.cancellationNote = String(row.cancellation_note);
      }
    }
  }

  return ws;
}

export async function syncWorkspaceToSupabaseCrm(
  state: WorkspaceState,
  options?: {
    leadSource?: string;
    crmNotes?: string;
    forceStage?: CrmLeadStage;
    userId?: string;
  }
): Promise<boolean> {
  const supa = createSupabaseCrmClient(state.workspaceId);
  if (!supa) return false;

  if (!workspaceHasMeaningfulActivity(state) && !options?.leadSource) {
    return false;
  }

  const now = new Date().toISOString();
  const fullCatalog = [...state.customListings, ...MELBOURNE_CATALOG];
  const runtimeEntries = Object.values(state.propertyStates).filter(
    (entry) => entry.stage !== "RECOMMENDED"
  );

  // Preserve CRM-owned stage / notes / user_id if row already exists
  const { data: existingLead } = await supa
    .from("crm_leads")
    .select("lead_stage, crm_notes, lead_source, user_id")
    .eq("workspace_id", state.workspaceId)
    .maybeSingle();

  const resolvedUserId =
    options?.userId ?? (existingLead?.user_id as string | null) ?? null;

  const enquiriesCount = runtimeEntries.length;
  const shortlistedCount = runtimeEntries.filter(
    (e) => e.stage === "SHORTLISTED"
  ).length;
  const cancelledCount = runtimeEntries.filter(
    (e) => e.stage === "CANCELLED_BY_AI"
  ).length;

  const leadStage =
    options?.forceStage ??
    deriveLeadStage(
      state,
      existingLead?.lead_stage as CrmLeadStage | undefined
    );

  const { error: leadErr } = await supa.from("crm_leads").upsert(
    {
      workspace_id: state.workspaceId,
      user_id: resolvedUserId,
      student_name: state.profile.name.trim() || "Guest Student",
      email: state.profile.email.trim(),
      personal_phone: state.profile.personalPhone.trim(),
      ai_agent_phone: state.profile.aiAgentPhone,
      gender: state.profile.gender || "Prefer not to say",
      age: state.profile.age ?? null,
      campus: state.preferences.campus,
      search_mode: state.preferences.searchMode || "solo",
      group_size: state.preferences.groupSize || 1,
      max_weekly_budget: state.preferences.maxWeeklyBudget,
      preferred_suburbs: state.preferences.preferredSuburbs ?? [],
      preferred_move_in: state.preferences.preferredMoveIn || "",
      room_type: state.preferences.roomType || "Any",
      lead_stage: leadStage,
      lead_source:
        options?.leadSource ?? existingLead?.lead_source ?? "Live Web App",
      crm_notes: options?.crmNotes ?? existingLead?.crm_notes ?? "",
      onboarded: state.profile.onboarded,
      enquiries_count: enquiriesCount,
      shortlisted_count: shortlistedCount,
      cancelled_count: cancelledCount,
      workspace_state: state,
      last_active_at: now,
      updated_at: now,
    },
    { onConflict: "workspace_id" }
  );

  if (leadErr) {
    return false;
  }

  // Sync normalized student_preferences row
  await supa.from("student_preferences").upsert(
    {
      workspace_id: state.workspaceId,
      user_id: resolvedUserId,
      search_mode: state.preferences.searchMode || "solo",
      group_size: state.preferences.groupSize || 1,
      search_scope: state.preferences.searchScope || "all-melbourne",
      campus: state.preferences.campus,
      preferred_suburbs: state.preferences.preferredSuburbs ?? [],
      max_weekly_budget: state.preferences.maxWeeklyBudget,
      preferred_move_in: state.preferences.preferredMoveIn || "",
      latest_move_in: state.preferences.latestMoveIn || "",
      min_lease_weeks: state.preferences.minLeaseWeeks,
      max_lease_weeks: state.preferences.maxLeaseWeeks,
      room_type: state.preferences.roomType || "Any",
      private_bathroom: state.preferences.privateBathroom || "Preferred",
      furnished: Boolean(state.preferences.furnished),
      bills_included: state.preferences.billsIncluded || "Preferred",
      weight_budget: state.preferences.weights.budget,
      weight_location: state.preferences.weights.location,
      weight_bills: state.preferences.weights.bills,
      weight_room_and_bath: state.preferences.weights.roomAndBath,
      weight_lease: state.preferences.weights.lease,
      updated_at: now,
    },
    { onConflict: "workspace_id" }
  );

  // Sync normalized agent_messages rows (latest 60)
  if (state.chatHistory.length > 0) {
    const msgRows = state.chatHistory.slice(-60).map((m) => ({
      id: `${state.workspaceId}::${m.id}`,
      workspace_id: state.workspaceId,
      user_id: resolvedUserId,
      role: m.role,
      content: m.text.slice(0, 8000),
      executed_actions: m.executedActions ?? [],
      referenced_property_ids: m.referencedPropertyIds ?? [],
      created_at: m.createdAt || now,
    }));
    await supa.from("agent_messages").upsert(msgRows, { onConflict: "id" });
  }

  // Sync property enquiries & voice calls
  if (runtimeEntries.length > 0) {
    const { data: existingEnquiries } = await supa
      .from("crm_enquiries")
      .select("id, pipeline_stage, crm_deal_notes")
      .eq("workspace_id", state.workspaceId);

    const existingEnqMap = new Map(
      (existingEnquiries ?? []).map((row) => [
        row.id as string,
        row as { id: string; pipeline_stage: CrmPipelineStage; crm_deal_notes: string },
      ])
    );

    const enquiryRows: Record<string, unknown>[] = [];
    const callRows: Record<string, unknown>[] = [];

    for (const rt of runtimeEntries) {
      const listing = fullCatalog.find((item) => item.id === rt.propertyId);
      if (!listing) continue;

      const enquiryId = `${state.workspaceId}::${rt.propertyId}`;
      const prev = existingEnqMap.get(enquiryId);

      // Preserve CRM progression (INSPECTION_BOOKED / LEASE_SIGNED) unless cancelled
      let pipelineStage: CrmPipelineStage = rt.stage as CrmPipelineStage;
      if (
        rt.stage !== "CANCELLED_BY_AI" &&
        (prev?.pipeline_stage === "INSPECTION_BOOKED" ||
          prev?.pipeline_stage === "LEASE_SIGNED")
      ) {
        pipelineStage = prev.pipeline_stage;
      }

      const partnerId = PORTAL_TO_PARTNER_ID[listing.sourcePortal] ?? null;
      const cpaAud = PORTAL_DEFAULT_CPA_AUD[listing.sourcePortal] ?? 60;

      enquiryRows.push({
        id: enquiryId,
        workspace_id: state.workspaceId,
        user_id: resolvedUserId,
        partner_id: partnerId,
        property_id: listing.id,
        property_title: listing.title,
        suburb: listing.suburb,
        source_portal: listing.sourcePortal,
        agency_name: listing.agencyName,
        agency_phone: listing.agencyPhone,
        listing_url: listing.listingUrl,
        pipeline_stage: pipelineStage,
        quoted_weekly_rent: listing.weeklyRent,
        verified_weekly_rent: rt.verifiedWeeklyRent ?? null,
        verified_total_weekly_cost: rt.verifiedTotalWeeklyCost ?? null,
        bills_included: rt.verifiedBillsIncluded ?? listing.billsIncluded,
        recommendation: rt.report?.recommendation ?? null,
        executive_summary: rt.report?.executiveSummary ?? "",
        price_conflict_note: rt.priceConflictNote ?? null,
        scam_or_pressure_flag: Boolean(rt.scamOrPressureFlag),
        cancellation_note: rt.cancellationNote ?? null,
        estimated_partner_revenue_aud:
          pipelineStage === "CANCELLED_BY_AI" ? 0 : cpaAud,
        crm_deal_notes: prev?.crm_deal_notes ?? "",
        enquired_at: rt.enquiredAt ?? now,
        shortlisted_at: rt.shortlistedAt ?? null,
        cancelled_at: rt.cancelledAt ?? null,
        updated_at: now,
      });

      if (rt.report) {
        const callId = `${state.workspaceId}::${rt.propertyId}::${rt.report.callDirection}`;
        callRows.push({
          id: callId,
          workspace_id: state.workspaceId,
          user_id: resolvedUserId,
          enquiry_id: enquiryId,
          property_id: listing.id,
          property_title: listing.title,
          agency_name: listing.agencyName,
          agent_contact_name: listing.agentContactName,
          ai_phone: state.profile.aiAgentPhone,
          counterparty_phone: listing.agencyPhone,
          call_direction: rt.report.callDirection,
          call_status: "COMPLETED",
          duration_sec: rt.report.callDurationSec,
          headline: rt.report.headline,
          outcome_recommendation: rt.report.recommendation,
          scam_or_pressure_flag: Boolean(rt.scamOrPressureFlag),
          verified_facts: rt.report.verifiedFacts ?? [],
          transcript_turns: rt.report.transcriptTurns ?? [],
          completed_at: rt.report.completedAt || now,
        });
      }
    }

    if (enquiryRows.length > 0) {
      await supa
        .from("crm_enquiries")
        .upsert(enquiryRows, { onConflict: "id" });
    }
    if (callRows.length > 0) {
      await supa
        .from("crm_voice_calls")
        .upsert(callRows, { onConflict: "id" });
    }
  }

  // Sync latest 25 activity events
  const activities = state.activityLog.slice(0, 25).map((ev) => ({
    id: `${state.workspaceId}::${ev.id}`,
    workspace_id: state.workspaceId,
    user_id: resolvedUserId,
    event_type: ev.type,
    title: ev.title,
    details: ev.details,
    property_id: ev.propertyId ?? null,
    occurred_at: ev.timestamp || now,
  }));

  if (activities.length > 0) {
    await supa
      .from("crm_activities")
      .upsert(activities, { onConflict: "id" });
  }

  return true;
}

/**
 * Safely copies an unowned guest workspace onto a newly authenticated user's canonical workspace.
 * Never claims a workspace that already belongs to another auth.uid() (prevents IDOR takeover).
 */
export async function claimGuestWorkspaceForUser(params: {
  guestWorkspaceId: string;
  targetWorkspaceId: string;
  userId: string;
  userEmail?: string;
  userName?: string;
}): Promise<boolean> {
  const supa = createSupabaseCrmClient();
  if (!supa) return false;

  const [{ data: existingTarget }, { data: guestRow }] = await Promise.all([
    supa
      .from("crm_leads")
      .select("workspace_id, onboarded")
      .eq("workspace_id", params.targetWorkspaceId)
      .maybeSingle(),
    supa
      .from("crm_leads")
      .select("workspace_id, user_id, workspace_state")
      .eq("workspace_id", params.guestWorkspaceId)
      .maybeSingle(),
  ]);

  // If user already has an onboarded canonical workspace, keep it intact
  if (existingTarget?.onboarded) {
    return false;
  }

  // Only allow claiming unowned guest workspaces (user_id must be null)
  if (!guestRow || guestRow.user_id !== null || !guestRow.workspace_state) {
    return false;
  }

  const copied = {
    ...(guestRow.workspace_state as WorkspaceState),
    workspaceId: params.targetWorkspaceId,
    updatedAt: new Date().toISOString(),
  };

  if (params.userEmail && !copied.profile.email) {
    copied.profile.email = params.userEmail;
  }
  if (params.userName && !copied.profile.name) {
    copied.profile.name = params.userName;
  }

  return syncWorkspaceToSupabaseCrm(copied, {
    userId: params.userId,
    leadSource: "Signed-In Student",
  });
}

export async function seedShowcaseCrmDataIfEmpty(): Promise<void> {
  const supa = createSupabaseCrmClient();
  if (!supa) return;

  const { count } = await supa
    .from("crm_leads")
    .select("workspace_id", { count: "exact", head: true });

  if ((count ?? 0) > 0) return;

  await seedShowcaseCrmLeads();
}

export async function seedShowcaseCrmLeads(): Promise<void> {
  const kaYarra = MELBOURNE_CATALOG.find((c) => c.id === "KA-SB-YARRA") ?? MELBOURNE_CATALOG[0];
  const ka1Bed = MELBOURNE_CATALOG.find((c) => c.id === "KA-SB-1BED") ?? MELBOURNE_CATALOG[1];
  const scape = MELBOURNE_CATALOG.find((c) => c.sourcePortal === "Scape Living") ?? MELBOURNE_CATALOG[2];
  const iglu = MELBOURNE_CATALOG.find((c) => c.sourcePortal === "Iglu Melbourne") ?? MELBOURNE_CATALOG[3];
  const groupApt =
    MELBOURNE_CATALOG.find((c) => (c.bedrooms ?? 1) >= 3) ?? MELBOURNE_CATALOG[5];

  // Showcase Lead 1: Riya Sharma (RMIT City, Solo, Lease Signed with Stay with KA Southbank!)
  const riyaState: WorkspaceState = {
    workspaceId: "ws-showcase-riya-rmit",
    updatedAt: new Date().toISOString(),
    totalCatalogSize: MELBOURNE_CATALOG.length,
    profile: {
      name: "Riya Sharma",
      gender: "Female",
      age: 22,
      email: "riya.sharma@student.rmit.edu.au",
      personalPhone: "+61 412 884 319",
      aiAgentPhone: "+61 3 9042 7184",
      onboarded: true,
      locationGuideSeen: true,
    },
    preferences: {
      searchMode: "solo",
      groupSize: 1,
      searchScope: "selected-suburbs",
      campus: "rmit-city",
      preferredSuburbs: ["Southbank", "Melbourne CBD"],
      maxWeeklyBudget: 440,
      preferredMoveIn: "2027-02-08",
      latestMoveIn: "2027-02-20",
      minLeaseWeeks: 16,
      maxLeaseWeeks: 52,
      roomType: "Studio",
      privateBathroom: "Required",
      furnished: true,
      billsIncluded: "Required",
      weights: { budget: 35, location: 30, bills: 20, roomAndBath: 10, lease: 5 },
    },
    propertyStates: {},
    customListings: [],
    chatHistory: [],
    activityLog: [
      {
        id: "riya-act-1",
        timestamp: new Date().toISOString(),
        type: "SHORTLISTED",
        title: "Shortlisted Stay with KA Southbank Suite & Cancelled 1 Backup",
        details: "Homivo Voice AI verified $395/wk all-inclusive Yarra Promenade Suite and politely cancelled backup PBSA call.",
        propertyId: kaYarra.id,
      },
    ],
  };

  const riyaKaCall = runSimulatedEnquiryCall(
    kaYarra,
    riyaState.profile,
    riyaState.preferences
  );
  riyaState.propertyStates[kaYarra.id] = {
    ...riyaKaCall,
    stage: "SHORTLISTED",
    shortlistedAt: new Date().toISOString(),
  };
  const riyaScapeCall = runSimulatedEnquiryCall(
    scape,
    riyaState.profile,
    riyaState.preferences
  );
  riyaState.propertyStates[scape.id] = runSimulatedCancellationCall(
    scape,
    riyaState.profile,
    riyaScapeCall
  );

  await syncWorkspaceToSupabaseCrm(riyaState, {
    leadSource: "Organic Student Signup",
    crmNotes: "Confirmed Feb Semester 1 arrival. Direct Stay with KA Southbank booking ($240 AUD partner CPA).",
    forceStage: "LEASE_SIGNED",
  });

  // Showcase Lead 2: Arjun, Liam & 2 Mates (4-Person Group Rent-Split near UniMelb / RMIT)
  const arjunState: WorkspaceState = {
    workspaceId: "ws-showcase-arjun-group4",
    updatedAt: new Date().toISOString(),
    totalCatalogSize: MELBOURNE_CATALOG.length,
    profile: {
      name: "Arjun Mehta (Group of 4)",
      gender: "Male",
      age: 21,
      email: "arjun.mehta@student.unimelb.edu.au",
      personalPhone: "+61 431 552 904",
      aiAgentPhone: "+61 3 9061 3390",
      onboarded: true,
      locationGuideSeen: true,
    },
    preferences: {
      searchMode: "group",
      groupSize: 4,
      searchScope: "all-melbourne",
      campus: "unimelb-parkville",
      preferredSuburbs: ["Carlton", "Southbank", "North Melbourne"],
      maxWeeklyBudget: 340,
      preferredMoveIn: "2027-02-01",
      latestMoveIn: "2027-02-15",
      minLeaseWeeks: 26,
      maxLeaseWeeks: 52,
      roomType: "Entire apartment / flat",
      privateBathroom: "Any",
      furnished: false,
      billsIncluded: "Preferred",
      weights: { budget: 40, location: 25, bills: 10, roomAndBath: 15, lease: 10 },
    },
    propertyStates: {},
    customListings: [],
    chatHistory: [],
    activityLog: [
      {
        id: "arjun-act-1",
        timestamp: new Date().toISOString(),
        type: "VOICE_CALL_COMPLETED",
        title: "AI Verified 4-Share Split Rent & Inspection Availability",
        details: "Confirmed co-tenancy lease acceptance for 4 UniMelb students (~$300/person/wk).",
        propertyId: groupApt.id,
      },
    ],
  };

  const arjunAptCall = runSimulatedEnquiryCall(
    groupApt,
    arjunState.profile,
    arjunState.preferences
  );
  arjunState.propertyStates[groupApt.id] = {
    ...arjunAptCall,
    stage: "SHORTLISTED",
    shortlistedAt: new Date().toISOString(),
  };

  await syncWorkspaceToSupabaseCrm(arjunState, {
    leadSource: "UniMelb WhatsApp Referral",
    crmNotes: "4 engineering mates sharing rent. Parents viewing /share/ws-showcase-arjun-group4 PDF report.",
    forceStage: "INSPECTION_BOOKED",
  });

  // Showcase Lead 3: Chloe Tan (Monash Caulfield, Comparing Stay with KA 1-Bed & Iglu)
  const chloeState: WorkspaceState = {
    workspaceId: "ws-showcase-chloe-monash",
    updatedAt: new Date().toISOString(),
    totalCatalogSize: MELBOURNE_CATALOG.length,
    profile: {
      name: "Chloe Tan",
      gender: "Female",
      age: 20,
      email: "chloe.tan@student.monash.edu",
      personalPhone: "+61 408 712 440",
      aiAgentPhone: "+61 3 9084 5512",
      onboarded: true,
      locationGuideSeen: true,
    },
    preferences: {
      searchMode: "solo",
      groupSize: 1,
      searchScope: "selected-suburbs",
      campus: "monash-caulfield",
      preferredSuburbs: ["Southbank", "Melbourne CBD", "Caulfield"],
      maxWeeklyBudget: 460,
      preferredMoveIn: "2027-02-10",
      latestMoveIn: "2027-02-24",
      minLeaseWeeks: 24,
      maxLeaseWeeks: 52,
      roomType: "Any",
      privateBathroom: "Required",
      furnished: true,
      billsIncluded: "Preferred",
      weights: { budget: 30, location: 25, bills: 20, roomAndBath: 15, lease: 10 },
    },
    propertyStates: {},
    customListings: [],
    chatHistory: [],
    activityLog: [
      {
        id: "chloe-act-1",
        timestamp: new Date().toISOString(),
        type: "AUTO_ENQUIRY",
        title: "Batch Voice Enquiry Completed Across 2 Featured Partners",
        details: "Verified bills & bond on Stay with KA 1-Bed Apartment and Iglu Flagstaff.",
        propertyId: ka1Bed.id,
      },
    ],
  };

  chloeState.propertyStates[ka1Bed.id] = {
    ...runSimulatedEnquiryCall(ka1Bed, chloeState.profile, chloeState.preferences),
    stage: "SHORTLISTED",
    shortlistedAt: new Date().toISOString(),
  };
  chloeState.propertyStates[iglu.id] = runSimulatedEnquiryCall(
    iglu,
    chloeState.profile,
    chloeState.preferences
  );

  await syncWorkspaceToSupabaseCrm(chloeState, {
    leadSource: "Melbourne Housing Guide",
    crmNotes: "High-intent international arrival comparing Southbank 1-Bed vs Iglu ensuite.",
    forceStage: "SHORTLIST_READY",
  });

  // Upgrade Riya's Stay with KA deal to LEASE_SIGNED and Arjun's deal to INSPECTION_BOOKED
  const supa = createSupabaseCrmClient();
  if (supa) {
    await supa
      .from("crm_enquiries")
      .update({
        pipeline_stage: "LEASE_SIGNED",
        crm_deal_notes: "24-week Southbank mid-term agreement signed. $240 AUD partner invoice ready.",
      })
      .eq("id", `ws-showcase-riya-rmit::${kaYarra.id}`);

    await supa
      .from("crm_enquiries")
      .update({
        pipeline_stage: "INSPECTION_BOOKED",
        crm_deal_notes: "Group Saturday 11:30 AM video + in-person inspection confirmed by AI.",
      })
      .eq("id", `ws-showcase-arjun-group4::${groupApt.id}`);
  }
}

export async function getCrmDashboardSnapshot(access?: {
  role: CrmAccessRole;
  partnerIds: string[] | null;
  actorLabel?: string;
}): Promise<CrmDashboardSnapshot> {
  const cfg = resolveSupabaseConfig();
  const supa = createSupabaseCrmClient();
  const role: CrmAccessRole = access?.role ?? "admin";
  const scopedPartnerIds =
    role === "partner" ? access?.partnerIds ?? [] : null;
  const actorLabel = access?.actorLabel ?? "Admin";

  if (!supa || !cfg) {
    return {
      connected: false,
      projectRef: "unconfigured",
      region: "ap-southeast-2",
      syncedAt: new Date().toISOString(),
      accessRole: role,
      actorLabel,
      scopedPartnerIds,
      metrics: {
        totalLeads: 0,
        onboardedLeads: 0,
        groupLeads: 0,
        totalEnquiries: 0,
        activePipelineDeals: 0,
        shortlistedDeals: 0,
        inspectionsBooked: 0,
        leasesSigned: 0,
        cancelledByAi: 0,
        totalVoiceCalls: 0,
        totalCallMinutes: 0,
        redFlagsCaught: 0,
        pipelineRevenueAud: 0,
        confirmedRevenueAud: 0,
      },
      partners: [],
      leads: [],
      enquiries: [],
      voiceCalls: [],
      activities: [],
      auditLogs: [],
    };
  }

  await seedShowcaseCrmDataIfEmpty();

  const [
    partnersRes,
    leadsRes,
    enquiriesRes,
    callsRes,
    activitiesRes,
    auditRes,
    listingsPipeline,
    jobQueue,
  ] = await Promise.all([
    supa
      .from("crm_partners")
      .select("*")
      .order("estimated_cpa_aud", { ascending: false }),
    supa
      .from("crm_leads")
      .select(
        "workspace_id, student_name, email, personal_phone, ai_agent_phone, gender, age, campus, search_mode, group_size, max_weekly_budget, preferred_suburbs, preferred_move_in, room_type, lead_stage, lead_source, assigned_advisor, crm_notes, onboarded, enquiries_count, shortlisted_count, cancelled_count, last_active_at, created_at, updated_at"
      )
      .order("updated_at", { ascending: false })
      .limit(100),
    supa
      .from("crm_enquiries")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(200),
    supa
      .from("crm_voice_calls")
      .select("*")
      .order("completed_at", { ascending: false })
      .limit(150),
    supa
      .from("crm_activities")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(80),
    role === "admin"
      ? supa
          .from("audit_log")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(80)
      : Promise.resolve({ data: [] as CrmAuditLogRow[] }),
    getListingsPipelineStats(),
    role === "admin" ? getJobQueueSummary() : Promise.resolve(undefined),
  ]);

  let partnersRaw = (partnersRes.data ?? []) as CrmPartnerRow[];
  let leads = (leadsRes.data ?? []) as CrmLeadRow[];
  const leadMap = new Map(leads.map((l) => [l.workspace_id, l]));

  let enquiries = ((enquiriesRes.data ?? []) as CrmEnquiryRow[]).map((enq) => {
    const lead = leadMap.get(enq.workspace_id);
    return {
      ...enq,
      student_name: lead?.student_name ?? "Guest Student",
      student_campus: lead?.campus ?? "rmit-city",
      ai_agent_phone: lead?.ai_agent_phone ?? "",
    };
  });

  let voiceCalls = ((callsRes.data ?? []) as CrmVoiceCallRow[]).map((call) => {
    const lead = leadMap.get(call.workspace_id);
    return {
      ...call,
      student_name: lead?.student_name ?? "Guest Student",
    };
  });

  let activities = (activitiesRes.data ?? []) as CrmActivityRow[];
  const auditLogs = (auditRes.data ?? []) as CrmAuditLogRow[];

  // Strictly scope data and minimize student PII for B2B partner logins
  if (role === "partner" && scopedPartnerIds) {
    const allowedPartners = new Set(scopedPartnerIds);
    partnersRaw = partnersRaw.filter((p) => allowedPartners.has(p.id));
    enquiries = enquiries.filter(
      (e) => e.partner_id !== null && allowedPartners.has(e.partner_id)
    );
    const allowedEnqIds = new Set(enquiries.map((e) => e.id));
    const allowedWorkspaces = new Set(enquiries.map((e) => e.workspace_id));
    voiceCalls = voiceCalls.filter(
      (c) => c.enquiry_id !== null && allowedEnqIds.has(c.enquiry_id)
    );
    activities = activities.filter((a) =>
      allowedWorkspaces.has(a.workspace_id)
    );
    leads = leads
      .filter((l) => allowedWorkspaces.has(l.workspace_id))
      .map((l) => ({
        ...l,
        email: "",
        personal_phone: "",
        crm_notes: "",
      }));
  }

  const partners: CrmPartnerAttribution[] = partnersRaw.map((p) => {
    const partnerEnqs = enquiries.filter((e) => e.partner_id === p.id);
    const activeDeals = partnerEnqs.filter(
      (e) => e.pipeline_stage !== "CANCELLED_BY_AI"
    );
    const shortlistedDeals = partnerEnqs.filter(
      (e) =>
        e.pipeline_stage === "SHORTLISTED" ||
        e.pipeline_stage === "INSPECTION_BOOKED" ||
        e.pipeline_stage === "LEASE_SIGNED"
    ).length;
    const inspectionsBooked = partnerEnqs.filter(
      (e) => e.pipeline_stage === "INSPECTION_BOOKED"
    ).length;
    const leasesSigned = partnerEnqs.filter(
      (e) => e.pipeline_stage === "LEASE_SIGNED"
    ).length;

    return {
      ...p,
      enquiriesSent: partnerEnqs.length,
      shortlistedDeals,
      inspectionsBooked,
      leasesSigned,
      pipelineRevenueAud: activeDeals.length * p.estimated_cpa_aud,
      confirmedRevenueAud: leasesSigned * p.estimated_cpa_aud,
    };
  });

  const activePipelineDeals = enquiries.filter(
    (e) => e.pipeline_stage !== "CANCELLED_BY_AI"
  );
  const shortlistedDeals = enquiries.filter(
    (e) => e.pipeline_stage === "SHORTLISTED"
  ).length;
  const inspectionsBooked = enquiries.filter(
    (e) => e.pipeline_stage === "INSPECTION_BOOKED"
  ).length;
  const leasesSigned = enquiries.filter(
    (e) => e.pipeline_stage === "LEASE_SIGNED"
  ).length;
  const cancelledByAi = enquiries.filter(
    (e) => e.pipeline_stage === "CANCELLED_BY_AI"
  ).length;

  const totalCallSec = voiceCalls.reduce(
    (acc, c) => acc + (c.duration_sec || 0),
    0
  );

  const pipelineRevenueAud = activePipelineDeals.reduce(
    (acc, e) => acc + (e.estimated_partner_revenue_aud || 0),
    0
  );
  const confirmedRevenueAud = enquiries
    .filter((e) => e.pipeline_stage === "LEASE_SIGNED")
    .reduce((acc, e) => acc + (e.estimated_partner_revenue_aud || 0), 0);

  const projectRef =
    cfg.url.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] ?? "homivo-ai";

  return {
    connected: true,
    projectRef,
    region: "Sydney (ap-southeast-2)",
    syncedAt: new Date().toISOString(),
    accessRole: role,
    actorLabel,
    scopedPartnerIds,
    metrics: {
      totalLeads: leads.length,
      onboardedLeads: leads.filter((l) => l.onboarded).length,
      groupLeads: leads.filter((l) => l.search_mode === "group").length,
      totalEnquiries: enquiries.length,
      activePipelineDeals: activePipelineDeals.length,
      shortlistedDeals,
      inspectionsBooked,
      leasesSigned,
      cancelledByAi,
      totalVoiceCalls: voiceCalls.length,
      totalCallMinutes: Math.max(1, Math.round(totalCallSec / 60)),
      redFlagsCaught: enquiries.filter(
        (e) => e.scam_or_pressure_flag || Boolean(e.price_conflict_note)
      ).length,
      pipelineRevenueAud,
      confirmedRevenueAud,
    },
    partners,
    leads,
    enquiries,
    voiceCalls,
    activities,
    auditLogs,
    listingsPipeline,
    jobQueue,
  };
}

export async function updateCrmEnquiryDeal(params: {
  enquiryId: string;
  pipelineStage?: CrmPipelineStage;
  crmDealNotes?: string;
  actorId?: string;
  allowedPartnerIds?: string[] | null;
}): Promise<boolean> {
  const supa = createSupabaseCrmClient();
  if (!supa) return false;

  const { data: existing } = await supa
    .from("crm_enquiries")
    .select("partner_id, pipeline_stage")
    .eq("id", params.enquiryId)
    .maybeSingle();

  if (params.allowedPartnerIds) {
    if (
      !existing?.partner_id ||
      !params.allowedPartnerIds.includes(String(existing.partner_id))
    ) {
      return false;
    }
  }

  if (
    params.pipelineStage &&
    existing?.pipeline_stage &&
    !canTransitionPipelineStage(
      existing.pipeline_stage as CrmPipelineStage,
      params.pipelineStage
    )
  ) {
    return false;
  }

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (params.pipelineStage) {
    patch.pipeline_stage = params.pipelineStage;
  }
  if (params.crmDealNotes !== undefined) {
    patch.crm_deal_notes = params.crmDealNotes;
  }

  const { data: updated } = await supa
    .from("crm_enquiries")
    .update(patch)
    .eq("id", params.enquiryId)
    .select("workspace_id, pipeline_stage")
    .maybeSingle();

  if (
    updated?.workspace_id &&
    (params.pipelineStage === "LEASE_SIGNED" ||
      params.pipelineStage === "INSPECTION_BOOKED")
  ) {
    await supa
      .from("crm_leads")
      .update({
        lead_stage: params.pipelineStage,
        updated_at: new Date().toISOString(),
      })
      .eq("workspace_id", updated.workspace_id);
  }

  await appendAuditLog({
    actorType: "admin",
    actorId: params.actorId ?? "crm-admin",
    action: "crm_enquiry.updated",
    entityType: "crm_enquiry",
    entityId: params.enquiryId,
    metadata: {
      pipelineStage: params.pipelineStage ?? null,
      notesUpdated: params.crmDealNotes !== undefined,
    },
  });
  return true;
}

export async function updateCrmLeadRecord(params: {
  workspaceId: string;
  leadStage?: CrmLeadStage;
  assignedAdvisor?: string;
  crmNotes?: string;
  actorId?: string;
}): Promise<void> {
  const supa = createSupabaseCrmClient();
  if (!supa) return;

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (params.leadStage) patch.lead_stage = params.leadStage;
  if (params.assignedAdvisor !== undefined) {
    patch.assigned_advisor = params.assignedAdvisor;
  }
  if (params.crmNotes !== undefined) patch.crm_notes = params.crmNotes;

  await supa
    .from("crm_leads")
    .update(patch)
    .eq("workspace_id", params.workspaceId);

  await appendAuditLog({
    actorType: "admin",
    actorId: params.actorId ?? "crm-admin",
    action: "crm_lead.updated",
    entityType: "crm_lead",
    entityId: params.workspaceId,
    metadata: {
      leadStage: params.leadStage ?? null,
      notesUpdated: params.crmNotes !== undefined,
    },
  });
}

export async function upsertCrmPartnerRecord(params: {
  id: string;
  name: string;
  portalSource: string;
  partnerTier: CrmPartnerTier;
  commissionModel: string;
  estimatedCpaAud: number;
  integrationMode: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  websiteUrl?: string;
  notes?: string;
  active?: boolean;
  actorId?: string;
}): Promise<void> {
  const supa = createSupabaseCrmClient();
  if (!supa) return;

  const cleanId =
    params.id
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || `partner-${Date.now()}`;

  await supa.from("crm_partners").upsert(
    {
      id: cleanId,
      name: params.name.trim(),
      portal_source: params.portalSource.trim() || params.name.trim(),
      partner_tier: params.partnerTier,
      commission_model: params.commissionModel.trim(),
      estimated_cpa_aud: Math.max(0, Number(params.estimatedCpaAud) || 0),
      integration_mode:
        params.integrationMode.trim() || "Direct Webhook + Homivo Voice Line",
      contact_name: params.contactName?.trim() ?? "",
      contact_email: params.contactEmail?.trim() ?? "",
      contact_phone: params.contactPhone?.trim() ?? "",
      website_url: params.websiteUrl?.trim() ?? "",
      notes: params.notes?.trim() ?? "",
      active: params.active ?? true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  await appendAuditLog({
    actorType: "admin",
    actorId: params.actorId ?? "crm-admin",
    action: "crm_partner.upserted",
    entityType: "crm_partner",
    entityId: cleanId,
    metadata: {
      name: params.name.trim(),
      estimatedCpaAud: Math.max(0, Number(params.estimatedCpaAud) || 0),
    },
  });
}

export async function assignPartnerMemberByEmail(params: {
  email: string;
  partnerId: string;
  memberRole: "owner" | "manager" | "viewer";
  actorId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const supa = createSupabaseCrmClient();
  if (!supa) return { ok: false, error: "Database not configured." };

  const cleanedEmail = params.email.trim().toLowerCase();
  const { data: profile } = await supa
    .from("profiles")
    .select("id, role, email")
    .ilike("email", cleanedEmail)
    .maybeSingle();

  if (!profile?.id) {
    return {
      ok: false,
      error:
        "No signed-in Homivo user found with that email yet. Ask the partner to sign in once via Google or Magic Link first.",
    };
  }

  const { error: memberErr } = await supa.from("partner_members").upsert(
    {
      user_id: profile.id,
      partner_id: params.partnerId,
      member_role: params.memberRole,
    },
    { onConflict: "user_id,partner_id" }
  );

  if (memberErr) {
    return { ok: false, error: memberErr.message };
  }

  if (profile.role !== "admin") {
    await supa
      .from("profiles")
      .update({ role: "partner", updated_at: new Date().toISOString() })
      .eq("id", profile.id);
  }

  await appendAuditLog({
    actorType: "admin",
    actorId: params.actorId,
    action: "partner_member.assigned",
    entityType: "partner_member",
    entityId: `${params.partnerId}::${profile.id}`,
    metadata: {
      email: cleanedEmail,
      partnerId: params.partnerId,
      memberRole: params.memberRole,
    },
  });

  return { ok: true };
}
