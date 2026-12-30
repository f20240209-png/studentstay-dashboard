import { NextResponse } from "next/server";
import { guardCrmApi } from "@/lib/admin-auth";
import { updateRuntimeControl } from "@/lib/quotas";
import {
  assignPartnerMemberByEmail,
  getCrmDashboardSnapshot,
  seedShowcaseCrmLeads,
  updateCrmEnquiryDeal,
  updateCrmLeadRecord,
  upsertCrmPartnerRecord,
} from "@/lib/supabase-crm";
import { crmMutationSchema, parseJsonBody } from "@/lib/validation";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const auth = await guardCrmApi(request);
  if (!auth.ok) return auth.response;

  try {
    const snapshot = await getCrmDashboardSnapshot({
      role: auth.access.role,
      partnerIds: auth.access.partnerIds,
      actorLabel: auth.access.actorLabel,
    });
    return NextResponse.json(snapshot, { headers: NO_STORE });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load CRM" },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function POST(request: Request) {
  const auth = await guardCrmApi(request);
  if (!auth.ok) return auth.response;

  try {
    const parsed = await parseJsonBody(request, crmMutationSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const access = auth.access;

    if (body.action === "update_enquiry") {
      const updated = await updateCrmEnquiryDeal({
        enquiryId: body.enquiryId,
        pipelineStage: body.pipelineStage,
        crmDealNotes: body.crmDealNotes,
        actorId: access.actorId,
        allowedPartnerIds: access.role === "partner" ? access.partnerIds : null,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "You do not have permission to update this deal." },
          { status: 403, headers: NO_STORE }
        );
      }
      return NextResponse.json(
        await getCrmDashboardSnapshot({
          role: access.role,
          partnerIds: access.partnerIds,
          actorLabel: access.actorLabel,
        }),
        { headers: NO_STORE }
      );
    }

    // All remaining CRM actions are strictly Admin-only
    if (access.role !== "admin") {
      return NextResponse.json(
        { error: "Admin access required for this action." },
        { status: 403, headers: NO_STORE }
      );
    }

    if (body.action === "update_lead") {
      await updateCrmLeadRecord({
        workspaceId: body.workspaceId,
        leadStage: body.leadStage,
        assignedAdvisor: body.assignedAdvisor,
        crmNotes: body.crmNotes,
        actorId: access.actorId,
      });
      return NextResponse.json(
        await getCrmDashboardSnapshot({
          role: access.role,
          partnerIds: access.partnerIds,
          actorLabel: access.actorLabel,
        }),
        { headers: NO_STORE }
      );
    }

    if (body.action === "upsert_partner") {
      await upsertCrmPartnerRecord({
        ...body.partner,
        portalSource: body.partner.portalSource ?? "",
        integrationMode: body.partner.integrationMode ?? "",
        actorId: access.actorId,
      });
      return NextResponse.json(
        await getCrmDashboardSnapshot({
          role: access.role,
          partnerIds: access.partnerIds,
          actorLabel: access.actorLabel,
        }),
        { headers: NO_STORE }
      );
    }

    if (body.action === "assign_partner_member") {
      const result = await assignPartnerMemberByEmail({
        email: body.email,
        partnerId: body.partnerId,
        memberRole: body.memberRole ?? "manager",
        actorId: access.actorId,
      });
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error || "Could not assign partner user." },
          { status: 400, headers: NO_STORE }
        );
      }
      return NextResponse.json(
        await getCrmDashboardSnapshot({
          role: access.role,
          partnerIds: access.partnerIds,
          actorLabel: access.actorLabel,
        }),
        { headers: NO_STORE }
      );
    }

    if (body.action === "toggle_runtime_control") {
      const ok = await updateRuntimeControl({
        key: body.key,
        enabled: body.enabled,
        actorId: access.actorId,
      });
      if (!ok) {
        return NextResponse.json(
          { error: "Could not update runtime control." },
          { status: 500, headers: NO_STORE }
        );
      }
      return NextResponse.json(
        await getCrmDashboardSnapshot({
          role: access.role,
          partnerIds: access.partnerIds,
          actorLabel: access.actorLabel,
        }),
        { headers: NO_STORE }
      );
    }

    if (body.action === "seed_showcase") {
      await seedShowcaseCrmLeads();
      return NextResponse.json(
        await getCrmDashboardSnapshot({
          role: access.role,
          partnerIds: access.partnerIds,
          actorLabel: access.actorLabel,
        }),
        { headers: NO_STORE }
      );
    }

    return NextResponse.json(
      { error: "Unsupported CRM action" },
      { status: 400, headers: NO_STORE }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "CRM mutation failed" },
      { status: 500, headers: NO_STORE }
    );
  }
}
