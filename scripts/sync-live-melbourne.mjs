import fs from "node:fs";
import path from "node:path";

const envRaw = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
let apiKey = "";
for (const line of envRaw.split(/\r?\n/)) {
  const idx = line.indexOf("=");
  if (idx > 0 && line.slice(0, idx).trim() === "RAPIDAPI_KEY") {
    apiKey = line.slice(idx + 1).trim();
  }
}
if (!apiKey) {
  throw new Error("Missing RAPIDAPI_KEY in .env.local");
}

async function fetchRealtyPage(paramsObj) {
  const params = new URLSearchParams({
    channel: "rent",
    searchLocationSubtext: "Suburb",
    type: "suburb",
    page: "1",
    pageSize: "30",
    surroundingSuburbs: "true",
    ...paramsObj,
  });
  const res = await fetch(
    `https://realty-in-au.p.rapidapi.com/properties/list?${params.toString()}`,
    {
      headers: {
        "x-rapidapi-key": apiKey,
        "x-rapidapi-host": "realty-in-au.p.rapidapi.com",
      },
    }
  );
  if (!res.ok) {
    throw new Error(`RapidAPI HTTP ${res.status}`);
  }
  const json = await res.json();
  return json?.tieredResults?.flatMap((t) => t.results ?? []) ?? [];
}

const allRaw = [];

// Reuse already-fetched page 1 from /tmp if present to save RapidAPI quota!
if (fs.existsSync("/tmp/realty-melbourne-page1.json")) {
  const p1 = JSON.parse(fs.readFileSync("/tmp/realty-melbourne-page1.json", "utf8"));
  allRaw.push(...(p1?.tieredResults?.flatMap((t) => t.results ?? []) ?? []));
}

// Fetch 3 targeted slices:
// 1. Student-budget rooms/studios/1BRs around Carlton, Parkville, North Melbourne & Brunswick (<= $520/wk)
const studentInner = await fetchRealtyPage({
  searchLocation: "Carlton, VIC 3053",
  maxPrice: "520",
  sortType: "price-asc",
});
allRaw.push(...studentInner);

// 2. Multi-bedroom 3–5+ bed entire apartments & share houses for group rent-splitting (<= $1650/wk)
const groupFlats = await fetchRealtyPage({
  searchLocation: "Carlton, VIC 3053",
  minBedrooms: "3",
  maxPrice: "1650",
  sortType: "relevance",
});
allRaw.push(...groupFlats);

// 3. Monash Clayton / Caulfield / Hawthorn / Burwood student & group rentals
const monashEast = await fetchRealtyPage({
  searchLocation: "Clayton, VIC 3168",
  maxPrice: "1400",
  sortType: "relevance",
});
allRaw.push(...monashEast);

// Deduplicate by listingId
const seen = new Set();
const unique = [];
for (const item of allRaw) {
  const id = String(item?.listingId || "");
  if (!id || seen.has(id)) continue;
  seen.add(id);
  unique.push(item);
}

const outPath = path.join(process.cwd(), "lib", "live-melbourne-cache.json");
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      syncedAt: new Date().toISOString(),
      source: "realestate.com.au via Realty in AU API",
      count: unique.length,
      listings: unique,
    },
    null,
    2
  )
);

console.log(`Saved ${unique.length} unique live Melbourne rental listings to lib/live-melbourne-cache.json`);
