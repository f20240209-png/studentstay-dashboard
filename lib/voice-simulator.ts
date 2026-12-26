import { formatAud } from "./scoring";
import type {
  CatalogListing,
  PropertyReport,
  PropertyRuntimeState,
  SearchPreferences,
  TranscriptTurn,
  UserProfile,
} from "./types";

/**
 * Generates a realistic, structured AI Voice Call execution & Clean Property Report
 * when the Master Agent auto-enquires/calls an agency OR completes a live voice call.
 */
export function runSimulatedEnquiryCall(
  listing: CatalogListing,
  profile: UserProfile,
  prefs: SearchPreferences,
  options?: {
    direction?: "OUTBOUND_ENQUIRY" | "INBOUND_CALLBACK";
    customQuestions?: string[];
    liveTranscriptOverride?: TranscriptTurn[];
  }
): PropertyRuntimeState {
  const now = new Date().toISOString();
  const reveal = listing.hiddenCallReveal;
  const direction = options?.direction ?? "OUTBOUND_ENQUIRY";

  const verifiedWeeklyRent =
    reveal.negotiatedOrCorrectedWeeklyRent ?? listing.weeklyRent;
  const verifiedBillsIncluded = reveal.actualBillsIncluded ? "TRUE" : "FALSE";
  const verifiedTotalWeeklyCost = reveal.actualBillsIncluded
    ? verifiedWeeklyRent
    : verifiedWeeklyRent + reveal.extraWeeklyBillsIfExcluded;

  const firstName = profile.name.split(" ")[0] || "the tenant";
  const isGroup = prefs.searchMode === "group" && (prefs.groupSize ?? 1) > 1;
  const groupCount = isGroup ? Math.max(2, Math.round(prefs.groupSize)) : 1;
  const entireProp = Boolean(
    listing.isEntireProperty || listing.roomType === "Entire apartment / flat"
  );
  const perPersonCost =
    isGroup && entireProp
      ? Math.round(verifiedTotalWeeklyCost / groupCount)
      : verifiedTotalWeeklyCost;
  const customQs = options?.customQuestions?.filter(Boolean) ?? [];

  const defaultTurns: TranscriptTurn[] = [
    {
      speaker: "AGENCY",
      speakerName: `${listing.agentContactName} (${listing.agencyName})`,
      text:
        direction === "INBOUND_CALLBACK"
          ? `Hi there, this is ${listing.agentContactName} calling back from ${listing.agencyName} regarding the ${listing.sourcePortal} enquiry on ${listing.title} (${listing.referenceCode}).`
          : `Good afternoon, ${listing.agencyName} leasing desk, ${listing.agentContactName} speaking.`,
      timestamp: "00:02",
    },
    {
      speaker: "AI_AGENT",
      speakerName: `Homivo (for ${profile.name}${isGroup ? ` + ${groupCount - 1} housemates` : ""})`,
      text: isGroup
        ? `Hi ${listing.agentContactName}! I'm ${firstName}'s Homivo accommodation assistant calling on ${profile.aiAgentPhone}. ${firstName} and ${groupCount - 1} friends (a group of ${groupCount} co-tenants) are looking to share ${listing.title} in ${listing.suburb} moving in near ${prefs.preferredMoveIn}. Can I confirm you accept a joint group lease for ${groupCount} people, and verify the total weekly rent, bills, and bond?`
        : `Hi ${listing.agentContactName}! I'm ${firstName}'s Homivo accommodation assistant calling on ${profile.aiAgentPhone}. ${firstName} is looking for a ${listing.roomType.toLowerCase()} around ${listing.suburb} moving in near ${prefs.preferredMoveIn}. Can I quickly confirm the weekly total, bills, and bond on ${listing.title}?`,
      timestamp: "00:09",
    },
    {
      speaker: "AGENCY",
      speakerName: `${listing.agentContactName} (${listing.agencyName})`,
      text: reveal.pressureDepositRedFlag
        ? `Yeah look, ${listing.title} is ${formatAud(verifiedWeeklyRent)} a week including bills, available ${listing.availableFrom}, and the bond is ${formatAud(listing.bond)}. Lots of students want it—if you transfer an $800 holding deposit via PayID right now on this call, I'll lock it in before anyone inspects.`
        : reveal.priceConflictNote
          ? `Sure! Just a quick heads-up—the online ad still showed ${formatAud(listing.weeklyRent)}/wk, but the owner updated Semester 1 rent to ${formatAud(verifiedWeeklyRent)}/wk. ${reveal.actualBillsIncluded ? "All electricity, water, and NBN Wi-Fi are included." : `Utilities are shared separately, roughly $${reveal.extraWeeklyBillsIfExcluded}/wk.`} Bond is ${formatAud(verifiedWeeklyRent * 4)} lodged with the RTBA, available from ${listing.availableFrom}.`
          : `Of course! ${listing.title} at ${listing.address} is ${
              listing.quotedPeriod === "CALENDAR_MONTH"
                ? `${formatAud(listing.quotedRent)} per calendar month, which works out to ${formatAud(verifiedWeeklyRent)} per week`
                : `${formatAud(verifiedWeeklyRent)} per week`
            }. ${
              reveal.actualBillsIncluded
                ? "Electricity, water, gas, and unlimited Wi-Fi are all included in that price."
                : `Bills aren't bundled—budget around $${reveal.extraWeeklyBillsIfExcluded}/week for utilities and NBN.`
            } Bond is ${formatAud(listing.bond)} lodged with the Victorian RTBA, available ${listing.availableFrom} for ${listing.minLeaseWeeks} to ${listing.maxLeaseWeeks} weeks.`,
      timestamp: "00:21",
    },
    ...(customQs.length > 0
      ? ([
          {
            speaker: "AI_AGENT",
            speakerName: `Homivo (for ${profile.name})`,
            text: `Thanks! ${firstName} also asked me to check: ${customQs.join(" Also, ")}`,
            timestamp: "00:36",
          },
          {
            speaker: "AGENCY",
            speakerName: `${listing.agentContactName} (${listing.agencyName})`,
            text: `Happy to clarify—${listing.furnished === "TRUE" ? "the room comes fully furnished with bed, desk, chair, and wardrobe" : "the room is unfurnished"}, and we have both in-person and live video inspection slots open this Thursday afternoon.`,
            timestamp: "00:44",
          },
        ] as TranscriptTurn[])
      : []),
    {
      speaker: "AI_AGENT",
      speakerName: `Homivo (for ${profile.name})`,
      text: reveal.pressureDepositRedFlag
        ? `Understood—as an AI assistant I never authorize payments or lease commitments on calls, and ${firstName} only pays RTBA-lodged bonds after inspecting and reviewing a written Victorian residential tenancy agreement. I'll log these details for ${firstName}'s human review. Thank you!`
        : `Perfect, I have all the verified numbers recorded in ${firstName}'s report—no commitment today, and I'll let you know as soon as ${firstName} shortlists finalists for inspection. Thanks for your time, ${listing.agentContactName}!`,
      timestamp: "00:52",
    },
  ];

  const transcriptTurns = options?.liveTranscriptOverride?.length
    ? options.liveTranscriptOverride
    : defaultTurns;

  const pros: string[] = [];
  const watchouts: string[] = [];

  if (perPersonCost <= prefs.maxWeeklyBudget) {
    const under = prefs.maxWeeklyBudget - perPersonCost;
    pros.push(
      isGroup && entireProp
        ? `${formatAud(perPersonCost)}/wk per person (${formatAud(verifiedTotalWeeklyCost)}/wk split ${groupCount} ways — ${formatAud(under)}/wk under each person's ${formatAud(prefs.maxWeeklyBudget)} budget)`
        : under > 0
          ? `${formatAud(under)}/wk under your ${formatAud(prefs.maxWeeklyBudget)} weekly budget (all-in ${formatAud(verifiedTotalWeeklyCost)}/wk)`
          : `Matches your exact ${formatAud(prefs.maxWeeklyBudget)}/wk budget all-in`
    );
  } else {
    watchouts.push(
      isGroup && entireProp
        ? `Per-person share (${formatAud(perPersonCost)}/wk each across ${groupCount} people) exceeds your ${formatAud(prefs.maxWeeklyBudget)}/wk per-person budget`
        : `Total weekly cost (${formatAud(verifiedTotalWeeklyCost)}/wk) exceeds your ${formatAud(prefs.maxWeeklyBudget)}/wk budget by ${formatAud(verifiedTotalWeeklyCost - prefs.maxWeeklyBudget)}/wk`
    );
  }

  if (reveal.actualBillsIncluded) {
    pros.push("All utilities + NBN Wi-Fi verified included on call (zero bill shock)");
  } else {
    watchouts.push(`Utilities excluded — allow ~${formatAud(reveal.extraWeeklyBillsIfExcluded)}/wk extra`);
  }

  const commute = listing.campusTransitMinutes[prefs.campus] ?? 25;
  if (commute <= 15) {
    pros.push(`Fast ${commute}-min campus commute (${listing.transitSummary})`);
  }

  if (listing.privateBathroom === "TRUE") {
    pros.push("Private ensuite bathroom confirmed");
  }

  if (reveal.priceConflictNote) {
    watchouts.push(reveal.priceConflictNote);
  }

  if (reveal.pressureDepositRedFlag) {
    watchouts.push(
      "HIGH RISK: Caller demanded an immediate $800 holding deposit on the call & quoted bond > 4 weeks rent. Do not pay upfront."
    );
  }

  const recommendation: PropertyReport["recommendation"] = reveal.pressureDepositRedFlag
    ? "DECLINE_RECOMMENDED"
    : perPersonCost <= prefs.maxWeeklyBudget && commute <= 25
      ? "STRONG_SHORTLIST"
      : perPersonCost <= prefs.maxWeeklyBudget + 25
        ? "WORTH_CONSIDERING"
        : "CAUTION";

  const headline = reveal.pressureDepositRedFlag
    ? "Red Flag Detected: Upfront Deposit Pressure Blocked"
    : reveal.priceConflictNote
      ? `Verified at ${formatAud(verifiedTotalWeeklyCost)}/wk (Mid-Call Price Update Caught)`
      : isGroup && entireProp
        ? `Verified ${formatAud(perPersonCost)}/wk Each (÷ ${groupCount} · ${formatAud(verifiedTotalWeeklyCost)}/wk Total Flat)`
        : `Verified ${formatAud(verifiedTotalWeeklyCost)}/wk All-In · ${reveal.actualBillsIncluded ? "Bills Included" : "Bills Extra"}`;

  const report: PropertyReport = {
    headline,
    executiveSummary: reveal.agentPersonalityNote,
    verifiedWeeklyTotal: verifiedTotalWeeklyCost,
    verifiedFacts: [
      ...(isGroup && entireProp
        ? [
            {
              label: `Per-Person Split (÷ ${groupCount})`,
              value: `${formatAud(perPersonCost)} / week each`,
              verifiedByCall: true,
            },
          ]
        : []),
      {
        label: isGroup && entireProp ? "Whole Flat Weekly Total" : "Verified Weekly Total",
        value: `${formatAud(verifiedTotalWeeklyCost)} / week`,
        verifiedByCall: true,
      },
      {
        label: "Utilities & Wi-Fi",
        value: reveal.actualBillsIncluded
          ? "Included (verified on call)"
          : `Excluded (~$${reveal.extraWeeklyBillsIfExcluded}/wk est.)`,
        verifiedByCall: true,
      },
      {
        label: "Bond (RTBA)",
        value: formatAud(reveal.priceConflictNote ? verifiedWeeklyRent * 4 : listing.bond),
        verifiedByCall: true,
      },
      {
        label: "Earliest Move-In",
        value: reveal.earliestFlexibleMoveIn ?? listing.availableFrom,
        verifiedByCall: true,
      },
      {
        label: "Lease Flexibility",
        value: `${reveal.minLeaseAcceptedWeeks ?? listing.minLeaseWeeks}–${listing.maxLeaseWeeks} weeks`,
        verifiedByCall: true,
      },
      {
        label: "Portal Source",
        value: listing.sourcePortal,
        verifiedByCall: false,
      },
    ],
    pros,
    watchouts,
    recommendation,
    callDirection: direction,
    callDurationSec: 56,
    completedAt: now,
    transcriptTurns,
  };

  return {
    propertyId: listing.id,
    stage: "REPORT_READY",
    enquiredAt: now,
    customQuestionsAsked: customQs,
    verifiedWeeklyRent,
    verifiedBillsIncluded,
    verifiedTotalWeeklyCost,
    priceConflictNote: reveal.priceConflictNote,
    scamOrPressureFlag: Boolean(reveal.pressureDepositRedFlag),
    report,
  };
}

