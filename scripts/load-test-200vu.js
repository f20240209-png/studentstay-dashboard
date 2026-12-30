/**
 * Homivo Week 7 — 200 Concurrent Virtual Users (k6) Load & Security Test
 *
 * Run against Sydney production or staging before investor/industry pitches:
 *   BASE_URL=https://homivo-ai.vercel.app k6 run scripts/load-test-200vu.js
 *
 * Note: Intentionally targets read-heavy student flows + fail-closed security gates
 * so it NEVER burns Gemini LLM / TTS / Vapi telephony credits during load testing.
 */
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "https://homivo-ai.vercel.app";

const healthDuration = new Trend("homivo_health_duration", true);
const workspaceDuration = new Trend("homivo_workspace_duration", true);
const securityPassRate = new Rate("homivo_security_gates_passed");

export const options = {
  stages: [
    { duration: "30s", target: 25 },
    { duration: "45s", target: 100 },
    { duration: "60s", target: 200 },
    { duration: "45s", target: 200 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    homivo_health_duration: ["p(95)<800"],
    homivo_workspace_duration: ["p(95)<1500"],
    homivo_security_gates_passed: ["rate==1.0"],
  },
};

export default function () {
  const vuWorkspace = `ws-k6-vu-${__VU}`;

  // 1. Sydney regional health check
  const healthRes = http.get(`${BASE_URL}/api/health`, {
    tags: { endpoint: "health" },
  });
  healthDuration.add(healthRes.timings.duration);
  check(healthRes, {
    "health 200 OK": (r) => r.status === 200,
    "health region syd1": (r) => r.body && r.body.includes('"syd1"'),
    "CSP header present": (r) =>
      Boolean(r.headers["Content-Security-Policy"] || r.headers["content-security-policy"]),
  });

  // 2. Student workspace read (cached Postgres catalog + personalized Top 15 scoring)
  const wsRes = http.get(`${BASE_URL}/api/workspace`, {
    headers: { "x-workspace-id": vuWorkspace },
    tags: { endpoint: "workspace" },
  });
  workspaceDuration.add(wsRes.timings.duration);
  check(wsRes, {
    "workspace 200 or rate-limited 429": (r) => r.status === 200 || r.status === 429,
  });

  // 3. Privacy & Data Controls SSR page
  const privRes = http.get(`${BASE_URL}/privacy`, {
    tags: { endpoint: "privacy" },
  });
  check(privRes, {
    "privacy page 200 OK": (r) => r.status === 200,
  });

  // 4. Fail-closed security probes (must NEVER return 200 unauthenticated)
  if (__ITER % 5 === 0) {
    const crmProbe = http.get(`${BASE_URL}/api/crm`, {
      tags: { endpoint: "sec_crm" },
    });
    const webhookProbe = http.post(
      `${BASE_URL}/api/webhooks/voice`,
      JSON.stringify({ message: { call: { id: "forged" } } }),
      {
        headers: {
          "Content-Type": "application/json",
          "x-vapi-signature": "sha256=deadbeef",
        },
        tags: { endpoint: "sec_webhook" },
      }
    );
    const deleteProbe = http.post(
      `${BASE_URL}/api/privacy/delete`,
      JSON.stringify({ confirm: "WRONG" }),
      {
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": vuWorkspace,
        },
        tags: { endpoint: "sec_delete" },
      }
    );

    const gatesOk =
      crmProbe.status === 401 &&
      webhookProbe.status === 401 &&
      (deleteProbe.status === 400 || deleteProbe.status === 429);
    securityPassRate.add(gatesOk);
  }

  sleep(1);
}
