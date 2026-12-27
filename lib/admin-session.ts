import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "homivo_admin";
export const ADMIN_SESSION_TTL_SEC = 60 * 60 * 8;
export const MIN_PASSCODE_LENGTH = 12;

/** Returns the passcode only if it is configured AND long enough; otherwise null (fail closed). */
export function normalisePasscode(raw: string | undefined | null): string | null {
  const value = raw?.trim();
  return value && value.length >= MIN_PASSCODE_LENGTH ? value : null;
}

function signingKey(passcode: string): Buffer {
  return createHash("sha256")
    .update(`homivo-admin-session:v1:${passcode}`)
    .digest();
}

/** Constant-time passcode comparison (hash both sides so lengths always match). */
export function passcodeMatches(input: unknown, passcode: string): boolean {
  const a = createHash("sha256")
    .update(typeof input === "string" ? input : "")
    .digest();
  const b = createHash("sha256").update(passcode).digest();
  return timingSafeEqual(a, b);
}

export function createSessionToken(passcode: string, nowMs = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + ADMIN_SESSION_TTL_SEC;
  const sig = createHmac("sha256", signingKey(passcode))
    .update(`admin:${exp}`)
    .digest("hex");
  return `${exp}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  passcode: string,
  nowMs = Date.now()
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  if (!/^\d{1,12}$/.test(expStr) || !/^[0-9a-f]{64}$/.test(sig)) return false;

  const exp = Number(expStr);
  if (exp * 1000 < nowMs) return false;

  const expected = createHmac("sha256", signingKey(passcode))
    .update(`admin:${exp}`)
    .digest();
  return timingSafeEqual(expected, Buffer.from(sig, "hex"));
}
