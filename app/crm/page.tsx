import type { Metadata } from "next";
import CrmDashboard from "@/components/studentstay/crm-dashboard";
import { getCrmDashboardSnapshot } from "@/lib/supabase-crm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Homivo CRM & B2B Partner Pipeline · Melbourne Housing AI",
  description:
    "Live Supabase PostgreSQL CRM tracking student housing leads, AI voice call transcripts, and B2B accommodation partner conversions.",
};

export default async function CrmPage() {
  const snapshot = await getCrmDashboardSnapshot();
  return <CrmDashboard initialSnapshot={snapshot} />;
}
