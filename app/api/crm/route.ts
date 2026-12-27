import { NextResponse } from "next/server";
import type {
  CrmLeadStage,
  CrmPartnerTier,
  CrmPipelineStage,
} from "@/lib/crm-types";
import { guardAdminApi } from "@/lib/admin-auth";
import {
  getCrmDashboardSnapshot,
  seedShowcaseCrmLeads,
  updateCrmEnquiryDeal,
  updateCrmLeadRecord,
  upsertCrmPartnerRecord,
} from "@/lib/supabase-crm";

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
    const body = (await request.json()) as {
      action: string;
      enquiryId?: string;
      pipelineStage?: CrmPipelineStage;
      crmDealNotes?: string;
      workspaceId?: string;
      leadStage?: CrmLeadStage;
      assignedAdvisor?: string;
      crmNotes?: string;
      partner?: {
        id: string;
        name: string;
        portalSource: string;
        partnerTier: CrmPartnerTier;
        commissionModel: string;
        estimatedCpaAud: number;
        integrationMode: string;
        contactName?: string;
        contactEmail?: string;
        contactPhone?: string;
        websiteUrl?: string;
        notes?: string;
        active?: boolean;
      };
    };

    if (body.action === "update_enquiry" && body.enquiryId) {
      await updateCrmEnquiryDeal({
        enquiryId: body.enquiryId,
        pipelineStage: body.pipelineStage,
        crmDealNotes: body.crmDealNotes,
      });
      return NextResponse.json(await getCrmDashboardSnapshot());
    }

    if (body.action === "update_lead" && body.workspaceId) {
      await updateCrmLeadRecord({
        workspaceId: body.workspaceId,
        leadStage: body.leadStage,
        assignedAdvisor: body.assignedAdvisor,
        crmNotes: body.crmNotes,
      });
      return NextResponse.json(await getCrmDashboardSnapshot());
    }

    if (body.action === "upsert_partner" && body.partner?.name) {
      await upsertCrmPartnerRecord(body.partner);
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
