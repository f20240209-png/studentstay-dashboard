"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  Bot,
  CheckCircle2,
  ExternalLink,
  FileText,
  MapPin,
  PhoneCall,
  PhoneOff,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import type { ScoredProperty } from "@/lib/types";

type Props = {
  property: ScoredProperty;
  groupSize: number;
  isGroupSearch: boolean;
  busy: boolean;
  onClose: () => void;
  onToggleShortlist: (id: string) => Promise<void>;
  onQuickInquire: (id: string) => Promise<void>;
  onQuickCancel: (id: string) => Promise<void>;
  onOpenLiveVoice: (
    property: ScoredProperty,
    mode: "OUTBOUND_ENQUIRY" | "INBOUND_CALLBACK" | "OUTBOUND_CANCELLATION"
  ) => void;
};

export default function PropertyReportDrawer({
  property,
  groupSize,
  isGroupSearch,
  busy,
  onClose,
  onToggleShortlist,
  onQuickInquire,
  onQuickCancel,
  onOpenLiveVoice,
}: Props) {
  // Report-First UX: Transcript stays tucked in the optional secondary tab until requested!
  const [tab, setTab] = useState<"report" | "transcript">("report");
  const report = property.report;
  const showSplit = isGroupSearch && groupSize > 1 && property.entireProperty;

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] flex justify-end">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                  #{property.priorityRank} Match · {property.sourcePortal}
                </span>
                {property.isFeaturedPartner && (
                  <span className="text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                    {property.sponsorBadge ?? "Featured Partner"}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-2">
                {property.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {property.address} · {property.transitSummary}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Tabs — Clean Report by default; Transcript optional */}
          <div className="flex items-center gap-5 mt-5 border-b border-slate-100 -mb-4">
            <button
              type="button"
              onClick={() => setTab("report")}
              className={`pb-3 text-sm font-semibold border-b-2 transition ${
                tab === "report"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              AI Property Report
            </button>
            <button
              type="button"
              onClick={() => setTab("transcript")}
              className={`pb-3 text-sm font-semibold border-b-2 transition flex items-center gap-1.5 ${
                tab === "transcript"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Optional Call Transcript
              {report?.transcriptTurns?.length ? (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[11px] text-slate-600">
                  {report.transcriptTurns.length}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === "report" ? (
            <>
              {/* Real Property Photo Gallery Preview */}
              {property.imageUrl && (
                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-52 relative">
                  <img
                    src={property.imageUrl}
                    alt={property.title}
                    className="w-full h-full object-cover"
                  />
                  {property.isLiveListing && (
                    <span className="absolute bottom-3 left-3 rounded-lg bg-slate-950/80 text-white px-2.5 py-1 text-[11px] font-semibold">
                      Live Listing Photo · {property.referenceCode}
                    </span>
                  )}
                </div>
              )}

              {/* Price + Star Rating Summary */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 font-medium">
                    {showSplit
                      ? `Per-Person Split (÷ ${groupSize} People)`
                      : report
                        ? "AI-Verified Total Weekly Cost"
                        : "Estimated Weekly Cost"}
                  </div>
                  <div className="text-3xl font-extrabold text-slate-900 mt-0.5">
                    {showSplit
                      ? formatAud(
                          property.perPersonWeeklyCost ??
                            Math.round(property.effectiveWeeklyRent / groupSize)
                        )
                      : formatAud(
                          property.totalWeeklyCost ?? property.effectiveWeeklyRent
                        )}
                    <span className="text-sm font-normal text-slate-500">
                      {showSplit ? " / week each" : " / week"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {showSplit
                      ? `Whole ${property.bedroomsCount}BR/${property.bathroomsCount}BA Flat: ${formatAud(
                          property.totalWeeklyCost ?? property.effectiveWeeklyRent
                        )}/wk · Bond: ${formatAud(property.bond)} (${formatAud(
                          Math.round(property.bond / groupSize)
                        )} each)`
                      : `Bond: ${formatAud(property.bond)} · Available ${property.availableFrom}`}
                  </div>
                </div>

                <div className="text-right">
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5">
                    <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                    <span className="text-xl font-extrabold text-slate-900">
                      {property.starRating.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-500">/ 5.0</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Weighted Match: <strong>{property.matchScore}%</strong>
                  </div>
                </div>
              </div>

              {/* True Weekly Living Cost Breakdown */}
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-800">
                    True Weekly Living Cost (Rent + Bills + Myki)
                  </span>
                  <span className="text-base font-extrabold text-indigo-700">
                    {formatAud(property.trueLivingCost.trueWeeklyTotal)}/wk
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-white border border-indigo-100 p-2.5">
                    <div className="text-[11px] text-slate-500">Weekly Rent</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {formatAud(property.trueLivingCost.rentWeekly)}/wk
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-indigo-100 p-2.5">
                    <div className="text-[11px] text-slate-500">Utilities/Wi-Fi</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {property.trueLivingCost.utilitiesWeekly === 0
                        ? "$0 (Included)"
                        : `+$${property.trueLivingCost.utilitiesWeekly}/wk`}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-indigo-100 p-2.5">
                    <div className="text-[11px] text-slate-500">PTV Myki Pass</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {property.trueLivingCost.transportWeekly === 0
                        ? "$0 (Walk/Free)"
                        : `+$${property.trueLivingCost.transportWeekly}/wk`}
                    </div>
                  </div>
                </div>
              </div>

              {/* Personalized Why It Fits You Block */}
              {property.whyItFitsYou && property.whyItFitsYou.length > 0 && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                    Why This Property Fits Your Profile &amp; Weights
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-800">
                    {property.whyItFitsYou.map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.2" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Victorian Tenancy & Scam Shield Alerts */}
              {property.vicTenancyAlerts.length > 0 && (
                <div className="space-y-2">
                  {property.vicTenancyAlerts.map((alert, i) => {
                    const isCritical = alert.startsWith("CRITICAL");
                    return (
                      <div
                        key={i}
                        className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                          isCritical
                            ? "bg-rose-50 border-rose-200 text-rose-800"
                            : "bg-amber-50 border-amber-200 text-amber-900"
                        }`}
                      >
                        {isCritical ? (
                          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                        )}
                        <span>{alert}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Executive AI Voice Report */}
              {report ? (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bot className="h-5 w-5 text-blue-600" />
                      <h3 className="text-sm font-bold text-slate-900">
                        {report.headline}
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-blue-700 bg-white border border-blue-200 px-2 py-0.5 rounded-md">
                      {report.callDurationSec}s Call
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {report.executiveSummary}
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {report.verifiedFacts.map((f) => (
                      <div
                        key={f.label}
                        className="rounded-xl bg-white border border-slate-200/80 p-3"
                      >
                        <div className="text-[11px] text-slate-500">{f.label}</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1">
                          {f.verifiedByCall && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          )}
                          {f.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {report.pros.length > 0 && (
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1.5">
                        Verified Strengths
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700">
                        {report.pros.map((p, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-emerald-600 font-bold">✓</span>
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {report.watchouts.length > 0 && (
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1.5">
                        Points to Watch
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700">
                        {report.watchouts.map((w, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-amber-600 font-bold">•</span>
                            <span>{w}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 p-5 text-center space-y-3">
                  <Sparkles className="h-6 w-6 text-blue-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-900">
                    Not Inquired Yet — Let Your AI Agent Call {property.agencyName}
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Tell the Master Agent <em>&ldquo;Inquire on #{property.priorityRank}&rdquo;</em> (or run a live two-way voice call right now) to verify utilities, bond, and inspection availability without filling any portal forms.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onQuickInquire(property.id)}
                      className="rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Auto-Enquire &amp; Generate Report
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLiveVoice(property, "OUTBOUND_ENQUIRY")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
                    >
                      <PhoneCall className="h-3.5 w-3.5 text-emerald-600" />
                      Test Live Voice Call
                    </button>
                  </div>
                </div>
              )}

              {/* Weighted Score Breakdown */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  How Your Custom Weights Scored This Property
                </h3>
                {(
                  [
                    ["Budget & All-In Value", property.scoreBreakdown.budget],
                    [
                      `Campus Commute (${property.commuteMinutes} min)`,
                      property.scoreBreakdown.location,
                    ],
                    ["Bills & Wi-Fi Certainty", property.scoreBreakdown.bills],
                    ["Room, Ensuite & Furnishing", property.scoreBreakdown.roomAndBath],
                    ["Move-In & Lease Fit", property.scoreBreakdown.lease],
                  ] as const
                ).map(([label, val]) => (
                  <div
                    key={label}
                    className="grid grid-cols-[175px_1fr_36px] items-center gap-3 text-xs"
                  >
                    <span className="text-slate-600">{label}</span>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                    <span className="text-right font-semibold text-slate-800">
                      {val}
                    </span>
                  </div>
                ))}
              </div>

              {/* Real Listing Description Excerpt */}
              {property.rawDescription && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Live Listing Description ({property.sourcePortal})
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line line-clamp-5">
                    {property.rawDescription}
                  </p>
                </div>
              )}

              {/* Amenities & External Portal Link */}
              <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div>
                  <strong>Agency:</strong> {property.agencyName} ({property.agentContactName} ·{" "}
                  {property.agencyPhone})
                </div>
                <a
                  href={property.listingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                >
                  View on {property.sourcePortal}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </>
          ) : (
            /* Optional Secondary Transcript Tab */
            <div className="space-y-4">
              {report?.transcriptTurns?.length ? (
                <>
                  <div className="rounded-xl bg-slate-100 px-4 py-2.5 text-xs text-slate-600 flex items-center justify-between">
                    <span>
                      Recorded AI Voice Call with <strong>{property.agencyName}</strong>
                    </span>
                    <span>Ref: {property.referenceCode}</span>
                  </div>
                  <div className="space-y-3">
                    {report.transcriptTurns.map((t, idx) => (
                      <div
                        key={idx}
                        className={`rounded-2xl p-3.5 text-xs leading-relaxed ${
                          t.speaker === "AI_AGENT"
                            ? "bg-blue-50 border border-blue-200 text-slate-800"
                            : "bg-white border border-slate-200 text-slate-700"
                        }`}
                      >
                        <div className="font-bold text-slate-900 mb-1 flex items-center justify-between">
                          <span>{t.speakerName}</span>
                          <span className="text-slate-400 font-normal">
                            {t.timestamp}
                          </span>
                        </div>
                        <p>{t.text}</p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">
                  No voice conversation recorded for this property yet. Trigger an AI inquiry or live voice call first.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLiveVoice(property, "OUTBOUND_ENQUIRY")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <PhoneCall className="h-3.5 w-3.5 text-emerald-600" />
              Live Call Simulator
            </button>

            {property.stage !== "CANCELLED_BY_AI" && property.stage !== "RECOMMENDED" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onQuickCancel(property.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                AI Cancel Enquiry
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onToggleShortlist(property.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition ${
              property.stage === "SHORTLISTED"
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            <BookmarkCheck className="h-4 w-4" />
            {property.stage === "SHORTLISTED" ? "Shortlisted Finalist ✓" : "Shortlist Finalist"}
          </button>
        </div>
      </div>
    </div>
  );
}
