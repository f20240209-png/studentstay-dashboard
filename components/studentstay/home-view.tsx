"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  FileCheck2,
  Mic,
  Pause,
  PhoneCall,
  Play,
  ShieldCheck,
  Star,
  Volume2,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import {
  MELBOURNE_CAMPUSES,
  type ScoredProperty,
  type WorkspaceSnapshot,
} from "@/lib/types";
import type { AppView } from "./persistent-navbar";

type Props = {
  snapshot: WorkspaceSnapshot;
  isSignedIn?: boolean;
  onOpenAuthModal?: () => void;
  onNavigate: (view: AppView) => void;
  onSelectProperty: (propertyId: string) => void;
};

const SAMPLE_CALL_SEGMENTS: {
  startSec: number;
  endSec: number;
  speaker: string;
  role: "AGENCY" | "HOMIVO";
  line: string;
}[] = [
  {
    startSec: 0,
    endSec: 4.3,
    speaker: "Sarah · Stay with KA Southbank",
    role: "AGENCY",
    line: "“Good afternoon, Stay with KA Southbank leasing desk, Sarah speaking?”",
  },
  {
    startSec: 4.3,
    endSec: 15.0,
    speaker: "Homivo (+61 3 Voice Agent)",
    role: "HOMIVO",
    line: "“Hi Sarah! It’s Homivo calling on behalf of Anup about the Southbank Yarra Suite for Feb 1st—does the $395/wk rent include Wi-Fi and utilities?”",
  },
  {
    startSec: 15.0,
    endSec: 25.7,
    speaker: "Sarah · Stay with KA Southbank",
    role: "AGENCY",
    line: "“Hey there! Yes, electricity, water, and unlimited Wi-Fi are all bundled in at $395/wk, with a standard 4-week RTBA bond and Feb 1st wide open.”",
  },
  {
    startSec: 25.7,
    endSec: 34.0,
    speaker: "Homivo (+61 3 Voice Agent)",
    role: "HOMIVO",
    line: "“Awesome, zero hidden bills! I’ve logged that verified summary straight into Anup’s Homivo shortlist. Thanks heaps, Sarah!”",
  },
];

