import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  CatalogListing,
  PropertyRuntimeState,
  SearchPreferences,
  UserProfile,
} from "@/lib/types";
import {
  runSimulatedCancellationCall,
  runSimulatedEnquiryCall,
} from "@/lib/voice-simulator";

export type PlaceVoiceCallInput = {
  listing: CatalogListing;
  profile: UserProfile;
  preferences: SearchPreferences;
  direction?: "INBOUND_CALLBACK" | "OUTBOUND_ENQUIRY";
  customQuestions?: string[];
};

export type PlaceCancellationInput = {
  listing: CatalogListing;
  profile: UserProfile;
  existingState?: PropertyRuntimeState;
};

export type VoiceCallOutcome = {
  provider: "simulated" | "vapi";
  providerCallId: string;
  asyncPending: boolean;
  runtimeState: PropertyRuntimeState;
};

export type NormalizedVoiceWebhookEvent = {
  provider: "simulated" | "vapi";
  providerCallId: string;
  idempotencyKey: string;
  workspaceId: string;
  propertyId: string;
  status: "COMPLETED" | "FAILED";
  durationSec: number;
  summary?: string;
  recordingUrl?: string;
  transcriptText?: string;
};

export interface VoiceProvider {
  readonly id: "simulated" | "vapi";
  placeEnquiryCall(input: PlaceVoiceCallInput): Promise<VoiceCallOutcome>;
  placeCancellationCall(
    input: PlaceCancellationInput
  ): Promise<VoiceCallOutcome>;
  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string | null,
    secret?: string
  ): boolean;
  parseWebhookEvent(payload: unknown): NormalizedVoiceWebhookEvent | null;
}

export class SimulatedVoiceProvider implements VoiceProvider {
  readonly id = "simulated" as const;

  async placeEnquiryCall(input: PlaceVoiceCallInput): Promise<VoiceCallOutcome> {
    const runtimeState = runSimulatedEnquiryCall(
      input.listing,
      input.profile,
      input.preferences,
      {
        direction: input.direction ?? "OUTBOUND_ENQUIRY",
        customQuestions: input.customQuestions,
      }
    );
    return {
      provider: "simulated",
      providerCallId: `sim_${Date.now()}_${input.listing.id}`,
      asyncPending: false,
      runtimeState,
    };
  }

  async placeCancellationCall(
    input: PlaceCancellationInput
  ): Promise<VoiceCallOutcome> {
    const runtimeState = runSimulatedCancellationCall(
      input.listing,
      input.profile,
      input.existingState
    );
    return {
      provider: "simulated",
      providerCallId: `sim_cancel_${Date.now()}_${input.listing.id}`,
      asyncPending: false,
      runtimeState,
    };
  }

  verifyWebhookSignature(): boolean {
    return false;
  }

  parseWebhookEvent(): NormalizedVoiceWebhookEvent | null {
    return null;
  }
}

/**
 * Week 8 Vapi + Twilio provider skeleton.
 * Keeps free Vapi credits untouched until runtime_controls.live_vapi_enabled = true
 * and VAPI_API_KEY + VAPI_WEBHOOK_SECRET are configured.
 */
export class VapiVoiceProvider implements VoiceProvider {
  readonly id = "vapi" as const;

  async placeEnquiryCall(input: PlaceVoiceCallInput): Promise<VoiceCallOutcome> {
    const apiKey = process.env.VAPI_API_KEY?.trim();
    if (!apiKey) {
      // Safe fallback to simulated provider if VAPI_API_KEY isn't configured yet
      return new SimulatedVoiceProvider().placeEnquiryCall(input);
    }

    // Week 8 live Vapi dispatch will call https://api.vapi.ai/call/phone with consent preamble
    return new SimulatedVoiceProvider().placeEnquiryCall(input);
  }

  async placeCancellationCall(
    input: PlaceCancellationInput
  ): Promise<VoiceCallOutcome> {
    const apiKey = process.env.VAPI_API_KEY?.trim();
    if (!apiKey) {
      return new SimulatedVoiceProvider().placeCancellationCall(input);
    }
    return new SimulatedVoiceProvider().placeCancellationCall(input);
  }

  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string | null,
    secret = process.env.VAPI_WEBHOOK_SECRET
  ): boolean {
    const cleanSecret = secret?.trim();
    const presented = signatureHeader?.trim().replace(/^sha256=/i, "");
    if (!cleanSecret || !presented || !/^[0-9a-f]{64}$/i.test(presented)) {
      return false;
    }
    const expected = createHmac("sha256", cleanSecret)
      .update(rawBody, "utf8")
      .digest("hex");
    return timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(presented.toLowerCase(), "hex")
    );
  }

  parseWebhookEvent(payload: unknown): NormalizedVoiceWebhookEvent | null {
    if (!payload || typeof payload !== "object") return null;
    const obj = payload as Record<string, unknown>;
    const msg =
      (obj.message as Record<string, unknown> | undefined) ?? obj;
    const call = (msg.call as Record<string, unknown> | undefined) ?? {};
    const metadata =
      (call.metadata as Record<string, unknown> | undefined) ??
      (obj.metadata as Record<string, unknown> | undefined) ??
      {};

    const providerCallId = String(call.id ?? obj.callId ?? "").trim();
    const workspaceId = String(metadata.workspaceId ?? "").trim();
    const propertyId = String(metadata.propertyId ?? "").trim();
    if (!providerCallId || !workspaceId || !propertyId) return null;

    return {
      provider: "vapi",
      providerCallId,
      idempotencyKey: `vapi::${providerCallId}`,
      workspaceId,
      propertyId,
      status: msg.endedReason === "error" ? "FAILED" : "COMPLETED",
      durationSec: Math.max(0, Number(msg.durationSeconds ?? 0) || 0),
      summary: typeof msg.summary === "string" ? msg.summary : undefined,
      recordingUrl:
        typeof msg.recordingUrl === "string" ? msg.recordingUrl : undefined,
      transcriptText:
        typeof msg.transcript === "string" ? msg.transcript : undefined,
    };
  }
}

export function getActiveVoiceProvider(liveVapiEnabled: boolean): VoiceProvider {
  if (liveVapiEnabled && process.env.VAPI_API_KEY?.trim()) {
    return new VapiVoiceProvider();
  }
  return new SimulatedVoiceProvider();
}
