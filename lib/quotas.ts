import { appendAuditLog, createSupabaseCrmClient } from "./supabase-crm";

export type QuotaMetric =
  | "agent_messages"
  | "tts_requests"
  | "voice_enquiries"
  | "voice_cancellations";

export type RuntimeControlKey =
  | "ai_agent_enabled"
  | "voice_calls_enabled"
  | "live_vapi_enabled";

export type RuntimeControlRow = {
  key: RuntimeControlKey;
  enabled: boolean;
  description: string;
  updated_by: string;
  updated_at: string;
};

const DAILY_LIMITS: Record<"guest" | "authenticated", Record<QuotaMetric, number>> = {
  guest: {
    agent_messages: 20,
    tts_requests: 35,
    voice_enquiries: 12,
    voice_cancellations: 12,
  },
  authenticated: {
    agent_messages: 80,
    tts_requests: 150,
    voice_enquiries: 30,
    voice_cancellations: 30,
  },
};

const CONTROL_CACHE_TTL_MS = 15_000;
const GLOBAL_CONTROL_CACHE = globalThis as unknown as {
  __homivoRuntimeControls?: {
    rows: RuntimeControlRow[];
    map: Record<RuntimeControlKey, boolean>;
    expiresAt: number;
  } | null;
};

export function invalidateRuntimeControlsCache(): void {
  GLOBAL_CONTROL_CACHE.__homivoRuntimeControls = null;
}

const DEFAULT_CONTROLS: Record<RuntimeControlKey, boolean> = {
  ai_agent_enabled: true,
  voice_calls_enabled: true,
  live_vapi_enabled: false,
};

export async function getRuntimeControls(): Promise<{
  rows: RuntimeControlRow[];
  map: Record<RuntimeControlKey, boolean>;
}> {
  const cached = GLOBAL_CONTROL_CACHE.__homivoRuntimeControls;
  if (cached && cached.expiresAt > Date.now()) {
    return { rows: cached.rows, map: cached.map };
  }

  const supa = createSupabaseCrmClient();
  if (!supa) {
    return { rows: [], map: { ...DEFAULT_CONTROLS } };
  }

  try {
    const { data, error } = await supa
      .from("runtime_controls")
      .select("*")
      .order("key", { ascending: true });

    if (!error && Array.isArray(data)) {
      const rows = data as RuntimeControlRow[];
      const map = { ...DEFAULT_CONTROLS };
      for (const r of rows) {
        if (r.key in map) {
          map[r.key] = Boolean(r.enabled);
        }
      }
      GLOBAL_CONTROL_CACHE.__homivoRuntimeControls = {
        rows,
        map,
        expiresAt: Date.now() + CONTROL_CACHE_TTL_MS,
      };
      return { rows, map };
    }
  } catch {
    // Graceful fallback to safe defaults
  }

  return { rows: [], map: { ...DEFAULT_CONTROLS } };
}

export async function updateRuntimeControl(params: {
  key: RuntimeControlKey;
  enabled: boolean;
  actorId: string;
}): Promise<boolean> {
  const supa = createSupabaseCrmClient();
  if (!supa) return false;

  const { error } = await supa
    .from("runtime_controls")
    .update({
      enabled: params.enabled,
      updated_by: params.actorId,
      updated_at: new Date().toISOString(),
    })
    .eq("key", params.key);

  if (error) return false;

  await appendAuditLog({
    actorType: "admin",
    actorId: params.actorId,
    action: "runtime_control.toggled",
    entityType: "runtime_control",
    entityId: params.key,
    metadata: { enabled: params.enabled },
  });

  invalidateRuntimeControlsCache();
  return true;
}

export async function enforceDailyQuota(params: {
  scopeKey: string;
  metric: QuotaMetric;
  authenticated: boolean;
  increment?: number;
}): Promise<{
  allowed: boolean;
  currentCount: number;
  remaining: number;
  limit: number;
}> {
  const tier = params.authenticated ? "authenticated" : "guest";
  const limit = DAILY_LIMITS[tier][params.metric];
  const inc = Math.max(1, params.increment ?? 1);

  const supa = createSupabaseCrmClient();
  if (!supa) {
    return { allowed: true, currentCount: 0, remaining: limit, limit };
  }

  try {
    const { data, error } = await supa.rpc("consume_daily_quota", {
      p_scope_key: params.scopeKey.slice(0, 120),
      p_metric: params.metric,
      p_limit: limit,
      p_increment: inc,
    });

    if (!error && Array.isArray(data) && data[0]) {
      const row = data[0] as {
        allowed: boolean;
        current_count: number;
        remaining: number;
      };
      return {
        allowed: Boolean(row.allowed),
        currentCount: Number(row.current_count ?? 0),
        remaining: Number(row.remaining ?? 0),
        limit,
      };
    }
  } catch {
    // Fail open on transient DB timeout while per-IP in-memory limiter still protects the instance
  }

  return { allowed: true, currentCount: 0, remaining: limit, limit };
}
