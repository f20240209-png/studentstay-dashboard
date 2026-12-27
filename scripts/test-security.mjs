import assert from "node:assert/strict";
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

const session = await import(
  toDataUrl(
    await fs.readFile(new URL("../lib/admin-session.ts", import.meta.url), "utf8")
  )
);
const limiter = await import(
  toDataUrl(
    await fs.readFile(new URL("../lib/rate-limit.ts", import.meta.url), "utf8")
  )
);

const PASS = "correct-horse-battery-staple";
const now = 1_800_000_000_000;

// Fail closed: missing / short passcodes never enable admin
assert.equal(session.normalisePasscode(undefined), null);
assert.equal(session.normalisePasscode(""), null);
assert.equal(session.normalisePasscode("short"), null);
assert.equal(session.normalisePasscode(`  ${PASS}  `), PASS);

// Passcode comparison
assert.equal(session.passcodeMatches(PASS, PASS), true);
assert.equal(session.passcodeMatches("wrong-passcode-value", PASS), false);
assert.equal(session.passcodeMatches(undefined, PASS), false);
assert.equal(session.passcodeMatches(12345, PASS), false);

// Session tokens
const token = session.createSessionToken(PASS, now);
assert.equal(session.verifySessionToken(token, PASS, now + 1000), true);
assert.equal(session.verifySessionToken(token, "another-long-passcode-x", now), false);
assert.equal(session.verifySessionToken(undefined, PASS, now), false);
assert.equal(session.verifySessionToken("garbage", PASS, now), false);
assert.equal(session.verifySessionToken(`${token}.extra`, PASS, now), false);

// Expiry
const afterExpiry = now + (session.ADMIN_SESSION_TTL_SEC + 5) * 1000;
assert.equal(session.verifySessionToken(token, PASS, afterExpiry), false);

// Tampering: extend expiry without re-signing
const [exp, sig] = token.split(".");
const forged = `${Number(exp) + 999999}.${sig}`;
assert.equal(session.verifySessionToken(forged, PASS, now), false);

// Rate limiter
const key = `test:${Math.random()}`;
for (let i = 0; i < 3; i++) {
  assert.equal(limiter.rateLimit(key, 3, 60_000, now).ok, true);
}
const blocked = limiter.rateLimit(key, 3, 60_000, now);
assert.equal(blocked.ok, false);
assert.ok(blocked.retryAfterSec >= 1);
// Window resets
assert.equal(limiter.rateLimit(key, 3, 60_000, now + 61_000).ok, true);
// Separate keys do not interfere
assert.equal(limiter.rateLimit(`other:${key}`, 3, 60_000, now).ok, true);

// Client IP extraction
const req = new Request("http://x", {
  headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
});
assert.equal(limiter.clientIp(req), "203.0.113.7");

console.log("PASS — admin gate fails closed, session tokens tamper/expiry-proof, rate limiter verified.");
