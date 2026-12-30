"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";

function getBrowserWorkspaceId(): string {
  if (typeof window === "undefined") return "melbourne-demo-session";
  return (
    window.localStorage.getItem("studentstay_workspace_id") ||
    "melbourne-demo-session"
  );
}

export default function PrivacyControlsClient({
  signedInEmail,
}: {
  signedInEmail: string | null;
}) {
  const [exportBusy, setExportBusy] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [confirmText, setConfirmText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleExport() {
    setExportBusy(true);
    setExportMessage(null);
    setExportError(null);
    try {
      const wid = getBrowserWorkspaceId();
      const res = await fetch("/api/privacy/export?download=1", {
        method: "GET",
        headers: { "x-workspace-id": wid },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Unable to export data.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `homivo-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMessage(
        "Your personal data export (JSON) has been downloaded."
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Export failed. Please try again."
      );
    } finally {
      setExportBusy(false);
    }
  }

  async function handleDelete() {
    if (confirmText.trim() !== "DELETE MY DATA") return;
    setDeleteBusy(true);
    setDeleteMessage(null);
    setDeleteError(null);
    try {
      const wid = getBrowserWorkspaceId();
      const res = await fetch("/api/privacy/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": wid,
        },
        body: JSON.stringify({ confirm: "DELETE MY DATA" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Unable to delete data.");
      }
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("studentstay_workspace_id");
      }
      setConfirmText("");
      setDeleteMessage(
        data.message ??
          "Your Homivo profile, enquiries, voice transcripts, and share links have been permanently deleted."
      );
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Deletion failed. Please try again."
      );
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#C3DFD5] bg-[#EAF4F0]/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#2A6856]">
              <ShieldCheck className="h-4 w-4" />
              APP 12 · Access &amp; Portability
            </div>
            <h2 className="text-lg font-extrabold text-[#26322E]">
              Download a Copy of Your Data
            </h2>
            <p className="text-sm text-[#576660]">
              {signedInEmail
                ? `Signed in as ${signedInEmail}. `
                : "Guest session active. "}
              Export your profile, priority weights, property enquiries, voice
              call reports, chat history, and share link metadata as a portable
              JSON file.
            </p>
          </div>
          <button
            type="button"
            disabled={exportBusy}
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2.5 text-xs font-extrabold text-white shadow-2xs transition disabled:opacity-60"
          >
            {exportBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Export My Data (.json)</span>
          </button>
        </div>

        {exportMessage && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-white border border-[#C3DFD5] px-4 py-2 text-xs font-bold text-[#2A6856]">
            <CheckCircle2 className="h-4 w-4" />
            <span>{exportMessage}</span>
          </div>
        )}
        {exportError && (
          <div className="mt-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2 text-xs font-bold text-[#991B1B]">
            {exportError}
          </div>
        )}
      </div>

      <div className="rounded-3xl border border-[#F2C9C2] bg-[#FFF8F6] p-6 space-y-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#9A3412]">
            <AlertTriangle className="h-4 w-4" />
            APP 11 &amp; 13 · Permanent Erasure
          </div>
          <h2 className="text-lg font-extrabold text-[#26322E]">
            Delete My Data &amp; Revoke Share Links
          </h2>
          <p className="text-sm text-[#576660]">
            Permanently deletes your search preferences, enquiries, AI call
            transcripts, chat messages, and immediately revokes every shared
            shortlist link. This action cannot be undone.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder='Type "DELETE MY DATA" to confirm'
            className="flex-1 rounded-2xl border border-[#E5C6C0] bg-white px-4 py-2.5 text-sm font-medium text-[#26322E] focus:outline-none focus:border-[#B91C1C]"
          />
          <button
            type="button"
            disabled={deleteBusy || confirmText.trim() !== "DELETE MY DATA"}
            onClick={handleDelete}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] px-5 py-2.5 text-xs font-extrabold text-white transition disabled:opacity-45"
          >
            {deleteBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            <span>Delete Permanently</span>
          </button>
        </div>

        {deleteMessage && (
          <div className="inline-flex items-center gap-2 rounded-2xl bg-white border border-[#C3DFD5] px-4 py-2 text-xs font-bold text-[#2A6856]">
            <CheckCircle2 className="h-4 w-4" />
            <span>{deleteMessage}</span>
          </div>
        )}
        {deleteError && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2 text-xs font-bold text-[#991B1B]">
            {deleteError}
          </div>
        )}
      </div>
    </div>
  );
}
