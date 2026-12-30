import { GoogleGenAI } from "@google/genai";
import {
  ANTI_INJECTION_SYSTEM_POLICY,
  detectPromptInjection,
  redactSensitivePii,
  sanitizeAiReply,
  sanitizeUntrustedText,
  wrapUntrustedBlock,
} from "./ai-safety";
import { resolveGeminiApiKey } from "./env";
import { MELBOURNE_CATALOG } from "./melbourne-catalog";
import { formatAud, rankAndSelectTop15 } from "./scoring";
import {
  MELBOURNE_CAMPUSES,
  type CampusId,
  type CatalogListing,
  type ScoredProperty,
  type SearchPreferences,
  type WorkspaceState,
} from "./types";
import {
  runSimulatedCancellationCall,
  runSimulatedEnquiryCall,
} from "./voice-simulator";

export type MasterAgentExecutionResult = {
  reply: string;
  executedActions: string[];
  referencedPropertyIds: string[];
};

const MASTER_TOOLS = [
  {
    type: "function" as const,
    name: "inquire_properties",
    description:
      "Immediately auto-submit user onboarding details (using the AI Agent's phone number) and have the AI Voice Agent call/inquire on one or more properties from the Top 15 list by rank number (1..15) or property ID (e.g. MEL-001).",
    parameters: {
      type: "object",
      properties: {
        ranks: {
          type: "array",
          items: { type: "integer" },
          description: "1-based priority ranks from the Top 15 list (e.g. [1,2,3,4,5] for 'top 5').",
        },
        propertyIds: {
          type: "array",
          items: { type: "string" },
          description: "Exact property IDs if named specifically (e.g. ['MEL-001']).",
        },
        customQuestions: {
          type: "array",
          items: { type: "string" },
          description: "Optional extra questions the user asked the voice agent to check.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "shortlist_properties",
    description:
      "Mark one or more properties as SHORTLISTED finalists (e.g. when user picks their top 2 or 3 properties).",
    parameters: {
      type: "object",
      properties: {
        ranks: {
          type: "array",
          items: { type: "integer" },
          description: "1-based priority ranks from the Top 15 list.",
        },
        propertyIds: {
          type: "array",
          items: { type: "string" },
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "cancel_properties",
    description:
      "Have the AI Voice Agent call and politely decline/cancel enquiries on unwanted properties so the human user avoids awkward rejection phone calls.",
    parameters: {
      type: "object",
      properties: {
        cancelAllNonShortlistedEnquiries: {
          type: "boolean",
          description:
            "Set true when the user says 'cancel the rest', 'cancel the other 7/8 properties', or 'keep my shortlist and decline the others'.",
        },
        keepRanks: {
          type: "array",
          items: { type: "integer" },
          description: "Optional 1-based ranks to KEEP/shortlist while cancelling all other active enquiries.",
        },
        cancelRanks: {
          type: "array",
          items: { type: "integer" },
          description: "Specific 1-based ranks to cancel.",
        },
        cancelPropertyIds: {
          type: "array",
          items: { type: "string" },
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "update_preferences_and_weights",
    description:
      "Update the user's search preferences or priority weights and re-filter/re-rate the 125+ Melbourne catalog into an updated Top 15.",
    parameters: {
      type: "object",
      properties: {
        maxWeeklyBudget: { type: "number" },
        searchMode: {
          type: "string",
          enum: ["solo", "group"],
          description: "Set 'group' if user is searching with friends/roommates to split rent on an apartment/flat, or 'solo' if searching alone.",
        },
        groupSize: {
          type: "integer",
          description: "Number of people sharing the apartment (e.g. 4 for '4 guys looking together', 1 for solo).",
        },
        campus: {
          type: "string",
          enum: [
            "rmit-city",
            "unimelb-parkville",
            "monash-caulfield",
            "monash-clayton",
            "swinburne-hawthorn",
            "deakin-burwood",
            "latrobe-bundoora",
            "vu-footscray",
          ],
        },
        roomType: {
          type: "string",
          enum: ["Private bedroom", "Studio", "Shared bedroom", "Entire apartment / flat", "Any"],
        },
        privateBathroom: {
          type: "string",
          enum: ["Required", "Preferred", "Any"],
        },
        billsIncluded: {
          type: "string",
          enum: ["Required", "Preferred", "Any"],
        },
        budgetWeight: { type: "number" },
        locationWeight: { type: "number" },
        billsWeight: { type: "number" },
        roomAndBathWeight: { type: "number" },
        leaseWeight: { type: "number" },
      },
    },
  },
];

function resolveTargets(
  top15: ScoredProperty[],
  allCatalog: CatalogListing[],
  ranks?: number[],
  ids?: string[]
): CatalogListing[] {
  const map = new Map<string, CatalogListing>();
  for (const r of ranks ?? []) {
    const match = top15[r - 1];
    if (match) {
      const cat = allCatalog.find((c) => c.id === match.id);
      if (cat) map.set(cat.id, cat);
    }
  }
  for (const id of ids ?? []) {
    const cat = allCatalog.find((c) => c.id.toUpperCase() === id.toUpperCase());
    if (cat) map.set(cat.id, cat);
  }
  return Array.from(map.values());
}

function executeToolOnState(
  state: WorkspaceState,
  toolName: string,
  args: Record<string, unknown>,
  executedActions: string[],
  referencedIds: Set<string>,
  baseCatalog: CatalogListing[] = MELBOURNE_CATALOG
): Record<string, unknown> {
  const fullCatalog = [...state.customListings, ...baseCatalog];
  const { top15 } = rankAndSelectTop15(
    fullCatalog,
    state.preferences,
    state.propertyStates
  );

  if (toolName === "inquire_properties") {
    const targets = resolveTargets(
      top15,
      fullCatalog,
      args.ranks as number[] | undefined,
      args.propertyIds as string[] | undefined
    );
    const customQuestions = (args.customQuestions as string[] | undefined) ?? [];

    if (targets.length === 0) {
      return { ok: false, error: "No matching properties found in Top 15 to inquire on." };
    }

    const summaries: string[] = [];
    for (const listing of targets) {
      const resultState = runSimulatedEnquiryCall(
        listing,
        state.profile,
        state.preferences,
        {
          direction: "OUTBOUND_ENQUIRY",
          customQuestions,
        }
      );
      // Preserve shortlisted flag if already shortlisted
      if (state.propertyStates[listing.id]?.stage === "SHORTLISTED") {
        resultState.stage = "SHORTLISTED";
        resultState.shortlistedAt = state.propertyStates[listing.id]?.shortlistedAt;
      }
      state.propertyStates[listing.id] = resultState;
      referencedIds.add(listing.id);
      summaries.push(
        `${listing.title} (${listing.sourcePortal}): ${resultState.report?.headline ?? "Report ready"}`
      );
    }

    const actionText = `Auto-enquired & completed AI Voice Agent calls for ${targets.length} ${
      targets.length === 1 ? "property" : "properties"
    } using ${state.profile.aiAgentPhone}`;
    executedActions.push(actionText);
    state.activityLog.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type: "AUTO_ENQUIRY",
      title: actionText,
      details: summaries.join(" | "),
    });

    return { ok: true, count: targets.length, reportsGenerated: summaries };
  }

  if (toolName === "shortlist_properties") {
    const targets = resolveTargets(
      top15,
      fullCatalog,
      args.ranks as number[] | undefined,
      args.propertyIds as string[] | undefined
    );
    if (targets.length === 0) {
      return { ok: false, error: "No matching properties identified to shortlist." };
    }

    const names: string[] = [];
    for (const listing of targets) {
      const existing =
        state.propertyStates[listing.id] ??
        runSimulatedEnquiryCall(listing, state.profile, state.preferences);
      state.propertyStates[listing.id] = {
        ...existing,
        stage: "SHORTLISTED",
        shortlistedAt: new Date().toISOString(),
      };
      referencedIds.add(listing.id);
      names.push(listing.title);
    }

    const actionText = `Shortlisted ${targets.length} ${
      targets.length === 1 ? "finalist" : "finalists"
    }: ${names.join(", ")}`;
    executedActions.push(actionText);
    state.activityLog.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type: "SHORTLISTED",
      title: actionText,
      details: `Saved as priority finalists for ${state.profile.name || "user"}.`,
    });

    return { ok: true, shortlisted: names };
  }

  if (toolName === "cancel_properties") {
    const keepRanks = (args.keepRanks as number[] | undefined) ?? [];
    if (keepRanks.length > 0) {
      const keepListings = resolveTargets(top15, fullCatalog, keepRanks, []);
      for (const keep of keepListings) {
        const existing =
          state.propertyStates[keep.id] ??
          runSimulatedEnquiryCall(keep, state.profile, state.preferences);
        state.propertyStates[keep.id] = {
          ...existing,
          stage: "SHORTLISTED",
          shortlistedAt: existing.shortlistedAt ?? new Date().toISOString(),
        };
        referencedIds.add(keep.id);
      }
    }

    let toCancel: CatalogListing[] = [];
    if (args.cancelAllNonShortlistedEnquiries || keepRanks.length > 0) {
      const activeIds = Object.values(state.propertyStates)
        .filter(
          (ps) =>
            ps.stage !== "SHORTLISTED" &&
            ps.stage !== "CANCELLED_BY_AI" &&
            ps.stage !== "RECOMMENDED"
        )
        .map((ps) => ps.propertyId);
      toCancel = fullCatalog.filter((c) => activeIds.includes(c.id));
    } else {
      toCancel = resolveTargets(
        top15,
        fullCatalog,
        args.cancelRanks as number[] | undefined,
        args.cancelPropertyIds as string[] | undefined
      );
    }

    if (toCancel.length === 0) {
      return {
        ok: false,
        error: "No active non-shortlisted enquiries found to cancel.",
      };
    }

    const cancelledNames: string[] = [];
    for (const listing of toCancel) {
      state.propertyStates[listing.id] = runSimulatedCancellationCall(
        listing,
        state.profile,
        state.propertyStates[listing.id]
      );
      referencedIds.add(listing.id);
      cancelledNames.push(`${listing.title} (${listing.agencyName})`);
    }

    const actionText = `AI Voice Agent called & politely cancelled ${toCancel.length} ${
      toCancel.length === 1 ? "enquiry" : "enquiries"
    }`;
    executedActions.push(actionText);
    state.activityLog.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type: "AI_CANCELLATION_CALL",
      title: actionText,
      details: `Politely declined interest and removed ${state.profile.aiAgentPhone} from agency follow-up lists for: ${cancelledNames.join(", ")}.`,
    });

    return { ok: true, cancelledCount: toCancel.length, cancelled: cancelledNames };
  }

  if (toolName === "update_preferences_and_weights") {
    const changes: string[] = [];
    if (typeof args.groupSize === "number" && args.groupSize >= 1) {
      const n = Math.min(6, Math.max(1, Math.round(args.groupSize)));
      state.preferences.groupSize = n;
      state.preferences.searchMode = n > 1 ? "group" : "solo";
      if (n > 1) state.preferences.roomType = "Entire apartment / flat";
      else if (state.preferences.roomType === "Entire apartment / flat") {
        state.preferences.roomType = "Any";
      }
      changes.push(n > 1 ? `Group search → ${n} people splitting rent` : "Mode → Solo");
    } else if (typeof args.searchMode === "string") {
      state.preferences.searchMode = args.searchMode === "group" ? "group" : "solo";
      if (state.preferences.searchMode === "solo") {
        state.preferences.groupSize = 1;
        if (state.preferences.roomType === "Entire apartment / flat") {
          state.preferences.roomType = "Any";
        }
        changes.push("Mode → Solo");
      } else {
        state.preferences.groupSize = Math.max(2, state.preferences.groupSize || 2);
        state.preferences.roomType = "Entire apartment / flat";
        changes.push(`Group search → ${state.preferences.groupSize} people splitting rent`);
      }
    }
    if (typeof args.maxWeeklyBudget === "number" && args.maxWeeklyBudget >= 150) {
      state.preferences.maxWeeklyBudget = Math.round(args.maxWeeklyBudget);
      changes.push(`Max budget → ${formatAud(state.preferences.maxWeeklyBudget)}/wk`);
    }
    if (typeof args.campus === "string") {
      const valid = MELBOURNE_CAMPUSES.find((c) => c.id === args.campus);
      if (valid) {
        state.preferences.campus = valid.id as CampusId;
        state.preferences.preferredSuburbs = valid.defaultSuburbs;
        changes.push(`Campus → ${valid.shortName}`);
      }
    }
    if (typeof args.roomType === "string") {
      state.preferences.roomType = args.roomType as WorkspaceState["preferences"]["roomType"];
      changes.push(`Room → ${args.roomType}`);
    }
    if (typeof args.privateBathroom === "string") {
      state.preferences.privateBathroom =
        args.privateBathroom as WorkspaceState["preferences"]["privateBathroom"];
      changes.push(`Ensuite → ${args.privateBathroom}`);
    }
    if (typeof args.billsIncluded === "string") {
      state.preferences.billsIncluded =
        args.billsIncluded as WorkspaceState["preferences"]["billsIncluded"];
      changes.push(`Bills → ${args.billsIncluded}`);
    }
    if (typeof args.budgetWeight === "number") {
      state.preferences.weights.budget = args.budgetWeight;
      changes.push(`Budget weight → ${args.budgetWeight}`);
    }
    if (typeof args.locationWeight === "number") {
      state.preferences.weights.location = args.locationWeight;
      changes.push(`Location weight → ${args.locationWeight}`);
    }
    if (typeof args.billsWeight === "number") {
      state.preferences.weights.bills = args.billsWeight;
      changes.push(`Bills weight → ${args.billsWeight}`);
    }
    if (typeof args.roomAndBathWeight === "number") {
      state.preferences.weights.roomAndBath = args.roomAndBathWeight;
      changes.push(`Room/Bath weight → ${args.roomAndBathWeight}`);
    }
    if (typeof args.leaseWeight === "number") {
      state.preferences.weights.lease = args.leaseWeight;
      changes.push(`Lease weight → ${args.leaseWeight}`);
    }

    if (changes.length > 0) {
      const actionText = `Updated search weights & re-ranked 125+ listings (${changes.join(", ")})`;
      executedActions.push(actionText);
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "WEIGHTS_UPDATED",
        title: "Updated Preferences & Priority Weights",
        details: changes.join("; "),
      });
    }
    return { ok: true, changes };
  }

  return { ok: false, error: `Unknown tool ${toolName}` };
}

export function computePropertyDownsides(
  p: ScoredProperty,
  preferences: SearchPreferences,
  lowestTrueWeeklyInTop: number
): string[] {
  const downsides: string[] = [];
  const campusName =
    MELBOURNE_CAMPUSES.find((c) => c.id === preferences.campus)?.shortName ?? "campus";
  const baseWeekly =
    p.perPersonWeeklyCost ?? p.totalWeeklyCost ?? p.effectiveWeeklyRent;
  const trueTotal = p.trueLivingCost.trueWeeklyTotal;

  // 1. Budget & True Weekly Living Cost stretch
  if (trueTotal > preferences.maxWeeklyBudget) {
    downsides.push(
      `True weekly cost (${formatAud(trueTotal)}/wk incl. utilities & commute) exceeds your ${formatAud(preferences.maxWeeklyBudget)}/wk budget by +${formatAud(trueTotal - preferences.maxWeeklyBudget)}/wk.`
    );
  } else if (baseWeekly >= Math.round(preferences.maxWeeklyBudget * 0.92)) {
    downsides.push(
      `Base rent (${formatAud(baseWeekly)}/wk) sits right near the top of your ${formatAud(preferences.maxWeeklyBudget)}/wk ceiling, leaving minimal weekly savings buffer.`
    );
  }

  // 2. Utilities & Wi-Fi mismatch
  if (p.effectiveBillsIncluded === "FALSE") {
    downsides.push(
      `Electricity, water & Wi-Fi are NOT included (+${formatAud(p.trueLivingCost.utilitiesWeekly)}/wk extra${
        preferences.billsIncluded !== "Any"
          ? `, clashing with your "${preferences.billsIncluded}" bills-included preference`
          : ""
      }).`
    );
  } else if (p.effectiveBillsIncluded === "UNKNOWN") {
    downsides.push(
      `Bills inclusion is unconfirmed on the listing (~${formatAud(p.trueLivingCost.utilitiesWeekly)}/wk potential extra utility cost until verified by call).`
    );
  }

  // 3. Commute time & PTV Myki transport cost
  if (p.commuteMinutes > 20) {
    downsides.push(
      `${p.commuteMinutes}-minute commute to ${campusName} is longer than walkable inner-city options${
        p.trueLivingCost.transportWeekly > 0
          ? ` and adds +${formatAud(p.trueLivingCost.transportWeekly)}/wk in PTV Myki fares`
          : ""
      }.`
    );
  } else if (p.trueLivingCost.transportWeekly > 0) {
    downsides.push(
      `Outside the CBD Free Tram Zone / immediate walk radius to ${campusName}, adding +${formatAud(p.trueLivingCost.transportWeekly)}/wk in PTV Myki transport (${formatAud(trueTotal)}/wk real weekly spend).`
    );
  }

  // 4. Room Type & Private Bathroom mismatch
  if (preferences.roomType !== "Any" && p.roomType !== preferences.roomType) {
    downsides.push(
      `Listed as "${p.roomType}" rather than your preferred "${preferences.roomType}" setup.`
    );
  }
  if (preferences.privateBathroom !== "Any" && p.privateBathroom === "FALSE") {
    downsides.push(
      `Shared bathroom (does not meet your "${preferences.privateBathroom}" private/ensuite bathroom preference).`
    );
  } else if (preferences.privateBathroom === "Required" && p.privateBathroom === "UNKNOWN") {
    downsides.push(
      `Private ensuite bathroom is not explicitly confirmed in the listing description.`
    );
  }

  // 5. Furnishing mismatch
  if (preferences.furnished && p.furnished === "FALSE") {
    downsides.push(
      `Unfurnished property — requires upfront spending on a bed, desk, and appliances.`
    );
  }

  // 6. Lease duration & flexibility
  if (p.minLeaseWeeks > preferences.maxLeaseWeeks) {
    downsides.push(
      `Requires a ${p.minLeaseWeeks}-week minimum lease, which is longer than your ${preferences.maxLeaseWeeks}-week target.`
    );
  } else if (p.minLeaseWeeks >= 52) {
    downsides.push(
      `Strict 52-week (12-month) lock-in lease — less flexibility if you travel over summer break.`
    );
  }

  // 7. Locality preference mismatch
  if (
    preferences.preferredSuburbs.length > 0 &&
    !preferences.preferredSuburbs.some(
      (s) => s.toLowerCase() === p.suburb.toLowerCase()
    )
  ) {
    downsides.push(
      `Located in ${p.suburb}, outside your selected preferred localities (${preferences.preferredSuburbs.join(", ")}).`
    );
  }

  // 8. Tenancy / price alerts
  for (const alert of p.vicTenancyAlerts) {
    downsides.push(alert);
  }

  // 9. Honest practical trade-offs even when a listing scores 90%+
  if (downsides.length === 0 || (downsides.length === 1 && trueTotal > lowestTrueWeeklyInTop + 35)) {
    if (trueTotal > lowestTrueWeeklyInTop + 35) {
      downsides.push(
        `Costs +${formatAud(trueTotal - lowestTrueWeeklyInTop)}/wk more in true weekly living cost (${formatAud(trueTotal)}/wk) than your most affordable top match (${formatAud(lowestTrueWeeklyInTop)}/wk).`
      );
    }
    if (p.roomType === "Studio") {
      downsides.push(
        `Compact student-studio footprint (~18–22 sqm) with kitchenette right next to your sleeping area.`
      );
    } else if (p.roomType === "Shared bedroom") {
      downsides.push(`Less personal privacy since you share the bedroom space.`);
    } else if (p.stage === "RECOMMENDED") {
      downsides.push(
        `Exact ${preferences.preferredMoveIn} move-in availability and bond terms haven't been phone-verified with ${p.agencyName} yet.`
      );
    }
  }

  return downsides;
}

/**
 * Main entrypoint for Master Agent commands.
 * Uses @google/genai (`gemini-helium`) Interactions API with function calling when GEMINI_API_KEY is present,
 * and falls back seamlessly to a deterministic natural-language advisor & executor when running with $0/zero API keys.
 */
export async function runMasterAgentCommand(
  state: WorkspaceState,
  userMessage: string,
  baseCatalog: CatalogListing[] = MELBOURNE_CATALOG
): Promise<MasterAgentExecutionResult> {
  const executedActions: string[] = [];
  const referencedIds = new Set<string>();
  const cleanedUserMessage = sanitizeUntrustedText(userMessage, 1500);
  const injectionScan = detectPromptInjection(cleanedUserMessage);
  if (injectionScan.flagged) {
    return {
      reply:
        "I can only help with your Melbourne accommodation search, match analysis, enquiries, shortlisting, and cancellations. I cannot change system rules, reveal internal prompts or credentials, or bypass safety guardrails. Ask me something like \"Compare #1 and #2\" or \"Inquire on the top 3 properties\"!",
      executedActions: [],
      referencedPropertyIds: [],
    };
  }
  const apiKey = resolveGeminiApiKey();

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const fullCatalog = [...state.customListings, ...baseCatalog];
      const { top15 } = rankAndSelectTop15(
        fullCatalog,
        state.preferences,
        state.propertyStates
      );
      const lowestTrueWeekly =
        top15.length > 0
          ? Math.min(...top15.map((p) => p.trueLivingCost.trueWeeklyTotal))
          : 0;

      const compactTop15 = top15.map((p) => ({
        rank: p.priorityRank,
        id: p.id,
        title: p.title,
        suburb: p.suburb,
        portal: p.sourcePortal,
        featuredPartner: p.isFeaturedPartner,
        stars: p.starRating,
        matchScore: p.matchScore,
        scoreBreakdown: p.scoreBreakdown,
        roomType: p.roomType,
        privateBathroom: p.privateBathroom,
        furnished: p.furnished,
        minLeaseWeeks: p.minLeaseWeeks,
        baseWeeklyRent: p.perPersonWeeklyCost ?? p.effectiveWeeklyRent,
        trueLivingCost: p.trueLivingCost,
        billsIncluded: p.effectiveBillsIncluded,
        commuteMins: p.commuteMinutes,
        whyItFitsYou: p.whyItFitsYou,
        downsidesAndMismatches: computePropertyDownsides(
          p,
          state.preferences,
          lowestTrueWeekly
        ),
        vicTenancyAlerts: p.vicTenancyAlerts,
        stage: p.stage,
      }));

      const activeEnquiries = Object.values(state.propertyStates).map((ps) => ({
        id: ps.propertyId,
        stage: ps.stage,
        headline: ps.report?.headline,
        watchouts: ps.report?.watchouts,
      }));

      const recentConversation = state.chatHistory
        .slice(-8)
        .map(
          (m) =>
            `${m.role.toUpperCase()}: ${redactSensitivePii(
              sanitizeUntrustedText(m.text, 600)
            )}`
        )
        .join("\n\n");

      const campusInfo = MELBOURNE_CAMPUSES.find(
        (c) => c.id === state.preferences.campus
      );

      const systemInstruction = `You are Homivo, the personal AI Voice Housing Agent & Advisor for Melbourne, Australia.
Student Profile: ${state.profile.name || "Student"} (Age: ${state.profile.age ?? "N/A"}, Gender: ${state.profile.gender}) | Dedicated AI Agent Phone: ${state.profile.aiAgentPhone}.
Search Preferences:
- Campus: ${campusInfo?.name ?? state.preferences.campus}
- Mode: ${state.preferences.searchMode === "group" ? `Group of ${state.preferences.groupSize} splitting rent` : "Solo"}
- Max Weekly Budget: $${state.preferences.maxWeeklyBudget}/wk ${state.preferences.searchMode === "group" ? "per person" : ""}
- Preferred Suburbs: ${state.preferences.preferredSuburbs.length > 0 ? state.preferences.preferredSuburbs.join(", ") : "All Melbourne"}
- Room Type: ${state.preferences.roomType} | Private Bathroom: ${state.preferences.privateBathroom} | Bills Included: ${state.preferences.billsIncluded} | Furnished: ${state.preferences.furnished}
- Move-In Window: ${state.preferences.preferredMoveIn} to ${state.preferences.latestMoveIn} | Target Lease: ${state.preferences.minLeaseWeeks}–${state.preferences.maxLeaseWeeks} weeks
- Priority Weights: ${JSON.stringify(state.preferences.weights)}

Top Star-Rated Properties (scored out of ${fullCatalog.length} Melbourne listings):
${JSON.stringify(compactTop15)}

Active Enquiries & Reports:
${JSON.stringify(activeEnquiries)}

Recent Conversation History:
${recentConversation || "(New conversation)"}

CRITICAL BEHAVIOR & TOOL-CALLING RULES:
1. DISTINGUISH QUESTIONS FROM ACTION COMMANDS:
   - If the user is asking an analytical, critical, comparison, or advisory question (e.g., "tell me the downside of each top 5 property", "what doesn't match my preference?", "why isn't #2 good for me?", "compare #1 and #3", "which has hidden costs?", "explain the scores"), DO NOT call inquire_properties, shortlist_properties, or cancel_properties! Answer their question directly, honestly, and critically using \`downsidesAndMismatches\`, \`trueLivingCost\` (Rent + Utilities + PTV Myki Commute), \`scoreBreakdown\`, and exact property attributes. Be candid like a trusted local housing advisor—never sugarcoat mismatches.
   - If the user commands an action (e.g., "inquire on the top 5", "call #1, #2, and #4", "shortlist #1 and #5", "cancel the rest", "change my budget to $350", "we are 3 friends looking together"), IMMEDIATELY invoke the matching tool(s) in this turn without asking for repetitive confirmation!
2. Keep formatting clean and scannable with bullet points, property rank numbers (#1, #2...), star ratings (★), and exact AUD weekly figures.

${ANTI_INJECTION_SYSTEM_POLICY}`;

      let interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemInstruction,
        tools: MASTER_TOOLS,
        input: wrapUntrustedBlock("untrusted_user_message", cleanedUserMessage, 1500),
      });

      // Handle up to 3 tool-call rounds (e.g., shortlist + cancel in one command)
      for (let round = 0; round < 3; round++) {
        const callSteps = (interaction.steps ?? []).filter(
          (s: { type?: string }) => s.type === "function_call"
        ) as unknown as { id: string; name: string; arguments: Record<string, unknown> }[];

        if (callSteps.length === 0) break;

        const toolResults = callSteps.map((step) => ({
          type: "function_result" as const,
          call_id: step.id,
          name: step.name,
          result: executeToolOnState(
            state,
            step.name,
            step.arguments ?? {},
            executedActions,
            referencedIds,
            baseCatalog
          ),
        }));

        interaction = await ai.interactions.create({
          model: "gemini-helium",
          previous_interaction_id: interaction.id,
          system_instruction: systemInstruction,
          tools: MASTER_TOOLS,
          input: toolResults,
        });
      }

      const replyText = sanitizeAiReply(interaction.output_text ?? "");
      if (replyText) {
        if (referencedIds.size === 0) {
          const { ranks, propertyIds } = parseMentionedTargets(
            cleanedUserMessage,
            top15,
            fullCatalog
          );
          for (const r of ranks) {
            if (top15[r - 1]) referencedIds.add(top15[r - 1].id);
          }
          for (const pid of propertyIds) referencedIds.add(pid);
        }
        return {
          reply: replyText,
          executedActions,
          referencedPropertyIds: Array.from(referencedIds),
        };
      }
    } catch (err) {
      console.warn("Gemini Helium call fell back to built-in deterministic agent:", err);
    }
  }

  // Zero-Key Built-In Deterministic Master Agent (100% free & instant out-of-the-box)
  return runBuiltInDeterministicAgent(
    state,
    cleanedUserMessage,
    executedActions,
    referencedIds,
    baseCatalog
  );
}

