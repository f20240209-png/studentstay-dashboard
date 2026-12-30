import { NextResponse } from "next/server";
import { z } from "zod";

const CAMPUS_IDS = [
  "rmit-city",
  "unimelb-parkville",
  "monash-caulfield",
  "monash-clayton",
  "swinburne-hawthorn",
  "deakin-burwood",
  "latrobe-bundoora",
  "vu-footscray",
] as const;

const PORTAL_SOURCES = [
  "Stay with KA",
  "realestate.com.au",
  "Domain",
  "Flatmates.com.au",
  "Scape Living",
  "UniLodge",
  "Iglu Melbourne",
  "Amberstudent",
] as const;

const ROOM_TYPES = [
  "Private bedroom",
  "Studio",
  "Shared bedroom",
  "Entire apartment / flat",
] as const;

const GENDERS = [
  "Male",
  "Female",
  "Non-binary",
  "Prefer not to say",
] as const;

const CALL_MODES = [
  "OUTBOUND_ENQUIRY",
  "INBOUND_CALLBACK",
  "OUTBOUND_CANCELLATION",
] as const;

const PIPELINE_STAGES = [
  "ENQUIRED",
  "CALL_IN_PROGRESS",
  "REPORT_READY",
  "SHORTLISTED",
  "INSPECTION_BOOKED",
  "LEASE_SIGNED",
  "CANCELLED_BY_AI",
] as const;

const LEAD_STAGES = [
  "BROWSING",
  "ONBOARDED",
  "AI_ENQUIRING",
  "SHORTLIST_READY",
  "INSPECTION_BOOKED",
  "LEASE_SIGNED",
  "ARCHIVED",
] as const;

const PARTNER_TIERS = [
  "FEATURED_DIRECT",
  "PBSA_OPERATOR",
  "AGGREGATOR_AFFILIATE",
  "MARKETPLACE_PORTAL",
] as const;

export const transcriptTurnSchema = z.object({
  speaker: z.enum(["AI_AGENT", "AGENCY"]),
  speakerName: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(800),
  timestamp: z.string().trim().min(1).max(32),
});

export const adminLoginSchema = z.object({
  passcode: z.string().min(1, "Passcode is required").max(200),
});

export const agentCommandSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Enter a command for your Master Agent.")
    .max(1000, "Message must be 1000 characters or fewer."),
});

export const ttsRequestSchema = z.object({
  text: z.string().trim().min(1, "Missing text").max(1200),
  speakerRole: z.enum(["AI_AGENT", "AGENCY"]).optional(),
});

export const voiceTurnSchema = z.object({
  propertyId: z.string().trim().min(1).max(80),
  callMode: z.enum(CALL_MODES),
  turns: z.array(transcriptTurnSchema).max(40),
  agencyUtterance: z.string().trim().min(1).max(800),
});

export const voiceCompleteSchema = z.object({
  propertyId: z.string().trim().min(1).max(80),
  callMode: z.enum(CALL_MODES),
  turns: z.array(transcriptTurnSchema).max(40),
  durationSec: z.number().int().min(1).max(3600).optional(),
});

const weightsPartialSchema = z
  .object({
    budget: z.number().min(0).max(100).optional(),
    location: z.number().min(0).max(100).optional(),
    bills: z.number().min(0).max(100).optional(),
    roomAndBath: z.number().min(0).max(100).optional(),
    lease: z.number().min(0).max(100).optional(),
  })
  .optional();

const preferencesPartialSchema = z
  .object({
    searchMode: z.enum(["solo", "group"]).optional(),
    groupSize: z.number().int().min(1).max(10).optional(),
    searchScope: z.enum(["selected-suburbs", "all-melbourne"]).optional(),
    campus: z.enum(CAMPUS_IDS).optional(),
    preferredSuburbs: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    maxWeeklyBudget: z.number().min(100).max(5000).optional(),
    preferredMoveIn: z.string().trim().max(32).optional(),
    latestMoveIn: z.string().trim().max(32).optional(),
    minLeaseWeeks: z.number().int().min(1).max(104).optional(),
    maxLeaseWeeks: z.number().int().min(1).max(104).optional(),
    roomType: z.enum([...ROOM_TYPES, "Any"]).optional(),
    privateBathroom: z.enum(["Required", "Preferred", "Any"]).optional(),
    furnished: z.boolean().optional(),
    billsIncluded: z.enum(["Required", "Preferred", "Any"]).optional(),
    weights: weightsPartialSchema,
  })
  .optional();

