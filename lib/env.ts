import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

function readEnvLocalKey(keyName: string): string | undefined {
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (!existsSync(envPath)) return undefined;
    const raw = readFileSync(envPath, "utf8");
    let found: string | undefined;
    const pattern = new RegExp(`^${keyName}\\s*=\\s*(.+)$`);
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(pattern);
      if (match) {
        const val = match[1].trim().replace(/^['"]|['"]$/g, "");
        if (val) found = val;
      }
    }
    return found;
  } catch {
    return undefined;
  }
}

/**
 * Resolves GEMINI_API_KEY from process.env first (standard Next.js / Vercel),
 * and falls back to reading `.env.local` on disk so newly saved keys take effect
 * immediately on a running local server without requiring a manual restart.
 */
export function resolveGeminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY?.trim() || readEnvLocalKey("GEMINI_API_KEY");
}

export type ResolvedSupabaseConfig = {
  url: string;
  apiKey: string;
  serverToken?: string;
  usingSecretKey: boolean;
};

export function resolveSupabaseConfig(): ResolvedSupabaseConfig | null {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    readEnvLocalKey("NEXT_PUBLIC_SUPABASE_URL");

  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    readEnvLocalKey("SUPABASE_SECRET_KEY") ||
    readEnvLocalKey("SUPABASE_SERVICE_ROLE_KEY");

  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    readEnvLocalKey("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ||
    readEnvLocalKey("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const serverToken =
    process.env.HOMIVO_CRM_SERVER_TOKEN?.trim() ||
    readEnvLocalKey("HOMIVO_CRM_SERVER_TOKEN");

  const apiKey = secretKey || publishableKey;
  if (!url || !apiKey) return null;

  return {
    url,
    apiKey,
    serverToken,
    usingSecretKey: Boolean(secretKey),
  };
}

export type EnvironmentHealth = {
  region: string;
  supabaseConfigured: boolean;
  crmServerTokenConfigured: boolean;
  geminiConfigured: boolean;
  adminPasscodeConfigured: boolean;
  warnings: string[];
};

/**
 * Validates server environment configuration without exposing any secret values.
 */
export function getEnvironmentHealth(): EnvironmentHealth {
  const supa = resolveSupabaseConfig();
  const gemini = resolveGeminiApiKey();
  const rawAdmin =
    process.env.HOMIVO_ADMIN_PASSCODE?.trim() ||
    readEnvLocalKey("HOMIVO_ADMIN_PASSCODE");
  const adminOk = Boolean(rawAdmin && rawAdmin.length >= 12);
  const warnings: string[] = [];

  if (!supa) warnings.push("Supabase URL or publishable key is missing.");
  if (supa && !supa.serverToken && !supa.usingSecretKey) {
    warnings.push("CRM server token or Supabase secret key is not set.");
  }
  if (!gemini) warnings.push("GEMINI_API_KEY is not set (using built-in engine).");
  if (!adminOk) {
    warnings.push("HOMIVO_ADMIN_PASSCODE missing or <12 chars (admin fails closed).");
  }

  return {
    region: process.env.VERCEL_REGION || "local",
    supabaseConfigured: Boolean(supa),
    crmServerTokenConfigured: Boolean(supa?.serverToken || supa?.usingSecretKey),
    geminiConfigured: Boolean(gemini),
    adminPasscodeConfigured: adminOk,
    warnings,
  };
}