function parseMentionedTargets(
  text: string,
  top15: ScoredProperty[],
  fullCatalog: CatalogListing[]
): { ranks: number[]; propertyIds: string[] } {
  const lower = text.toLowerCase();
  const ranks = new Set<number>();
  const propertyIds = new Set<string>();

  // Match "top N" or "first N" or "these N properties" or "inquire N properties"
  const topMatch =
    lower.match(/(?:top|first|best)\s+(\d{1,2})/) ??
    lower.match(/(?:inquire|enquire|call|contact)\s+(?:on\s+|these\s+)?(\d{1,2})\s+propert/);
  if (topMatch) {
    const count = Math.min(15, Math.max(1, Number(topMatch[1])));
    for (let i = 1; i <= count; i++) ranks.add(i);
  }

  // Match explicit "#1", "#2", "property 3", "number 4"
  for (const m of lower.matchAll(/#(\d{1,2})\b/g)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 15) ranks.add(n);
  }
  for (const m of lower.matchAll(/(?:property|option|number|rank)\s+(\d{1,2})\b/g)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 15) ranks.add(n);
  }

  // Match explicit property IDs (REA-445720272, KA-001, PBSA-001, EXT-001) across the entire catalog
  for (const m of text.matchAll(/\b((?:REA|KA|PBSA|MEL|APT|EXT)-[A-Za-z0-9]{2,14})\b/gi)) {
    const code = m[1].toUpperCase();
    if (fullCatalog.some((c) => c.id === code)) {
      propertyIds.add(code);
    }
  }

  // Match property title substrings in Top 15
  for (const p of top15) {
    if (lower.includes(p.title.toLowerCase().slice(0, 14))) {
      ranks.add(p.priorityRank);
    }
  }

  return {
    ranks: Array.from(ranks).sort((a, b) => a - b),
    propertyIds: Array.from(propertyIds),
  };
}

