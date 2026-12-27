type Bucket = { count: number; resetAt: number };

type Store = Map<string, Bucket>;

const STORE: Store =
  (globalThis as unknown as { __homivoRateLimit?: Store }).__homivoRateLimit ??
  new Map<string, Bucket>();
(globalThis as unknown as { __homivoRateLimit?: Store }).__homivoRateLimit =
  STORE;

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
};

/**
 * Fixed-window limiter, best-effort per serverless instance (Week 0 baseline).
 * Week 1/6 replaces this with a shared store (Upstash/Postgres) and per-user quotas.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now()
): RateLimitResult {
  if (STORE.size > 5000) {
    for (const [k, b] of STORE) {
      if (b.resetAt <= nowMs) STORE.delete(k);
    }
  }

  const existing = STORE.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    STORE.set(key, { count: 1, resetAt: nowMs + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  existing.count += 1;
  if (existing.count > limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }
  return {
    ok: true,
    remaining: limit - existing.count,
    retryAfterSec: 0,
  };
}

export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function tooManyRequests(retryAfterSec: number): Response {
  return new Response(
    JSON.stringify({
      error: "Too many requests. Please slow down and try again shortly.",
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfterSec),
        "Cache-Control": "no-store",
      },
    }
  );
}
