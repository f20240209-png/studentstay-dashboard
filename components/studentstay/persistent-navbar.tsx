"use client";

import Link from "next/link";
import { LogIn, LogOut, Share2, ShieldCheck, Sliders, UserCheck } from "lucide-react";
import { MELBOURNE_CAMPUSES, type WorkspaceSnapshot } from "@/lib/types";
import HomeyLogo from "./homey-logo";

export type AppView =
  | "home"
  | "how-it-works"
  | "locations"
  | "listings"
  | "shortlist"
  | "onboarding";

export type NavbarAuthUser = {
  id: string;
  email: string;
  displayName: string;
  isAnonymous: boolean;
};

type Props = {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  snapshot: WorkspaceSnapshot;
  matchesCount: number;
  shortlistAndReportsCount: number;
  onOpenShareModal: () => void;
  authUser?: NavbarAuthUser | null;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
};

export default function PersistentNavbar({
  activeView,
  onNavigate,
  snapshot,
  matchesCount,
  shortlistAndReportsCount,
  onOpenShareModal,
  authUser,
  onOpenAuthModal,
  onSignOut,
}: Props) {
  const isOnboarded = snapshot.profile.onboarded;
  const firstName = snapshot.profile.name.trim().split(" ")[0] || "Student";
  const campusShort =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.shortName ?? "Melbourne";

  const navItems: { id: AppView; label: string; badge?: string }[] = [
    { id: "home", label: "Home" },
    { id: "how-it-works", label: "How AI Works" },
    { id: "locations", label: "Suburb Guide" },
    {
      id: "listings",
      label: isOnboarded ? "My Matches" : "Sample Stays",
      badge: String(matchesCount),
    },
    {
      id: "shortlist",
      label: "Shortlist",
      badge:
        shortlistAndReportsCount > 0
          ? String(shortlistAndReportsCount)
          : undefined,
    },
  ];

  return (
    <header className="sticky top-0 z-30 bg-[#FCFBF8]/95 backdrop-blur-md border-b border-[#E3E5DC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-8 py-3 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
        {/* Left Brand — Always navigates to persistent Home Page */}
        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="flex items-center text-left group shrink-0"
        >
          <HomeyLogo showMelbourneBadge />
        </button>

        {/* Center Persistent Navigation Tabs */}
        <nav className="order-3 lg:order-2 w-full lg:w-auto flex items-center gap-0.5 xl:gap-1 overflow-x-auto pb-1 lg:pb-0">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 xl:px-3.5 py-1.5 text-xs xl:text-[13px] font-bold whitespace-nowrap transition ${
                  active
                    ? "bg-[#3D8B74] text-white shadow-2xs"
                    : "text-[#576660] hover:bg-[#EFEFE7] hover:text-[#26322E]"
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-extrabold ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-[#E7EAE0] text-[#3B4A44]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Account / AI Phone Number / Privacy / Sign Up CTA */}
        <div className="order-2 lg:order-3 flex items-center gap-1.5 xl:gap-2 shrink-0">
          <Link
            href="/privacy"
            title="Australian Privacy Policy & Export / Delete My Data"
            className="inline-flex items-center gap-1 rounded-full bg-[#EFEFE7] hover:bg-[#E4E5DC] border border-[#DCDCD0] px-2.5 py-1.5 text-xs font-bold text-[#3B4A44] transition"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#3D8B74]" />
            <span className="hidden xl:inline">Privacy</span>
          </Link>
          {isOnboarded ? (
            <>
              <div
                title="Your private AI Voice Agent phone line"
                className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-2.5 py-1.5 text-xs font-bold text-[#2A6856]"
              >
                <span className="h-2 w-2 rounded-full bg-[#3D8B74] animate-pulse" />
                <span className="hidden 2xl:inline">AI Line:</span>
                <span>{snapshot.profile.aiAgentPhone}</span>
              </div>

              <button
                type="button"
                onClick={onOpenShareModal}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FCF3E6] hover:bg-[#F7E7CE] border border-[#ECD3B0] px-3 py-1.5 text-xs font-bold text-[#8D5218] transition"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share PDF</span>
                <span className="sm:hidden">PDF</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("onboarding")}
                title={
                  authUser && !authUser.isAnonymous
                    ? `Signed in as ${authUser.email} — edit profile or priority weights`
                    : "Edit your profile, budget, or priority weights"
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  activeView === "onboarding"
                    ? "bg-[#3D8B74] border-[#3D8B74] text-white"
                    : "bg-[#F2F1EA] hover:bg-[#E7E6DC] border-[#DCDCD0] text-[#26322E]"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5 text-[#3D8B74]" />
                <span>{firstName}</span>
                <span className="hidden 2xl:inline">· {campusShort}</span>
                <Sliders className="h-3 w-3 opacity-70" />
              </button>

              {authUser && !authUser.isAnonymous ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  title={`Sign out (${authUser.email})`}
                  className="inline-flex items-center gap-1 rounded-full border border-[#DCDCD0] bg-white hover:bg-[#EFEFE7] px-2.5 py-1.5 text-xs font-bold text-[#576660] transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden 2xl:inline">Sign Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  title="Sign in to sync your AI line & matches across devices"
                  className="inline-flex items-center gap-1 rounded-full border border-[#C3DFD5] bg-[#EAF4F0] hover:bg-[#DCEEE7] px-2.5 py-1.5 text-xs font-bold text-[#2A6856] transition"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Save</span>
                </button>
              )}
            </>
          ) : (
            <>
              {authUser && !authUser.isAnonymous ? (
                <>
                  <button
                    type="button"
                    onClick={onSignOut}
                    title={`Signed in as ${authUser.email} — click to sign out`}
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] hover:bg-[#DCEEE7] px-3 py-1.5 text-xs font-bold text-[#2A6856] transition"
                  >
                    <span>{authUser.displayName}</span>
                    <LogOut className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("onboarding")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-4 sm:px-5 py-2 text-xs sm:text-[13px] font-extrabold text-white shadow-2xs transition"
                  >
                    Complete My Profile →
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="hidden sm:inline-flex items-center rounded-full bg-[#EFEFE7] hover:bg-[#E4E5DC] px-4 py-2 text-xs font-bold text-[#26322E] transition"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-4 sm:px-5 py-2 text-xs sm:text-[13px] font-extrabold text-white shadow-2xs transition"
                  >
                    Get Started Free →
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
