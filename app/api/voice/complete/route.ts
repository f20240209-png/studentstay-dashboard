import { NextResponse } from "next/server";
import { MELBOURNE_CATALOG } from "@/lib/melbourne-catalog";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { formatAud } from "@/lib/scoring";
import { buildSnapshot, loadWorkspace, saveWorkspace } from "@/lib/store";
import type { TranscriptTurn } from "@/lib/types";
import {
  runSimulatedCancellationCall,
  runSimulatedEnquiryCall,
} from "@/lib/voice-simulator";

const CALL_MODES = ["OUTBOUND_ENQUIRY", "INBOUND_CALLBACK", "OUTBOUND_CANCELLATION"];

export async function POST(request: Request) {
  const limit = rateLimit(`complete:min:${clientIp(request)}`, 20, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  try {
    const workspaceId =
      request.headers.get("x-workspace-id") || "melbourne-demo-session";
    const body = (await request.json()) as {
      propertyId: string;
      callMode: "OUTBOUND_ENQUIRY" | "INBOUND_CALLBACK" | "OUTBOUND_CANCELLATION";
      turns: TranscriptTurn[];
      durationSec?: number;
    };

    if (
      !Array.isArray(body.turns) ||
      body.turns.length > 40 ||
      !CALL_MODES.includes(body.callMode)
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    body.turns = body.turns.map((t) => ({
      ...t,
      text: String(t.text ?? "").slice(0, 800),
    }));

    const state = await loadWorkspace(workspaceId);
    const fullCatalog = [...state.customListings, ...MELBOURNE_CATALOG];
    const listing = fullCatalog.find((c) => c.id === body.propertyId);
    if (!listing) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    if (body.callMode === "OUTBOUND_CANCELLATION") {
      state.propertyStates[listing.id] = runSimulatedCancellationCall(
        listing,
        state.profile,
        state.propertyStates[listing.id],
        body.turns
      );
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "AI_CANCELLATION_CALL",
        title: `Live AI Cancellation Call Completed · ${listing.title}`,
        details: `Politely declined ${listing.referenceCode} with ${listing.agencyName}.`,
        propertyId: listing.id,
      });
      await saveWorkspace(state);
      return NextResponse.json(buildSnapshot(state));
    }

    // Parse any live spoken overrides from the actual conversation transcript!
    const agencyText = body.turns
      .filter((t) => t.speaker === "AGENCY")
      .map((t) => t.text)
      .join(" ");
    const agencyLower = agencyText.toLowerCase();

    const baseState = runSimulatedEnquiryCall(
      listing,
      state.profile,
      state.preferences,
      {
        direction: body.callMode,
        liveTranscriptOverride: body.turns,
      }
    );

    // Check if the human playing the agency quoted a specific weekly dollar price during the live call
    const rentMatch =
      agencyLower.match(/\$(\d{3})\s*(?:per\s*week|a\s*week|\/wk|\/week|weekly)/) ??
      agencyLower.match(/(?:rent\s+is|currently)\s+\$?(\d{3})\b/);
    if (rentMatch) {
      const spokenRent = Number(rentMatch[1]);
      if (spokenRent >= 180 && spokenRent <= 1200) {
        baseState.verifiedWeeklyRent = spokenRent;
        if (spokenRent !== listing.weeklyRent) {
          baseState.priceConflictNote = `Listing advertised ${formatAud(
            listing.weeklyRent
          )}/wk, while agency stated ${formatAud(spokenRent)}/wk on the live call.`;
        }
      }
    }

    if (/\b(not included|excluded|extra|separate|pay your own)\b/.test(agencyLower)) {
      baseState.verifiedBillsIncluded = "FALSE";
      baseState.verifiedTotalWeeklyCost =
        (baseState.verifiedWeeklyRent ?? listing.weeklyRent) + 30;
    } else if (/\b(all bills included|bills are included|utilities included|wifi included|everything included)\b/.test(agencyLower)) {
      baseState.verifiedBillsIncluded = "TRUE";
      baseState.verifiedTotalWeeklyCost =
        baseState.verifiedWeeklyRent ?? listing.weeklyRent;
    }

    if (/\b(deposit now|payid|transfer now|before inspection|wire)\b/.test(agencyLower)) {
      baseState.scamOrPressureFlag = true;
    }

    if (baseState.report) {
      baseState.report.callDurationSec = body.durationSec ?? 45;
      baseState.report.verifiedWeeklyTotal = baseState.verifiedTotalWeeklyCost ?? null;
      baseState.report.headline = baseState.scamOrPressureFlag
        ? "Red Flag Caught on Live Call: Upfront Deposit Demanded"
        : `Live Call Verified: ${formatAud(baseState.verifiedTotalWeeklyCost)}/wk (${
            baseState.verifiedBillsIncluded === "TRUE" ? "Bills Included" : "Bills Extra"
          })`;
      if (baseState.priceConflictNote && !baseState.report.watchouts.includes(baseState.priceConflictNote)) {
        baseState.report.watchouts.unshift(baseState.priceConflictNote);
      }
      if (baseState.scamOrPressureFlag) {
        baseState.report.recommendation = "DECLINE_RECOMMENDED";
        baseState.report.watchouts.unshift(
          "HIGH RISK: Caller asked for an upfront transfer/deposit during the live phone call. Commitment blocked."
        );
      }
    }

    if (state.propertyStates[listing.id]?.stage === "SHORTLISTED") {
      baseState.stage = "SHORTLISTED";
      baseState.shortlistedAt = state.propertyStates[listing.id]?.shortlistedAt;
    }

    state.propertyStates[listing.id] = baseState;
    state.activityLog.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type: "VOICE_CALL_COMPLETED",
      title: `Live Voice Call Report Ready · ${listing.title}`,
      details: baseState.report?.headline ?? "Structured report generated from call.",
      propertyId: listing.id,
    });

    await saveWorkspace(state);
    return NextResponse.json(buildSnapshot(state));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save call report" },
      { status: 500 }
    );
  }
}
