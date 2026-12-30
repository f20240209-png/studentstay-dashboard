"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FileCheck2,
  Globe,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  PhoneCall,
  PhoneOff,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import {
  MELBOURNE_CAMPUSES,
  type PortalSource,
  type ScoredProperty,
  type SearchPreferences,
  type StudentGender,
  type WorkspaceSnapshot,
} from "@/lib/types";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import AuthModal from "./auth-modal";
import HomeView from "./home-view";
import HowVoiceWorksView from "./how-voice-works-view";
import LiveVoiceModal from "./live-voice-modal";
import OnboardingWizard from "./onboarding-wizard";
import PersistentNavbar, {
  type AppView,
  type NavbarAuthUser,
} from "./persistent-navbar";
import PropertyReportDrawer from "./property-report-drawer";
import ShareShortlistModal from "./share-shortlist-modal";
import SuggestedLocationsView from "./suggested-locations-view";

type SortMode = "match" | "true-cost" | "price" | "commute";

function getOrCreateBrowserWorkspaceId(): string {
  if (typeof window === "undefined") return "melbourne-demo-session";
  const key = "studentstay_workspace_id";
  let existing = window.localStorage.getItem(key);
  if (!existing) {
    existing = `ws-${crypto.randomUUID().slice(0, 12)}`;
    window.localStorage.setItem(key, existing);
  }
  return existing;
}

