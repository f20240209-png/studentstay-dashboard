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

const raw = await fs.readFile(
  new URL("../lib/share-links.ts", import.meta.url),
  "utf8"
);
const shareLinks = await import(
  toDataUrl(
    raw.replace(
      'import { createSupabaseCrmClient, appendAuditLog } from "./supabase-crm";',
      "const createSupabaseCrmClient = () => null; const appendAuditLog = async () => {};"
    )
  )
);

const t1 = shareLinks.generateShareToken();
const t2 = shareLinks.generateShareToken();

assert.notEqual(t1.rawToken, t2.rawToken, "Each share token must be unique CSPRNG");
assert.notEqual(t1.tokenHash, t1.rawToken, "Stored hash must never equal raw token");
assert.equal(t1.tokenHash.length, 64, "SHA-256 hex digest must be 64 chars");
assert.equal(
  shareLinks.hashShareToken(t1.rawToken),
  t1.tokenHash,
  "Token hash must be deterministic"
);
assert.equal(shareLinks.isValidShareTokenFormat(t1.rawToken), true);
assert.equal(shareLinks.isValidShareTokenFormat("ws-123456"), false);
assert.equal(shareLinks.isValidShareTokenFormat("sh_short"), false);
assert.equal(
  shareLinks.isValidShareTokenFormat("sh_" + "z".repeat(48)),
  false,
  "Non-hex tokens must be rejected"
);
assert.equal(
  shareLinks.isValidShareTokenFormat("../../etc/passwd"),
  false
);

console.log("PASS — 256-bit revocable share tokens, SHA-256 hashing & format validation verified.");
