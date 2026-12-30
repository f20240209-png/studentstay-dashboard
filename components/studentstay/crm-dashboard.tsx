"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Database,
  DollarSign,
  ExternalLink,
  FileText,
  Kanban,
  Loader2,
  MessageSquare,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type {
  CrmDashboardSnapshot,
  CrmEnquiryRow,
  CrmLeadStage,
  CrmPartnerTier,
  CrmPipelineStage,
  CrmVoiceCallRow,
} from "@/lib/crm-types";
import { MELBOURNE_CAMPUSES } from "@/lib/types";
import HomeyLogo from "./homey-logo";

type CrmTab = "pipeline" | "leads" | "calls" | "partners" | "audit";

const PIPELINE_COLUMNS: {
  stage: CrmPipelineStage;
  label: string;
  badgeBg: string;
  badgeText: string;
}[] = [
  {
    stage: "REPORT_READY",
    label: "AI Verified Report",
    badgeBg: "bg-[#EAF4F0] border-[#C3DFD5]",
    badgeText: "text-[#2A6856]",
  },
  {
    stage: "SHORTLISTED",
    label: "Student Shortlisted",
    badgeBg: "bg-[#FCF3E6] border-[#ECD3B0]",
    badgeText: "text-[#8D5218]",
  },
  {
    stage: "INSPECTION_BOOKED",
    label: "Inspection Booked",
    badgeBg: "bg-[#EEF4FC] border-[#C7DBF5]",
    badgeText: "text-[#28558A]",
  },
  {
    stage: "LEASE_SIGNED",
    label: "Lease Signed (Won)",
    badgeBg: "bg-[#E5F5EC] border-[#A7DEC0]",
    badgeText: "text-[#1E6B47]",
  },
  {
    stage: "CANCELLED_BY_AI",
    label: "Cancelled by Voice AI",
    badgeBg: "bg-[#F3F2EC] border-[#DCDCD0]",
    badgeText: "text-[#65736D]",
  },
];

const LEAD_STAGE_OPTIONS: { value: CrmLeadStage; label: string }[] = [
  { value: "ONBOARDED", label: "Onboarded" },
  { value: "AI_ENQUIRING", label: "AI Enquiring" },
  { value: "SHORTLIST_READY", label: "Shortlist Ready" },
  { value: "INSPECTION_BOOKED", label: "Inspection Booked" },
  { value: "LEASE_SIGNED", label: "Lease Signed" },
  { value: "BROWSING", label: "Browsing" },
  { value: "ARCHIVED", label: "Archived" },
];

const PARTNER_TIER_LABELS: Record<CrmPartnerTier, string> = {
  FEATURED_DIRECT: "Featured Direct Suite",
  PBSA_OPERATOR: "PBSA Operator",
  AGGREGATOR_AFFILIATE: "Aggregator Affiliate",
  MARKETPLACE_PORTAL: "Marketplace Portal",
};

