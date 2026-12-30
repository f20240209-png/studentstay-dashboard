import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import {
  ANTI_INJECTION_SYSTEM_POLICY,
  redactSensitivePii,
  sanitizeAiReply,
  sanitizeUntrustedText,
  wrapUntrustedBlock,
} from "@/lib/ai-safety";
import { resolveGeminiApiKey } from "@/lib/env";
import { getActiveMelbourneCatalog } from "@/lib/listings-repo";
import { getRuntimeControls } from "@/lib/quotas";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { loadWorkspace } from "@/lib/store";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import {
  parseJsonBody,
  sanitizeWorkspaceId,
  voiceTurnSchema,
} from "@/lib/validation";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const perMinute = rateLimit(`turn:min:${ip}`, 30, 60_000);
  if (!perMinute.ok) return tooManyRequests(perMinute.retryAfterSec);
  const perHour = rateLimit(`turn:hour:${ip}`, 300, 60 * 60_000);
  if (!perHour.ok) return tooManyRequests(perHour.retryAfterSec);

  try {
    const authUser = await getAuthenticatedUser();
    const workspaceId = authUser
      ? authUser.defaultWorkspaceId
      : sanitizeWorkspaceId(request.headers.get("x-workspace-id"));
    const parsed = await parseJsonBody(request, voiceTurnSchema);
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

    const state = await loadWorkspace(workspaceId, authUser?.id);
    const { listings: activeCatalog } = await getActiveMelbourneCatalog();
    const fullCatalog = [...state.customListings, ...activeCatalog];
    const listing =
      fullCatalog.find((c) => c.id === body.propertyId) ?? fullCatalog[0];
    const firstName = state.profile.name.split(" ")[0] || "Alex";
    const isGroup =
      state.preferences.searchMode === "group" &&
      (state.preferences.groupSize ?? 1) > 1;
    const groupDesc = isGroup
      ? `a group of ${state.preferences.groupSize} friends/co-tenants splitting rent (max $${state.preferences.maxWeeklyBudget}/wk per person, $${state.preferences.maxWeeklyBudget * state.preferences.groupSize}/wk combined)`
      : `max $${state.preferences.maxWeeklyBudget}/wk solo`;

    const apiKey = resolveGeminiApiKey();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const modePrompt =
          body.callMode === "OUTBOUND_CANCELLATION"
            ? `You are placing a polite outbound CANCELLATION phone call on behalf of ${state.profile.name} (from ${state.profile.aiAgentPhone}) to ${listing.agentContactName} at ${listing.agencyName} regarding ${listing.title} (ref ${listing.referenceCode}). Politely let them know ${firstName} has chosen another accommodation option, thank them for their time, ask to close the enquiry so ${firstName} receives no further follow-up calls, and wrap up warmly in 1-2 short spoken sentences.`
            : `You are ${state.profile.name}'s Homivo Voice Assistant speaking on a live phone call (${state.profile.aiAgentPhone}) with leasing agent ${listing.agentContactName} from ${listing.agencyName} about ${listing.title} (${listing.address}, listed at $${listing.weeklyRent}/wk).
${firstName}'s search is: ${groupDesc}, move-in around ${state.preferences.preferredMoveIn}, lease ${state.preferences.minLeaseWeeks}-${state.preferences.maxLeaseWeeks} weeks.
RULES:
- Keep your spoken reply natural, concise (1 to 2 sentences max, suitable for TTS voice).
- Always disclose you are an AI assistant if asked.
- Never agree to pay any holding deposit, PayID transfer, or sign a lease on the phone—politely push back if pressured!
- Ask one clear next question if any of these are not yet confirmed in the conversation: (1) exact weekly rent & whether electricity/water/Wi-Fi bills are included, (2) RTBA bond amount, (3) earliest move-in date & lease length, (4) video or in-person inspection availability. Once all are answered, thank them warmly and wrap up the call.`;

        const historyText = [
          ...body.turns.map(
            (t) =>
              `${t.speaker}: ${redactSensitivePii(sanitizeUntrustedText(t.text, 500))}`
          ),
          `AGENCY: ${redactSensitivePii(sanitizeUntrustedText(body.agencyUtterance, 500))}`,
        ].join("\n");

        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          system_instruction: `${modePrompt}\n\n${ANTI_INJECTION_SYSTEM_POLICY}`,
          input: `Conversation so far:\n${wrapUntrustedBlock("untrusted_agency_speech", historyText, 2400)}\n\nRespond with ONLY the exact spoken words of AI_AGENT (no speaker prefix, no markdown):`,
        });

        const spoken = sanitizeAiReply(interaction.output_text ?? "", 800);
        if (spoken) {
          return NextResponse.json({ aiReply: spoken, shouldEndCall: /have a great day|thank you for your time|goodbye/i.test(spoken) });
        }
      } catch (e) {
        console.warn("Gemini live voice turn fallback:", e);
      }
    }

    // Zero-Key Built-In Conversational Voice Dialogue Engine
    const lower = body.agencyUtterance.toLowerCase();
    const aiTurnCount = body.turns.filter((t) => t.speaker === "AI_AGENT").length;

    if (body.callMode === "OUTBOUND_CANCELLATION") {
      if (aiTurnCount <= 1) {
        return NextResponse.json({
          aiReply: `Thanks so much ${listing.agentContactName}! Please go ahead and close reference ${listing.referenceCode} and remove ${state.profile.aiAgentPhone} from your callback list. Wishing you all the best filling the room—goodbye!`,
          shouldEndCall: true,
        });
      }
      return NextResponse.json({
        aiReply: "Appreciate it, take care and have a lovely afternoon!",
        shouldEndCall: true,
      });
    }

    // Scam / upfront deposit pressure guardrail during live spoken call!
    if (/\b(deposit|payid|transfer now|pay now|hold it today|bank transfer)\b/.test(lower)) {
      return NextResponse.json({
        aiReply: `I appreciate you letting me know, ${listing.agentContactName}, however I'm not authorized to transfer holding deposits or accept leases on a phone call. ${firstName} only lodges bonds through the Victorian RTBA after inspecting. I've recorded these terms for ${firstName}'s human review—thank you for your time!`,
        shouldEndCall: true,
      });
    }

    const fullConvo = `${body.turns.map((t) => t.text).join(" ")} ${body.agencyUtterance}`.toLowerCase();
    const hasBillsInfo = /\b(bill|wifi|wi-fi|internet|electric|utilit|includ|exclud|extra)\b/.test(fullConvo);
    const hasBondInfo = /\b(bond|rtba|four weeks|4 weeks|\$\d{4})\b/.test(fullConvo);
    const hasInspectInfo = /\b(inspect|thursday|friday|saturday|video|tour|view)\b/.test(fullConvo);

    if (!hasBillsInfo) {
      return NextResponse.json({
        aiReply: `Got it, thanks! Could you confirm whether electricity, water, and Wi-Fi bills are included in that weekly rent, or roughly how much utilities run per week?`,
        shouldEndCall: false,
      });
    }
    if (!hasBondInfo) {
      return NextResponse.json({
        aiReply: `That's really helpful. And can I confirm the total bond amount—is it the standard 4 weeks' rent lodged with the Victorian RTBA, and is ${state.preferences.preferredMoveIn} still good for move-in?`,
        shouldEndCall: false,
      });
    }
    if (!hasInspectInfo && aiTurnCount < 3) {
      return NextResponse.json({
        aiReply: `Awesome, that fits ${firstName}'s search parameters nicely. Last quick question—do you have an in-person or live video inspection window available this week if ${firstName} shortlists ${listing.title}?`,
        shouldEndCall: false,
      });
    }

    return NextResponse.json({
      aiReply: `Wonderful—I've logged all of those verified details into ${firstName}'s Homivo report with no commitment today, and we'll reach right back out if ${listing.title} makes ${firstName}'s top shortlist. Thanks so much for your help, ${listing.agentContactName}!`,
      shouldEndCall: true,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Voice turn error" },
      { status: 500 }
    );
  }
}
