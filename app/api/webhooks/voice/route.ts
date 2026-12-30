import { NextResponse } from "next/server";
import { redactSensitivePii, sanitizeUntrustedText } from "@/lib/ai-safety";
import { appendAuditLog, createSupabaseCrmClient } from "@/lib/supabase-crm";
import { VapiVoiceProvider } from "@/lib/voice/provider";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Signed voice webhook receiver (ready for Week 8 Vapi + Twilio go-live).
 * Fails closed unless VAPI_WEBHOOK_SECRET is configured and HMAC-SHA256 matches.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature =
    request.headers.get("x-vapi-signature") ??
    request.headers.get("x-homivo-signature");

  const provider = new VapiVoiceProvider();
  if (!provider.verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401, headers: NO_STORE }
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: NO_STORE }
    );
  }

  const event = provider.parseWebhookEvent(payload);
  if (!event) {
    return NextResponse.json({ ok: true, ignored: true }, { headers: NO_STORE });
  }

  const safeSummary = redactSensitivePii(
    sanitizeUntrustedText(event.summary ?? "", 2000)
  );
  const safeTranscript = redactSensitivePii(
    sanitizeUntrustedText(event.transcriptText ?? "", 12000)
  );

  const supa = createSupabaseCrmClient();
  if (supa) {
    await supa
      .from("enquiry_jobs")
      .upsert(
        {
          idempotency_key: event.idempotencyKey,
          workspace_id: event.workspaceId,
          property_id: event.propertyId,
          job_type: "OUTBOUND_ENQUIRY",
          provider: "vapi",
          status: event.status,
          completed_at: new Date().toISOString(),
          result: {
            providerCallId: event.providerCallId,
            durationSec: event.durationSec,
            summary: safeSummary,
            transcriptRedacted: safeTranscript || null,
            recordingUrl: event.recordingUrl ?? null,
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "idempotency_key" }
      );

    await appendAuditLog({
      actorType: "system",
      actorId: "vapi-webhook",
      action: "voice_webhook.processed",
      entityType: "enquiry_job",
      entityId: event.idempotencyKey,
      metadata: {
        providerCallId: event.providerCallId,
        durationSec: event.durationSec,
        status: event.status,
      },
    });
  }

  return NextResponse.json(
    { ok: true, idempotencyKey: event.idempotencyKey },
    { headers: NO_STORE }
  );
}
