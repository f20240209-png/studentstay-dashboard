import Link from "next/link";
import { ArrowLeft, Globe, Lock, Mic, ShieldCheck } from "lucide-react";
import HomeyLogo from "@/components/studentstay/homey-logo";
import PrivacyControlsClient from "@/components/studentstay/privacy-controls-client";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const authUser = await getAuthenticatedUser();

  return (
    <div className="min-h-screen bg-[#F7F6F0] text-[#26322E]">
      <header className="sticky top-0 z-20 bg-[#FCFBF8]/95 backdrop-blur-md border-b border-[#E3E5DC]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center">
            <HomeyLogo showMelbourneBadge />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCDCD0] bg-white hover:bg-[#EFEFE7] px-4 py-2 text-xs font-bold text-[#26322E] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Homivo</span>
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F0] border border-[#C3DFD5] px-3 py-1 text-xs font-extrabold text-[#2A6856]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Australian Privacy Act 1988 (Cth) · APPs Compliant
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#26322E]">
            Privacy Policy &amp; Your Data Controls
          </h1>
          <p className="text-sm sm:text-base text-[#576660] max-w-2xl">
            Homivo is built for Melbourne students and renters to enquire on
            properties safely — without sharing your personal mobile number,
            bank details, or identity documents upfront.
          </p>
        </div>

        <PrivacyControlsClient signedInEmail={authUser?.email ?? null} />

        <div className="grid sm:grid-cols-2 gap-4">
          <section className="rounded-3xl border border-[#E3E5DC] bg-[#FCFBF8] p-6 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#26322E]">
              <Globe className="h-4 w-4 text-[#3D8B74]" />
              <span>1. Australian Data Residency</span>
            </div>
            <p className="text-xs leading-relaxed text-[#576660]">
              Your account, search profile, enquiries, and call reports are
              hosted and processed in{" "}
              <strong className="text-[#26322E]">
                Sydney, Australia (`ap-southeast-2` &amp; `syd1`)
              </strong>
              . Row-Level Security (RLS) isolates every student workspace at the
              PostgreSQL database layer.
            </p>
          </section>

          <section className="rounded-3xl border border-[#E3E5DC] bg-[#FCFBF8] p-6 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#26322E]">
              <Lock className="h-4 w-4 text-[#3D8B74]" />
              <span>2. Collection Notice &amp; Minimisation</span>
            </div>
            <p className="text-xs leading-relaxed text-[#576660]">
              We collect only what is needed to filter Melbourne properties and
              run enquiries (name, email, campus, budget, move-in dates, and
              priority weights).{" "}
              <strong className="text-[#26322E]">
                Never enter payment card numbers, BSBs, TFN, Medicare, or
                passport numbers
              </strong>
              — Homivo automatically redacts sensitive financial/ID patterns
              from transcripts.
            </p>
          </section>

          <section className="rounded-3xl border border-[#E3E5DC] bg-[#FCFBF8] p-6 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#26322E]">
              <Mic className="h-4 w-4 text-[#3D8B74]" />
              <span>3. Victorian Call-Recording Consent</span>
            </div>
            <p className="text-xs leading-relaxed text-[#576660]">
              Every outbound or inbound AI voice call announces that it is an AI
              assistant acting for the student and requests call-recording
              consent at the start of the call in line with the{" "}
              <strong className="text-[#26322E]">
                Surveillance Devices Act 1999 (Vic)
              </strong>
              . The AI agent is strictly forbidden from authorising PayID
              transfers, holding deposits, or signing leases.
            </p>
          </section>

          <section className="rounded-3xl border border-[#E3E5DC] bg-[#FCFBF8] p-6 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#26322E]">
              <ShieldCheck className="h-4 w-4 text-[#3D8B74]" />
              <span>4. Partner Scoping &amp; Share Links</span>
            </div>
            <p className="text-xs leading-relaxed text-[#576660]">
              Accommodation partners only see enquiries for their own properties,
              with personal student contact details minimised until you approve
              an inspection. Parent/roommate share links use 256-bit
              cryptographic tokens, expire automatically after 14 days, and can
              be revoked in one click.
            </p>
          </section>
        </div>

        <footer className="rounded-3xl border border-[#E3E5DC] bg-[#FCF3E6]/70 px-6 py-4 text-xs text-[#6B4E23]">
          <strong>Retention &amp; Contact:</strong> Inactive guest workspaces
          may be pruned automatically. Registered students can export or erase
          all stored data at any time using the controls above. For privacy
          enquiries under the Australian Privacy Act 1988, contact the Homivo
          team via your onboarding email.
        </footer>
      </main>
    </div>
  );
}