function renderInlineFormatted(line: string): React.ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-bold text-[#26322E]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-[#EAF4F0] px-1.5 py-0.5 text-[11px] font-bold text-[#2A6856]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function renderAssistantMarkdown(text: string): React.ReactNode {
  const lines = text.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|/.test(lines[i + 1])
    ) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parseCells = (row: string) =>
        row
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseCells(tableLines[0]);
      const bodyRows = tableLines.slice(2).map(parseCells);
      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-[#E3E5DC]"
        >
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-[#F2F1EA] text-[#26322E]">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-2.5 py-1.5 font-bold whitespace-nowrap"
                  >
                    {renderInlineFormatted(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFE7]">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="bg-white">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-2.5 py-1.5 text-[#576660] align-top"
                    >
                      {renderInlineFormatted(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={`hr-${i}`} className="my-2 border-[#E3E5DC]" />);
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      elements.push(
        <div
          key={`h-${i}`}
          className="mt-2.5 mb-1 text-[13px] font-extrabold text-[#26322E]"
        >
          {renderInlineFormatted(headingMatch[2])}
        </div>
      );
      i++;
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      elements.push(
        <div key={`li-${i}`} className="flex items-start gap-1.5 pl-1 my-0.5">
          <span className="text-[#3D8B74] font-extrabold select-none">•</span>
          <span className="flex-1">
            {renderInlineFormatted(bulletMatch[1])}
          </span>
        </div>
      );
      i++;
      continue;
    }

    elements.push(
      <p key={`p-${i}`} className="my-1">
        {renderInlineFormatted(trimmed)}
      </p>
    );
    i++;
  }

  return <div className="space-y-0.5">{elements}</div>;
}

export default function StudentStayApp() {
  const [workspaceId, setWorkspaceId] = useState("melbourne-demo-session");
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);

  // Home page is ALWAYS the default entry and NEVER vanishes after onboarding!
  const [activeView, setActiveView] = useState<AppView>("home");
  const [chatExpanded, setChatExpanded] = useState(false);

  const [showAllMatches, setShowAllMatches] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("match");
  const [quickSuburbFilter, setQuickSuburbFilter] = useState<string>("ALL");
  const [expandAllTrueCost, setExpandAllTrueCost] = useState(false);
  const [expandedTrueCostIds, setExpandedTrueCostIds] = useState<
    Record<string, boolean>
  >({});
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authUser, setAuthUser] = useState<NavbarAuthUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(
    null
  );
  const [liveCallTarget, setLiveCallTarget] = useState<{
    property: ScoredProperty;
    mode: "OUTBOUND_ENQUIRY" | "INBOUND_CALLBACK" | "OUTBOUND_CANCELLATION";
  } | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customSuburb, setCustomSuburb] = useState("Southbank");
  const [customRent, setCustomRent] = useState(415);
  const [customPortal, setCustomPortal] =
    useState<PortalSource>("Stay with KA");
  const [customAgency, setCustomAgency] = useState("Stay with KA Southbank");
  const [customPhone, setCustomPhone] = useState("03 9600 1100");

  const [commandInput, setCommandInput] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const guestId = getOrCreateBrowserWorkspaceId();

    async function hydrateSessionAndWorkspace() {
      try {
        const sessionRes = await fetch("/api/auth/session", {
          cache: "no-store",
        });
        const sessionData = sessionRes.ok
          ? ((await sessionRes.json()) as {
              authenticated?: boolean;
              user?: (NavbarAuthUser & { defaultWorkspaceId: string }) | null;
            })
          : { authenticated: false, user: null };

        if (!active) return;

        const signedInUser = sessionData.user ?? null;
        setAuthUser(signedInUser);

        if (signedInUser) {
          setWorkspaceId(signedInUser.defaultWorkspaceId);
          // Safely merge any unowned guest workspace work into the authenticated user's account
          if (guestId && guestId !== signedInUser.defaultWorkspaceId) {
            const claimRes = await fetch("/api/auth/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "claim_workspace",
                guestWorkspaceId: guestId,
              }),
            });
            if (claimRes.ok && active) {
              const claimed = (await claimRes.json()) as {
                snapshot?: WorkspaceSnapshot;
                workspaceId?: string;
              };
              if (claimed.workspaceId) {
                window.localStorage.setItem(
                  "studentstay_workspace_id",
                  claimed.workspaceId
                );
              }
              if (claimed.snapshot) {
                setSnapshot(claimed.snapshot);
                setLoading(false);
              }
            }
          }

          if (window.location.search.includes("auth=signed-in")) {
            setAuthNotice(
              `Signed in as ${signedInUser.email || signedInUser.displayName} — your AI Voice Line and matches now sync across devices.`
            );
            window.history.replaceState({}, "", window.location.pathname);
          }

          const wsRes = await fetch(
            `/api/workspace?workspaceId=${encodeURIComponent(signedInUser.defaultWorkspaceId)}`,
            { cache: "no-store" }
          );
          if (wsRes.ok && active) {
            setSnapshot((await wsRes.json()) as WorkspaceSnapshot);
          }
        } else {
          setWorkspaceId(guestId);
          const wsRes = await fetch(
            `/api/workspace?workspaceId=${encodeURIComponent(guestId)}`,
            { cache: "no-store" }
          );
          if (wsRes.ok && active) {
            setSnapshot((await wsRes.json()) as WorkspaceSnapshot);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void hydrateSessionAndWorkspace();
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      const supabase = getBrowserSupabaseClient();
      if (supabase) {
        await supabase.auth.signOut({ scope: "local" });
      }
    } finally {
      const freshGuestId = `ws-${crypto.randomUUID().slice(0, 12)}`;
      window.localStorage.setItem("studentstay_workspace_id", freshGuestId);
      setAuthUser(null);
      setAuthNotice(null);
      setWorkspaceId(freshGuestId);
      const res = await fetch(
        `/api/workspace?workspaceId=${encodeURIComponent(freshGuestId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        setSnapshot((await res.json()) as WorkspaceSnapshot);
      }
    }
  }

  useEffect(() => {
    if (chatExpanded) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [snapshot?.chatHistory, chatBusy, chatExpanded]);

  async function postWorkspace(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
        },
        body: JSON.stringify(payload),
      });
      const updated = (await res.json()) as WorkspaceSnapshot;
      setSnapshot(updated);
      return updated;
    } finally {
      setBusy(false);
    }
  }

  async function sendMasterCommand(text = commandInput) {
    const trimmed = text.trim();
    if (!trimmed || chatBusy) return;
    setCommandInput("");
    setChatExpanded(true);
    setChatBusy(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId,
        },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = (await res.json()) as { snapshot?: WorkspaceSnapshot };
      if (data.snapshot) setSnapshot(data.snapshot);
    } finally {
      setChatBusy(false);
    }
  }

  const baseListings = useMemo(() => {
    if (!snapshot) return [];
    const pool = showAllMatches
      ? snapshot.matchingListings ?? snapshot.topMatches
      : snapshot.topMatches;
    const suburbSliced =
      quickSuburbFilter === "ALL"
        ? pool
        : pool.filter(
            (p) => p.suburb.toLowerCase() === quickSuburbFilter.toLowerCase()
          );

    return [...suburbSliced].sort((a, b) => {
      if (sortMode === "price") {
        const ca = a.perPersonWeeklyCost ?? a.effectiveWeeklyRent;
        const cb = b.perPersonWeeklyCost ?? b.effectiveWeeklyRent;
        return ca - cb;
      }
      if (sortMode === "true-cost") {
        return (
          a.trueLivingCost.trueWeeklyTotal - b.trueLivingCost.trueWeeklyTotal
        );
      }
      if (sortMode === "commute") {
        return a.commuteMinutes - b.commuteMinutes;
      }
      return b.matchScore - a.matchScore;
    });
  }, [snapshot, showAllMatches, quickSuburbFilter, sortMode]);

  if (loading || !snapshot) {
    return (
      <div className="min-h-screen bg-[#F7F6F0] text-[#26322E] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-bold">
          <Loader2 className="h-5 w-5 animate-spin text-[#3D8B74]" />
          Loading Homivo Melbourne...
        </div>
      </div>
    );
  }

  const allKnownProperties = [
    ...(snapshot.matchingListings ?? snapshot.topMatches),
    ...snapshot.topMatches.filter(
      (t) => !(snapshot.matchingListings ?? []).some((m) => m.id === t.id)
    ),
    ...snapshot.allActiveEnquiries.filter(
      (a) =>
        !(snapshot.matchingListings ?? []).some((m) => m.id === a.id) &&
        !snapshot.topMatches.some((t) => t.id === a.id)
    ),
  ];

  const activeDrawerProperty =
    allKnownProperties.find((p) => p.id === selectedPropertyId) ?? null;

  const reportsReadyList = snapshot.allActiveEnquiries.filter(
    (p) => p.stage === "REPORT_READY" || p.stage === "SHORTLISTED"
  );
  const shortlistedList = snapshot.allActiveEnquiries.filter(
    (p) => p.stage === "SHORTLISTED"
  );
  const nonShortlistedActiveCount = snapshot.allActiveEnquiries.filter(
    (p) => p.stage === "REPORT_READY" || p.stage === "ENQUIRED"
  ).length;

  const campusLabel =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.shortName ?? "Melbourne";
  const isGroupSearch =
    snapshot.preferences.searchMode === "group" &&
    (snapshot.preferences.groupSize ?? 1) > 1;
  const groupSize = isGroupSearch
    ? Math.max(2, snapshot.preferences.groupSize)
    : 1;
  const firstName = snapshot.profile.name.trim().split(" ")[0];

  const poolForSuburbCounts = snapshot.matchingListings ?? snapshot.topMatches;
  const suburbCounts = Array.from(
    poolForSuburbCounts.reduce((acc, p) => {
      acc.set(p.suburb, (acc.get(p.suburb) ?? 0) + 1);
      return acc;
    }, new Map<string, number>())
  ).sort((a, b) => b[1] - a[1]);

  const suggestedCommands =
    reportsReadyList.length === 0
      ? [
          "Tell me downsides of the top 3 properties",
          "Inquire on #1, #2, and #3",
          isGroupSearch
            ? "Switch to solo search under $450/wk"
            : "We are 4 friends looking under $340 each",
        ]
      : shortlistedList.length === 0
        ? [
            "Shortlist #1 and #2",
            "Compare downsides of my verified reports",
            "Inquire on #4 and #5",
          ]
        : nonShortlistedActiveCount > 0
          ? [
              `Cancel the other ${nonShortlistedActiveCount} properties for me`,
              "Compare my shortlisted finalists",
              "What are the hidden costs on my shortlist?",
            ]
          : [
              "Compare my shortlisted finalists",
              "Tell me downsides of the top 5 properties",
            ];

  const shortlistAndReportsBadgeCount =
    shortlistedList.length > 0
      ? shortlistedList.length
      : snapshot.allActiveEnquiries.length;

  return (
    <div className="min-h-screen bg-[#F7F6F0] text-[#26322E] flex flex-col">
      {/* PERSISTENT TOP NAVBAR — Home, How Voice AI Works, Suburb Guide, Matches & Shortlist ALWAYS remain visible */}
      <PersistentNavbar
        activeView={activeView}
        onNavigate={(view) => setActiveView(view)}
        snapshot={snapshot}
        matchesCount={snapshot.topMatches.length}
        shortlistAndReportsCount={shortlistAndReportsBadgeCount}
        onOpenShareModal={() => setShareModalOpen(true)}
        authUser={authUser}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      {authNotice && (
        <div className="bg-[#EAF4F0] border-b border-[#C3DFD5] px-4 py-2 text-center text-xs font-bold text-[#1E5242] flex items-center justify-center gap-3">
          <span>{authNotice}</span>
          <button
            type="button"
            onClick={() => setAuthNotice(null)}
            className="underline text-[#2A6856]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: PERSISTENT HOME PAGE (Catchphrase #2) */}
      {activeView === "home" && (
        <HomeView
          snapshot={snapshot}
          onNavigate={(view) => setActiveView(view)}
          onSelectProperty={(id) => setSelectedPropertyId(id)}
        />
      )}

      {/* VIEW 2: HOW VOICE AI WORKS WALKTHROUGH */}
      {activeView === "how-it-works" && (
        <HowVoiceWorksView
          snapshot={snapshot}
          onNavigate={(view) => setActiveView(view)}
          onTryLiveVoiceCall={(property, mode) =>
            setLiveCallTarget({ property, mode })
          }
        />
      )}

      {/* VIEW 3: SEPARATE SIGN UP / ONBOARDING PAGE (Catchphrase #4) */}
      {activeView === "onboarding" && (
        <OnboardingWizard
          initialProfile={snapshot.profile}
          initialPreferences={snapshot.preferences}
          totalCatalogSize={snapshot.totalCatalogSize}
          busy={busy}
          isEditingExisting={snapshot.profile.onboarded}
          onCancelEdit={() =>
            setActiveView(snapshot.profile.onboarded ? "listings" : "home")
          }
          onResetProfile={async () => {
            await postWorkspace({ action: "reset" });
            setActiveView("home");
          }}
          onComplete={async ({
            profile,
            preferences,
          }: {
            profile: {
              name: string;
              gender: StudentGender;
              age: number | null;
              email: string;
              personalPhone: string;
            };
            preferences: SearchPreferences;
          }) => {
            const wasOnboarded = snapshot.profile.onboarded;
            setQuickSuburbFilter("ALL");
            await postWorkspace({
              action: wasOnboarded
                ? "update_preferences"
                : "complete_onboarding",
              profile,
              preferences,
            });
            setActiveView(wasOnboarded ? "listings" : "locations");
          }}
        />
      )}

      {/* VIEW 4: MELBOURNE SUBURB GUIDE TAB */}
      {activeView === "locations" && (
        <SuggestedLocationsView
          recommendations={snapshot.suburbRecommendations ?? []}
          preferences={snapshot.preferences}
          totalCatalogSize={snapshot.totalCatalogSize}
          studentName={snapshot.profile.name}
          busy={busy}
          onApplySelection={async ({ preferredSuburbs, searchScope }) => {
            setQuickSuburbFilter("ALL");
            await postWorkspace({
              action: "apply_suburb_selection",
              preferences: { preferredSuburbs, searchScope },
            });
            setActiveView("listings");
          }}
        />
      )}

      {/* VIEW 5: DE-CLUTTERED 3-COLUMN MATCHES + CENTERED VOICE COMMAND BAR */}
      {activeView === "listings" && (
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          {/* Gentle Personalization Prompt if Visitor Browses Before Signing Up */}
          {!snapshot.profile.onboarded && (
            <div className="rounded-2xl bg-[#EAF4F0] border border-[#C3DFD5] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-[#26322E]">
                <strong className="text-[#2A6856]">
                  Viewing sample Melbourne stays:
                </strong>{" "}
                Create your free 60-second student profile to personalize ★ fit
                scores and claim your private{" "}
                <strong>{snapshot.profile.aiAgentPhone}</strong> AI Voice Agent.
              </div>
              <button
                type="button"
                onClick={() => setActiveView("onboarding")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-4 py-1.5 text-xs font-extrabold text-white transition"
              >
                Personalize My Matches
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Clean Top Heading + Compact Pill Controls */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#3D8B74]">
                <span>
                  {snapshot.preferences.searchScope === "selected-suburbs" &&
                  snapshot.preferences.preferredSuburbs.length > 0
                    ? `Focused Suburbs: ${snapshot.preferences.preferredSuburbs.join(", ")}`
                    : `All Melbourne (${snapshot.totalCatalogSize} Real Listings)`}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveView("locations")}
                  className="rounded-full bg-[#EAF4F0] hover:bg-[#DCECE5] border border-[#C3DFD5] px-2.5 py-0.5 text-[11px] font-bold text-[#2A6856] normal-case transition"
                >
                  Change Suburbs
                </button>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#26322E] mt-1">
                {snapshot.profile.onboarded && firstName
                  ? `${firstName}’s Top Matches Near ${campusLabel}`
                  : `Top Student Stays Near ${campusLabel}`}
              </h1>
            </div>

            {/* Single Slim Row of Practical Controls */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Solo / Group Pill */}
              <div className="inline-flex items-center gap-1 rounded-full bg-[#FCFBF8] border border-[#D5D8CE] px-2.5 py-1">
                <Users className="h-3.5 w-3.5 text-[#3D8B74]" />
                {[1, 2, 3, 4].map((n) => {
                  const active =
                    (n === 1 && !isGroupSearch) ||
                    (isGroupSearch && groupSize === n);
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void postWorkspace({
                          action: "set_group_mode",
                          preferences: {
                            searchMode: n === 1 ? "solo" : "group",
                            groupSize: n,
                            roomType:
                              n > 1
                                ? "Entire apartment / flat"
                                : snapshot.preferences.roomType ===
                                    "Entire apartment / flat"
                                  ? "Any"
                                  : snapshot.preferences.roomType,
                          },
                        })
                      }
                      className={`rounded-full px-2 py-0.5 font-bold transition ${
                        active
                          ? "bg-[#3D8B74] text-white"
                          : "text-[#576660] hover:bg-[#EFEFE7]"
                      }`}
                    >
                      {n === 1 ? "Solo" : `${n}p`}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setExpandAllTrueCost(!expandAllTrueCost)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-bold transition ${
                  expandAllTrueCost
                    ? "bg-[#3D8B74] border-[#3D8B74] text-white"
                    : "bg-[#FCFBF8] border-[#D5D8CE] text-[#26322E] hover:border-[#3D8B74]"
                }`}
              >
                <Calculator className="h-3.5 w-3.5" />
                True Cost {expandAllTrueCost ? "Expanded" : "Details"}
              </button>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="rounded-full border border-[#D5D8CE] bg-[#FCFBF8] px-3.5 py-1.5 font-bold text-[#26322E] focus:border-[#3D8B74] focus:outline-none"
              >
                <option value="match">Sort: Best Fit ★</option>
                <option value="true-cost">Sort: Lowest True Cost</option>
                <option value="price">Sort: Lowest Base Rent</option>
                <option value="commute">Sort: Closest to {campusLabel}</option>
              </select>

              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full border border-[#D5D8CE] bg-[#FCFBF8] hover:bg-[#EFEFE7] px-3 py-1.5 font-bold text-[#576660] transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Link
              </button>
            </div>
          </div>

          {/* CENTERED HOMELY VOICE AGENT COMMAND BAR (Mockup 1+3 Hybrid — Replaces Cramped Right Chat Wall!) */}
          <section className="rounded-3xl bg-[#FCFBF8] border-2 border-[#9CCAB9] p-4 sm:p-5 shadow-2xs space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMasterCommand();
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-3"
            >
              <div className="h-10 w-10 rounded-full bg-[#3D8B74] text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Mic className="h-4 w-4" />
              </div>

              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder='Ask or command your AI Voice Agent: "Tell me downsides of the top 3" or "Call #1 and #2 for me"...'
                className="flex-1 min-w-[220px] bg-transparent text-xs sm:text-sm font-medium text-[#26322E] placeholder:text-[#7A8A84] focus:outline-none"
              />

              <div className="flex items-center gap-2 ml-auto">
                {snapshot.llmMode === "gemini-helium" && (
                  <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3 py-1 text-[11px] font-extrabold text-[#2A6856]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#3D8B74]" />
                    Gemini Live
                  </span>
                )}

                {snapshot.chatHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setChatExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F0EFE8] hover:bg-[#E4E5DC] px-3 py-1.5 text-xs font-bold text-[#576660] transition"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-[#3D8B74]" />
                    <span>{chatExpanded ? "Hide Chat" : "Chat"}</span>
                    {chatExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={!commandInput.trim() || chatBusy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-50 px-4 sm:px-5 py-2 text-xs sm:text-sm font-extrabold text-white transition"
                >
                  {chatBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Thinking...
                    </>
                  ) : (
                    <>Ask / Call →</>
                  )}
                </button>
              </div>
            </form>

            {/* Quick 1-Click Prompt Suggestions + Suburb Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEFE7]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#7A8A84] mr-1 flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[#3D8B74]" />
                  Try:
                </span>
                {suggestedCommands.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    disabled={chatBusy}
                    onClick={() => void sendMasterCommand(cmd)}
                    className="rounded-full bg-[#EAF4F0] hover:bg-[#DCECE5] border border-[#C3DFD5] px-3 py-1 text-[11px] font-bold text-[#2A6856] transition"
                  >
                    {cmd}
                  </button>
                ))}
              </div>

              {/* Compact Suburb Filter Pills */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setQuickSuburbFilter("ALL")}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    quickSuburbFilter === "ALL"
                      ? "bg-[#26322E] text-white"
                      : "bg-[#F0EFE8] text-[#576660] hover:bg-[#E4E5DC]"
                  }`}
                >
                  All ({poolForSuburbCounts.length})
                </button>
                {suburbCounts.slice(0, 4).map(([sub, cnt]) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setQuickSuburbFilter(sub)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                      quickSuburbFilter.toLowerCase() === sub.toLowerCase()
                        ? "bg-[#3D8B74] text-white"
                        : "bg-[#F0EFE8] text-[#576660] hover:bg-[#E4E5DC]"
                    }`}
                  >
                    {sub} ({cnt})
                  </button>
                ))}
                {snapshot.preferences.searchScope === "selected-suburbs" &&
                  snapshot.preferences.preferredSuburbs.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setQuickSuburbFilter("ALL");
                        void postWorkspace({
                          action: "apply_suburb_selection",
                          preferences: {
                            preferredSuburbs: [],
                            searchScope: "all-melbourne",
                          },
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FCF3E6] border border-[#ECD3B0] px-2.5 py-1 text-[11px] font-bold text-[#8D5218]"
                    >
                      <Globe className="h-3 w-3" />
                      All Melb
                    </button>
                  )}
              </div>
            </div>

            {/* Expandable Conversation Drawer (Clean, Wide & Formatted) */}
            {chatExpanded && (
              <div className="pt-3 border-t border-[#E3E5DC] space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {snapshot.chatHistory.slice(-6).map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[95%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#3D8B74] text-white whitespace-pre-wrap"
                          : "bg-[#F7F6F0] border border-[#E3E5DC] text-[#26322E]"
                      }`}
                    >
                      {m.role === "assistant"
                        ? renderAssistantMarkdown(m.text)
                        : m.text}

                      {m.executedActions && m.executedActions.length > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-[#E3E5DC] space-y-1">
                          {m.executedActions.map((act, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-1.5 text-[11px] font-bold text-[#2A6856] bg-[#EAF4F0] rounded-lg px-2.5 py-1"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>{act}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {m.referencedPropertyIds &&
                        m.referencedPropertyIds.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {m.referencedPropertyIds.slice(0, 6).map((id) => {
                              const found = allKnownProperties.find(
                                (p) => p.id === id
                              );
                              if (!found) return null;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => setSelectedPropertyId(id)}
                                  className="rounded-full bg-white hover:bg-[#EAF4F0] border border-[#D5D8CE] px-2.5 py-0.5 text-[11px] font-bold text-[#2A6856] transition"
                                >
                                  #{found.priorityRank}{" "}
                                  {found.title.slice(0, 22)}…
                                </button>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  </div>
                ))}

                {chatBusy && (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#3D8B74] px-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Your AI Voice &amp; Research Agent is analyzing...
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            )}
          </section>

          {/* SPACIOUS 3-COLUMN PHOTO-FIRST PROPERTY CARDS (Zero Badge Clutter!) */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {baseListings.map((p) => {
              const isShortlisted = p.stage === "SHORTLISTED";
              const hasRedFlag = p.vicTenancyAlerts.some((a) =>
                a.startsWith("CRITICAL")
              );
              const isTrueCostOpen =
                expandAllTrueCost || Boolean(expandedTrueCostIds[p.id]);
              const tc = p.trueLivingCost;

              return (
                <article
                  key={p.id}
                  className={`rounded-3xl bg-[#FCFBF8] border overflow-hidden transition hover:shadow-md flex flex-col justify-between ${
                    isShortlisted
                      ? "border-[#3D8B74] ring-2 ring-[#3D8B74]/20"
                      : p.stage === "CANCELLED_BY_AI"
                        ? "border-[#E3E5DC] opacity-60"
                        : "border-[#E3E5DC] hover:border-[#9CCAB9]"
                  }`}
                >
                  <div>
                    {/* Clean Photo Header */}
                    <div
                      onClick={() => setSelectedPropertyId(p.id)}
                      className="relative h-52 w-full bg-[#EFEFE7] overflow-hidden cursor-pointer group"
                    >
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          loading="lazy"
                          className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-[#EAF4F0] to-[#DCECE5]" />
                      )}

                      {/* Top Left: Rank & Portal (+ Warm Honey Featured Partner) */}
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#FCFBF8]/95 backdrop-blur-xs px-3 py-1 text-xs font-extrabold text-[#26322E] shadow-2xs">
                          #{p.priorityRank} · {p.sourcePortal}
                        </span>
                        {p.isFeaturedPartner && (
                          <span className="rounded-full bg-[#FCF3E6] border border-[#ECD3B0] px-2.5 py-1 text-[11px] font-extrabold text-[#8D5218] shadow-2xs">
                            Featured Partner
                          </span>
                        )}
                      </div>

                      {/* Top Right: Clean Shortlist Bookmark Button */}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          void postWorkspace({
                            action: "toggle_shortlist",
                            propertyIds: [p.id],
                          });
                        }}
                        title={
                          isShortlisted
                            ? "Shortlisted finalist"
                            : "Add to shortlist"
                        }
                        className={`absolute top-3 right-3 h-9 w-9 rounded-full flex items-center justify-center shadow-sm transition ${
                          isShortlisted
                            ? "bg-[#3D8B74] text-white"
                            : "bg-[#FCFBF8]/95 text-[#576660] hover:text-[#3D8B74]"
                        }`}
                      >
                        {isShortlisted ? (
                          <BookmarkCheck className="h-4 w-4" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {/* Airy Card Body — Rule of 3 Signals */}
                    <div className="p-5 space-y-3">
                      {/* Signal 1: Suburb/Commute + Star Fit Score */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#576660] truncate flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#3D8B74] shrink-0" />
                          {p.suburb} · {p.commuteMinutes}m to {campusLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 font-extrabold text-[#3D8B74] shrink-0">
                          <Star className="h-3.5 w-3.5 fill-[#D98A3C] text-[#D98A3C]" />
                          {p.starRating.toFixed(1)} ({Math.round(p.matchScore)}%
                          Fit)
                        </span>
                      </div>

                      {/* Title & 1-Line Personalized Fit Summary */}
                      <div>
                        <h2
                          onClick={() => setSelectedPropertyId(p.id)}
                          className="text-base sm:text-[17px] font-extrabold text-[#26322E] hover:text-[#3D8B74] cursor-pointer line-clamp-1"
                        >
                          {p.title}
                        </h2>
                        <p className="text-xs text-[#6E7E78] mt-1 line-clamp-2 leading-relaxed">
                          {isGroupSearch && p.entireProperty
                            ? `${formatAud(p.totalWeeklyCost ?? p.effectiveWeeklyRent)}/wk flat ÷ ${groupSize} friends · `
                            : `${p.roomType} · `}
                          {p.whyItFitsYou?.[0] ?? p.transitSummary}
                        </p>
                      </div>

                      {/* AI Call Verification Status Pill (Only if already called) */}
                      {p.report && (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 border ${
                            hasRedFlag
                              ? "bg-rose-50 border-rose-200 text-rose-800"
                              : p.stage === "CANCELLED_BY_AI"
                                ? "bg-[#F0EFE8] border-[#D5D8CE] text-[#6E7E78]"
                                : "bg-[#EAF4F0] border-[#C3DFD5] text-[#2A6856]"
                          }`}
                        >
                          {hasRedFlag ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#3D8B74] shrink-0" />
                          )}
                          <span className="truncate">{p.report.headline}</span>
                        </div>
                      )}

                      {/* Signal 2: TRUE WEEKLY LIVING COST TOGGLE UNDER EVERY PROPERTY */}
                      <div className="pt-2 border-t border-[#EFEFE7]">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTrueCostIds((prev) => ({
                              ...prev,
                              [p.id]: !isTrueCostOpen,
                            }))
                          }
                          className="w-full text-left rounded-2xl bg-[#F4F5EF] hover:bg-[#EAF4F0] border border-[#E3E5DC] px-3.5 py-2.5 transition"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="text-base font-extrabold text-[#26322E]">
                                {formatAud(tc.trueWeeklyTotal)}{" "}
                                <span className="text-xs font-semibold text-[#576660]">
                                  / wk true cost
                                </span>
                                {isGroupSearch && p.entireProperty && (
                                  <span className="text-xs font-semibold text-[#3D8B74]">
                                    {" "}
                                    each
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-bold text-[#3D8B74]">
                                {formatAud(tc.rentWeekly)} rent +{" "}
                                {formatAud(tc.utilitiesWeekly)} bills +{" "}
                                {formatAud(tc.transportWeekly)} Myki
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#D5D8CE] px-2.5 py-1 text-[11px] font-bold text-[#576660]">
                              Breakdown
                              {isTrueCostOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </span>
                          </div>
                        </button>

                        {isTrueCostOpen && (
                          <div className="mt-2 rounded-2xl bg-white border border-[#E3E5DC] px-3.5 py-3 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between text-[#576660]">
                              <span>
                                Base Weekly Rent
                                {isGroupSearch && p.entireProperty
                                  ? ` (÷ ${groupSize})`
                                  : ""}
                              </span>
                              <span className="font-bold text-[#26322E]">
                                {formatAud(tc.rentWeekly)}/wk
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[#576660]">
                              <span>Utilities &amp; Wi-Fi</span>
                              <span
                                className={`font-bold ${
                                  tc.utilitiesWeekly === 0
                                    ? "text-[#3D8B74]"
                                    : "text-[#26322E]"
                                }`}
                              >
                                {tc.utilitiesWeekly === 0
                                  ? "$0/wk (Bundled ✓)"
                                  : `+${formatAud(tc.utilitiesWeekly)}/wk`}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[#576660]">
                              <span>PTV Myki Commute</span>
                              <span
                                className={`font-bold ${
                                  tc.transportWeekly === 0
                                    ? "text-[#3D8B74]"
                                    : "text-[#26322E]"
                                }`}
                              >
                                {tc.transportWeekly === 0
                                  ? "$0/wk (Walk / Free Tram ✓)"
                                  : `+${formatAud(tc.transportWeekly)}/wk`}
                              </span>
                            </div>
                            <div className="pt-1.5 border-t border-[#EFEFE7] flex items-center justify-between font-extrabold text-[#2A6856]">
                              <span>Real All-In Weekly Spend</span>
                              <span>{formatAud(tc.trueWeeklyTotal)}/wk</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean 2-Button Footer */}
                  <div className="px-5 pb-5 pt-1 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setLiveCallTarget({
                          property: p,
                          mode:
                            p.stage === "REPORT_READY"
                              ? "OUTBOUND_CANCELLATION"
                              : "OUTBOUND_ENQUIRY",
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAF4F0] hover:bg-[#DCECE5] border border-[#C3DFD5] px-3.5 py-2 text-xs font-extrabold text-[#2A6856] transition"
                    >
                      <PhoneCall className="h-3.5 w-3.5 text-[#3D8B74]" />
                      {p.report ? "AI Follow-Up Call" : "AI Voice Call"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedPropertyId(p.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#EFEFE7] hover:bg-[#3D8B74] hover:text-white px-4 py-2 text-xs font-extrabold text-[#26322E] transition"
                    >
                      {p.report ? "Open Report" : "Full Details"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Toggle Top 15 vs All Matching Melbourne Stays */}
          {(snapshot.matchingListings?.length ?? 0) >
            snapshot.topMatches.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setShowAllMatches(!showAllMatches)}
                className="rounded-full bg-[#FCFBF8] hover:bg-[#EFEFE7] border border-[#D5D8CE] px-5 py-2.5 text-xs font-extrabold text-[#26322E] transition"
              >
                {showAllMatches
                  ? `Show Top ${snapshot.topMatches.length} Best Matches Only`
                  : `View All ${snapshot.matchingListings.length} Matching Melbourne Stays`}
              </button>
            </div>
          )}
        </main>
      )}

      {/* VIEW 6: UNIFIED SHORTLIST, PARENT PDF & AI CALL REPORTS */}
      {activeView === "shortlist" && (
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
          {/* Top Share With Parents / Roommates & PDF Banner */}
          <div className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5 shadow-2xs">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3 py-1 text-xs font-extrabold text-[#2A6856]">
                <FileCheck2 className="h-3.5 w-3.5" />
                SHARE WITH PARENTS &amp; ROOMMATES
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#26322E]">
                Your Housing Shortlist &amp; AI Call Reports
              </h1>
              <p className="text-xs sm:text-sm text-[#576660]">
                Export a clean A4 PDF or read-only link with True Weekly Living
                Cost (Rent + Utilities + PTV Myki) and verified AI landlord call
                notes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#3D8B74] hover:bg-[#327662] px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm transition"
              >
                <Share2 className="h-4 w-4" />
                Share Link or Download PDF
              </button>
            </div>
          </div>

          {/* Light Polite AI Rejection Banner (No Dark Green/Navy!) */}
          {nonShortlistedActiveCount > 0 && shortlistedList.length > 0 && (
            <div className="rounded-3xl bg-[#FCF3E6] border border-[#ECD3B0] p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#8D5218]">
                  Skip Awkward Rejection Calls
                </div>
                <div className="text-base sm:text-lg font-extrabold text-[#26322E]">
                  Keep your {shortlistedList.length} shortlisted{" "}
                  {shortlistedList.length === 1 ? "finalist" : "finalists"}{" "}
                  &amp; let your AI politely decline the other{" "}
                  {nonShortlistedActiveCount}.
                </div>
                <p className="text-xs text-[#6E563A]">
                  Your AI Voice Agent ({snapshot.profile.aiAgentPhone}) calls
                  each agency to thank them and remove you from follow-up lists.
                </p>
              </div>
              <button
                type="button"
                disabled={chatBusy}
                onClick={() =>
                  void sendMasterCommand(
                    `Cancel my other ${nonShortlistedActiveCount} non-shortlisted enquiries`
                  )
                }
                className="inline-flex items-center gap-2 rounded-2xl bg-[#C85A32] hover:bg-[#B24E29] px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-2xs transition"
              >
                <PhoneOff className="h-4 w-4" />
                AI Cancel Other {nonShortlistedActiveCount} Enquiries
              </button>
            </div>
          )}

          {/* Side-by-Side Shortlist Comparison Table */}
          {shortlistedList.length === 0 ? (
            <div className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-10 text-center space-y-3">
              <BookmarkCheck className="h-9 w-9 text-[#3D8B74] mx-auto" />
              <h2 className="text-lg font-extrabold text-[#26322E]">
                No Properties Bookmarked Into Your Shortlist Yet
              </h2>
              <p className="text-xs sm:text-sm text-[#576660] max-w-md mx-auto">
                Tap the bookmark icon on your favourite stays in{" "}
                <strong>My Matches</strong> to compare their True Weekly Living
                Cost side-by-side and generate a Parent PDF.
              </p>
              <button
                type="button"
                onClick={() => setActiveView("listings")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2.5 text-xs font-extrabold text-white transition"
              >
                Browse Matches
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] overflow-x-auto shadow-2xs">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead className="bg-[#F2F1EA] border-b border-[#E3E5DC]">
                  <tr>
                    <th className="p-4 font-extrabold text-[#576660] w-44">
                      Comparison Metric
                    </th>
                    {shortlistedList.map((p) => (
                      <th
                        key={p.id}
                        className="p-4 font-extrabold text-[#26322E] min-w-[230px]"
                      >
                        <div className="text-[11px] font-bold text-[#3D8B74]">
                          ★ {p.starRating.toFixed(1)} ({Math.round(p.matchScore)}
                          % Fit) · {p.sourcePortal}
                        </div>
                        <div className="mt-0.5">{p.title}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFE7]">
                  <tr className="bg-[#EAF4F0]/55">
                    <td className="p-4 font-extrabold text-[#2A6856]">
                      True Weekly Cost
                      <div className="text-[10px] font-medium text-[#576660]">
                        Rent + Bills + Myki
                      </div>
                    </td>
                    {shortlistedList.map((p) => (
                      <td key={p.id} className="p-4">
                        <div className="text-base font-extrabold text-[#2A6856]">
                          {formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk
                        </div>
                        <div className="text-[11px] text-[#576660]">
                          {formatAud(p.trueLivingCost.rentWeekly)} rent +{" "}
                          {formatAud(p.trueLivingCost.utilitiesWeekly)} bills +{" "}
                          {formatAud(p.trueLivingCost.transportWeekly)} Myki
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-[#576660]">
                      Location &amp; Commute
                    </td>
                    {shortlistedList.map((p) => (
                      <td key={p.id} className="p-4 text-[#26322E]">
                        <strong>{p.suburb}</strong> · {p.commuteMinutes}m to{" "}
                        {campusLabel}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-[#576660]">
                      AI Call Verification
                    </td>
                    {shortlistedList.map((p) => (
                      <td key={p.id} className="p-4 text-[#576660]">
                        {p.report?.headline ?? "Ready for AI Voice Call"}
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() => setSelectedPropertyId(p.id)}
                            className="text-xs font-extrabold text-[#3D8B74] hover:underline"
                          >
                            View Full Report →
                          </button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* All AI Enquiries & Call Reports List */}
          <section className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#26322E]">
              AI Voice Agent Call Log ({snapshot.allActiveEnquiries.length})
            </h2>

            {snapshot.allActiveEnquiries.length === 0 ? (
              <div className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-7 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs sm:text-sm text-[#576660]">
                  No landlord phone calls placed yet. Let your{" "}
                  <strong>{snapshot.profile.aiAgentPhone}</strong> AI Voice
                  Agent verify your top 3 matches in one click.
                </div>
                <button
                  type="button"
                  disabled={chatBusy}
                  onClick={() => {
                    setActiveView("listings");
                    void sendMasterCommand("Inquire on #1, #2, and #3");
                  }}
                  className="rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2.5 text-xs font-extrabold text-white transition"
                >
                  AI Call Top 3 Matches Now →
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {snapshot.allActiveEnquiries.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-[#FCFBF8] border border-[#E3E5DC] p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-full bg-[#EAF4F0] px-2.5 py-0.5 text-[#2A6856]">
                          ★ {p.starRating.toFixed(1)} · True Cost{" "}
                          {formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${
                            p.stage === "SHORTLISTED"
                              ? "bg-[#3D8B74] text-white"
                              : p.stage === "CANCELLED_BY_AI"
                                ? "bg-[#EFEFE7] text-[#6E7E78]"
                                : "bg-[#FCF3E6] text-[#8D5218]"
                          }`}
                        >
                          {p.stage === "CANCELLED_BY_AI"
                            ? "Politely Declined by AI"
                            : p.stage === "SHORTLISTED"
                              ? "Shortlisted Finalist"
                              : "AI Report Ready"}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-[#26322E]">
                        {p.title} ({p.suburb})
                      </h3>
                      <p className="text-xs text-[#576660]">
                        {p.report?.executiveSummary ?? p.cancellationNote}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {p.stage !== "CANCELLED_BY_AI" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void postWorkspace({
                              action: "toggle_shortlist",
                              propertyIds: [p.id],
                            })
                          }
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                            p.stage === "SHORTLISTED"
                              ? "bg-[#3D8B74] text-white border-[#3D8B74]"
                              : "bg-white text-[#26322E] border-[#D5D8CE] hover:border-[#3D8B74]"
                          }`}
                        >
                          {p.stage === "SHORTLISTED"
                            ? "Shortlisted ✓"
                            : "Shortlist"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedPropertyId(p.id)}
                        className="rounded-xl bg-[#EFEFE7] hover:bg-[#3D8B74] hover:text-white px-4 py-2 text-xs font-extrabold text-[#26322E] transition"
                      >
                        Open Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      <footer className="mt-14 border-t border-[#E3E5DC] bg-[#FCFBF8]/90 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#576660]">
          <div className="inline-flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 text-[#3D8B74]" />
            <span>
              Homivo · Hosted in Sydney, Australia · Protected by Row-Level
              Security &amp; Victorian Call-Recording Guardrails
            </span>
          </div>
          <div className="flex items-center gap-4 font-bold">
            <Link
              href="/privacy"
              className="text-[#2A6856] hover:text-[#3D8B74] underline underline-offset-4"
            >
              Privacy Policy &amp; My Data (Export / Delete)
            </Link>
            <Link
              href="/crm"
              className="text-[#576660] hover:text-[#26322E]"
            >
              Partner CRM
            </Link>
          </div>
        </div>
      </footer>

      {/* Clean Report-First Property Drawer */}
      {activeDrawerProperty && (
        <PropertyReportDrawer
          property={activeDrawerProperty}
          groupSize={groupSize}
          isGroupSearch={isGroupSearch}
          busy={busy}
          onClose={() => setSelectedPropertyId(null)}
          onToggleShortlist={async (id) => {
            await postWorkspace({
              action: "toggle_shortlist",
              propertyIds: [id],
            });
          }}
          onQuickInquire={async (id) => {
            await postWorkspace({ action: "quick_inquire", propertyIds: [id] });
          }}
          onQuickCancel={async (id) => {
            await postWorkspace({ action: "quick_cancel", propertyIds: [id] });
          }}
          onOpenLiveVoice={(prop, mode) => {
            setSelectedPropertyId(null);
            setLiveCallTarget({ property: prop, mode });
          }}
        />
      )}

      {/* Live Two-Way Voice Call Simulator */}
      {liveCallTarget && (
        <LiveVoiceModal
          property={liveCallTarget.property}
          profile={snapshot.profile}
          groupSize={groupSize}
          isGroupSearch={isGroupSearch}
          initialMode={liveCallTarget.mode}
          workspaceId={workspaceId}
          onClose={() => setLiveCallTarget(null)}
          onCallCompleted={(updated) => {
            if (
              updated &&
              typeof updated === "object" &&
              "topMatches" in updated
            ) {
              setSnapshot(updated as WorkspaceSnapshot);
            }
          }}
        />
      )}

      {/* Share Shortlist With Parents & Roommates + PDF Modal */}
      {shareModalOpen && (
        <ShareShortlistModal
          snapshot={snapshot}
          onClose={() => setShareModalOpen(false)}
        />
      )}

      {/* Add External Listing Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-[#26322E]">
              Add Any External Melbourne Property
            </h3>
            <p className="text-xs text-[#576660]">
              Paste details from any rental site and your AI Voice Agent will
              inquire using <strong>{snapshot.profile.aiAgentPhone}</strong>.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[#576660]">
                  Property Title
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. 2BR Southbank Riverview Flat"
                  className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#576660]">Suburb</label>
                  <input
                    type="text"
                    value={customSuburb}
                    onChange={(e) => setCustomSuburb(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#576660]">
                    Weekly Rent (AUD)
                  </label>
                  <input
                    type="number"
                    value={customRent}
                    onChange={(e) => setCustomRent(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#576660]">Portal</label>
                  <select
                    value={customPortal}
                    onChange={(e) =>
                      setCustomPortal(e.target.value as PortalSource)
                    }
                    className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
                  >
                    <option value="Stay with KA">Stay with KA</option>
                    <option value="realestate.com.au">realestate.com.au</option>
                    <option value="Domain">Domain</option>
                    <option value="Flatmates.com.au">Flatmates.com.au</option>
                    <option value="Scape Living">Scape Living</option>
                    <option value="Iglu Melbourne">Iglu Melbourne</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#576660]">
                    Agency Phone
                  </label>
                  <input
                    type="text"
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D5D8CE] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl border border-[#D5D8CE] px-4 py-2 text-xs font-bold text-[#576660]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await postWorkspace({
                    action: "add_custom_listing",
                    customListing: {
                      title: customTitle || "Custom Melbourne Listing",
                      suburb: customSuburb,
                      weeklyRent: customRent,
                      sourcePortal: customPortal,
                      agencyName: customAgency,
                      agencyPhone: customPhone,
                      roomType: "Private bedroom",
                      billsIncluded: "UNKNOWN",
                    },
                  });
                  setImportModalOpen(false);
                  setCustomTitle("");
                }}
                className="rounded-xl bg-[#3D8B74] hover:bg-[#327662] px-4 py-2 text-xs font-extrabold text-white"
              >
                Add &amp; Auto-Inquire
              </button>
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultEmail={snapshot.profile.email}
        isAnonymousUser={Boolean(authUser?.isAnonymous)}
      />
    </div>
  );
}
