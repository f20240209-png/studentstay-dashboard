import type { Metadata } from "next";
import { redirect } from "next/navigation";
import CrmDashboard from "@/components/studentstay/crm-dashboard";
import { isAdminSession } from "@/lib/admin-auth";
import { getCrmDashboardSnapshot } from "@/lib/supabase-crm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Homivo CRM & B2B Partner Pipeline · Melbourne Housing AI",
  description:
    "Live Supabase PostgreSQL CRM tracking student housing leads, AI voice call transcripts, and B2B accommodation partner conversions.",
  robots: { index: false, follow: false },
};

export default async function CrmPage() {
  if (!(await isAdminSession())) {
    redirect("/admin/login");
  }
  const snapshot = await getCrmDashboardSnapshot();
  return <CrmDashboard initialSnapshot={snapshot} />;
}
