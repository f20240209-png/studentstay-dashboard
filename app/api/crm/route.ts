import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/admin-auth";
import {
  getCrmDashboardSnapshot,
  seedShowcaseCrmLeads,
  updateCrmEnquiryDeal,
  updateCrmLeadRecord,
  upsertCrmPartnerRecord,
} from "@/lib/supabase-crm";
import { crmMutationSchema, parseJsonBody } from "@/lib/validation";

export async function GET(request: Request) {
  const denied = await guardAdminApi(request);
  if (denied) return denied;
  try {
    const snapshot = await getCrmDashboardSnapshot();
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load CRM" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const denied = await guardAdminApi(request);
  if (denied) return denied;
  try {
    const parsed = await parseJsonBody(request, crmMutationSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === "update_enquiry") {
      await updateCrmEnquiryDeal({
        enquiryId: body.enquiryId,
        pipelineStage: body.pipelineStage,
        crmDealNotes: body.crmDealNotes,
      });
      return NextResponse.json(await getCrmDashboardSnapshot());
    }

    if (body.action === "update_lead") {
      await updateCrmLeadRecord({
        workspaceId: body.workspaceId,
        leadStage: body.leadStage,
        assignedAdvisor: body.assignedAdvisor,
        crmNotes: body.crmNotes,
      });
      return NextResponse.json(await getCrmDashboardSnapshot());
    }

    if (body.action === "upsert_partner") {
      await upsertCrmPartnerRecord({
        ...body.partner,
        portalSource: body.partner.portalSource ?? "",
        integrationMode: body.partner.integrationMode ?? "",
      });
      return NextResponse.json(await getCrmDashboardSnapshot());
    }

    if (body.action === "seed_showcase") {
      await seedShowcaseCrmLeads();
      return NextResponse.json(await getCrmDashboardSnapshot());
    }

    return NextResponse.json({ error: "Unsupported CRM action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "CRM mutation failed" },
      { status: 500 }
    );
  }
}
