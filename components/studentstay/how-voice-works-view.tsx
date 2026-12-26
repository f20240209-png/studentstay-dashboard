"use client";

import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Mic,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  ShieldCheck,
} from "lucide-react";
import type { ScoredProperty, WorkspaceSnapshot } from "@/lib/types";
import type { AppView } from "./persistent-navbar";

type Props = {
  snapshot: WorkspaceSnapshot;
  onNavigate: (view: AppView) => void;
  onTryLiveVoiceCall: (
    property: ScoredProperty,
    mode: "OUTBOUND_ENQUIRY" | "INBOUND_CALLBACK" | "OUTBOUND_CANCELLATION"
  ) => void;
};

export default function HowVoiceWorksView({
  snapshot,
  onNavigate,
  onTryLiveVoiceCall,
}: Props) {
  const sampleProp = snapshot.topMatches[0];
  const isOnboarded = snapshot.profile.onboarded;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-10 space-y-10">
      {/* Warm Light Header */}
      <div className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-7 sm:p-10 flex flex-wrap items-center justify-between gap-6 shadow-2xs">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3.5 py-1 text-xs font-extrabold text-[#2A6856]">
            <Mic className="h-3.5 w-3.5" />
            HOW YOUR +61 3 AI VOICE AGENT WORKS
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#26322E] leading-tight">
            You Never Fill Repetitive Forms or Make Awkward Landlord Calls Again.
          </h1>
          <p className="text-sm sm:text-base text-[#576660] leading-relaxed">
            Every Homivo profile comes with a dedicated Melbourne{" "}
            <strong className="text-[#26322E]">
              {snapshot.profile.aiAgentPhone}
            </strong>{" "}
            voice number. Here is exactly what happens behind the scenes—and
            where you stay 100% in control.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          {sampleProp && (
            <button
              type="button"
              onClick={() => onTryLiveVoiceCall(sampleProp, "OUTBOUND_ENQUIRY")}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3D8B74] hover:bg-[#327662] px-5 py-3.5 text-sm font-extrabold text-white shadow-2xs transition"
            >
              <PhoneCall className="h-4 w-4" />
              Test Live 2-Way AI Call Now
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onNavigate(isOnboarded ? "listings" : "onboarding")
            }
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#EFEFE7] hover:bg-[#E4E5DC] px-5 py-3.5 text-sm font-bold text-[#26322E] transition"
          >
            {isOnboarded ? "Go to My Matches" : "Create Free Profile"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 4 Clear Capabilities Grid */}
      <div className="grid md:grid-cols-2 gap-6">
        {[
          {
            icon: ShieldCheck,
            badge: "1 · PRIVACY SHIELD",
            title: "Your Personal Phone Number Stays Private",
            body: "When you enquire on 10 properties across realestate.com.au, Domain, or housing portals, agencies normally call you back at random hours. Homivo submits your dedicated +61 3 AI Agent number instead—zero spam on your mobile.",
            example: `Assigned AI Line: ${snapshot.profile.aiAgentPhone}`,
          },
          {
            icon: PhoneIncoming,
            badge: "2 · OUTBOUND & INBOUND CALLS",
            title: "Interrogates Landlords on the Fine Print",
            body: "Your AI Voice Agent asks the questions listings hide: Are electricity, water & Wi-Fi actually bundled? Is the bond lodged safely with the Victorian RTBA? Is your exact move-in date open? It blocks illegal upfront PayID deposit demands automatically.",
            example:
              "“Confirmed $395/wk includes Wi-Fi & utilities; 4-week RTBA bond; video tour open Thursday.”",
          },
          {
            icon: Calculator,
            badge: "3 · TRUE WEEKLY LIVING COST",
            title: "Reveals Rent + Bills + PTV Myki Commute",
            body: "A cheap room 35 minutes away with unbundled bills often costs more than an all-inclusive inner-city stay. Under every property card, toggle True Weekly Living Cost to compare your real all-in weekly spend.",
            example:
              "$395/wk Base Rent + $0/wk Bills + $22/wk PTV Myki = $417/wk True Cost",
          },
          {
            icon: PhoneOff,
            badge: "4 · ZERO AWKWARD REJECTIONS",
            title: "Politely Calls & Cancels the Rooms You Don’t Pick",
            body: "Inquired on 10 properties and shortlisted your top 2? Saying “no” to 8 real estate agents is awkward. Tell your Master AI Agent “Cancel the other 8 properties”—it places polite thank-you-and-decline calls and removes you from follow-up lists.",
            example:
              "Command: “Keep #1 and #2 shortlisted, and cancel the rest for me.”",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.badge}
              className="rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 sm:p-7 space-y-3 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3 py-1 text-[11px] font-extrabold text-[#2A6856]">
                  {item.badge}
                </span>
                <div className="h-10 w-10 rounded-2xl bg-[#EAF4F0] text-[#3D8B74] flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <h2 className="text-lg font-extrabold text-[#26322E]">
                {item.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#576660] leading-relaxed">
                {item.body}
              </p>
              <div className="rounded-xl bg-[#F4F3EC] border border-[#E3E5DC] px-3.5 py-2.5 text-xs font-bold text-[#2A6856]">
                {item.example}
              </div>
            </div>
          );
        })}
      </div>

      {/* Human-in-the-Loop Guarantee */}
      <div className="rounded-3xl bg-[#EAF4F0] border border-[#C3DFD5] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2A6856]">
            <CheckCircle2 className="h-4 w-4" />
            You Stay In Control — Zero Payment Details Ever
          </div>
          <p className="text-xs sm:text-sm text-[#26322E] leading-relaxed">
            Your AI never signs a lease or pays a cent—we don&apos;t even ask
            for card details. It gathers verified facts, transcripts (tucked
            cleanly away unless you want to read them), and downsides so you,
            your roommates, and your parents can decide with confidence.
          </p>
        </div>
        {sampleProp && (
          <button
            type="button"
            onClick={() =>
              onTryLiveVoiceCall(sampleProp, "OUTBOUND_CANCELLATION")
            }
            className="rounded-2xl bg-[#FCFBF8] hover:bg-white border border-[#C3DFD5] px-4 py-2.5 text-xs font-extrabold text-[#2A6856] transition"
          >
            Preview Polite AI Rejection Call →
          </button>
        )}
      </div>
    </div>
  );
}