export default function HomeView({
  snapshot,
  isSignedIn = false,
  onOpenAuthModal,
  onNavigate,
  onSelectProperty,
}: Props) {
  const [playingDemo, setPlayingDemo] = useState(false);
  const [demoTimeSec, setDemoTimeSec] = useState(0);
  const demoAudioRef = useRef<HTMLAudioElement | null>(null);

  const isOnboarded = snapshot.profile.onboarded;
  const firstName = snapshot.profile.name.trim().split(" ")[0] || "Anup";
  const campusLabel =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.shortName ?? "RMIT City";

  useEffect(() => {
    return () => {
      if (demoAudioRef.current) {
        demoAudioRef.current.pause();
        demoAudioRef.current = null;
      }
    };
  }, []);

  function toggleSampleCallAudio() {
    if (typeof window === "undefined") return;

    if (playingDemo && demoAudioRef.current) {
      demoAudioRef.current.pause();
      demoAudioRef.current.currentTime = 0;
      setPlayingDemo(false);
      setDemoTimeSec(0);
      return;
    }

    if (!demoAudioRef.current) {
      const audio = new Audio("/sample-homivo-call.wav");
      audio.ontimeupdate = () => setDemoTimeSec(audio.currentTime);
      audio.onended = () => {
        setPlayingDemo(false);
        setDemoTimeSec(0);
      };
      audio.onerror = () => {
        setPlayingDemo(false);
        setDemoTimeSec(0);
      };
      demoAudioRef.current = audio;
    }

    demoAudioRef.current.currentTime = 0;
    setDemoTimeSec(0);
    setPlayingDemo(true);
    void demoAudioRef.current.play().catch(() => {
      setPlayingDemo(false);
    });
  }

  const activeSegment =
    SAMPLE_CALL_SEGMENTS.find(
      (s) => demoTimeSec >= s.startSec && demoTimeSec < s.endSec
    ) ?? SAMPLE_CALL_SEGMENTS[0];

  const previewProperties: ScoredProperty[] = snapshot.topMatches.slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-14">
      {/* DESIGN 2 HERO: Side-by-Side Split Hero + Cozy Photo (Light Eucalyptus Sage & Warm Sand) */}
      <section className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Pitch Column — Dedicated Catchphrase #2 ONLY */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-4 py-1.5 text-xs font-extrabold tracking-wide text-[#2A6856]">
            <span>🌿</span>
            <span>
              YOUR PERSONAL AI VOICE HOUSING AGENT FOR MELBOURNE · 100% FREE
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#26322E] leading-[1.15]">
            Skip the Forms. Skip the Awkward Calls.{" "}
            <span className="text-[#3D8B74]">
              Your AI Secures Your Melbourne Stay.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#576660] leading-relaxed max-w-2xl">
            Feel at home before you even land in Melbourne. Create one free
            student profile—we rank{" "}
            <strong className="text-[#26322E]">
              {snapshot.totalCatalogSize}+ real rentals
            </strong>{" "}
            by True Weekly Living Cost, and your private{" "}
            <strong className="text-[#26322E]">+61 3 AI Voice Agent</strong>{" "}
            calls landlords, checks hidden bills, and makes every polite
            rejection call for you.
          </p>

          {/* Interactive Playable 2-Speaker Neural Voice Demo Bar */}
          <div className="rounded-2xl bg-[#FCFBF8] border border-[#C3DFD5] p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-1 h-8 px-1 shrink-0">
                  {[12, 22, 30, 16, 26, 32, 18, 24, 14].map((h, idx) => (
                    <span
                      key={idx}
                      style={{
                        height: playingDemo
                          ? `${Math.max(10, ((h + Math.round(demoTimeSec * 9) + idx * 7) % 28) + 8)}px`
                          : `${h}px`,
                      }}
                      className={`w-1.5 rounded-full transition-all duration-200 ${
                        idx % 2 === 0 ? "bg-[#3D8B74]" : "bg-[#D98A3C]"
                      }`}
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#26322E] truncate">
                    {playingDemo
                      ? `${activeSegment.speaker} · 0:${String(Math.floor(demoTimeSec)).padStart(2, "0")} / 0:32`
                      : "2-Person Neural Call Demo: Homivo × Melbourne Agent (0:32)"}
                  </div>
                  <div className="text-[11px] text-[#6E7E78] truncate">
                    Gemini 3.8 Neural Voice · {snapshot.profile.aiAgentPhone} → Stay with KA Southbank
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleSampleCallAudio}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] hover:bg-[#DCECE5] border border-[#C3DFD5] px-4 py-2 text-xs font-extrabold text-[#2A6856] transition shrink-0"
              >
                {playingDemo ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Stop Call
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play Sample Call
                  </>
                )}
              </button>
            </div>

            {playingDemo && (
              <div className="rounded-xl bg-[#EAF4F0]/80 border border-[#C3DFD5] px-3.5 py-2.5 text-xs text-[#26322E] leading-relaxed">
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold mr-2 ${
                    activeSegment.role === "HOMIVO"
                      ? "bg-[#3D8B74] text-white"
                      : "bg-[#FCF3E6] border border-[#ECD3B0] text-[#8D5218]"
                  }`}
                >
                  {activeSegment.role === "HOMIVO" ? "HOMIVO AI" : "SARAH · LEASING"}
                </span>
                <span className="font-medium">{activeSegment.line}</span>
              </div>
            )}
          </div>

          {/* Primary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isOnboarded ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate("listings")}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#3D8B74] hover:bg-[#327662] px-6 py-3.5 text-sm sm:text-base font-extrabold text-white shadow-sm transition"
                >
                  Open {firstName}&apos;s Personalized Matches
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("locations")}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#FCFBF8] hover:bg-[#EFEFE7] border border-[#D5D8CE] px-5 py-3.5 text-sm font-bold text-[#26322E] transition"
                >
                  <Compass className="h-4 w-4 text-[#3D8B74]" />
                  Browse Melbourne Suburb Guide
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (isSignedIn || !onOpenAuthModal) {
                      onNavigate("onboarding");
                    } else {
                      onOpenAuthModal();
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#3D8B74] hover:bg-[#327662] px-6 py-3.5 text-sm sm:text-base font-extrabold text-white shadow-sm transition"
                >
                  {isSignedIn
                    ? "Complete Your Profile & Claim AI Number"
                    : "Sign Up with Google & Claim AI Number"}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("locations")}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#FCFBF8] hover:bg-[#EFEFE7] border border-[#D5D8CE] px-5 py-3.5 text-sm font-bold text-[#26322E] transition"
                >
                  <Compass className="h-4 w-4 text-[#3D8B74]" />
                  Browse Melbourne Suburb Guide
                </button>
              </>
            )}
          </div>

          {/* Reassuring Student Trust Pills */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-[#3D8B74]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" />
              Zero spam on your personal mobile
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              100% free · No credit card ever
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileCheck2 className="h-4 w-4" />
              1-click Parent &amp; Roommate PDF
            </span>
          </div>
        </div>

        {/* Right Photo & Light Airy AI Verified Summary Card (NO dark green!) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="relative rounded-3xl overflow-hidden border border-[#E3E5DC] shadow-md bg-[#EFEFE7] aspect-[16/10]">
            <img
              src="https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1100&q=80"
              alt="Sunlit homely Melbourne student apartment"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#FCFBF8]/95 backdrop-blur-xs border border-[#E3E5DC] px-3 py-1 text-xs font-extrabold text-[#26322E] shadow-2xs">
              <Star className="h-3.5 w-3.5 fill-[#D98A3C] text-[#D98A3C]" />
              4.8 ★ Southbank &amp; CBD Stays
            </div>
          </div>

          {/* Light Eucalyptus Frosted Summary Card (Strictly light, cozy & legible!) */}
          <div className="rounded-2xl bg-[#EAF4F0] border border-[#C3DFD5] p-5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#2A6856]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#3D8B74] animate-pulse" />
                AI AGENT {snapshot.profile.aiAgentPhone} · VERIFIED SUMMARY READY
              </span>
              <Volume2 className="h-4 w-4 text-[#3D8B74] shrink-0" />
            </div>
            <p className="text-xs sm:text-[13px] font-semibold text-[#26322E] leading-relaxed">
              &ldquo;Stay with KA Southbank confirmed{" "}
              <span className="text-[#2A6856] font-extrabold">
                $395/wk all-bills-included
              </span>{" "}
              (+$22/wk Myki ={" "}
              <span className="underline decoration-[#3D8B74]/60">
                $417/wk True Living Cost
              </span>
              ). Standard RTBA bond, zero upfront holding fee.&rdquo;
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2: WHAT WE DO IN 3 SIMPLE VISUAL STEPS (Zero Guessing) */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#3D8B74]">
              Clear, Simple 3-Step Flow
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#26322E] mt-1">
              Exactly How Homivo Works For You
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("how-it-works")}
            className="text-xs sm:text-sm font-extrabold text-[#3D8B74] hover:underline inline-flex items-center gap-1"
          >
            See detailed Voice AI walkthrough
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              step: "STEP 1 · CREATE FREE PROFILE (60 SEC)",
              title: "Tell Us Your Uni, Budget & Roommates",
              desc: "Searching solo or splitting a flat with 2–4 friends? Set your budget and priority weights once—we suggest the best Melbourne suburbs near campus, Coles & trams.",
              img: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80",
              actionLabel: isOnboarded
                ? "Update My Profile →"
                : isSignedIn
                  ? "Complete My Profile →"
                  : "Sign Up & Create Profile →",
              target: "onboarding" as AppView,
            },
            {
              step: "STEP 2 · ONE COMMAND CALLS LANDLORDS",
              title: "Your AI Calls & Audits True Weekly Cost",
              desc: "Say “Inquire on top 5.” Your +61 3 AI Voice Agent calls agencies, checks hidden electricity/Wi-Fi & PTV Myki commute costs, and logs clean executive summaries.",
              img: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80",
              actionLabel: "Explore How Voice AI Calls →",
              target: "how-it-works" as AppView,
            },
            {
              step: "STEP 3 · SHARE PDF & CANCEL REJECTS",
              title: "Send Parent PDF · AI Declines the Rest",
              desc: "Export a clean A4 PDF comparison for parents or roommates—then tell your AI to politely call and cancel the properties you didn’t pick. Zero awkward calls.",
              img: "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=900&q=80",
              actionLabel: "View Shortlist & PDF Tools →",
              target: "shortlist" as AppView,
            },
          ].map((card) => (
            <div
              key={card.step}
              className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition"
            >
              <div>
                <div className="h-44 w-full bg-[#EFEFE7] overflow-hidden">
                  <img
                    src={card.img}
                    alt={card.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#3D8B74]">
                    {card.step}
                  </div>
                  <h3 className="text-lg font-extrabold text-[#26322E]">
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#576660] leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              </div>
              <div className="px-6 pb-5">
                <button
                  type="button"
                  onClick={() => onNavigate(card.target)}
                  className="text-xs font-extrabold text-[#3D8B74] hover:text-[#2A6856]"
                >
                  {card.actionLabel}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 3: PREVIEW OF TOP AI-SCORED MELBOURNE STAYS */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#26322E]">
              {isOnboarded
                ? `Top Matches Near ${campusLabel} for ${firstName}`
                : "Sample AI-Scored Stays Near Melbourne Universities"}
            </h2>
            <p className="text-xs sm:text-sm text-[#6E7E78]">
              Partnering across Stay with KA · Scape Living · Iglu Melbourne ·
              Domain · realestate.com.au
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("listings")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] hover:bg-[#DCECE5] border border-[#C3DFD5] px-4 py-2 text-xs font-extrabold text-[#2A6856] transition"
          >
            View All Matches
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {previewProperties.map((p) => (
            <div
              key={p.id}
              onClick={() => {
                onSelectProperty(p.id);
              }}
              className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] hover:border-[#9CCAB9] overflow-hidden cursor-pointer transition hover:shadow-md flex flex-col justify-between"
            >
              <div>
                <div className="relative h-48 bg-[#EFEFE7] overflow-hidden">
                  {p.imageUrl && (
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="rounded-full bg-[#FCFBF8]/95 px-2.5 py-1 text-[11px] font-extrabold text-[#26322E] shadow-2xs">
                      #{p.priorityRank} · {p.sourcePortal}
                    </span>
                    {p.isFeaturedPartner && (
                      <span className="rounded-full bg-[#FCF3E6] border border-[#ECD3B0] px-2.5 py-1 text-[10px] font-extrabold text-[#8D5218]">
                        Featured Partner
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#576660]">
                      {p.suburb} · {p.commuteMinutes}m to {campusLabel}
                    </span>
                    <span className="font-extrabold text-[#3D8B74]">
                      ★ {p.starRating.toFixed(1)} ({Math.round(p.matchScore)}%)
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#26322E] line-clamp-1">
                    {p.title}
                  </h3>
                  <p className="text-xs text-[#6E7E78] line-clamp-1">
                    {p.whyItFitsYou?.[0] ?? p.transitSummary}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-[#EFEFE7] flex items-center justify-between">
                <div>
                  <div className="text-base font-extrabold text-[#26322E]">
                    {formatAud(p.trueLivingCost.trueWeeklyTotal)}{" "}
                    <span className="text-xs font-semibold text-[#576660]">
                      / wk true cost
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#3D8B74]">
                    {formatAud(p.trueLivingCost.rentWeekly)} rent +{" "}
                    {formatAud(p.trueLivingCost.utilitiesWeekly)} bills +{" "}
                    {formatAud(p.trueLivingCost.transportWeekly)} Myki
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-xl bg-[#EAF4F0] px-3 py-1.5 text-xs font-extrabold text-[#2A6856]">
                  <PhoneCall className="h-3.5 w-3.5" />
                  Inspect
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
