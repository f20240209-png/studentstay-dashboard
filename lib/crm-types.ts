import type { TranscriptTurn } from "./types";

export type CrmPartnerTier =
  | "FEATURED_DIRECT"
  | "PBSA_OPERATOR"
  | "AGGREGATOR_AFFILIATE"
  | "MARKETPLACE_PORTAL";

export type CrmLeadStage =
  | "BROWSING"
  | "ONBOARDED"
  | "AI_ENQUIRING"
  | "SHORTLIST_READY"
  | "INSPECTION_BOOKED"
  | "LEASE_SIGNED"
  | "ARCHIVED";

export type CrmPipelineStage =
  | "ENQUIRED"
  | "CALL_IN_PROGRESS"
  | "REPORT_READY"
  | "SHORTLISTED"
  | "INSPECTION_BOOKED"
  | "LEASE_SIGNED"
  | "CANCELLED_BY_AI";

export type CrmPartnerRow = {
  id: string;
  name: string;
  portal_source: string;
  partner_tier: CrmPartnerTier;
  commission_model: string;
  estimated_cpa_aud: number;
  integration_mode: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  website_url: string;
  notes: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type CrmLeadRow = {
  workspace_id: string;
  student_name: string;
  email: string;
  personal_phone: string;
  ai_agent_phone: string;
  gender: string;
  age: number | null;
  campus: string;
  search_mode: "solo" | "group";
  group_size: number;
  max_weekly_budget: number;
  preferred_suburbs: string[];
  preferred_move_in: string;
  room_type: string;
  lead_stage: CrmLeadStage;
  lead_source: string;
  assigned_advisor: string;
  crm_notes: string;
  onboarded: boolean;
  enquiries_count: number;
  shortlisted_count: number;
  cancelled_count: number;
  last_active_at: string;
  created_at: string;
  updated_at: string;
};

export type CrmEnquiryRow = {
  id: string;
  workspace_id: string;
  partner_id: string | null;
  property_id: string;
  property_title: string;
  suburb: string;
  source_portal: string;
  agency_name: string;
  agency_phone: string;
  listing_url: string;
  pipeline_stage: CrmPipelineStage;
  quoted_weekly_rent: number;
  verified_weekly_rent: number | null;
  verified_total_weekly_cost: number | null;
  bills_included: string;
  recommendation: string | null;
  executive_summary: string;
  price_conflict_note: string | null;
  scam_or_pressure_flag: boolean;
  cancellation_note: string | null;
  estimated_partner_revenue_aud: number;
  crm_deal_notes: string;
  enquired_at: string | null;
  shortlisted_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  student_name?: string;
  student_campus?: string;
  ai_agent_phone?: string;
};

export type CrmVoiceCallRow = {
  id: string;
  workspace_id: string;
  enquiry_id: string | null;
  property_id: string;
  property_title: string;
  agency_name: string;
  agent_contact_name: string;
  ai_phone: string;
  counterparty_phone: string;
  call_direction:
    | "INBOUND_CALLBACK"
    | "OUTBOUND_ENQUIRY"
    | "OUTBOUND_CANCELLATION";
  call_status: "QUEUED" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  duration_sec: number;
  headline: string;
  outcome_recommendation: string | null;
  scam_or_pressure_flag: boolean;
  verified_facts: { label: string; value: string; verifiedByCall: boolean }[];
  transcript_turns: TranscriptTurn[];
  recording_url: string | null;
  completed_at: string;
  created_at: string;
  student_name?: string;
};

export type CrmActivityRow = {
  id: string;
  workspace_id: string;
  event_type: string;
  title: string;
  details: string;
  property_id: string | null;
  occurred_at: string;
};

export type CrmPartnerAttribution = CrmPartnerRow & {
  enquiriesSent: number;
  shortlistedDeals: number;
  inspectionsBooked: number;
  leasesSigned: number;
  pipelineRevenueAud: number;
  confirmedRevenueAud: number;
};

export type CrmAuditLogRow = {
  id: number;
  actor_type: "admin" | "student" | "system";
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type CrmAccessRole = "admin" | "partner";

export type CrmDashboardSnapshot = {
  connected: boolean;
  projectRef: string;
  region: string;
  syncedAt: string;
  accessRole: CrmAccessRole;
  actorLabel: string;
  scopedPartnerIds: string[] | null;
  metrics: {
    totalLeads: number;
    onboardedLeads: number;
    groupLeads: number;
    totalEnquiries: number;
    activePipelineDeals: number;
    shortlistedDeals: number;
    inspectionsBooked: number;
    leasesSigned: number;
    cancelledByAi: number;
    totalVoiceCalls: number;
    totalCallMinutes: number;
    redFlagsCaught: number;
    pipelineRevenueAud: number;
    confirmedRevenueAud: number;
  };
  partners: CrmPartnerAttribution[];
  leads: CrmLeadRow[];
  enquiries: CrmEnquiryRow[];
  voiceCalls: CrmVoiceCallRow[];
  activities: CrmActivityRow[];
  auditLogs: CrmAuditLogRow[];
  listingsPipeline?: {
    activeListingsCount: number;
    staleListingsCount: number;
    lastSyncedAt: string | null;
    lastSyncSource: string | null;
    recentPriceChanges: number;
  };
  jobQueue?: {
    queued: number;
    running: number;
    retryScheduled: number;
    completed: number;
    failed: number;
    melbourneBusinessHoursNow: boolean;
    activeProvider: "simulated" | "vapi";
    controls: {
      key: "ai_agent_enabled" | "voice_calls_enabled" | "live_vapi_enabled";
      enabled: boolean;
      description: string;
      updated_by: string;
      updated_at: string;
    }[];
  };
};