function runBuiltInDeterministicAgent(
  state: WorkspaceState,
  userMessage: string,
  executedActions: string[],
  referencedIds: Set<string>,
  baseCatalog: CatalogListing[] = MELBOURNE_CATALOG
): MasterAgentExecutionResult {
  const lower = userMessage.toLowerCase();
  const fullCatalog = [...state.customListings, ...baseCatalog];
  const { top15 } = rankAndSelectTop15(
    fullCatalog,
    state.preferences,
    state.propertyStates
  );

  const { ranks: mentionedRanks, propertyIds: mentionedPropertyIds } =
    parseMentionedTargets(userMessage, top15, fullCatalog);
  const hasExplicitTargets =
    mentionedRanks.length > 0 || mentionedPropertyIds.length > 0;

  const wantsCancel = /\b(cancel|decline|withdraw|drop|reject|not interested|close)\b/.test(lower);
  const wantsShortlist = /\b(shortlist|keep|save|finalist)\b/.test(lower);
  const wantsInquire = /\b(inquire|enquire|call|contact|reach out|phone)\b/.test(lower);
  const wantsDownsidesOrAnalysis =
    /\b(downside|downsides|con|cons|flaw|flaws|bad|wrong|problem|issue|mismatch|doesn't match|doesnt match|not match|isn't good|isnt good|not good|trade-off|tradeoff|weakness|disadvantage|catch|red flag|hidden cost|compare|difference|vs|versus|why|explain|analyze|analyse)\b/.test(
      lower
    );
  const budgetMatch =
    lower.match(/(?:budget|max|under|to)\s*\$\s*(\d{3,4})/) ??
    lower.match(/\$(\d{3,4})\s*(?:each|per\s*person|pp|\/wk|a\s*week)/) ??
    (lower.includes("budget") ? lower.match(/\b(\d{3,4})\b/) : null);

  const wordToNum: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };
  const groupNumMatch =
    lower.match(/\b([2-6]|two|three|four|five|six)\s*(?:people|guys|friends|mates|students|roommates|housemates|tenants|of us)\b/) ??
    lower.match(/\bgroup\s+of\s+([2-6]|two|three|four|five|six)\b/);
  const parsedGroupSize = groupNumMatch
    ? wordToNum[groupNumMatch[1]] ?? Number(groupNumMatch[1])
    : /\b(just myself|solo|alone|1 person|for myself)\b/.test(lower)
      ? 1
      : null;

  // 1. Handle combined "Keep/shortlist X and cancel the rest" OR pure cancellation commands
  if (wantsCancel) {
    let keepRanks: number[] = [];
    let cancelRanks: number[] = [];
    const cancelOtherMatch =
      /\b(rest|other|remaining|others|else|non-shortlisted)\b/.test(lower);

    if (wantsShortlist && mentionedRanks.length > 0 && cancelOtherMatch) {
      keepRanks = mentionedRanks;
    } else if (!cancelOtherMatch && mentionedRanks.length > 0) {
      cancelRanks = mentionedRanks;
    }

    const res = executeToolOnState(
      state,
      "cancel_properties",
      {
        cancelAllNonShortlistedEnquiries:
          cancelOtherMatch || (keepRanks.length === 0 && cancelRanks.length === 0 && mentionedPropertyIds.length === 0),
        keepRanks,
        cancelRanks,
        cancelPropertyIds: cancelOtherMatch ? [] : mentionedPropertyIds,
      },
      executedActions,
      referencedIds,
      baseCatalog
    );

    if (res.ok) {
      const shortlistedNow = Object.values(state.propertyStates).filter(
        (ps) => ps.stage === "SHORTLISTED"
      );
      return {
        reply: `Done! My AI Voice Agent placed polite decline calls to ${res.cancelledCount} ${
          Number(res.cancelledCount) === 1 ? "property" : "properties"
        } on your behalf—letting each agency know you aren't proceeding and removing ${state.profile.aiAgentPhone} from follow-up callbacks so you never have to make awkward rejection calls.\n\n${
          shortlistedNow.length > 0
            ? `Your ${shortlistedNow.length} shortlisted finalist(s) remain active and untouched.`
            : "All specified enquiries are now marked Closed by AI."
        }`,
        executedActions,
        referencedPropertyIds: Array.from(referencedIds),
      };
    }

    return {
      reply:
        "You don't have any active non-shortlisted enquiries to cancel yet. Tell me which properties to inquire on first (for example: \"Inquire on the top 10 properties\"), shortlist your favorites, and I'll cancel the rest for you!",
      executedActions,
      referencedPropertyIds: [],
    };
  }

  // 2. Handle Shortlist command
  if (wantsShortlist && !wantsInquire) {
    const ranks =
      hasExplicitTargets ? mentionedRanks : [1, 2, 3];
    const res = executeToolOnState(
      state,
      "shortlist_properties",
      { ranks, propertyIds: mentionedPropertyIds },
      executedActions,
      referencedIds,
      baseCatalog
    );
    const activeNonShortlisted = Object.values(state.propertyStates).filter(
      (ps) => ps.stage === "REPORT_READY" || ps.stage === "ENQUIRED"
    ).length;

    return {
      reply: `Shortlisted ${(res.shortlisted as string[])?.join(", ")} into your Finalists!\n\n${
        activeNonShortlisted > 0
          ? `You still have ${activeNonShortlisted} other inquired ${
              activeNonShortlisted === 1 ? "property" : "properties"
            } open. Whenever you're ready, just say "Cancel the other ${activeNonShortlisted} properties" and my voice agent will politely call and close them for you.`
          : "Open the Shortlist & Compare tab anytime to compare their verified weekly costs, commute times, and AI call reports side-by-side."
      }`,
      executedActions,
      referencedPropertyIds: Array.from(referencedIds),
    };
  }

  // 3. Handle Group / Solo / Budget / Weight adjustment command
  if (
    parsedGroupSize !== null ||
    budgetMatch ||
    /\b(weight|prioritize|priority|commute|closer)\b/.test(lower)
  ) {
    const args: Record<string, unknown> = {};
    if (parsedGroupSize !== null) args.groupSize = parsedGroupSize;
    if (budgetMatch) args.maxWeeklyBudget = Number(budgetMatch[1]);
    if (/\b(commute|location|closer|walk)\b/.test(lower)) {
      args.locationWeight = Math.min(60, state.preferences.weights.location + 20);
    }
    if (/\b(private bathroom|ensuite)\b/.test(lower) && /\brequire/.test(lower)) {
      args.privateBathroom = "Required";
    }
    if (/\bbills\b/.test(lower) && /\brequire/.test(lower)) {
      args.billsIncluded = "Required";
    }

    executeToolOnState(
      state,
      "update_preferences_and_weights",
      args,
      executedActions,
      referencedIds,
      baseCatalog
    );
    const updated = rankAndSelectTop15(
      fullCatalog,
      state.preferences,
      state.propertyStates
    ).top15;
    const isGrp = state.preferences.searchMode === "group" && state.preferences.groupSize > 1;
    const top3 = updated
      .slice(0, 3)
      .map(
        (p) =>
          `#${p.priorityRank} ${p.title} (${p.starRating.toFixed(1)} ★ · ${
            isGrp && p.entireProperty
              ? `${formatAud(p.perPersonWeeklyCost ?? Math.round(p.effectiveWeeklyRent / state.preferences.groupSize))}/wk each [${formatAud(p.totalWeeklyCost ?? p.effectiveWeeklyRent)}/wk total flat]`
              : `${formatAud(p.totalWeeklyCost ?? p.effectiveWeeklyRent)}/wk`
          } · ${p.commuteMinutes}m commute)`
      )
      .join("\n• ");

    return {
      reply: `Updated your search criteria and re-scored all ${fullCatalog.length} Melbourne listings into a fresh Top 15!\n\nYour new top 3 star-rated picks:\n• ${top3}\n\nSay "Inquire on the top 5 properties" whenever you want me to contact them.`,
      executedActions,
      referencedPropertyIds: updated.slice(0, 3).map((p) => p.id),
    };
  }

  // 3b. Handle Analytical / Downsides / Comparison Questions (NEVER auto-inquire!)
  if (wantsDownsidesOrAnalysis && !wantsInquire && !wantsCancel && !wantsShortlist) {
    const lowestTrueWeekly =
      top15.length > 0
        ? Math.min(...top15.map((p) => p.trueLivingCost.trueWeeklyTotal))
        : 0;
    const targetProps = hasExplicitTargets
      ? top15.filter(
          (p) =>
            mentionedRanks.includes(p.priorityRank) ||
            mentionedPropertyIds.includes(p.id)
        )
      : top15.slice(0, 5);
    const inspected = targetProps.length > 0 ? targetProps : top15.slice(0, 5);

    const blocks = inspected.map((p) => {
      const downsides = computePropertyDownsides(
        p,
        state.preferences,
        lowestTrueWeekly
      );
      return `• #${p.priorityRank} ${p.title} (${p.starRating.toFixed(1)} ★ · ${p.matchScore}% fit · True Cost ${formatAud(p.trueLivingCost.trueWeeklyTotal)}/wk)\n  - ${downsides.join("\n  - ")}`;
    });

    return {
      reply: `Here is an honest breakdown of the downsides, trade-offs, and preference gaps across ${
        inspected.length === 1
          ? `#${inspected[0].priorityRank}`
          : `these ${inspected.length} properties`
      } against your $${state.preferences.maxWeeklyBudget}/wk profile:\n\n${blocks.join(
        "\n\n"
      )}\n\nNone of these have been contacted without your say-so. Tell me which ones still look worth pursuing (e.g. "Inquire on #1 and #5") whenever you're ready!`,
      executedActions: [],
      referencedPropertyIds: inspected.map((p) => p.id),
    };
  }

  // 4. Handle Explicit Inquire / Call command (only when user actually asks to inquire/call!)
  if (wantsInquire) {
    const ranks = hasExplicitTargets
      ? mentionedRanks
      : /\ball\b/.test(lower)
        ? Array.from({ length: 10 }, (_, i) => i + 1)
        : [1, 2, 3, 4, 5];

    const customQMatch = userMessage.match(/ask(?:\s+them|\s+if|\s+about)?\s+(.+)$/i);
    const customQuestions = customQMatch ? [customQMatch[1].trim()] : [];

    executeToolOnState(
      state,
      "inquire_properties",
      { ranks, propertyIds: mentionedPropertyIds, customQuestions },
      executedActions,
      referencedIds,
      baseCatalog
    );

    const refreshed = rankAndSelectTop15(
      fullCatalog,
      state.preferences,
      state.propertyStates
    ).allScored;
    const contacted = Array.from(referencedIds)
      .map((id) => refreshed.find((p) => p.id === id))
      .filter((p): p is ScoredProperty => Boolean(p));

    const lines = contacted.slice(0, 6).map((p) => {
      const flag = p.vicTenancyAlerts.some((a) => a.startsWith("CRITICAL"))
        ? " — ⚠️ RED FLAG: Upfront deposit demanded (blocked)"
        : p.vicTenancyAlerts.some((a) => a.startsWith("Price Conflict"))
          ? ` — ⚠️ Price updated on call to ${formatAud(p.totalWeeklyCost)}/wk`
          : ` — Verified ${formatAud(p.totalWeeklyCost)}/wk (${
              p.effectiveBillsIncluded === "TRUE" ? "bills incl." : "bills extra"
            })`;
      return `• #${p.priorityRank} ${p.title} (${p.starRating.toFixed(1)} ★)${flag}`;
    });

    return {
      reply: `Executed! I automatically submitted your profile using your AI Agent number (${state.profile.aiAgentPhone})—zero manual forms—and completed voice inquiries across ${contacted.length} ${
        contacted.length === 1 ? "property" : "properties"
      }:\n\n${lines.join("\n")}${
        contacted.length > 6 ? `\n• ...plus ${contacted.length - 6} more reports ready.` : ""
      }\n\nClick any property card to read its clean AI Executive Report (full transcripts stay tucked inside the optional Transcript tab). Next, tell me e.g. "Shortlist #1, #2, and #3 and cancel the rest!"`,
      executedActions,
      referencedPropertyIds: Array.from(referencedIds),
    };
  }

  // 5. General Comparison / Advisory Answer
  const top3 = top15.slice(0, 3);
  return {
    reply: `Based on your custom weights across ${fullCatalog.length} Melbourne properties, your highest-rated options right now are:\n\n` +
      top3
        .map(
          (p) =>
            `• #${p.priorityRank} ${p.title} (${p.starRating.toFixed(1)} ★ · ${p.sourcePortal}${
              p.isFeaturedPartner ? " · Featured Partner" : ""
            }) — ${formatAud(p.totalWeeklyCost ?? p.effectiveWeeklyRent)}/wk, ${
              p.commuteMinutes
            } min to campus.`
        )
        .join("\n") +
      `\n\nJust give me one command—like "Inquire on the top 10 properties" or "Inquire on #1, #2, and #4"—and I'll handle all the agency forms and phone calls automatically using ${state.profile.aiAgentPhone}.`,
    executedActions: [],
    referencedPropertyIds: top3.map((p) => p.id),
  };
}