function campusLabel(campusId: string): string {
  return (
    MELBOURNE_CAMPUSES.find((c) => c.id === campusId)?.shortName ?? campusId
  );
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-AU", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CrmDashboard({
  initialSnapshot,
}: {
  initialSnapshot: CrmDashboardSnapshot;
}) {
  const [snapshot, setSnapshot] =
    useState<CrmDashboardSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<CrmTab>("pipeline");
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingListings, setSyncingListings] = useState(false);
  const [hideDemoLeads, setHideDemoLeads] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  // Selected call transcript drawer
  const [activeCall, setActiveCall] = useState<CrmVoiceCallRow | null>(null);

  // Editable notes buffer
  const [dealNotesDraft, setDealNotesDraft] = useState<Record<string, string>>(
    {}
  );
  const [leadNotesDraft, setLeadNotesDraft] = useState<Record<string, string>>(
    {}
  );

  // Add B2B Partner modal
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [partnerAssignEmail, setPartnerAssignEmail] = useState("");
  const [partnerAssignId, setPartnerAssignId] = useState(
    initialSnapshot.partners[0]?.id ?? "stay-with-ka"
  );
  const [partnerAssignStatus, setPartnerAssignStatus] = useState<string | null>(
    null
  );
  const [crmError, setCrmError] = useState<string | null>(null);
  const isAdmin = snapshot.accessRole === "admin";
  const [newPartner, setNewPartner] = useState({
    name: "",
    portalSource: "",
    partnerTier: "PBSA_OPERATOR" as CrmPartnerTier,
    commissionModel: "$200 AUD CPA per confirmed lease",
    estimatedCpaAud: 200,
    integrationMode: "Direct Webhook + Homivo Voice Line",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    websiteUrl: "",
    notes: "",
  });

  async function refreshCrm() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/crm", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as CrmDashboardSnapshot;
        setSnapshot(next);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function mutateCrm(payload: Record<string, unknown>, lockKey: string) {
    setBusyId(lockKey);
    setCrmError(null);
    try {
      const res = await fetch("/api/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const next = (await res.json()) as CrmDashboardSnapshot;
        setSnapshot(next);
        return true;
      }
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      setCrmError(errData.error ?? "CRM action failed.");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function handleAssignPartnerMember(e: React.FormEvent) {
    e.preventDefault();
    if (!partnerAssignEmail.trim()) return;
    setPartnerAssignStatus(null);
    const ok = await mutateCrm(
      {
        action: "assign_partner_member",
        email: partnerAssignEmail.trim(),
        partnerId: partnerAssignId,
        memberRole: "manager",
      },
      "assign-partner"
    );
    if (ok) {
      setPartnerAssignStatus(
        `Granted scoped Partner Portal access to ${partnerAssignEmail.trim()} for ${partnerAssignId}.`
      );
      setPartnerAssignEmail("");
    }
  }

  async function handleSyncListingsDb() {
    setSyncingListings(true);
    setCrmError(null);
    setSyncBanner(null);
    try {
      const res = await fetch("/api/sync/rentals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "seed_catalog" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        upsertedCount?: number;
        priceChangesCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setCrmError(data.error ?? "Listings sync failed.");
        return;
      }
      setSyncBanner(
        `Synced ${data.upsertedCount ?? 0} Melbourne listings into Sydney Postgres (${data.priceChangesCount ?? 0} price changes tracked).`
      );
      await refreshCrm();
    } finally {
      setSyncingListings(false);
    }
  }

  const filteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.enquiries.filter((enq) => {
      if (hideDemoLeads && enq.workspace_id.startsWith("ws-showcase-")) {
        return false;
      }
      if (
        selectedPartnerId !== "all" &&
        enq.partner_id !== selectedPartnerId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        enq.property_title.toLowerCase().includes(q) ||
        enq.suburb.toLowerCase().includes(q) ||
        (enq.student_name ?? "").toLowerCase().includes(q) ||
        enq.source_portal.toLowerCase().includes(q)
      );
    });
  }, [snapshot.enquiries, selectedPartnerId, searchQuery, hideDemoLeads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.leads.filter((lead) => {
      if (hideDemoLeads && lead.workspace_id.startsWith("ws-showcase-")) {
        return false;
      }
      if (!q) return true;
      return (
        lead.student_name.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.campus.toLowerCase().includes(q) ||
        lead.ai_agent_phone.toLowerCase().includes(q)
      );
    });
  }, [snapshot.leads, searchQuery, hideDemoLeads]);

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.voiceCalls.filter((call) => {
      if (hideDemoLeads && call.workspace_id.startsWith("ws-showcase-")) {
        return false;
      }
      if (selectedPartnerId !== "all") {
        const matchingEnq = snapshot.enquiries.find(
          (e) => e.id === call.enquiry_id
        );
        if (matchingEnq && matchingEnq.partner_id !== selectedPartnerId) {
          return false;
        }
      }
      if (!q) return true;
      return (
        call.property_title.toLowerCase().includes(q) ||
        call.agency_name.toLowerCase().includes(q) ||
        (call.student_name ?? "").toLowerCase().includes(q) ||
        call.headline.toLowerCase().includes(q)
      );
    });
  }, [
    snapshot.voiceCalls,
    snapshot.enquiries,
    selectedPartnerId,
    searchQuery,
    hideDemoLeads,
  ]);

  function openCallForEnquiry(enq: CrmEnquiryRow) {
    const found = snapshot.voiceCalls.find(
      (c) =>
        c.enquiry_id === enq.id ||
        (c.workspace_id === enq.workspace_id &&
          c.property_id === enq.property_id)
    );
    if (found) setActiveCall(found);
  }

  async function handleSaveNewPartner(e: React.FormEvent) {
    e.preventDefault();
    if (!newPartner.name.trim()) return;
    await mutateCrm(
      {
        action: "upsert_partner",
        partner: {
          id: newPartner.name,
          ...newPartner,
        },
      },
      "new-partner"
    );
    setShowPartnerModal(false);
    setNewPartner({
      name: "",
      portalSource: "",
      partnerTier: "PBSA_OPERATOR",
      commissionModel: "$200 AUD CPA per confirmed lease",
      estimatedCpaAud: 200,
      integrationMode: "Direct Webhook + Homivo Voice Line",
      contactName: "",
      contactEmail: "",
      contactPhone: "",
      websiteUrl: "",
      notes: "",
    });
  }

  return (
    <div className="min-h-screen bg-[#F7F6F0] text-[#26322E]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#FCFBF8]/95 backdrop-blur-md border-b border-[#E3E5DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center">
              <HomeyLogo />
            </Link>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
                isAdmin
                  ? "bg-[#EAF4F0] border-[#C3DFD5] text-[#2A6856]"
                  : "bg-[#FCF3E6] border-[#ECD3B0] text-[#8D5218]"
              }`}
            >
              {isAdmin
                ? `Admin CRM · ${snapshot.actorLabel}`
                : `Partner Portal · ${snapshot.actorLabel}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCFBF8] border border-[#DCDCD0] px-3 py-1.5 text-xs font-semibold text-[#576660]">
              <Database className="h-3.5 w-3.5 text-[#3D8B74]" />
              <span
                className={`h-2 w-2 rounded-full ${
                  snapshot.connected
                    ? "bg-[#3D8B74] animate-pulse"
                    : "bg-amber-500"
                }`}
              />
              <span>
                {snapshot.connected
                  ? `Supabase Postgres · ${snapshot.region}`
                  : "Local Fallback Mode"}
              </span>
            </div>

            <button
              type="button"
              onClick={refreshCrm}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEFE7] hover:bg-[#E4E5DC] px-3.5 py-1.5 text-xs font-bold text-[#26322E] transition"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => void handleSyncListingsDb()}
                  disabled={syncingListings}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] hover:bg-[#DCEEE7] border border-[#C3DFD5] px-3.5 py-1.5 text-xs font-bold text-[#2A6856] transition"
                >
                  <Database
                    className={`h-3.5 w-3.5 ${syncingListings ? "animate-pulse" : ""}`}
                  />
                  <span>
                    {syncingListings
                      ? "Syncing..."
                      : `Sync Listings (${snapshot.listingsPipeline?.activeListingsCount ?? 0})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPartnerModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-4 py-1.5 text-xs font-extrabold text-white shadow-2xs transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add B2B Partner</span>
                </button>
              </>
            )}

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCDCD0] bg-white hover:bg-[#F2F1EA] px-3.5 py-1.5 text-xs font-bold text-[#26322E] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Student App</span>
            </Link>

            <button
              type="button"
              onClick={async () => {
                await fetch("/api/admin/login", { method: "DELETE" });
                window.location.href = "/admin/login";
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCDCD0] bg-white hover:bg-[#F2F1EA] px-3.5 py-1.5 text-xs font-bold text-[#26322E] transition"
            >
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-8 py-7 space-y-6">
        {/* Hero Banner + Executive KPI Strip */}
        <section className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 shadow-2xs space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#3D8B74]">
                Live Relational CRM · B2B Accommodation Attribution
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#26322E] mt-1">
                Melbourne Student Leads, Voice Enquiries & Partner Revenue
              </h1>
              <p className="text-sm text-[#576660] mt-1 max-w-3xl">
                Every student onboarding, AI phone call, verified property
                report, shortlist, and polite cancellation syncs automatically
                into Supabase PostgreSQL (`{snapshot.projectRef}`).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setHideDemoLeads((v) => !v)}
                className={`rounded-full px-3.5 py-2 text-xs font-bold border transition ${
                  hideDemoLeads
                    ? "bg-[#3D8B74] border-[#3D8B74] text-white"
                    : "bg-white border-[#DCDCD0] text-[#4C5B55] hover:bg-[#EFEFE7]"
                }`}
              >
                {hideDemoLeads ? "Showing Real Users Only" : "Hide Demo Leads"}
              </button>
              <div className="relative">
                <Search className="h-4 w-4 text-[#73827C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, suburb, partner..."
                  className="w-64 rounded-full border border-[#DCDCD0] bg-white pl-9 pr-4 py-2 text-xs font-medium text-[#26322E] placeholder:text-[#8A9791] focus:outline-none focus:border-[#3D8B74]"
                />
              </div>
            </div>
          </div>

          {/* 5 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="rounded-2xl bg-[#F7F6F0] border border-[#E3E5DC] p-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#576660]">
                <span>Student Leads</span>
                <Users className="h-4 w-4 text-[#3D8B74]" />
              </div>
              <p className="text-2xl font-extrabold text-[#26322E] mt-2">
                {snapshot.metrics.onboardedLeads}
              </p>
              <p className="text-[11px] text-[#66756F] mt-1">
                {snapshot.metrics.groupLeads} group rent-split teams ·{" "}
                {snapshot.metrics.totalLeads} total workspaces
              </p>
            </div>

            <div className="rounded-2xl bg-[#F7F6F0] border border-[#E3E5DC] p-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#576660]">
                <span>Active AI Deals</span>
                <Kanban className="h-4 w-4 text-[#3D8B74]" />
              </div>
              <p className="text-2xl font-extrabold text-[#26322E] mt-2">
                {snapshot.metrics.activePipelineDeals}
              </p>
              <p className="text-[11px] text-[#66756F] mt-1">
                {snapshot.metrics.shortlistedDeals} shortlisted ·{" "}
                {snapshot.metrics.inspectionsBooked} inspections booked
              </p>
            </div>

            <div className="rounded-2xl bg-[#EAF4F0] border border-[#C3DFD5] p-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#2A6856]">
                <span>Leases Signed</span>
                <CheckCircle2 className="h-4 w-4 text-[#3D8B74]" />
              </div>
              <p className="text-2xl font-extrabold text-[#1E5242] mt-2">
                {snapshot.metrics.leasesSigned}
              </p>
              <p className="text-[11px] text-[#2A6856] mt-1">
                {snapshot.metrics.cancelledByAi} backups politely cancelled by AI
              </p>
            </div>

            <div className="rounded-2xl bg-[#F7F6F0] border border-[#E3E5DC] p-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#576660]">
                <span>AI Voice Calls</span>
                <PhoneCall className="h-4 w-4 text-[#3D8B74]" />
              </div>
              <p className="text-2xl font-extrabold text-[#26322E] mt-2">
                {snapshot.metrics.totalVoiceCalls}
              </p>
              <p className="text-[11px] text-[#66756F] mt-1">
                ~{snapshot.metrics.totalCallMinutes} mins phone time ·{" "}
                {snapshot.metrics.redFlagsCaught} fee warnings caught
              </p>
            </div>

            <div className="rounded-2xl bg-[#FCF3E6] border border-[#ECD3B0] p-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#8D5218]">
                <span>B2B Partner CPA</span>
                <DollarSign className="h-4 w-4 text-[#B86E24]" />
              </div>
              <p className="text-2xl font-extrabold text-[#734110] mt-2">
                ${snapshot.metrics.pipelineRevenueAud.toLocaleString()} AUD
              </p>
              <p className="text-[11px] text-[#8D5218] mt-1">
                ${snapshot.metrics.confirmedRevenueAud.toLocaleString()} AUD
                confirmed signed commission
              </p>
            </div>
          </div>

          {/* Admin Runtime Kill Switches & Job Queue Strip */}
          {isAdmin && snapshot.jobQueue && (
            <div className="rounded-2xl bg-[#F7F6F0] border border-[#E3E5DC] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-extrabold text-[#26322E]">
                  Voice Queue &amp; Circuit Breakers:
                </span>
                <span className="rounded-full bg-white border border-[#DCDCD0] px-2.5 py-0.5 text-[11px] font-bold text-[#4C5B55]">
                  Provider:{" "}
                  <strong className="text-[#2A6856]">
                    {snapshot.jobQueue.activeProvider === "vapi"
                      ? "Live Vapi PSTN"
                      : "Simulated (Credits Preserved)"}
                  </strong>
                </span>
                <span className="rounded-full bg-white border border-[#DCDCD0] px-2.5 py-0.5 text-[11px] font-semibold text-[#576660]">
                  Jobs: {snapshot.jobQueue.completed} done ·{" "}
                  {snapshot.jobQueue.queued + snapshot.jobQueue.retryScheduled}{" "}
                  queued · {snapshot.jobQueue.failed} failed
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {snapshot.jobQueue.controls.map((ctrl) => (
                  <button
                    key={ctrl.key}
                    type="button"
                    disabled={busyId === `ctrl:${ctrl.key}`}
                    onClick={() =>
                      void mutateCrm(
                        {
                          action: "toggle_runtime_control",
                          key: ctrl.key,
                          enabled: !ctrl.enabled,
                        },
                        `ctrl:${ctrl.key}`
                      )
                    }
                    title={ctrl.description}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
                      ctrl.enabled
                        ? "bg-[#EAF4F0] border-[#A7DEC0] text-[#1E5242]"
                        : "bg-[#FFF6ED] border-[#F2D3B3] text-[#9A4E12]"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        ctrl.enabled ? "bg-[#3D8B74]" : "bg-[#C87D32]"
                      }`}
                    />
                    <span>
                      {ctrl.key === "ai_agent_enabled"
                        ? "AI Chat"
                        : ctrl.key === "voice_calls_enabled"
                        ? "Voice Jobs"
                        : "Live Vapi"}
                      : {ctrl.enabled ? "ON" : "OFF"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Partner Attribution Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#66756F] shrink-0">
              Filter by B2B Partner:
            </span>
            <button
              type="button"
              onClick={() => setSelectedPartnerId("all")}
              className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap transition ${
                selectedPartnerId === "all"
                  ? "bg-[#3D8B74] text-white"
                  : "bg-[#EFEFE7] text-[#4C5B55] hover:bg-[#E4E5DC]"
              }`}
            >
              All Partners ({snapshot.enquiries.length})
            </button>
            {snapshot.partners.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPartnerId(p.id)}
                className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap transition ${
                  selectedPartnerId === p.id
                    ? "bg-[#3D8B74] text-white"
                    : "bg-[#EFEFE7] text-[#4C5B55] hover:bg-[#E4E5DC]"
                }`}
              >
                {p.portal_source} · ${p.estimated_cpa_aud} CPA (
                {p.enquiriesSent})
              </button>
            ))}
          </div>
        </section>

        {/* Primary CRM View Tabs */}
        {syncBanner && (
          <div className="rounded-2xl bg-[#EAF4F0] border border-[#C3DFD5] px-4 py-3 text-xs font-bold text-[#1E5242] flex items-center justify-between">
            <span>{syncBanner}</span>
            <button
              type="button"
              onClick={() => setSyncBanner(null)}
              className="underline"
            >
              Dismiss
            </button>
          </div>
        )}
        {crmError && (
          <div className="rounded-2xl bg-[#FFF6ED] border border-[#F2D3B3] px-4 py-3 text-xs font-bold text-[#9A4E12] flex items-center justify-between">
            <span>{crmError}</span>
            <button
              type="button"
              onClick={() => setCrmError(null)}
              className="underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "pipeline",
                label: "Deal Pipeline (Kanban)",
                count: filteredEnquiries.length,
                icon: Kanban,
              },
              {
                id: "leads",
                label: "Student & Group Leads",
                count: filteredLeads.length,
                icon: Users,
              },
              {
                id: "calls",
                label: "AI Voice Call Ledger",
                count: filteredCalls.length,
                icon: PhoneCall,
              },
              {
                id: "partners",
                label: "B2B Partners & CPA Revenue",
                count: snapshot.partners.length,
                icon: Building2,
              },
              ...(isAdmin
                ? [
                    {
                      id: "audit" as const,
                      label: "Audit Log",
                      count: snapshot.auditLogs?.length ?? 0,
                      icon: ShieldCheck,
                    },
                  ]
                : []),
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-extrabold transition ${
                  active
                    ? "bg-[#3D8B74] text-white shadow-2xs"
                    : "bg-[#FCFBF8] border border-[#E3E5DC] text-[#4C5B55] hover:bg-[#EFEFE7]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#EFEFE7] text-[#3B4A44]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: DEAL PIPELINE KANBAN */}
        {activeTab === "pipeline" && (
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
            {PIPELINE_COLUMNS.map((col) => {
              const items = filteredEnquiries.filter((e) =>
                col.stage === "REPORT_READY"
                  ? e.pipeline_stage === "REPORT_READY" ||
                    e.pipeline_stage === "ENQUIRED" ||
                    e.pipeline_stage === "CALL_IN_PROGRESS"
                  : e.pipeline_stage === col.stage
              );
              const colValue = items.reduce(
                (sum, item) => sum + (item.estimated_partner_revenue_aud || 0),
                0
              );

              return (
                <div
                  key={col.stage}
                  className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${col.badgeBg} ${col.badgeText}`}
                    >
                      {col.label} ({items.length})
                    </span>
                    {col.stage !== "CANCELLED_BY_AI" && (
                      <span className="text-[11px] font-bold text-[#66756F]">
                        ${colValue} AUD
                      </span>
                    )}
                  </div>

                  {items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#DCDCD0] p-5 text-center text-xs text-[#808F89]">
                      No deals in this stage
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {items.map((enq) => {
                        const draftNote =
                          dealNotesDraft[enq.id] ?? enq.crm_deal_notes ?? "";
                        const isBusy = busyId === enq.id;
                        return (
                          <div
                            key={enq.id}
                            className="rounded-2xl bg-white border border-[#E3E5DC] p-3.5 shadow-2xs space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="rounded-full bg-[#EAF4F0] px-2.5 py-0.5 text-[11px] font-bold text-[#2A6856]">
                                {enq.source_portal}
                              </span>
                              {enq.estimated_partner_revenue_aud > 0 && (
                                <span className="rounded-full bg-[#FCF3E6] px-2 py-0.5 text-[11px] font-extrabold text-[#8D5218]">
                                  +${enq.estimated_partner_revenue_aud} CPA
                                </span>
                              )}
                            </div>

                            <div>
                              <h3 className="text-xs font-extrabold text-[#26322E] leading-snug">
                                {enq.property_title}
                              </h3>
                              <p className="text-[11px] text-[#66756F] mt-0.5">
                                {enq.suburb} · Verified $
                                {enq.verified_weekly_rent ??
                                  enq.quoted_weekly_rent}
                                /wk (
                                {enq.bills_included === "TRUE"
                                  ? "bills incl."
                                  : "plus bills"}
                                )
                              </p>
                            </div>

                            <div className="rounded-xl bg-[#F7F6F0] px-2.5 py-2 text-[11px] space-y-0.5">
                              <p className="font-bold text-[#26322E]">
                                {enq.student_name} ·{" "}
                                {campusLabel(enq.student_campus ?? "rmit-city")}
                              </p>
                              <p className="text-[#66756F]">
                                AI Line: {enq.ai_agent_phone || "Assigned"}
                              </p>
                            </div>

                            {(enq.scam_or_pressure_flag ||
                              enq.price_conflict_note) && (
                              <div className="rounded-xl bg-[#FFF6ED] border border-[#F2D3B3] px-2.5 py-1.5 text-[11px] text-[#9A4E12] flex items-start gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>
                                  {enq.price_conflict_note ||
                                    "AI flagged upfront deposit pressure during call"}
                                </span>
                              </div>
                            )}

                            {enq.executive_summary && (
                              <p className="text-[11px] text-[#576660] line-clamp-2">
                                {enq.executive_summary}
                              </p>
                            )}

                            {/* Stage Mover */}
                            <div className="space-y-1.5 pt-1 border-t border-[#EFEFE7]">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#73827C]">
                                Move Pipeline Stage
                              </label>
                              <select
                                value={enq.pipeline_stage}
                                disabled={isBusy}
                                onChange={(e) =>
                                  mutateCrm(
                                    {
                                      action: "update_enquiry",
                                      enquiryId: enq.id,
                                      pipelineStage: e.target
                                        .value as CrmPipelineStage,
                                    },
                                    enq.id
                                  )
                                }
                                className="w-full rounded-xl border border-[#DCDCD0] bg-[#FCFBF8] px-2.5 py-1.5 text-xs font-bold text-[#26322E] focus:outline-none focus:border-[#3D8B74]"
                              >
                                <option value="REPORT_READY">
                                  AI Verified Report
                                </option>
                                <option value="SHORTLISTED">
                                  Student Shortlisted
                                </option>
                                <option value="INSPECTION_BOOKED">
                                  Inspection Booked
                                </option>
                                <option value="LEASE_SIGNED">
                                  Lease Signed (Won)
                                </option>
                                <option value="CANCELLED_BY_AI">
                                  Cancelled by Voice AI
                                </option>
                              </select>
                            </div>

                            {/* Deal Note Input */}
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={draftNote}
                                onChange={(e) =>
                                  setDealNotesDraft((prev) => ({
                                    ...prev,
                                    [enq.id]: e.target.value,
                                  }))
                                }
                                placeholder="Add B2B deal note..."
                                className="flex-1 rounded-xl border border-[#E3E5DC] bg-[#FCFBF8] px-2.5 py-1 text-[11px] text-[#26322E] placeholder:text-[#8A9791]"
                              />
                              {dealNotesDraft[enq.id] !== undefined &&
                                dealNotesDraft[enq.id] !==
                                  enq.crm_deal_notes && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      mutateCrm(
                                        {
                                          action: "update_enquiry",
                                          enquiryId: enq.id,
                                          crmDealNotes: draftNote,
                                        },
                                        enq.id
                                      )
                                    }
                                    className="rounded-xl bg-[#3D8B74] px-2.5 py-1 text-[11px] font-bold text-white"
                                  >
                                    Save
                                  </button>
                                )}
                            </div>

                            <div className="flex items-center justify-between pt-1">
                              <button
                                type="button"
                                onClick={() => openCallForEnquiry(enq)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3D8B74] hover:underline"
                              >
                                <MessageSquare className="h-3 w-3" />
                                <span>Call Transcript</span>
                              </button>
                              <Link
                                href={`/share/${enq.workspace_id}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#66756F] hover:text-[#26322E]"
                              >
                                <FileText className="h-3 w-3" />
                                <span>Parent PDF</span>
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* TAB 2: STUDENT & GROUP LEADS */}
        {activeTab === "leads" && (
          <section className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F2F1EA] border-b border-[#E3E5DC] text-[11px] font-extrabold uppercase tracking-wider text-[#576660]">
                  <tr>
                    <th className="px-4 py-3.5">Student / Group Lead</th>
                    <th className="px-4 py-3.5">Dedicated AI Voice Line</th>
                    <th className="px-4 py-3.5">Campus & Suburbs</th>
                    <th className="px-4 py-3.5">Budget & Mode</th>
                    <th className="px-4 py-3.5">AI Funnel</th>
                    <th className="px-4 py-3.5">CRM Stage</th>
                    <th className="px-4 py-3.5">Notes & Share PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFE7] text-xs">
                  {filteredLeads.map((lead) => {
                    const noteVal =
                      leadNotesDraft[lead.workspace_id] ?? lead.crm_notes ?? "";
                    const isBusy = busyId === lead.workspace_id;
                    return (
                      <tr
                        key={lead.workspace_id}
                        className="bg-white hover:bg-[#FAF9F5] transition"
                      >
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-extrabold text-[#26322E]">
                            {lead.student_name}
                          </p>
                          <p className="text-[11px] text-[#66756F]">
                            {lead.email || "No email yet"}
                          </p>
                          {lead.personal_phone && (
                            <p className="text-[11px] text-[#66756F]">
                              Personal: {lead.personal_phone}
                            </p>
                          )}
                          <span className="inline-block mt-1 rounded-full bg-[#F2F1EA] px-2 py-0.5 text-[10px] font-bold text-[#576660]">
                            {lead.lead_source}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-2.5 py-1 text-xs font-bold text-[#2A6856]">
                            <PhoneCall className="h-3 w-3" />
                            {lead.ai_agent_phone}
                          </span>
                          <p className="text-[11px] text-[#73827C] mt-1">
                            Active {formatDateTime(lead.last_active_at)}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="font-bold text-[#26322E]">
                            {campusLabel(lead.campus)}
                          </p>
                          <p className="text-[11px] text-[#66756F] mt-0.5 max-w-[200px]">
                            {lead.preferred_suburbs?.length
                              ? lead.preferred_suburbs.join(", ")
                              : "All Melbourne"}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="font-extrabold text-[#26322E]">
                            Up to ${lead.max_weekly_budget}/wk
                          </p>
                          <p className="text-[11px] text-[#576660] mt-0.5">
                            {lead.search_mode === "group"
                              ? `Group of ${lead.group_size} (Rent Split)`
                              : "Solo Student"}{" "}
                            · {lead.room_type}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="space-y-0.5 text-[11px]">
                            <p className="font-bold text-[#26322E]">
                              {lead.enquiries_count} AI Enquiries
                            </p>
                            <p className="text-[#2A6856] font-semibold">
                              {lead.shortlisted_count} Shortlisted
                            </p>
                            <p className="text-[#73827C]">
                              {lead.cancelled_count} Cancelled by AI
                            </p>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <select
                            value={lead.lead_stage}
                            disabled={isBusy}
                            onChange={(e) =>
                              mutateCrm(
                                {
                                  action: "update_lead",
                                  workspaceId: lead.workspace_id,
                                  leadStage: e.target.value as CrmLeadStage,
                                },
                                lead.workspace_id
                              )
                            }
                            className="rounded-xl border border-[#DCDCD0] bg-[#FCFBF8] px-2.5 py-1.5 text-xs font-bold text-[#26322E]"
                          >
                            {LEAD_STAGE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-4 py-3.5 align-top space-y-2 min-w-[220px]">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={noteVal}
                              onChange={(e) =>
                                setLeadNotesDraft((prev) => ({
                                  ...prev,
                                  [lead.workspace_id]: e.target.value,
                                }))
                              }
                              placeholder="Add advisor note..."
                              className="flex-1 rounded-xl border border-[#E3E5DC] bg-[#FCFBF8] px-2.5 py-1 text-[11px]"
                            />
                            {leadNotesDraft[lead.workspace_id] !== undefined &&
                              leadNotesDraft[lead.workspace_id] !==
                                lead.crm_notes && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    mutateCrm(
                                      {
                                        action: "update_lead",
                                        workspaceId: lead.workspace_id,
                                        crmNotes: noteVal,
                                      },
                                      lead.workspace_id
                                    )
                                  }
                                  className="rounded-xl bg-[#3D8B74] px-2.5 py-1 text-[11px] font-bold text-white"
                                >
                                  Save
                                </button>
                              )}
                          </div>
                          <Link
                            href={`/share/${lead.workspace_id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3D8B74] hover:underline"
                          >
                            <span>Open Shared Shortlist / PDF</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: AI VOICE CALL LEDGER */}
        {activeTab === "calls" && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCalls.map((call) => {
              const isCancel = call.call_direction === "OUTBOUND_CANCELLATION";
              const isInbound = call.call_direction === "INBOUND_CALLBACK";
              return (
                <div
                  key={call.id}
                  className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-5 shadow-2xs flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                          isCancel
                            ? "bg-[#F3F2EC] text-[#576660]"
                            : isInbound
                            ? "bg-[#FCF3E6] text-[#8D5218]"
                            : "bg-[#EAF4F0] text-[#2A6856]"
                        }`}
                      >
                        {isCancel ? (
                          <PhoneOff className="h-3.5 w-3.5" />
                        ) : isInbound ? (
                          <PhoneIncoming className="h-3.5 w-3.5" />
                        ) : (
                          <PhoneCall className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isCancel
                            ? "Polite AI Cancellation Call"
                            : isInbound
                            ? "Inbound Agency Callback Answered"
                            : "Outbound AI Verification Call"}
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-[#66756F]">
                        {call.duration_sec}s ·{" "}
                        {formatDateTime(call.completed_at)}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-extrabold text-[#26322E]">
                        {call.property_title}
                      </h3>
                      <p className="text-xs text-[#576660] mt-0.5">
                        Student: <strong>{call.student_name}</strong> (
                        {call.ai_phone}) ↔ {call.agency_name} (
                        {call.counterparty_phone})
                      </p>
                    </div>

                    <p className="text-xs font-semibold text-[#3B4A44] bg-[#F2F1EA] rounded-2xl px-3.5 py-2.5">
                      {call.headline}
                    </p>

                    {call.verified_facts?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {call.verified_facts.slice(0, 4).map((fact, idx) => (
                          <span
                            key={idx}
                            className="rounded-full bg-white border border-[#E3E5DC] px-2.5 py-1 text-[11px] font-semibold text-[#4C5B55]"
                          >
                            {fact.label}: <strong>{fact.value}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#EFEFE7]">
                    <span className="text-[11px] font-bold text-[#66756F]">
                      {call.transcript_turns?.length ?? 0} dialogue turns
                      recorded
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveCall(call)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-3.5 py-1.5 text-xs font-extrabold text-white transition"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Read Full Transcript</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* TAB 4: B2B PARTNERS & CPA REVENUE */}
        {activeTab === "partners" && (
          <section className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] overflow-hidden shadow-2xs">
            <div className="p-5 border-b border-[#E3E5DC] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#26322E]">
                  B2B Accommodation Partner Directory & Attribution
                </h2>
                <p className="text-xs text-[#576660]">
                  Homivo is 100% free for students. Revenue comes from CPA
                  referral commissions and featured placement with accommodation
                  operators.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowPartnerModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Partner</span>
                </button>
              )}
            </div>

            {isAdmin && (
              <form
                onSubmit={handleAssignPartnerMember}
                className="px-5 py-4 bg-[#F7F6F0] border-b border-[#E3E5DC] flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[210px]">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#576660] mb-1">
                    Grant Scoped Partner Portal Access (By Email)
                  </label>
                  <input
                    type="email"
                    required
                    value={partnerAssignEmail}
                    onChange={(e) => setPartnerAssignEmail(e.target.value)}
                    placeholder="partner.manager@staywithka.com"
                    className="w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#576660] mb-1">
                    B2B Partner Scope
                  </label>
                  <select
                    value={partnerAssignId}
                    onChange={(e) => setPartnerAssignId(e.target.value)}
                    className="rounded-xl border border-[#DCDCD0] bg-white px-3 py-2 text-xs font-bold"
                  >
                    {snapshot.partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyId === "assign-partner"}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Grant Partner Access</span>
                </button>
                {partnerAssignStatus && (
                  <p className="w-full text-xs font-bold text-[#1E5242]">
                    {partnerAssignStatus}
                  </p>
                )}
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F2F1EA] border-b border-[#E3E5DC] text-[11px] font-extrabold uppercase tracking-wider text-[#576660]">
                  <tr>
                    <th className="px-4 py-3.5">Partner / Operator</th>
                    <th className="px-4 py-3.5">Tier & Integration</th>
                    <th className="px-4 py-3.5">Commission Model</th>
                    <th className="px-4 py-3.5">AI Leads Sent</th>
                    <th className="px-4 py-3.5">Shortlisted</th>
                    <th className="px-4 py-3.5">Leases Signed</th>
                    <th className="px-4 py-3.5">Pipeline / Confirmed AUD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFE7] text-xs">
                  {snapshot.partners.map((partner) => (
                    <tr
                      key={partner.id}
                      className="bg-white hover:bg-[#FAF9F5] transition"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-2">
                          <p className="font-extrabold text-[#26322E]">
                            {partner.name}
                          </p>
                          {partner.website_url && (
                            <a
                              href={partner.website_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#3D8B74] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <p className="text-[11px] text-[#66756F] mt-0.5">
                          {partner.contact_email || partner.contact_phone}
                        </p>
                        {partner.notes && (
                          <p className="text-[11px] text-[#73827C] mt-1 max-w-xs">
                            {partner.notes}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <span className="inline-block rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-2.5 py-0.5 text-[11px] font-bold text-[#2A6856]">
                          {PARTNER_TIER_LABELS[partner.partner_tier]}
                        </span>
                        <p className="text-[11px] text-[#576660] mt-1">
                          {partner.integration_mode}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <p className="font-extrabold text-[#26322E]">
                          ${partner.estimated_cpa_aud} AUD / booking
                        </p>
                        <p className="text-[11px] text-[#66756F] mt-0.5 max-w-[200px]">
                          {partner.commission_model}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 align-top font-extrabold text-[#26322E]">
                        {partner.enquiriesSent}
                      </td>

                      <td className="px-4 py-3.5 align-top font-bold text-[#2A6856]">
                        {partner.shortlistedDeals}
                      </td>

                      <td className="px-4 py-3.5 align-top font-extrabold text-[#1E6B47]">
                        {partner.leasesSigned}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <p className="font-extrabold text-[#8D5218]">
                          ${partner.pipelineRevenueAud.toLocaleString()} AUD
                          pipeline
                        </p>
                        <p className="text-[11px] font-bold text-[#1E6B47] mt-0.5">
                          ${partner.confirmedRevenueAud.toLocaleString()} AUD
                          confirmed
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 5: IMMUTABLE AUDIT LOG (ADMIN ONLY) */}
        {activeTab === "audit" && isAdmin && (
          <section className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] overflow-hidden shadow-2xs">
            <div className="p-5 border-b border-[#E3E5DC]">
              <h2 className="text-lg font-extrabold text-[#26322E]">
                Immutable Security &amp; Operations Audit Log
              </h2>
              <p className="text-xs text-[#576660]">
                Append-only PostgreSQL trail (`public.audit_log`) tracking CRM
                deal changes, partner onboarding, role grants, and revocable
                share links.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F2F1EA] border-b border-[#E3E5DC] text-[11px] font-extrabold uppercase tracking-wider text-[#576660]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target Entity</th>
                    <th className="px-4 py-3">Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFE7] text-xs">
                  {(snapshot.auditLogs ?? []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-[#73827C]"
                      >
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    (snapshot.auditLogs ?? []).map((log) => (
                      <tr key={log.id} className="bg-white">
                        <td className="px-4 py-3 whitespace-nowrap text-[#576660]">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase mr-1.5 ${
                              log.actor_type === "admin"
                                ? "bg-[#EAF4F0] text-[#2A6856]"
                                : log.actor_type === "system"
                                ? "bg-[#FCF3E6] text-[#8D5218]"
                                : "bg-[#EFEFE7] text-[#4C5B55]"
                            }`}
                          >
                            {log.actor_type}
                          </span>
                          <span className="font-bold text-[#26322E]">
                            {log.actor_id}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] font-bold text-[#2A6856]">
                          {log.action}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-[#576660]">
                          <span className="font-bold text-[#26322E]">
                            {log.entity_type}
                          </span>{" "}
                          · {log.entity_id}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-[#66756F] max-w-md truncate">
                          {JSON.stringify(log.metadata ?? {})}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Call Transcript Slide-Over Drawer */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-[#FCFBF8] h-full shadow-xl border-l border-[#E3E5DC] flex flex-col">
            <div className="p-5 border-b border-[#E3E5DC] flex items-start justify-between gap-3">
              <div>
                <span className="rounded-full bg-[#EAF4F0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2A6856]">
                  {activeCall.call_direction.replaceAll("_", " ")} ·{" "}
                  {activeCall.duration_sec}s
                </span>
                <h3 className="text-lg font-extrabold text-[#26322E] mt-1.5">
                  {activeCall.property_title}
                </h3>
                <p className="text-xs text-[#576660]">
                  Homivo Line ({activeCall.ai_phone}) ↔ {activeCall.agency_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveCall(null)}
                className="rounded-full p-2 hover:bg-[#EFEFE7] text-[#576660]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {activeCall.transcript_turns?.map((turn, idx) => {
                const isAi = turn.speaker === "AI_AGENT";
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3.5 text-xs space-y-1 ${
                      isAi
                        ? "bg-[#EAF4F0] border border-[#C3DFD5] mr-6"
                        : "bg-white border border-[#E3E5DC] ml-6"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-[#2A6856]">
                      <span>{turn.speakerName}</span>
                      <span className="text-[#73827C] font-normal">
                        {turn.timestamp}
                      </span>
                    </div>
                    <p className="text-[#26322E] leading-relaxed">
                      {turn.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add B2B Partner Modal */}
      {showPartnerModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewPartner}
            className="w-full max-w-lg rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#3D8B74]" />
                <h3 className="text-lg font-extrabold text-[#26322E]">
                  Register B2B Accommodation Partner
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPartnerModal(false)}
                className="rounded-full p-1.5 hover:bg-[#EFEFE7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-[#4C5B55]">Partner Name *</label>
                <input
                  required
                  type="text"
                  value={newPartner.name}
                  onChange={(e) =>
                    setNewPartner({ ...newPartner, name: e.target.value })
                  }
                  placeholder="e.g. Journal Student Living"
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="font-bold text-[#4C5B55]">Portal Label</label>
                <input
                  type="text"
                  value={newPartner.portalSource}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      portalSource: e.target.value,
                    })
                  }
                  placeholder="e.g. Journal Living"
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="font-bold text-[#4C5B55]">Partner Tier</label>
                <select
                  value={newPartner.partnerTier}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      partnerTier: e.target.value as CrmPartnerTier,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2 font-semibold"
                >
                  <option value="FEATURED_DIRECT">Featured Direct Suite</option>
                  <option value="PBSA_OPERATOR">PBSA Operator</option>
                  <option value="AGGREGATOR_AFFILIATE">
                    Aggregator Affiliate
                  </option>
                  <option value="MARKETPLACE_PORTAL">Marketplace Portal</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#4C5B55]">
                  CPA Payout ($ AUD)
                </label>
                <input
                  type="number"
                  min={0}
                  value={newPartner.estimatedCpaAud}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      estimatedCpaAud: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-bold text-[#4C5B55]">
                  Commission Terms
                </label>
                <input
                  type="text"
                  value={newPartner.commissionModel}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      commissionModel: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="font-bold text-[#4C5B55]">Partner Email</label>
                <input
                  type="email"
                  value={newPartner.contactEmail}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      contactEmail: e.target.value,
                    })
                  }
                  placeholder="leasing@partner.com.au"
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="font-bold text-[#4C5B55]">Website URL</label>
                <input
                  type="url"
                  value={newPartner.websiteUrl}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      websiteUrl: e.target.value,
                    })
                  }
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPartnerModal(false)}
                className="rounded-full bg-[#EFEFE7] px-4 py-2 text-xs font-bold text-[#4C5B55]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "new-partner"}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] px-5 py-2 text-xs font-extrabold text-white"
              >
                {busyId === "new-partner" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Save Partner to Supabase</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
