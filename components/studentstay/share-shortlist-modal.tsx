"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MessageCircle,
  Share2,
  X,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import { MELBOURNE_CAMPUSES, type WorkspaceSnapshot } from "@/lib/types";

type Props = {
  snapshot: WorkspaceSnapshot;
  onClose: () => void;
};

export default function ShareShortlistModal({ snapshot, onClose }: Props) {
  const [copied, setCopied] = useState(false);

  const shortlisted = snapshot.allActiveEnquiries.filter(
    (p) => p.stage === "SHORTLISTED"
  );
  const items =
    shortlisted.length > 0 ? shortlisted : snapshot.topMatches.slice(0, 3);

  const sharePath = `/share/${snapshot.workspaceId}`;
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${sharePath}`
      : sharePath;

  const campusShort =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.shortName ?? "Melbourne";
  const studentFirst = snapshot.profile.name.split(" ")[0] || "My";

  const shareMessage = `Hi! Here is ${studentFirst}'s Melbourne accommodation shortlist for ${campusShort} (including True Weekly Living Cost with bills + Myki transit & AI verification reports): ${shareUrl}`;

  function handleCopy() {
    void navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  function handleDownloadPdf() {
    window.open(`${sharePath}?pdf=1`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#FCFBF8] shadow-2xl border border-[#E3E5DC] overflow-hidden">
        {/* Header — Light Eucalyptus Sage (Zero Dark Green/Navy) */}
        <div className="bg-[#EAF4F0] border-b border-[#C3DFD5] px-6 py-5 text-[#26322E] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#3D8B74] flex items-center justify-center">
              <Share2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#26322E]">
                Share Shortlist With Parents &amp; Roommates
              </h3>
              <p className="text-xs text-[#576660]">
                Read-only link or A4 PDF Report ({items.length}{" "}
                {shortlisted.length > 0 ? "shortlisted finalists" : "top matches"})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#576660] hover:bg-white/70 hover:text-[#26322E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Preview of Included Properties */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Included in Report ({items.length}{" "}
              {items.length === 1 ? "Property" : "Properties"}):
            </div>
            {items.map((p, i) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-bold text-slate-800 truncate">
                  {i + 1}. {p.title} ({p.suburb})
                </span>
                <span className="font-extrabold text-blue-700 shrink-0">
                  {formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk true cost
                </span>
              </div>
            ))}
          </div>

          {/* Copyable Share Link */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Read-Only Shareable Link (No Login Required for Parents/Friends)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-blue-600 px-3.5 py-2 text-xs font-bold text-white transition shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick Share Channels + PDF Export */}
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2.5 text-xs font-bold text-emerald-800 transition"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              Send on WhatsApp
            </a>

            <a
              href={`mailto:?subject=${encodeURIComponent(
                `${studentFirst}'s Melbourne Accommodation Shortlist (${campusShort})`
              )}&body=${encodeURIComponent(shareMessage)}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition"
            >
              <Mail className="h-4 w-4 text-blue-600" />
              Send via Email
            </a>
          </div>

          {/* Primary PDF Report Action */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <a
              href={sharePath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
            >
              Preview Shared Web Report
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition"
            >
              <Download className="h-4 w-4" />
              Download / Save PDF Report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
