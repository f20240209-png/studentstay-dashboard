import { NextResponse } from "next/server";
import { MELBOURNE_CATALOG } from "@/lib/melbourne-catalog";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import {
  buildSnapshot,
  createDefaultWorkspace,
  loadWorkspace,
  saveWorkspace,
} from "@/lib/store";
import {
  MELBOURNE_CAMPUSES,
  type CampusId,
  type CatalogListing,
  type PortalSource,
  type PreferenceWeights,
  type SearchPreferences,
  type StudentGender,
} from "@/lib/types";
import {
  runSimulatedCancellationCall,
  runSimulatedEnquiryCall,
} from "@/lib/voice-simulator";

function getWorkspaceId(request: Request): string {
  const url = new URL(request.url);
  return (
    request.headers.get("x-workspace-id") ||
    url.searchParams.get("workspaceId") ||
    "melbourne-demo-session"
  );
}

export async function GET(request: Request) {
  const limit = rateLimit(`ws:get:${clientIp(request)}`, 120, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);
  const workspaceId = getWorkspaceId(request);
  const state = await loadWorkspace(workspaceId);
  return NextResponse.json(buildSnapshot(state), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const limit = rateLimit(`ws:post:${clientIp(request)}`, 60, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);
  try {
    const workspaceId = getWorkspaceId(request);
    const body = (await request.json()) as {
      action: string;
      profile?: {
        name: string;
        gender?: StudentGender;
        age?: number | null;
        email: string;
        personalPhone: string;
        locationGuideSeen?: boolean;
      };
      preferences?: Partial<SearchPreferences>;
      weights?: Partial<PreferenceWeights>;
      propertyIds?: string[];
      customListing?: {
        title: string;
        suburb: string;
        weeklyRent: number;
        bedrooms?: number;
        isEntireProperty?: boolean;
        sourcePortal: PortalSource;
        agencyName: string;
        agencyPhone: string;
        roomType:
          | "Private bedroom"
          | "Studio"
          | "Shared bedroom"
          | "Entire apartment / flat";
        billsIncluded: "TRUE" | "FALSE" | "UNKNOWN";
      };
    };

    if (body.action === "reset") {
      const fresh = createDefaultWorkspace(workspaceId);
      await saveWorkspace(fresh);
      return NextResponse.json(buildSnapshot(fresh));
    }

    const state = await loadWorkspace(workspaceId);

    if (body.action === "complete_onboarding") {
      if (body.profile) {
        state.profile.name = body.profile.name.trim() || "Anup Raj";
        if (body.profile.gender) state.profile.gender = body.profile.gender;
        if (body.profile.age !== undefined) state.profile.age = body.profile.age;
        state.profile.email = body.profile.email.trim() || "anup.raj@student.melbourne";
        state.profile.personalPhone = body.profile.personalPhone.trim() || "+61 421 650 890";
      }
      if (body.preferences) {
        const nextSuburbs = body.preferences.preferredSuburbs ?? state.preferences.preferredSuburbs;
        state.preferences = {
          ...state.preferences,
          ...body.preferences,
          searchScope:
            body.preferences.searchScope ??
            (nextSuburbs && nextSuburbs.length > 0 ? "selected-suburbs" : "all-melbourne"),
          weights: {
            ...state.preferences.weights,
            ...(body.preferences.weights ?? {}),
            ...(body.weights ?? {}),
          },
        };
      }
      state.profile.onboarded = true;
      // Show the Suggested Locations guide right after onboarding so the student can explore & choose suburbs or all Melbourne!
      state.profile.locationGuideSeen = false;
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "ONBOARDING",
        title: `Workspace Activated · AI Agent ${state.profile.aiAgentPhone}`,
        details: `Filtered ${MELBOURNE_CATALOG.length + state.customListings.length} Melbourne properties to Top 15 Star-Rated Matches for ${state.profile.name}. Zero payment details collected.`,
      });

      if (state.chatHistory.length === 0) {
        const campusName =
          MELBOURNE_CAMPUSES.find((c) => c.id === state.preferences.campus)?.shortName ??
          "Melbourne";
        state.chatHistory.push({
          id: crypto.randomUUID(),
          role: "assistant",
          text: `Welcome, ${state.profile.name.split(" ")[0]}! I'm Homivo—I've assigned your dedicated AI Voice Line (${state.profile.aiAgentPhone}) and filtered ${
            MELBOURNE_CATALOG.length
          } Melbourne listings down to your Top 15 Star-Rated matches near ${campusName} using your custom priority weights.\n\nAsk me anything (like "Tell me downsides of the top 3") or give one command (like "Inquire on #1, #2, and #3") and I'll handle the forms and landlord calls automatically.`,
          createdAt: new Date().toISOString(),
        });
      }

      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    if (body.action === "apply_suburb_selection") {
      if (body.preferences) {
        state.preferences = {
          ...state.preferences,
          ...body.preferences,
        };
      }
      state.profile.locationGuideSeen = true;
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    if (body.action === "update_preferences" || body.action === "set_group_mode") {
      if (body.preferences) {
        state.preferences = {
          ...state.preferences,
          ...body.preferences,
          weights: {
            ...state.preferences.weights,
            ...(body.preferences.weights ?? {}),
            ...(body.weights ?? {}),
          },
        };
      } else if (body.weights) {
        state.preferences.weights = {
          ...state.preferences.weights,
          ...body.weights,
        };
      }
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "WEIGHTS_UPDATED",
        title: "Updated Search Preferences & Priority Weights",
        details: `Max $${state.preferences.maxWeeklyBudget}/wk · Re-scored ${MELBOURNE_CATALOG.length + state.customListings.length} Melbourne listings.`,
      });
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    if (body.action === "toggle_shortlist" && body.propertyIds?.length) {
      const fullCatalog = [...state.customListings, ...MELBOURNE_CATALOG];
      for (const id of body.propertyIds) {
        const listing = fullCatalog.find((c) => c.id === id);
        if (!listing) continue;
        const current = state.propertyStates[id];
        if (current?.stage === "SHORTLISTED") {
          state.propertyStates[id] = {
            ...current,
            stage: current.report ? "REPORT_READY" : "RECOMMENDED",
          };
        } else {
          const base =
            current ??
            runSimulatedEnquiryCall(listing, state.profile, state.preferences);
          state.propertyStates[id] = {
            ...base,
            stage: "SHORTLISTED",
            shortlistedAt: new Date().toISOString(),
          };
        }
      }
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    if (body.action === "quick_inquire" && body.propertyIds?.length) {
      const fullCatalog = [...state.customListings, ...MELBOURNE_CATALOG];
      for (const id of body.propertyIds) {
        const listing = fullCatalog.find((c) => c.id === id);
        if (!listing) continue;
        state.propertyStates[id] = runSimulatedEnquiryCall(
          listing,
          state.profile,
          state.preferences
        );
      }
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "AUTO_ENQUIRY",
        title: `AI Voice Agent Inquired on ${body.propertyIds.length} Property(s)`,
        details: `Used ${state.profile.aiAgentPhone} to gather verified rent, bills, bond, and availability reports.`,
      });
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    if (body.action === "quick_cancel" && body.propertyIds?.length) {
      const fullCatalog = [...state.customListings, ...MELBOURNE_CATALOG];
      for (const id of body.propertyIds) {
        const listing = fullCatalog.find((c) => c.id === id);
        if (!listing) continue;
        state.propertyStates[id] = runSimulatedCancellationCall(
          listing,
          state.profile,
          state.propertyStates[id]
        );
      }
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "AI_CANCELLATION_CALL",
        title: `AI Agent Politely Cancelled ${body.propertyIds.length} Enquiry(s)`,
        details: "Outbound cancellation calls completed; follow-up agency calls stopped.",
      });
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    if (body.action === "add_custom_listing" && body.customListing) {
      const c = body.customListing;
      const newId = `EXT-${String(state.customListings.length + 1).padStart(3, "0")}`;
      const transitDefault: Record<CampusId, number> = {
        "rmit-city": 12,
        "unimelb-parkville": 14,
        "monash-caulfield": 24,
        "monash-clayton": 40,
        "swinburne-hawthorn": 22,
        "deakin-burwood": 38,
        "latrobe-bundoora": 14,
        "vu-footscray": 15,
      };
      const added: CatalogListing = {
        id: newId,
        title: c.title.trim(),
        suburb: c.suburb.trim() || "Carlton",
        postcode: "3053",
        address: `${c.suburb.trim() || "Carlton"}, Melbourne VIC`,
        sourcePortal: c.sourcePortal,
        listingUrl: "https://www.realestate.com.au",
        isFeaturedPartner: false,
        agencyName: c.agencyName.trim() || "External Melbourne Agency",
        agentContactName: "Leasing Desk",
        agencyPhone: c.agencyPhone.trim() || "+61 3 9340 1100",
        referenceCode: newId,
        quotedRent: Number(c.weeklyRent) || 400,
        quotedPeriod: "WEEK",
        weeklyRent: Number(c.weeklyRent) || 400,
        bond: (Number(c.weeklyRent) || 400) * 4,
        availableFrom: state.preferences.preferredMoveIn,
        minLeaseWeeks: 26,
        maxLeaseWeeks: 52,
        roomType: c.roomType,
        bedrooms: c.bedrooms ?? (c.isEntireProperty ? state.preferences.groupSize || 2 : 1),
        bathrooms: (c.bedrooms ?? 1) >= 3 ? 2 : 1,
        maxOccupants: c.bedrooms ?? (c.isEntireProperty ? state.preferences.groupSize || 2 : 1),
        isEntireProperty: Boolean(c.isEntireProperty || c.roomType === "Entire apartment / flat"),
        privateBathroom: c.roomType === "Studio" ? "TRUE" : "FALSE",
        furnished: "TRUE",
        billsIncluded: c.billsIncluded,
        estimatedBillsWeekly: c.billsIncluded === "FALSE" ? 30 : 20,
        amenities: ["Imported External Listing", "Ready for AI Voice Check"],
        campusTransitMinutes: transitDefault,
        transitSummary: `Imported from ${c.sourcePortal}`,
        unknownFieldsBeforeCall: ["bills_confirmation", "inspection_slots"],
        hiddenCallReveal: {
          actualBillsIncluded: c.billsIncluded !== "FALSE",
          extraWeeklyBillsIfExcluded: c.billsIncluded === "FALSE" ? 30 : 0,
          agentPersonalityNote: `AI called ${c.agencyName || "the agency"} on ${c.agencyPhone || "their desk line"} and verified full weekly cost & bond terms.`,
        },
      };
      state.customListings.unshift(added);
      state.propertyStates[newId] = runSimulatedEnquiryCall(
        added,
        state.profile,
        state.preferences
      );
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Request failed" },
      { status: 500 }
    );
  }
}
