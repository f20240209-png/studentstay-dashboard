import { getSuburbLifestyleHook } from "./suburb-advisor";
import {
  MELBOURNE_CAMPUSES,
  type CatalogListing,
  type PreferenceWeights,
  type PropertyRuntimeState,
  type ScoreBreakdown,
  type ScoredProperty,
  type SearchPreferences,
  type TrueLivingCostBreakdown,
} from "./types";

export function formatAud(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return "TBD on call";
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function normalizeWeights(w: PreferenceWeights): PreferenceWeights {
  const safe = {
    budget: Math.max(0, Number(w.budget) || 0),
    location: Math.max(0, Number(w.location) || 0),
    bills: Math.max(0, Number(w.bills) || 0),
    roomAndBath: Math.max(0, Number(w.roomAndBath) || 0),
    lease: Math.max(0, Number(w.lease) || 0),
  };
  const sum = safe.budget + safe.location + safe.bills + safe.roomAndBath + safe.lease;
  if (sum <= 0) {
    return { budget: 35, location: 25, bills: 15, roomAndBath: 15, lease: 10 };
  }
  return {
    budget: (safe.budget / sum) * 100,
    location: (safe.location / sum) * 100,
    bills: (safe.bills / sum) * 100,
    roomAndBath: (safe.roomAndBath / sum) * 100,
    lease: (safe.lease / sum) * 100,
  };
}

export function scoreToStars(matchScore: number): number {
  const raw = 1.6 + (Math.max(0, Math.min(100, matchScore)) / 100) * 3.4;
  return Math.max(1.0, Math.min(5.0, Math.round(raw * 10) / 10));
}

export function evaluateListing(
  listing: CatalogListing,
  prefs: SearchPreferences,
  runtime?: PropertyRuntimeState
): Omit<ScoredProperty, "priorityRank" | "priorityLabel"> {
  const weights = normalizeWeights(prefs.weights);
  const isGroupSearch = prefs.searchMode === "group" && (prefs.groupSize ?? 1) > 1;
  const groupSize = isGroupSearch ? Math.max(2, Math.round(prefs.groupSize)) : 1;
  const campusShort =
    MELBOURNE_CAMPUSES.find((c) => c.id === prefs.campus)?.shortName ?? "Campus";

  const entireProperty = Boolean(
    listing.isEntireProperty || listing.roomType === "Entire apartment / flat"
  );
  const bedroomsCount = listing.bedrooms ?? 1;
  const bathroomsCount = listing.bathrooms ?? 1;
  const occupantsSupported = listing.maxOccupants ?? bedroomsCount;

  const effectiveWeeklyRent = runtime?.verifiedWeeklyRent ?? listing.weeklyRent;
  const effectiveBillsIncluded = runtime?.verifiedBillsIncluded ?? listing.billsIncluded;

  const totalWeeklyCost: number | null =
    runtime?.verifiedTotalWeeklyCost !== undefined
      ? runtime.verifiedTotalWeeklyCost
      : effectiveBillsIncluded === "TRUE"
        ? effectiveWeeklyRent
        : effectiveBillsIncluded === "FALSE"
          ? effectiveWeeklyRent + listing.estimatedBillsWeekly
          : null;

  const rawTotalForEstimate =
    totalWeeklyCost ?? effectiveWeeklyRent + listing.estimatedBillsWeekly;

  const splitDivisor = isGroupSearch && entireProperty ? groupSize : 1;
  const perPersonWeeklyCost: number | null =
    totalWeeklyCost != null ? Math.round(totalWeeklyCost / splitDivisor) : null;
  const costComparedAgainstBudget = Math.round(rawTotalForEstimate / splitDivisor);

  const commuteMinutes = listing.campusTransitMinutes[prefs.campus] ?? 22;

  // True Weekly Living Cost Breakdown (Per-Person Rent + Utilities/Wi-Fi + Melbourne PTV Myki Transport)
  const rentWeeklyPerPerson = Math.round(effectiveWeeklyRent / splitDivisor);
  const utilitiesWeeklyPerPerson =
    effectiveBillsIncluded === "TRUE"
      ? 0
      : Math.max(14, Math.round((listing.estimatedBillsWeekly || 28) / splitDivisor));
  const utilitiesNote =
    effectiveBillsIncluded === "TRUE"
      ? "Included ($0 extra)"
      : effectiveBillsIncluded === "UNKNOWN"
        ? `Est. ~$${utilitiesWeeklyPerPerson}/wk (unconfirmed)`
        : isGroupSearch && entireProperty
          ? `~$${utilitiesWeeklyPerPerson}/wk each (split ${groupSize} ways)`
          : `~$${utilitiesWeeklyPerPerson}/wk electricity, water & Wi-Fi`;

  const isCbdCampus =
    prefs.campus === "rmit-city" ||
    prefs.campus === "latrobe-bundoora" ||
    prefs.campus === "vu-footscray";
  const inFreeTramSuburb =
    listing.suburb.toLowerCase() === "melbourne cbd" ||
    listing.suburb.toLowerCase() === "docklands";

  let transportWeekly = 44;
  let transportNote = `~$44/wk Myki commuter pass (${commuteMinutes}m to ${campusShort})`;
  if (commuteMinutes <= 8) {
    transportWeekly = 0;
    transportNote = `$0/wk — Walkable (${commuteMinutes}m to ${campusShort})`;
  } else if (isCbdCampus && inFreeTramSuburb) {
    transportWeekly = 0;
    transportNote = "$0/wk — Free Tram Zone to campus";
  } else if (commuteMinutes <= 14) {
    transportWeekly = 22;
    transportNote = `~$22/wk — Short tram/walk mix (${commuteMinutes}m to ${campusShort})`;
  }

  const trueLivingCost: TrueLivingCostBreakdown = {
    rentWeekly: rentWeeklyPerPerson,
    utilitiesWeekly: utilitiesWeeklyPerPerson,
    utilitiesNote,
    transportWeekly,
    transportNote,
    trueWeeklyTotal:
      rentWeeklyPerPerson + utilitiesWeeklyPerPerson + transportWeekly,
    allInclusiveAdvantage:
      utilitiesWeeklyPerPerson === 0 && transportWeekly <= 22,
  };

  const filterNotes: string[] = [];

  if (isGroupSearch) {
    if (!entireProperty || occupantsSupported < groupSize) {
      filterNotes.push(
        `Accommodates ${occupantsSupported} (need entire flat for ${groupSize} people)`
      );
    }
  } else {
    if (prefs.roomType !== "Any" && listing.roomType !== prefs.roomType) {
      filterNotes.push(`Room is ${listing.roomType.toLowerCase()}`);
    }
  }

  // Strict Locality Filter when user picked specific localities ("Search in selected localities")
  const inSelectedSuburb =
    prefs.preferredSuburbs.length === 0 ||
    prefs.preferredSuburbs.some(
      (s) => s.toLowerCase() === listing.suburb.toLowerCase()
    );
  if (
    prefs.searchScope === "selected-suburbs" &&
    prefs.preferredSuburbs.length > 0 &&
    !inSelectedSuburb
  ) {
    filterNotes.push(`Outside selected suburbs (${listing.suburb})`);
  }

  if (costComparedAgainstBudget > prefs.maxWeeklyBudget) {
    filterNotes.push(
      isGroupSearch
        ? `${formatAud(costComparedAgainstBudget - prefs.maxWeeklyBudget)}/wk per person above max budget`
        : `${formatAud(costComparedAgainstBudget - prefs.maxWeeklyBudget)}/wk above max budget`
    );
  }
  if (listing.availableFrom > prefs.latestMoveIn) {
    filterNotes.push(`Available ${listing.availableFrom} (after ${prefs.latestMoveIn})`);
  }
  if (
    !isGroupSearch &&
    prefs.privateBathroom === "Required" &&
    listing.privateBathroom !== "TRUE"
  ) {
    filterNotes.push("Shared bathroom (ensuite required)");
  }
  if (prefs.furnished && listing.furnished === "FALSE") {
    filterNotes.push("Unfurnished");
  }
  if (prefs.billsIncluded === "Required" && effectiveBillsIncluded === "FALSE") {
    filterNotes.push("Bills excluded");
  }
  const leaseOverlaps =
    listing.minLeaseWeeks <= prefs.maxLeaseWeeks &&
    listing.maxLeaseWeeks >= prefs.minLeaseWeeks;
  if (!leaseOverlaps) {
    filterNotes.push(`Lease ${listing.minLeaseWeeks}–${listing.maxLeaseWeeks} wks outside range`);
  }
  if (runtime?.scamOrPressureFlag) {
    filterNotes.push("VIC Scam Shield: upfront deposit pressure flagged");
  }

  const passesHardFilters = filterNotes.length === 0;

  // Victorian Tenancy Guardrails
  const vicTenancyAlerts: string[] = [];
  if (isGroupSearch && entireProperty) {
    vicTenancyAlerts.push(
      `Group Rent Split (${groupSize} people): ${formatAud(rawTotalForEstimate)}/wk whole property ÷ ${groupSize} = ${formatAud(costComparedAgainstBudget)}/wk per person.`
    );
  }
  if (listing.quotedPeriod === "CALENDAR_MONTH") {
    vicTenancyAlerts.push(
      `Quoted at ${formatAud(listing.quotedRent)}/calendar month → accurately converted to ${formatAud(listing.weeklyRent)}/wk (PCM × 12 ÷ 52).`
    );
  }
  const statutoryMaxBond = Math.round((effectiveWeeklyRent * 52) / 12);
  if (effectiveWeeklyRent <= 900 && listing.bond > statutoryMaxBond + 80) {
    vicTenancyAlerts.push(
      `VIC Tenancy Alert: Quoted bond (${formatAud(listing.bond)}) exceeds 1 calendar month's rent (~${formatAud(statutoryMaxBond)}). Verify RTBA compliance.`
    );
  }
  if (runtime?.priceConflictNote) {
    vicTenancyAlerts.push(`Price Conflict Caught on Call: ${runtime.priceConflictNote}`);
  }
  if (runtime?.scamOrPressureFlag) {
    vicTenancyAlerts.push(
      "CRITICAL RED FLAG: Agency requested payment/deposit before inspection or formal lease. Homivo blocked commitment."
    );
  }

  // 1. Budget sub-score (0–100)
  let budgetScore = 0;
  if (costComparedAgainstBudget <= prefs.maxWeeklyBudget) {
    const savingsRatio =
      (prefs.maxWeeklyBudget - costComparedAgainstBudget) /
      Math.max(1, prefs.maxWeeklyBudget);
    budgetScore = Math.min(100, Math.round(76 + savingsRatio * 95));
  } else {
    const overRatio =
      (costComparedAgainstBudget - prefs.maxWeeklyBudget) /
      Math.max(1, prefs.maxWeeklyBudget);
    budgetScore = Math.max(10, Math.round(62 - overRatio * 180));
  }

  // 2. Location & Campus Commute sub-score (0–100)
  const transitScore = Math.max(15, Math.min(100, Math.round(106 - commuteMinutes * 1.9)));
  const locationScore = Math.min(
    100,
    Math.round(transitScore * 0.75 + (inSelectedSuburb ? 25 : 8))
  );

  // 3. Bills & Cost Certainty sub-score (0–100)
  const billsScore =
    effectiveBillsIncluded === "TRUE"
      ? 100
      : effectiveBillsIncluded === "UNKNOWN"
        ? 60
        : prefs.billsIncluded === "Any"
          ? 70
          : 40;

  // 4. Room, Bathroom & Furnishing sub-score (0–100)
  let roomScore = 15;
  if (isGroupSearch) {
    if (entireProperty && bedroomsCount === groupSize) roomScore = 62;
    else if (entireProperty && occupantsSupported >= groupSize) roomScore = 58;
    if (bathroomsCount >= 2) roomScore += 20;
    else roomScore += 8;
  } else {
    roomScore =
      prefs.roomType === "Any" || listing.roomType === prefs.roomType ? 55 : 15;
    if (listing.privateBathroom === "TRUE") roomScore += 27;
    else if (prefs.privateBathroom === "Any") roomScore += 18;
    else if (prefs.privateBathroom === "Preferred") roomScore += 8;
  }
  if (listing.furnished === "TRUE") roomScore += 18;
  else if (!prefs.furnished) roomScore += 14;
  roomScore = Math.min(100, roomScore);

  // 5. Lease & Move-in Timing sub-score (0–100)
  let leaseScore = leaseOverlaps ? 55 : 15;
  if (listing.availableFrom <= prefs.preferredMoveIn) leaseScore += 45;
  else if (listing.availableFrom <= prefs.latestMoveIn) {
    const prefMs = +new Date(`${prefs.preferredMoveIn}T00:00:00Z`);
    const lateMs = +new Date(`${prefs.latestMoveIn}T00:00:00Z`);
    const availMs = +new Date(`${listing.availableFrom}T00:00:00Z`);
    const frac = lateMs > prefMs ? (lateMs - availMs) / (lateMs - prefMs) : 0.5;
    leaseScore += Math.round(22 + Math.max(0, Math.min(1, frac)) * 20);
  }
  leaseScore = Math.min(100, leaseScore);

  const scoreBreakdown: ScoreBreakdown = {
    budget: budgetScore,
    location: locationScore,
    bills: billsScore,
    roomAndBath: roomScore,
    lease: leaseScore,
  };

  let weighted =
    (budgetScore * weights.budget +
      locationScore * weights.location +
      billsScore * weights.bills +
      roomScore * weights.roomAndBath +
      leaseScore * weights.lease) /
    100;

  if (!passesHardFilters) {
    weighted = Math.max(12, weighted - 26);
  }
  if (runtime?.scamOrPressureFlag) {
    weighted = Math.min(weighted, 34);
  }

  const matchScore = Math.round(weighted * 10) / 10;
  const starRating = scoreToStars(matchScore);

  // Build Human-Readable "Why This Listing Is Best For You" bullets!
  const whyItFitsYou: string[] = [];
  if (costComparedAgainstBudget <= prefs.maxWeeklyBudget) {
    const diff = prefs.maxWeeklyBudget - costComparedAgainstBudget;
    whyItFitsYou.push(
      isGroupSearch && entireProperty
        ? `${formatAud(costComparedAgainstBudget)}/wk per person (${diff > 0 ? `${formatAud(diff)}/wk under` : "fits"} your ${formatAud(prefs.maxWeeklyBudget)}/wk each budget)`
        : diff > 0
          ? `${formatAud(diff)}/wk under your ${formatAud(prefs.maxWeeklyBudget)} weekly budget`
          : `Right on your ${formatAud(prefs.maxWeeklyBudget)}/wk budget`
    );
  }
  whyItFitsYou.push(
    `${commuteMinutes} min commute to ${campusShort} (${listing.suburb})`
  );
  whyItFitsYou.push(getSuburbLifestyleHook(listing.suburb));
  if (effectiveBillsIncluded === "TRUE" && listing.furnished === "TRUE") {
    whyItFitsYou.push("Move-in ready: furnished + all utilities & Wi-Fi included");
  } else if (effectiveBillsIncluded === "TRUE") {
    whyItFitsYou.push("All utilities & Wi-Fi bundled (no separate energy bills)");
  } else if (listing.furnished === "TRUE") {
    whyItFitsYou.push("Comes furnished — save $1,500+ on student furniture setup");
  }

  return {
    ...listing,
    stage: runtime?.stage ?? "RECOMMENDED",
    bedroomsCount,
    bathroomsCount,
    occupantsSupported,
    entireProperty,
    effectiveWeeklyRent,
    totalWeeklyCost,
    perPersonWeeklyCost,
    trueLivingCost,
    effectiveBillsIncluded,
    commuteMinutes,
    passesHardFilters,
    filterNotes,
    whyItFitsYou,
    vicTenancyAlerts,
    scoreBreakdown,
    matchScore,
    starRating,
    report: runtime?.report,
    cancellationNote: runtime?.cancellationNote,
    enquiredAt: runtime?.enquiredAt,
    shortlistedAt: runtime?.shortlistedAt,
    cancelledAt: runtime?.cancelledAt,
  };
}

export function rankAndSelectTop15(
  catalog: CatalogListing[],
  prefs: SearchPreferences,
  propertyStates: Record<string, PropertyRuntimeState>
): {
  top15: ScoredProperty[];
  matchingListings: ScoredProperty[];
  filteredCount: number;
  allScored: ScoredProperty[];
} {
  const campusObj = MELBOURNE_CAMPUSES.find((c) => c.id === prefs.campus);
  const campusShort = campusObj?.shortName ?? "Campus";
  const isGroup = prefs.searchMode === "group" && (prefs.groupSize ?? 1) > 1;

  const evaluated = catalog.map((item) =>
    evaluateListing(item, prefs, propertyStates[item.id])
  );

  // Filter strictly by locality scope if user explicitly chose specific suburbs
  const scopeFiltered =
    prefs.searchScope === "selected-suburbs" && prefs.preferredSuburbs.length > 0
      ? evaluated.filter((p) =>
          prefs.preferredSuburbs.some(
            (s) => s.toLowerCase() === p.suburb.toLowerCase()
          )
        )
      : evaluated;

  const basePool = scopeFiltered.length > 0 ? scopeFiltered : evaluated;
  const strictlyPassing = basePool.filter((p) => p.passesHardFilters);

  const sorted = [...basePool].sort((a, b) => {
    if (a.passesHardFilters !== b.passesHardFilters) {
      return a.passesHardFilters ? -1 : 1;
    }
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (a.commuteMinutes !== b.commuteMinutes) return a.commuteMinutes - b.commuteMinutes;
    const costA = a.perPersonWeeklyCost ?? a.effectiveWeeklyRent;
    const costB = b.perPersonWeeklyCost ?? b.effectiveWeeklyRent;
    return costA - costB;
  });

  const rankedPool: ScoredProperty[] = sorted.map((item, idx) => {
    const rank = idx + 1;
    const comparedCost = item.perPersonWeeklyCost ?? item.totalWeeklyCost;
    let priorityLabel = `#${rank} Best Match`;
    if (item.stage === "CANCELLED_BY_AI") {
      priorityLabel = "Cancelled by AI Agent";
    } else if (item.vicTenancyAlerts.some((a) => a.startsWith("CRITICAL RED FLAG"))) {
      priorityLabel = "Scam Shield Warning";
    } else if (rank === 1) {
      priorityLabel = isGroup
        ? `Best Group Split (${prefs.groupSize} People)`
        : "Best Overall Match";
    } else if (item.commuteMinutes <= 6) {
      priorityLabel = `Walk to ${campusShort}`;
    } else if (comparedCost != null && prefs.maxWeeklyBudget - comparedCost >= 45) {
      priorityLabel = isGroup ? "Lowest Cost Per Person" : "Great Budget Saver";
    } else if (item.effectiveBillsIncluded === "UNKNOWN") {
      priorityLabel = "AI Can Verify Bills";
    }
    return {
      ...item,
      priorityRank: rank,
      priorityLabel,
    };
  });

  // Also produce full allScored so active enquiries outside current suburb filter remain accessible
  const allSortedFull: ScoredProperty[] = [...evaluated]
    .sort((a, b) => b.matchScore - a.matchScore)
    .map((item, idx) => ({
      ...item,
      priorityRank:
        rankedPool.find((r) => r.id === item.id)?.priorityRank ?? idx + 1,
      priorityLabel:
        rankedPool.find((r) => r.id === item.id)?.priorityLabel ?? "Other Suburb",
    }));

  const matchingListings =
    strictlyPassing.length >= 6
      ? rankedPool.filter((p) => p.passesHardFilters)
      : rankedPool.slice(0, Math.min(30, rankedPool.length));

  return {
    top15: rankedPool.slice(0, 15),
    matchingListings,
    filteredCount: strictlyPassing.length,
    allScored: allSortedFull,
  };
}