/**
 * Places a polite outbound AI cancellation call so the user never has to endure
 * awkward human-to-human rejection phone calls.
 */
export function runSimulatedCancellationCall(
  listing: CatalogListing,
  profile: UserProfile,
  existing?: PropertyRuntimeState,
  liveTranscriptOverride?: TranscriptTurn[]
): PropertyRuntimeState {
  const now = new Date().toISOString();
  const firstName = profile.name.split(" ")[0] || "our user";

  const turns: TranscriptTurn[] = liveTranscriptOverride?.length
    ? liveTranscriptOverride
    : [
        {
          speaker: "AGENCY",
          speakerName: `${listing.agentContactName} (${listing.agencyName})`,
          text: `Hello, ${listing.agencyName}, ${listing.agentContactName} speaking.`,
          timestamp: "00:02",
        },
        {
          speaker: "AI_AGENT",
          speakerName: `Homivo (for ${profile.name})`,
          text: `Hi ${listing.agentContactName}, I'm calling on behalf of ${profile.name} from their Homivo assistant (${profile.aiAgentPhone}) regarding enquiry reference ${listing.referenceCode} for ${listing.title}. ${firstName} has shortlisted another property closer to their requirements and asked me to politely let you know they won't be proceeding, so you can release the room to other applicants.`,
          timestamp: "00:08",
        },
        {
          speaker: "AGENCY",
          speakerName: `${listing.agentContactName} (${listing.agencyName})`,
          text: `No worries at all, thanks for letting us know promptly! I've closed ${firstName}'s enquiry on ${listing.referenceCode} and removed their number from follow-ups.`,
          timestamp: "00:21",
        },
        {
          speaker: "AI_AGENT",
          speakerName: `Homivo (for ${profile.name})`,
          text: `Really appreciate your help, ${listing.agentContactName}. Have a great day!`,
          timestamp: "00:26",
        },
      ];

  const prevReport = existing?.report;

  return {
    ...existing,
    propertyId: listing.id,
    stage: "CANCELLED_BY_AI",
    cancelledAt: now,
    cancellationNote: `AI Voice Agent spoke with ${listing.agentContactName} at ${listing.agencyName} (${listing.agencyPhone}), politely declined ${listing.referenceCode}, and stopped follow-up calls.`,
    report: {
      headline: `Enquiry Closed by AI Voice Call (${listing.referenceCode})`,
      executiveSummary: `Spoke with ${listing.agentContactName} at ${listing.agencyName}. Politely declined interest on ${profile.name}'s behalf and confirmed removal from agency callback lists.`,
      verifiedWeeklyTotal:
        prevReport?.verifiedWeeklyTotal ?? existing?.verifiedTotalWeeklyCost ?? listing.weeklyRent,
      verifiedFacts: prevReport?.verifiedFacts ?? [
        { label: "Cancellation Status", value: "Confirmed closed on call", verifiedByCall: true },
        { label: "Agency Contact", value: `${listing.agentContactName} (${listing.agencyPhone})`, verifiedByCall: true },
      ],
      pros: prevReport?.pros ?? [],
      watchouts: prevReport?.watchouts ?? [],
      recommendation: "DECLINE_RECOMMENDED",
      callDirection: "OUTBOUND_CANCELLATION",
      callDurationSec: 28,
      completedAt: now,
      transcriptTurns: turns,
    },
  };
}
