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
  new URL("../lib/listings-repo.ts", import.meta.url),
  "utf8"
);

const repo = await import(
  toDataUrl(
    raw
      .replace(
        'import { MELBOURNE_CATALOG } from "./melbourne-catalog";',
        "const MELBOURNE_CATALOG = [];"
      )
      .replace(
        /import \{[\s\S]*?\} from "\.\/supabase-crm";/,
        "const appendAuditLog = async () => {}; const createSupabaseCrmClient = () => null; const PORTAL_TO_PARTNER_ID = {};"
      )
  )
);

// 1. Deduplication by (sourcePortal, referenceCode/id)
const deduped = repo.deduplicateListings([
  { id: "A-1", referenceCode: "REF-100", sourcePortal: "Stay with KA", weeklyRent: 395 },
  { id: "A-DUP", referenceCode: "ref-100", sourcePortal: "Stay with KA", weeklyRent: 395 },
  { id: "B-1", referenceCode: "REF-100", sourcePortal: "Scape Living", weeklyRent: 449 },
]);
assert.equal(deduped.length, 2, "Must deduplicate same portal + reference code");
assert.equal(deduped[0].id, "A-1");
assert.equal(deduped[1].id, "B-1");

// 2. Price change detection
const existing = new Map([
  ["KA-1", 395],
  ["SC-1", 449],
]);
const changes = repo.detectPriceChanges(
  [
    { id: "KA-1", weeklyRent: 410 },
    { id: "SC-1", weeklyRent: 449 },
    { id: "NEW-1", weeklyRent: 350 },
  ],
  existing
);
assert.equal(changes.length, 1, "Must detect only changed weekly rents");
assert.deepEqual(changes[0], {
  listing_id: "KA-1",
  previous_weekly_rent: 395,
  new_weekly_rent: 410,
});

console.log("PASS — listings deduplication & price-history change detection verified.");
