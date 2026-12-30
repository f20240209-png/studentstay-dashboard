import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import CrmDashboard from "@/components/studentstay/crm-dashboard";
import HomeyLogo from "@/components/studentstay/homey-logo";
import { getCrmAccessContext } from "@/lib/admin-auth";
import { getCrmDashboardSnapshot } from "@/lib/supabase-crm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Homivo CRM & B2B Partner Pipeline · Melbourne Housing AI",
  description:
    "Live Supabase PostgreSQL CRM tracking student housing leads, AI voice call transcripts, and B2B accommodation partner conversions.",
  robots: { index: false, follow: false },
};

export default async function CrmPage() {
  const access = await getCrmAccessContext();

  if (!access.allowed) {
    if (access.signedInStudent) {
      return (
        <div className="min-h-screen bg-[#F7F6F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-8 text-center space-y-4 shadow-2xs">
            <div className="flex justify-center">
              <HomeyLogo />
            </div>
            <div className="mx-auto h-11 w-11 rounded-full bg-[#FCF3E6] flex items-center justify-center">
              <ShieldAlert className="h-5 w-5 text-[#9A4E12]" />
            </div>
            <h1 className="text-xl font-extrabold text-[#26322E]">
              Partner or Admin Access Required
            </h1>
            <p className="text-xs text-[#576660] leading-relaxed">
              You are signed in as{" "}
              <strong>{access.studentEmail || "a student account"}</strong>. The
              Homivo CRM Console is restricted to authorised administrators and
              registered accommodation partners.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <Link
                href="/"
                className="inline-flex items-center justify-center rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2.5 text-xs font-extrabold text-white transition"
              >
                ← Back to Student App
              </Link>
              <Link
                href="/admin/login"
                className="inline-flex items-center justify-center rounded-full border border-[#DCDCD0] bg-white hover:bg-[#EFEFE7] px-5 py-2.5 text-xs font-bold text-[#26322E] transition"
              >
                Use Admin Passcode
              </Link>
            </div>
          </div>
        </div>
      );
    }
    redirect("/admin/login");
  }

  const snapshot = await getCrmDashboardSnapshot({
    role: access.role,
    partnerIds: access.partnerIds,
    actorLabel: access.actorLabel,
  });

  return <CrmDashboard initialSnapshot={snapshot} />;
}
