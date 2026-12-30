import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { resolveGeminiApiKey } from "@/lib/env";
import { enforceDailyQuota } from "@/lib/quotas";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { parseJsonBody, ttsRequestSchema } from "@/lib/validation";

const TTS_MEMORY_CACHE = (
  globalThis as unknown as { __homeyTtsCache?: Map<string, Uint8Array> }
).__homeyTtsCache ?? new Map<string, Uint8Array>();

(
  globalThis as unknown as { __homeyTtsCache?: Map<string, Uint8Array> }
).__homeyTtsCache = TTS_MEMORY_CACHE;

export async function POST(request: Request) {
  const ip = clientIp(request);
  const perMinute = rateLimit(`tts:min:${ip}`, 20, 60_000);
  if (!perMinute.ok) return tooManyRequests(perMinute.retryAfterSec);
  const perHour = rateLimit(`tts:hour:${ip}`, 200, 60 * 60_000);
  if (!perHour.ok) return tooManyRequests(perHour.retryAfterSec);

  try {
    const parsed = await parseJsonBody(request, ttsRequestSchema);
    if (!parsed.ok) return parsed.response;
    const { text, speakerRole } = parsed.data;
    const body = { text, speakerRole };

    const authUser = await getAuthenticatedUser();
    const quota = await enforceDailyQuota({
      scopeKey: authUser ? `user:${authUser.id}` : `ip:${ip}`,
      metric: "tts_requests",
      authenticated: Boolean(authUser),
    });
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Daily neural voice quota reached. Try again tomorrow." },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    const apiKey = resolveGeminiApiKey();
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY not configured" },
        { status: 503 }
      );
    }

    const voice = body.speakerRole === "AGENCY" ? "Aoede" : "Puck";
    const style =
      body.speakerRole === "AGENCY"
        ? "warm, natural Australian Melbourne real estate leasing manager speaking on a phone call"
        : "friendly, upbeat, natural young Australian concierge speaking conversationally on a phone call";

    const cacheKey = `${voice}::${text}`;
    const cached = TTS_MEMORY_CACHE.get(cacheKey);
    if (cached) {
      return new NextResponse(Buffer.from(cached), {
        status: 200,
        headers: {
          "Content-Type": "audio/wav",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const client = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });

    // Use fast gemini-3.8-flash-lite-tts for low-latency live dialogue turns, falling back to gemini-3.8-flash-tts if needed
    let audioBase64: string | undefined;
    try {
      const lite = await client.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text,
                annotations: [
                  {
                    type: "speech_metadata",
                    style,
                  },
                ],
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ voice }],
        },
      });
      audioBase64 = lite.output_audio?.data;
    } catch {
      const full = await client.interactions.create({
        model: "gemini-3.8-flash-tts",
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text,
                annotations: [
                  {
                    type: "speech_metadata",
                    style,
                  },
                ],
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ voice }],
        },
      });
      audioBase64 = full.output_audio?.data;
    }

    if (!audioBase64) {
      return NextResponse.json(
        { error: "No neural audio returned" },
        { status: 502 }
      );
    }

    const wavBuffer = Buffer.from(audioBase64, "base64");
    if (TTS_MEMORY_CACHE.size > 60) {
      const oldestKey = TTS_MEMORY_CACHE.keys().next().value;
      if (oldestKey) TTS_MEMORY_CACHE.delete(oldestKey);
    }
    TTS_MEMORY_CACHE.set(cacheKey, new Uint8Array(wavBuffer));

    return new NextResponse(wavBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Neural TTS generation error",
      },
      { status: 500 }
    );
  }
}
