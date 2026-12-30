"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { formatAud } from "@/lib/scoring";
import type { ShareLinkSummary } from "@/lib/share-links";
import { MELBOURNE_CAMPUSES, type WorkspaceSnapshot } from "@/lib/types";

type Props = {
  snapshot: WorkspaceSnapshot;
  onClose: () => void;
};

export default function ShareShortlistModal({ snapshot, onClose }: Props) {
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [links, setLinks] = useState<ShareLinkSummary[]>([]);

  const shortlisted = snapshot.allActiveEnquiries.filter(
    (p) => p.stage === "SHORTLISTED"
  );
  const items =
    shortlisted.length > 0 ? shortlisted : snapshot.topMatches.slice(0, 3);

  const campusShort =
    MELBOURNE_CAMPUSES.find((c) => c.id === snapshot.preferences.campus)
      ?.shortName ?? "Melbourne";
  const studentFirst = snapshot.profile.name.split(" ")[0] || "My";

  async function generateNewSecureLink() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": snapshot.workspaceId,
        },
        body: JSON.stringify({
          label: `${studentFirst}'s ${campusShort} Shortlist`,
          expiresInDays: 14,
        }),
      });
      const data = (await res.json()) as {
        created?: { sharePath: string; expiresAt: string };
        links?: ShareLinkSummary[];
        error?: string;
      };
      if (!res.ok || !data.created) {
        setError(data.error || "Could not create a secure share link.");
        return;
      }
      setSharePath(data.created.sharePath);
      setExpiresAt(data.created.expiresAt);
      if (data.links) setLinks(data.links);
    } catch {
      setError("Network error while creating share link.");
    } finally {
      setCreating(false);
      setLoading(false);
    }
  }

  useEffect(() => {
    void generateNewSecureLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.workspaceId]);

  async function handleRevoke(linkId: string) {
    setRevokingId(linkId);
    try {
      const res = await fetch("/api/share", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": snapshot.workspaceId,
        },
        body: JSON.stringify({ linkId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { links?: ShareLinkSummary[] };
        if (data.links) setLinks(data.links);
      }
    } finally {
      setRevokingId(null);
    }
  }

  const shareUrl =
    sharePath && typeof window !== "undefined"
      ? `${window.location.origin}${sharePath}`
      : sharePath ?? "";

  const shareMessage = `Hi! Here is ${studentFirst}'s read-only Melbourne accommodation shortlist for ${campusShort} (including True Weekly Living Cost with bills + Myki transit & AI verification reports): ${shareUrl}`;

  function handleCopy() {
    if (!shareUrl) return;
    void navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  function handleDownloadPdf() {
    if (!sharePath) return;
    window.open(`${sharePath}?pdf=1`, "_blank", "noopener,noreferrer");
  }

  const activeLinksCount = links.filter((l) => l.active).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#FCFBF8] shadow-2xl border border-[#E3E5DC] overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header — Light Eucalyptus Sage */}
        <div className="bg-[#EAF4F0] border-b border-[#C3DFD5] px-6 py-5 text-[#26322E] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#3D8B74] flex items-center justify-center">
              <Share2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#26322E]">
                Share Shortlist With Parents &amp; Roommates
              </h3>
              <p className="text-xs text-[#576660]">
                Secure revocable link or A4 PDF ({items.length}{" "}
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
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Preview of Included Properties */}
          <div className="rounded-2xl bg-[#F7F6F0] border border-[#E3E5DC] p-3.5 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#66756F]">
              Included in Read-Only Report ({items.length}{" "}
              {items.length === 1 ? "Property" : "Properties"}):
            </div>
            {items.map((p, i) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-bold text-[#26322E] truncate">
                  {i + 1}. {p.title} ({p.suburb})
                </span>
                <span className="font-extrabold text-[#2A6856] shrink-0">
                  {formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk true cost
                </span>
              </div>
            ))}
          </div>

          {/* Secure Revocable Share Link */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#576660] inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#3D8B74]" />
                <span>Revocable Read-Only Link (14-Day Expiry)</span>
              </label>
              <button
                type="button"
                disabled={creating}
                onClick={() => void generateNewSecureLink()}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3D8B74] hover:underline disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3 w-3 ${creating ? "animate-spin" : ""}`}
                />
                <span>New Link</span>
              </button>
            </div>

            {loading ? (
              <div className="rounded-xl border border-[#DCDCD0] bg-white px-3.5 py-2.5 text-xs text-[#66756F] flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3D8B74]" />
                <span>Minting cryptographic 256-bit share token...</span>
              </div>
            ) : error ? (
              <p className="rounded-xl bg-[#FFF6ED] border border-[#F2D3B3] px-3 py-2 text-xs font-semibold text-[#9A4E12]">
                {error}
              </p>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 rounded-xl border border-[#DCDCD0] bg-white px-3 py-2 text-xs font-medium text-[#26322E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3D8B74] hover:bg-[#327662] px-3.5 py-2 text-xs font-bold text-white transition shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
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
                <p className="text-[11px] text-[#66756F]">
                  Your personal phone, email, and workspace ID are hidden on
                  this link.
                  {expiresAt
                    ? ` Expires ${new Date(expiresAt).toLocaleDateString("en-AU", { month: "short", day: "numeric" })}.`
                    : ""}
                </p>
              </>
            )}
          </div>

          {/* Quick Share Channels */}
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={
                shareUrl
                  ? `https://wa.me/?text=${encodeURIComponent(shareMessage)}`
                  : "#"
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C3DFD5] bg-[#EAF4F0] hover:bg-[#DCEEE7] px-3.5 py-2.5 text-xs font-bold text-[#1E5242] transition"
            >
              <MessageCircle className="h-4 w-4 text-[#3D8B74]" />
              Send on WhatsApp
            </a>

            <a
              href={
                shareUrl
                  ? `mailto:?subject=${encodeURIComponent(
                      `${studentFirst}'s Melbourne Accommodation Shortlist (${campusShort})`
                    )}&body=${encodeURIComponent(shareMessage)}`
                  : "#"
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCDCD0] bg-[#F7F6F0] hover:bg-[#EFEFE7] px-3.5 py-2.5 text-xs font-bold text-[#26322E] transition"
            >
              <Mail className="h-4 w-4 text-[#3D8B74]" />
              Send via Email
            </a>
          </div>

          {/* Active & Revoked Links Manager */}
          {links.length > 0 && (
            <div className="rounded-2xl bg-[#F7F6F0] border border-[#E3E5DC] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[#66756F]">
                <span className="inline-flex items-center gap-1">
                  <Link2 className="h-3.5 w-3.5 text-[#3D8B74]" />
                  Active Share Links ({activeLinksCount})
                </span>
                <span>Views</span>
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {links.slice(0, 5).map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#E3E5DC] px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#26322E] truncate">
                        {link.tokenPrefix}…{" "}
                        <span
                          className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                            link.active
                              ? "bg-[#EAF4F0] text-[#2A6856]"
                              : "bg-[#EFEFE7] text-[#73827C]"
                          }`}
                        >
                          {link.active ? "Active" : "Revoked"}
                        </span>
                      </p>
                      <p className="text-[10px] text-[#73827C]">
                        Created{" "}
                        {new Date(link.createdAt).toLocaleDateString("en-AU", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-[#576660]">
                        {link.viewCount}
                      </span>
                      {link.active && (
                        <button
                          type="button"
                          disabled={revokingId === link.id}
                          onClick={() => void handleRevoke(link.id)}
                          title="Revoke link immediately"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F2D3B3] bg-[#FFF6ED] hover:bg-[#FCE8D2] px-2 py-1 text-[10px] font-bold text-[#9A4E12] transition"
                        >
                          {revokingId === link.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Primary PDF Report Action */}
          <div className="pt-2 border-t border-[#EFEFE7] flex flex-wrap items-center justify-between gap-2">
            {sharePath ? (
              <a
                href={sharePath}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#3D8B74] hover:underline"
              >
                Preview Shared Web Report
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="text-xs text-[#73827C]">Generating link...</span>
            )}

            <button
              type="button"
              disabled={!sharePath}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 rounded-full bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-50 px-5 py-2.5 text-xs font-extrabold text-white shadow-2xs transition"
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
