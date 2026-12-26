import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Resolves GEMINI_API_KEY from process.env first (standard Next.js / Vercel),
 * and falls back to reading `.env.local` on disk so newly saved keys take effect
 * immediately on a running local server without requiring a manual restart.
 */
export function resolveGeminiApiKey(): string | undefined {
  const fromEnv = process.env.GEMINI_API_KEY?.trim();
  if (fromEnv) return fromEnv;

  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (!existsSync(envPath)) return undefined;
    const raw = readFileSync(envPath, "utf8");
    let found: string | undefined;
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^GEMINI_API_KEY\s*=\s*(.+)$/);
      if (match) {
        const val = match[1].trim().replace(/^['"]|['"]$/g, "");
        if (val) found = val;
      }
    }
    return found;
  } catch {
    // Ignore filesystem errors on serverless environments
  }

  return undefined;
}
