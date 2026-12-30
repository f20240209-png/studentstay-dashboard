import { NextResponse } from "next/server";
import { redactSensitivePii, sanitizeUntrustedText } from "@/lib/ai-safety";
import { getActiveMelbourneCatalog } from "@/lib/listings-repo";
import { enforceDailyQuota, getRuntimeControls } from "@/lib/quotas";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { formatAud } from "@/lib/scoring";
import { buildSnapshotAsync, loadWorkspace, saveWorkspace } from "@/lib/store";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import {
  parseJsonBody,
  sanitizeWorkspaceId,
  voiceCompleteSchema,
} from "@/lib/validation";
import {
  runSimulatedCancellationCall,
  runSimulatedEnquiryCall,
} from "@/lib/voice-simulator";

export async function POST(request: Request) {
  const limit = rateLimit(`complete:min:${clientIp(request)}`, 20, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec);

  try {
    const authUser = await getAuthenticatedUser();
    const workspaceId = authUser
      ? authUser.defaultWorkspaceId
      : sanitizeWorkspaceId(request.headers.get("x-workspace-id"));
    const parsed = await parseJsonBody(request, voiceCompleteSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const controls = await getRuntimeControls();
    if (!controls.map.voice_calls_enabled) {
      return NextResponse.json(
        {
          error:
            "AI Voice calls are temporarily paused by Homivo operations. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    const quota = await enforceDailyQuota({
      scopeKey: authUser ? `user:${authUser.id}` : `guest:${workspaceId}`,
      metric:
        body.callMode === "OUTBOUND_CANCELLATION"
          ? "voice_cancellations"
          : "voice_enquiries",
      authenticated: Boolean(authUser),
      increment: 1,
    });
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Daily AI voice call limit reached (${quota.limit}/day). Please try again tomorrow.`,
        },
        { status: 429 }
      );
    }

    const sanitizedTurns = body.turns.map((turn) => ({
      ...turn,
      speakerName: sanitizeUntrustedText(turn.speakerName, 120),
      text: redactSensitivePii(sanitizeUntrustedText(turn.text, 800)),
    }));

    const state = await loadWorkspace(workspaceId, authUser?.id);
    const { listings: activeCatalog } = await getActiveMelbourneCatalog();
    const fullCatalog = [...state.customListings, ...activeCatalog];
    const listing = fullCatalog.find((c) => c.id === body.propertyId);
    if (!listing) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    if (body.callMode === "OUTBOUND_CANCELLATION") {
      state.propertyStates[listing.id] = runSimulatedCancellationCall(
        listing,
        state.profile,
        state.propertyStates[listing.id],
        sanitizedTurns
      );
      state.activityLog.unshift({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        type: "AI_CANCELLATION_CALL",
        title: `Live AI Cancellation Call Completed · ${listing.title}`,
        details: `Politely declined ${listing.referenceCode} with ${listing.agencyName}.`,
        propertyId: listing.id,
      });
      await saveWorkspace(state, authUser?.id);
      return NextResponse.json(await buildSnapshotAsync(state));
    }

    // Parse any live spoken overrides from the actual conversation transcript!
    const agencyText = sanitizedTurns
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
        liveTranscriptOverride: sanitizedTurns,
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

    await saveWorkspace(state, authUser?.id);
    return NextResponse.json(await buildSnapshotAsync(state));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save call report" },
      { status: 500 }
    );
  }
}
