"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import HomeyLogo from "@/components/studentstay/homey-logo";

export default function AdminLoginPage() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (res.ok) {
        window.location.href = "/crm";
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Sign-in failed.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F6F0] flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-7 shadow-2xs space-y-5"
      >
        <div className="flex justify-center">
          <HomeyLogo />
        </div>
        <div className="text-center space-y-1">
          <div className="mx-auto h-10 w-10 rounded-full bg-[#EAF4F0] flex items-center justify-center">
            <Lock className="h-4 w-4 text-[#3D8B74]" />
          </div>
          <h1 className="text-lg font-extrabold text-[#26322E]">
            Homivo Admin Console
          </h1>
          <p className="text-xs text-[#576660]">
            Authorised team and partners only.
          </p>
        </div>

        <div>
          <label
            htmlFor="passcode"
            className="text-xs font-bold text-[#4C5B55]"
          >
            Admin passcode
          </label>
          <input
            id="passcode"
            type="password"
            autoComplete="current-password"
            required
            maxLength={200}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#DCDCD0] bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#3D8B74]"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-[#9A4E12]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || passcode.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-60 px-5 py-2.5 text-sm font-extrabold text-white transition"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Sign in</span>
        </button>

        <Link
          href="/"
          className="block text-center text-xs font-bold text-[#66756F] hover:text-[#26322E]"
        >
          ← Back to Homivo
        </Link>
      </form>
    </div>
  );
}
