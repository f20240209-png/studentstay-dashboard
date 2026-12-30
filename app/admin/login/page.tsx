"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import HomeyLogo from "@/components/studentstay/homey-logo";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"passcode" | "google" | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy("passcode");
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
      setBusy(null);
    }
  }

  async function signInWithGoogle() {
    setBusy("google");
    setError(null);
    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) {
        setError("Supabase Auth is not configured.");
        return;
      }
      const redirectTo = `${window.location.origin}/auth/callback?next=/crm`;
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (oauthErr) setError(oauthErr.message);
    } catch {
      setError("Could not start Google sign-in.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F6F0] flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-7 shadow-2xs space-y-5">
        <div className="flex justify-center">
          <HomeyLogo />
        </div>
        <div className="text-center space-y-1">
          <div className="mx-auto h-10 w-10 rounded-full bg-[#EAF4F0] flex items-center justify-center">
            <Lock className="h-4 w-4 text-[#3D8B74]" />
          </div>
          <h1 className="text-lg font-extrabold text-[#26322E]">
            Homivo Admin &amp; Partner CRM
          </h1>
          <p className="text-xs text-[#576660]">
            Authorised administrators and B2B accommodation partners only.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          disabled={busy !== null}
          className="w-full inline-flex items-center justify-center gap-2.5 rounded-full border border-[#DCDCD0] bg-white hover:bg-[#F2F1EA] disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-[#26322E] shadow-2xs transition"
        >
          {busy === "google" ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#3D8B74]" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
          )}
          <span>Continue with Google</span>
        </button>

        <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider text-[#808F89]">
          <span className="h-px flex-1 bg-[#E3E5DC]" />
          <span>or backup passcode</span>
          <span className="h-px flex-1 bg-[#E3E5DC]" />
        </div>

        <form onSubmit={submit} className="space-y-4">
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
            disabled={busy !== null || passcode.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-60 px-5 py-2.5 text-sm font-extrabold text-white transition"
          >
            {busy === "passcode" && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            <span>Sign in with Passcode</span>
          </button>
        </form>

        <Link
          href="/"
          className="block text-center text-xs font-bold text-[#66756F] hover:text-[#26322E]"
        >
          ← Back to Homivo
        </Link>
      </div>
    </div>
  );
}
