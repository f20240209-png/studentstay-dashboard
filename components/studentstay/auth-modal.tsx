"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import HomeyLogo from "./homey-logo";

type Props = {
  open: boolean;
  onClose: () => void;
  defaultEmail?: string;
  isAnonymousUser?: boolean;
};

export default function AuthModal({
  open,
  onClose,
  defaultEmail = "",
  isAnonymousUser = false,
}: Props) {
  const [email, setEmail] = useState(defaultEmail);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(true);

  useEffect(() => {
    if (!open) return;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    void fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { external?: { google?: boolean } } | null) => {
        if (cfg?.external && typeof cfg.external.google === "boolean") {
          setGoogleEnabled(cfg.external.google);
        }
      })
      .catch(() => {
        // Keep button enabled if settings probe is unavailable
      });
  }, [open]);

  if (!open) return null;

  async function handleEmailMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) return;

    setBusy("email");
    setError(null);
    setSentTo(null);

    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) {
        setError("Supabase Auth is not configured in this environment.");
        return;
      }

      const redirectTo = `${window.location.origin}/auth/callback`;

      // Per Supabase Auth guide: upgrade active anonymous session via updateUser() first
      if (isAnonymousUser) {
        const { error: linkError } = await supabase.auth.updateUser(
          { email: cleaned },
          { emailRedirectTo: redirectTo }
        );
        if (!linkError) {
          setSentTo(cleaned);
          return;
        }
        // If email already belongs to a permanent account, fall back to signInWithOtp
        if (linkError.code !== "email_exists") {
          setError(linkError.message);
          return;
        }
      }

      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleaned,
        options: {
          emailRedirectTo: redirectTo,
        },
      });

      if (otpError) {
        setError(otpError.message);
      } else {
        setSentTo(cleaned);
      }
    } catch {
      setError("Could not send magic link right now. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleGoogleSignIn() {
    if (!googleEnabled) {
      setError(
        "Google Sign-In is currently disabled in this environment—use the instant Email Magic Link below."
      );
      return;
    }
    setBusy("google");
    setError(null);
    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) {
        setError("Supabase Auth is not configured in this environment.");
        return;
      }
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (oauthError) {
        setError(
          oauthError.message.includes("not enabled")
            ? "Google Sign-In isn't enabled yet in Supabase Auth Providers—use Email Magic Link below for instant access!"
            : oauthError.message
        );
      }
    } catch {
      setError("Could not start Google sign-in right now.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="homivo-auth-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-6 sm:p-7 shadow-xl space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-full p-2 text-[#66756F] hover:bg-[#EFEFE7] transition"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="space-y-2 text-center">
          <div className="flex justify-center">
            <HomeyLogo />
          </div>
          <h2
            id="homivo-auth-title"
            className="text-xl font-extrabold text-[#26322E]"
          >
            Save Your AI Voice Line & Shortlist
          </h2>
          <p className="text-xs text-[#576660] leading-relaxed">
            Sign in with a one-click email link or Google to sync your Melbourne
            matches, call transcripts, and parent PDF across laptop &amp; phone.
          </p>
        </div>

        {sentTo ? (
          <div className="rounded-2xl bg-[#EAF4F0] border border-[#C3DFD5] p-5 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-[#3D8B74] mx-auto" />
            <p className="text-sm font-extrabold text-[#1E5242]">
              Magic link sent to {sentTo}
            </p>
            <p className="text-xs text-[#2A6856] leading-relaxed">
              Open the email from Homivo on this device and click the sign-in
              button. Your existing guest matches and AI enquiries will sync
              automatically.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 inline-flex items-center justify-center rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2 text-xs font-extrabold text-white transition"
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleSignIn}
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
              <span>or passwordless email</span>
              <span className="h-px flex-1 bg-[#E3E5DC]" />
            </div>

            <form onSubmit={handleEmailMagicLink} className="space-y-3">
              <div>
                <label
                  htmlFor="homivo-auth-email"
                  className="block text-xs font-bold text-[#4C5B55] mb-1"
                >
                  Student or Personal Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#73827C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="homivo-auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@student.rmit.edu.au"
                    className="w-full rounded-2xl border border-[#DCDCD0] bg-white pl-10 pr-4 py-2.5 text-sm text-[#26322E] placeholder:text-[#8A9791] focus:outline-none focus:border-[#3D8B74]"
                  />
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-[#FFF6ED] border border-[#F2D3B3] px-3 py-2 text-xs font-semibold text-[#9A4E12]"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy !== null || !email.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#3D8B74] hover:bg-[#327662] disabled:opacity-60 px-5 py-2.5 text-sm font-extrabold text-white shadow-2xs transition"
              >
                {busy === "email" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>Send One-Click Magic Link</span>
              </button>
            </form>

            <div className="pt-2 border-t border-[#EFEFE7] flex items-center justify-between gap-2 text-[11px] text-[#66756F]">
              <span className="inline-flex items-center gap-1 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5 text-[#3D8B74]" />
                100% free · Zero passwords
              </span>
              <button
                type="button"
                onClick={onClose}
                className="font-bold text-[#3D8B74] hover:underline"
              >
                Continue as Guest →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
