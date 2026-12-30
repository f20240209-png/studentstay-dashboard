import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs/promises";
import ts from "typescript";

function toDataUrl(tsCode) {
  const js = ts.transpileModule(tsCode, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ES2022,
    },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
}

const sm = await import(
  toDataUrl(
    await fs.readFile(
      new URL("../lib/enquiry-state-machine.ts", import.meta.url),
      "utf8"
    )
  )
);

const rawProvider = await fs.readFile(
  new URL("../lib/voice/provider.ts", import.meta.url),
  "utf8"
);
const providerMod = await import(
  toDataUrl(
    rawProvider.replace(
      /import \{[^}]*\} from "@\/lib\/voice-simulator";/,
      "const runSimulatedEnquiryCall = () => ({ propertyId: 'P1', stage: 'REPORT_READY' }); const runSimulatedCancellationCall = () => ({ propertyId: 'P1', stage: 'CANCELLED_BY_AI' });"
    )
  )
);

// 1. State Machine legal & illegal transitions
assert.equal(sm.canTransitionPipelineStage("REPORT_READY", "SHORTLISTED"), true);
assert.equal(sm.canTransitionPipelineStage("SHORTLISTED", "INSPECTION_BOOKED"), true);
assert.equal(sm.canTransitionPipelineStage("INSPECTION_BOOKED", "LEASE_SIGNED"), true);
assert.equal(
  sm.canTransitionPipelineStage("LEASE_SIGNED", "ENQUIRED"),
  false,
  "Signed lease must not regress back to ENQUIRED"
);
assert.equal(
  sm.canTransitionPipelineStage("LEASE_SIGNED", "CANCELLED_BY_AI"),
  false,
  "Signed lease must not be silently cancelled by AI"
);

// 2. Deterministic idempotency keys & exponential backoff
assert.equal(
  sm.buildJobIdempotencyKey({
    workspaceId: "ws-1",
    propertyId: "KA-SB-YARRA",
    jobType: "OUTBOUND_ENQUIRY",
    bucket: "2026-12-30",
  }),
  "ws-1::KA-SB-YARRA::OUTBOUND_ENQUIRY::2026-12-30"
);
assert.equal(sm.computeRetryBackoffMs(1), 2 * 60_000);
assert.equal(sm.computeRetryBackoffMs(3), 8 * 60_000);
assert.equal(sm.computeRetryBackoffMs(99), 64 * 60_000);

// 3. VapiVoiceProvider HMAC-SHA256 webhook verification (fails closed!)
const vapi = new providerMod.VapiVoiceProvider();
const secret = "test_vapi_webhook_secret_256bit";
const body = JSON.stringify({
  message: {
    call: { id: "call_123", metadata: { workspaceId: "ws-1", propertyId: "KA-1" } },
    durationSeconds: 47,
    summary: "Verified $395/wk bills included",
  },
});
const goodSig = createHmac("sha256", secret).update(body, "utf8").digest("hex");

assert.equal(vapi.verifyWebhookSignature(body, `sha256=${goodSig}`, secret), true);
assert.equal(vapi.verifyWebhookSignature(body, goodSig, secret), true);
assert.equal(vapi.verifyWebhookSignature(body + " ", goodSig, secret), false);
assert.equal(vapi.verifyWebhookSignature(body, null, secret), false);
assert.equal(vapi.verifyWebhookSignature(body, goodSig, ""), false);

// 4. VapiVoiceProvider webhook parser
const parsed = vapi.parseWebhookEvent(JSON.parse(body));
assert.equal(parsed?.idempotencyKey, "vapi::call_123");
assert.equal(parsed?.workspaceId, "ws-1");
assert.equal(parsed?.propertyId, "KA-1");
assert.equal(parsed?.durationSec, 47);

// 5. Default provider without live Vapi flag is always SimulatedVoiceProvider (protects free credits)
const active = providerMod.getActiveVoiceProvider(false);
assert.equal(active.id, "simulated");

console.log("PASS — Week 6 state machine, idempotency, backoff, VoiceProvider & HMAC webhook verified.");
