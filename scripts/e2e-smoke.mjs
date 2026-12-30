/**
 * Zero-dependency E2E & Penetration-Test Smoke Suite for Homivo deployments.
 * Usage:
 *   node scripts/e2e-smoke.mjs https://homivo-ai.vercel.app
 */
import assert from "node:assert/strict";

const baseUrl = (process.argv[2] || "https://homivo-ai.vercel.app").replace(
  /\/$/,
  ""
);

async function run() {
  console.log(`Running Homivo E2E & security smoke checks against ${baseUrl}...`);

  // 1. /api/health — Sydney region & security headers
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200, "GET /api/health must return 200");
  const csp = healthRes.headers.get("content-security-policy") || "";
  assert.equal(csp.includes("frame-ancestors 'none'"), true, "CSP frame-ancestors missing");
  assert.equal(healthRes.headers.get("x-frame-options"), "DENY");
  assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.region, "syd1");

  // 2. /privacy page renders Australian Privacy Act policy
  const privacyRes = await fetch(`${baseUrl}/privacy`);
  assert.equal(privacyRes.status, 200, "GET /privacy must return 200");
  const privacyHtml = await privacyRes.text();
  assert.equal(privacyHtml.includes("Australian Privacy Act"), true);

  // 3. /api/crm fails closed unauthenticated
  const crmRes = await fetch(`${baseUrl}/api/crm`);
  assert.equal(crmRes.status, 401, "GET /api/crm must fail closed with 401");

  // 4. /api/webhooks/voice fails closed with forged signature
  const webhookRes = await fetch(`${baseUrl}/api/webhooks/voice`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-vapi-signature": "sha256=0000000000000000000000000000000000000000000000000000000000000000",
    },
    body: JSON.stringify({ message: { call: { id: "forged-e2e" } } }),
  });
  assert.equal(webhookRes.status, 401, "POST /api/webhooks/voice must reject forged HMAC with 401");

  // 5. /api/jobs/process fails closed unauthenticated
  const jobsRes = await fetch(`${baseUrl}/api/jobs/process`, { method: "POST" });
  assert.equal(jobsRes.status, 401, "POST /api/jobs/process must fail closed with 401");

  // 6. /api/privacy/delete requires exact confirmation string
  const badDeleteRes = await fetch(`${baseUrl}/api/privacy/delete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-workspace-id": "ws-e2e-smoke-probe",
    },
    body: JSON.stringify({ confirm: "nope" }),
  });
  assert.equal(badDeleteRes.status, 400, "POST /api/privacy/delete must reject invalid confirm with 400");

  // 7. /api/privacy/export returns no-store APP 12 JSON bundle
  const exportRes = await fetch(`${baseUrl}/api/privacy/export`, {
    headers: { "x-workspace-id": "ws-e2e-smoke-probe" },
  });
  assert.equal(exportRes.status, 200, "GET /api/privacy/export must return 200");
  assert.equal(exportRes.headers.get("cache-control"), "no-store");
  const exportJson = await exportRes.json();
  assert.equal(exportJson.schemaVersion, "homivo-privacy-export-v1");
  assert.equal(exportJson.dataRegion.includes("Sydney"), true);

  console.log("PASS — All live E2E, CSP, fail-closed auth, webhook HMAC & APP privacy checks passed!");
}

run().catch((err) => {
  console.error("FAIL — E2E smoke test failed:", err);
  process.exit(1);
});
