"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Star,
  TramFront,
  Users,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import { MELBOURNE_CAMPUSES, type WorkspaceSnapshot } from "@/lib/types";
import HomeyLogo from "./homey-logo";

type Props = {
  snapshot: WorkspaceSnapshot;
  autoPrint?: boolean;
};

export default function SharedShortlistReport({
  snapshot,
  autoPrint = false,
}: Props) {
  const [copied, setCopied] = useState(false);

  const shortlisted = snapshot.allActiveEnquiries.filter(
    (p) => p.stage === "SHORTLISTED"
  );
  const propertiesToShow =
    shortlisted.length > 0 ? shortlisted : snapshot.topMatches.slice(0, 3);
  const isFallbackTop3 = shortlisted.length === 0;

  const campusName =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.name ?? "Melbourne University";
  const campusShort =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.shortName ?? "Campus";

  const isGroup =
    snapshot.preferences.searchMode === "group" &&
    (snapshot.preferences.groupSize ?? 1) > 1;
  const groupSize = isGroup ? snapshot.preferences.groupSize : 1;
  const studentName = snapshot.profile.name || "Student";

  useEffect(() => {
    if (!autoPrint) return;
    const timer = setTimeout(() => {
      window.print();
    }, 650);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  function copyLink() {
    if (typeof window === "undefined") return;
    const cleanUrl = `${window.location.origin}/share/${snapshot.workspaceId}`;
    void navigator.clipboard.writeText(cleanUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  return (
    <div className="min-h-screen bg-[#F7F6F0] py-6 px-4 sm:px-8 text-[#26322E]">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Interactive Action Bar (Hidden when saving as PDF!) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FCFBF8] border border-[#E3E5DC] px-5 py-3.5 shadow-2xs">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#576660] hover:text-[#3D8B74]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Homivo Workspace
          </a>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5D8CE] bg-white hover:bg-[#EFEFE7] px-3.5 py-2 text-xs font-bold text-[#26322E] transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#3D8B74]" />
                  Link Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#3D8B74]" />
                  Copy Link for Parents / Roommates
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3D8B74] hover:bg-[#327662] px-4 py-2 text-xs font-extrabold text-white shadow-2xs transition"
            >
              <Download className="h-3.5 w-3.5" />
              Save / Download PDF Report
            </button>
          </div>
        </div>

        {/* Report Header Banner — Light Eucalyptus Sage & Warm Cream */}
        <div className="print-break-avoid rounded-3xl bg-[#EAF4F0] border border-[#C3DFD5] text-[#26322E] p-6 sm:p-8 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <HomeyLogo size="sm" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#2A6856]">
                  · Shared Housing Shortlist Report
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#26322E]">
                {studentName}&apos;s Melbourne Accommodation{" "}
                {isFallbackTop3 ? "Top 3 Recommendations" : "Shortlist"}
              </h1>
              <p className="text-xs sm:text-sm text-[#576660] max-w-2xl">
                Prepared for parents, family &amp; co-tenants — comparing verified weekly rent,{" "}
                <strong className="text-[#26322E]">True Weekly Living Cost (Rent + Utilities + PTV Myki Transit)</strong>, college commute, and AI Voice Agent verification notes.
              </p>
            </div>

            <div className="rounded-2xl bg-[#FCFBF8] border border-[#C3DFD5] px-4 py-3 text-xs space-y-1">
              <div className="font-bold text-[#2A6856] flex items-center gap-1.5">
                <GraduationCap className="h-4 w-4 text-[#3D8B74]" />
                {campusName}
              </div>
              <div className="text-[#26322E] flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#3D8B74]" />
                {isGroup
                  ? `Group Share (${groupSize} People) · Max $${snapshot.preferences.maxWeeklyBudget}/wk each`
                  : `Solo Search · Max $${snapshot.preferences.maxWeeklyBudget}/wk`}
              </div>
              <div className="text-[#576660]">
                Target Move-In: {snapshot.preferences.preferredMoveIn}
              </div>
            </div>
          </div>
        </div>

        {/* Executive Comparison Matrix */}
        <div className="print-break-avoid rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
              Side-by-Side Cost &amp; Commute Comparison ({propertiesToShow.length}{" "}
              {propertiesToShow.length === 1 ? "Property" : "Properties"})
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Includes True Weekly Living Cost
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-white">
                  <th className="p-4 font-bold text-slate-500">Property</th>
                  <th className="p-4 font-bold text-slate-500">Match Rating</th>
                  <th className="p-4 font-bold text-slate-500">
                    {isGroup ? "Rent / Person" : "Weekly Rent"}
                  </th>
                  <th className="p-4 font-bold text-slate-500">
                    Bills + Myki Transit
                  </th>
                  <th className="p-4 font-extrabold text-blue-700">
                    True Living Cost
                  </th>
                  <th className="p-4 font-bold text-slate-500">
                    Commute to {campusShort}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {propertiesToShow.map((p) => (
                  <tr key={p.id}>
                    <td className="p-4">
                      <div className="font-extrabold text-slate-900">
                        {p.title}
                      </div>
                      <div className="text-xs text-slate-500">
                        {p.address} · {p.sourcePortal}
                      </div>
                    </td>
                    <td className="p-4 font-extrabold text-amber-600 whitespace-nowrap">
                      {p.starRating.toFixed(1)} ★ ({Math.round(p.matchScore)}%)
                    </td>
                    <td className="p-4 font-bold text-slate-800 whitespace-nowrap">
                      {formatAud(p.trueLivingCost.rentWeekly)}/wk
                      {isGroup && p.entireProperty && (
                        <span className="block text-[11px] font-normal text-slate-400">
                          ({formatAud(p.effectiveWeeklyRent)} flat ÷ {groupSize})
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-xs text-slate-600">
                      <div>
                        Bills:{" "}
                        <strong>
                          {p.trueLivingCost.utilitiesWeekly === 0
                            ? "$0 (Incl.)"
                            : `~$${p.trueLivingCost.utilitiesWeekly}/wk`}
                        </strong>
                      </div>
                      <div>
                        Myki:{" "}
                        <strong>
                          {p.trueLivingCost.transportWeekly === 0
                            ? "$0 (Walk/Free)"
                            : `~$${p.trueLivingCost.transportWeekly}/wk`}
                        </strong>
                      </div>
                    </td>
                    <td className="p-4 font-extrabold text-blue-700 text-base whitespace-nowrap">
                      {formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk
                    </td>
                    <td className="p-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {p.commuteMinutes} mins ({p.suburb})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detailed Property Cards for Parents & Roommates */}
        <div className="space-y-5">
          {propertiesToShow.map((p, index) => (
            <section
              key={p.id}
              className="print-break-avoid rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs"
            >
              <div className="grid md:grid-cols-[260px_1fr]">
                {p.imageUrl ? (
                  <div className="h-52 md:h-full bg-slate-100">
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-44 md:h-full bg-gradient-to-br from-[#0f1f38] to-blue-700 p-5 text-white flex flex-col justify-end">
                    <span className="text-xs font-bold uppercase text-blue-200">
                      {p.sourcePortal}
                    </span>
                    <span className="text-lg font-extrabold mt-1">
                      {p.suburb}
                    </span>
                  </div>
                )}

                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-lg bg-slate-900 text-white px-2.5 py-0.5">
                          Option #{index + 1}
                        </span>
                        <span className="rounded-lg bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5">
                          {p.sourcePortal}
                        </span>
                        {p.isFeaturedPartner && (
                          <span className="rounded-lg bg-amber-100 text-amber-900 px-2.5 py-0.5">
                            Featured Partner
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900 mt-2">
                        {p.title}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3.5 w-3.5" />
                        {p.address} ·{" "}
                        <TramFront className="h-3.5 w-3.5 ml-1 text-blue-600" />
                        {p.commuteMinutes}m to {campusShort}
                      </p>
                    </div>

                    <div className="text-right">
                      <div className="inline-flex items-center gap-1 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1">
                        <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                        <span className="text-base font-extrabold text-slate-900">
                          {p.starRating.toFixed(1)}
                        </span>
                        <span className="text-xs text-slate-500">
                          ({Math.round(p.matchScore)}%)
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Bond: {formatAud(p.bond)} · Avail {p.availableFrom}
                      </div>
                    </div>
                  </div>

                  {/* True Weekly Living Cost Strip */}
                  <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 p-3.5 grid sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">
                        {isGroup && p.entireProperty ? "Rent / Person" : "Base Weekly Rent"}
                      </span>
                      <strong className="text-slate-900 text-sm">
                        {formatAud(p.trueLivingCost.rentWeekly)}/wk
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Utilities &amp; Wi-Fi
                      </span>
                      <strong className="text-slate-900 text-sm">
                        {p.trueLivingCost.utilitiesWeekly === 0
                          ? "$0 (Included)"
                          : `~$${p.trueLivingCost.utilitiesWeekly}/wk`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        PTV Myki Transport
                      </span>
                      <strong className="text-slate-900 text-sm">
                        {p.trueLivingCost.transportWeekly === 0
                          ? "$0 (Walk/Free Tram)"
                          : `~$${p.trueLivingCost.transportWeekly}/wk`}
                      </strong>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-blue-700 font-bold block">
                        True Weekly Cost
                      </span>
                      <strong className="text-blue-800 text-base font-extrabold">
                        {formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk
                      </strong>
                    </div>
                  </div>

                  {/* Why It Fits + AI Call Verification */}
                  <div className="grid sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <div className="font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                        Why It Fits {studentName.split(" ")[0]}
                      </div>
                      <ul className="space-y-1 text-slate-700">
                        {(p.whyItFitsYou ?? []).map((reason, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                      <div className="font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                        AI Agent Verification Note
                      </div>
                      <p className="text-slate-700 leading-relaxed">
                        {p.report
                          ? `${p.report.headline} — ${p.report.executiveSummary}`
                          : `Agency: ${p.agencyName} (${p.agentContactName}). Ready for AI Voice Agent inquiry.`}
                      </p>
                      <a
                        href={p.listingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="no-print inline-flex items-center gap-1 font-bold text-blue-600 hover:underline mt-2"
                      >
                        Open Listing on {p.sourcePortal}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>

        {/* Print Footer */}
        <footer className="text-center text-xs text-slate-400 py-4">
          Generated by Homivo · Your Personal AI Voice Housing Agent for Melbourne · 100% Free Shortlist Report
        </footer>
      </div>
    </div>
  );
}