const profileInputSchema = z
  .object({
    name: z.string().trim().max(120),
    gender: z.enum(GENDERS).optional(),
    age: z.number().int().min(16).max(99).nullable().optional(),
    email: z.string().trim().max(160),
    personalPhone: z.string().trim().max(40),
    locationGuideSeen: z.boolean().optional(),
  })
  .optional();

const propertyIdListSchema = z
  .array(z.string().trim().min(1).max(80))
  .min(1)
  .max(25);

export const workspaceActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reset") }),
  z.object({
    action: z.literal("complete_onboarding"),
    profile: profileInputSchema,
    preferences: preferencesPartialSchema,
    weights: weightsPartialSchema,
  }),
  z.object({
    action: z.literal("apply_suburb_selection"),
    preferences: preferencesPartialSchema,
  }),
  z.object({
    action: z.literal("update_preferences"),
    preferences: preferencesPartialSchema,
    weights: weightsPartialSchema,
  }),
  z.object({
    action: z.literal("set_group_mode"),
    preferences: preferencesPartialSchema,
    weights: weightsPartialSchema,
  }),
  z.object({
    action: z.literal("toggle_shortlist"),
    propertyIds: propertyIdListSchema,
  }),
  z.object({
    action: z.literal("quick_inquire"),
    propertyIds: propertyIdListSchema,
  }),
  z.object({
    action: z.literal("quick_cancel"),
    propertyIds: propertyIdListSchema,
  }),
  z.object({
    action: z.literal("add_custom_listing"),
    customListing: z.object({
      title: z.string().trim().min(2).max(160),
      suburb: z.string().trim().min(2).max(60),
      weeklyRent: z.number().min(50).max(10000),
      bedrooms: z.number().int().min(1).max(10).optional(),
      isEntireProperty: z.boolean().optional(),
      sourcePortal: z.enum(PORTAL_SOURCES),
      agencyName: z.string().trim().max(120),
      agencyPhone: z.string().trim().max(40),
      roomType: z.enum(ROOM_TYPES),
      billsIncluded: z.enum(["TRUE", "FALSE", "UNKNOWN"]),
    }),
  }),
]);

export const crmMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_enquiry"),
    enquiryId: z.string().trim().min(1).max(160),
    pipelineStage: z.enum(PIPELINE_STAGES).optional(),
    crmDealNotes: z.string().max(2000).optional(),
  }),
  z.object({
    action: z.literal("update_lead"),
    workspaceId: z.string().trim().min(1).max(64),
    leadStage: z.enum(LEAD_STAGES).optional(),
    assignedAdvisor: z.string().trim().max(120).optional(),
    crmNotes: z.string().max(2000).optional(),
  }),
  z.object({
    action: z.literal("upsert_partner"),
    partner: z.object({
      id: z.string().trim().min(1).max(100),
      name: z.string().trim().min(2).max(120),
      portalSource: z.string().trim().max(80).default(""),
      partnerTier: z.enum(PARTNER_TIERS),
      commissionModel: z.string().trim().min(1).max(200),
      estimatedCpaAud: z.number().int().min(0).max(10000),
      integrationMode: z.string().trim().max(160).default(""),
      contactName: z.string().trim().max(120).optional(),
      contactEmail: z.string().trim().max(160).optional(),
      contactPhone: z.string().trim().max(40).optional(),
      websiteUrl: z.string().trim().max(300).optional(),
      notes: z.string().trim().max(1000).optional(),
      active: z.boolean().optional(),
    }),
  }),
  z.object({
    action: z.literal("assign_partner_member"),
    email: z.string().trim().email("Enter a valid email address").max(160),
    partnerId: z.string().trim().min(1).max(100),
    memberRole: z.enum(["owner", "manager", "viewer"]).default("manager"),
  }),
  z.object({
    action: z.literal("toggle_runtime_control"),
    key: z.enum([
      "ai_agent_enabled",
      "voice_calls_enabled",
      "live_vapi_enabled",
    ]),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("seed_showcase"),
  }),
]);

export const privacyDeleteSchema = z.object({
  confirm: z.literal("DELETE MY DATA"),
});

export function sanitizeWorkspaceId(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return cleaned || "melbourne-demo-session";
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path?.join(".") || "payload";
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Validation failed (${field}): ${firstIssue?.message ?? "Invalid input"}`,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
