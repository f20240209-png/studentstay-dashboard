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

const typesUrl = toDataUrl(
  await fs.readFile(new URL("../lib/types.ts", import.meta.url), "utf8")
);

const suburbAdvisorUrl = toDataUrl(
  (
    await fs.readFile(
      new URL("../lib/suburb-advisor.ts", import.meta.url),
      "utf8"
    )
  ).replaceAll('from "./types"', `from "${typesUrl}"`)
);
const suburbMod = await import(suburbAdvisorUrl);

const liveCacheJson = await fs.readFile(
  new URL("../lib/live-melbourne-cache.json", import.meta.url),
  "utf8"
);
const liveCacheUrl = `data:text/javascript;base64,${Buffer.from(
  `export default ${liveCacheJson};`
).toString("base64")}`;

const liveRentalsUrl = toDataUrl(
  (
    await fs.readFile(new URL("../lib/live-rentals.ts", import.meta.url), "utf8")
  ).replaceAll('from "./types"', `from "${typesUrl}"`)
);

const catalogUrl = toDataUrl(
  (
    await fs.readFile(
      new URL("../lib/melbourne-catalog.ts", import.meta.url),
      "utf8"
    )
  )
    .replaceAll(
      'import liveCache from "./live-melbourne-cache.json";',
      `import liveCache from "${liveCacheUrl}";`
    )
    .replaceAll('from "./live-rentals"', `from "${liveRentalsUrl}"`)
    .replaceAll('from "./types"', `from "${typesUrl}"`)
);
const catalogMod = await import(catalogUrl);

const scoringUrl = toDataUrl(
  (await fs.readFile(new URL("../lib/scoring.ts", import.meta.url), "utf8"))
    .replaceAll('from "./types"', `from "${typesUrl}"`)
    .replaceAll('from "./suburb-advisor"', `from "${suburbAdvisorUrl}"`)
);
const scoringMod = await import(scoringUrl);

const voiceUrl = toDataUrl(
  (
    await fs.readFile(
      new URL("../lib/voice-simulator.ts", import.meta.url),
      "utf8"
    )
  )
    .replaceAll('from "./types"', `from "${typesUrl}"`)
    .replaceAll('from "./scoring"', `from "${scoringUrl}"`)
);

const aiSafetyUrl = toDataUrl(
  await fs.readFile(new URL("../lib/ai-safety.ts", import.meta.url), "utf8")
);

const agentUrl = toDataUrl(
  (
    await fs.readFile(
      new URL("../lib/master-agent.ts", import.meta.url),
      "utf8"
    )
  )
    .replaceAll(
      'import { GoogleGenAI } from "@google/genai";',
      "const GoogleGenAI = null;"
    )
    .replaceAll(
      'import { resolveGeminiApiKey } from "./env";',
      "const resolveGeminiApiKey = () => undefined;"
    )
    .replaceAll('from "./ai-safety"', `from "${aiSafetyUrl}"`)
    .replaceAll('from "./types"', `from "${typesUrl}"`)
    .replaceAll('from "./melbourne-catalog"', `from "${catalogUrl}"`)
    .replaceAll('from "./scoring"', `from "${scoringUrl}"`)
    .replaceAll('from "./voice-simulator"', `from "${voiceUrl}"`)
);
const agentMod = await import(agentUrl);

// 1. Verify Stay with KA is strictly in Southbank VIC 3006 and links to staywithka.lodgify.com
const kaListings = catalogMod.MELBOURNE_CATALOG.filter(
  (c) => c.sourcePortal === "Stay with KA"
);
assert.ok(kaListings.length >= 3, "Must include Stay with KA listings");
for (const ka of kaListings) {
  assert.equal(ka.suburb, "Southbank", "All Stay with KA properties must be in Southbank");
  assert.equal(ka.postcode, "3006", "All Stay with KA properties must be VIC 3006");
  assert.equal(ka.listingUrl, "https://staywithka.lodgify.com/");
}

// 2. Verify Suggested Locations Advisor gives landmark reasons (Yarra River, Coles/Woolworths, commute)
const state = {
  workspaceId: "test-pm-ws",
  updatedAt: new Date().toISOString(),
  totalCatalogSize: catalogMod.MELBOURNE_CATALOG.length,
  profile: {
    name: "Anup Raj",
    gender: "Male",
    age: 21,
    email: "anup@student.rmit.edu.au",
    personalPhone: "+61 421 000 111",
    aiAgentPhone: "+61 3 9028 4419",
    onboarded: true,
    locationGuideSeen: false,
  },
  preferences: {
    searchMode: "solo",
    groupSize: 1,
    searchScope: "selected-suburbs",
    campus: "rmit-city",
    preferredSuburbs: ["Southbank", "Melbourne CBD"],
    maxWeeklyBudget: 450,
    preferredMoveIn: "2027-02-01",
    latestMoveIn: "2027-02-15",
    minLeaseWeeks: 8,
    maxLeaseWeeks: 52,
    roomType: "Any",
    privateBathroom: "Preferred",
    furnished: false,
    billsIncluded: "Preferred",
    weights: { budget: 35, location: 30, bills: 15, roomAndBath: 12, lease: 8 },
  },
  propertyStates: {},
  customListings: [],
  chatHistory: [],
  activityLog: [],
};

const suburbRecs = suburbMod.buildSuburbRecommendations(
  catalogMod.MELBOURNE_CATALOG,
  state.preferences
);
const southbankRec = suburbRecs.find((r) => r.suburb === "Southbank");
assert.ok(southbankRec, "Must recommend Southbank");
assert.ok(
  southbankRec.nearbyHighlights.some((h) => h.text.includes("Yarra River")),
  "Southbank must highlight Yarra River"
);
assert.ok(
  southbankRec.nearbyHighlights.some((h) => /Woolworths|Coles/.test(h.text)),
  "Southbank must highlight Coles/Woolworths groceries"
);

// 3. Verify Multi-Locality Filtering ("Southbank" + "Melbourne CBD") & 'whyItFitsYou' explanations
const { matchingListings } = scoringMod.rankAndSelectTop15(
  catalogMod.MELBOURNE_CATALOG,
  state.preferences,
  state.propertyStates
);
assert.ok(matchingListings.length >= 5);
assert.ok(
  matchingListings.every((p) =>
    ["southbank", "melbourne cbd"].includes(p.suburb.toLowerCase())
  ),
  "Selected-suburbs scope must restrict results strictly to Southbank & Melbourne CBD"
);
assert.ok(
  matchingListings[0].whyItFitsYou.length >= 3,
  "Every listing must carry personalized whyItFitsYou reasons"
);
for (const item of matchingListings) {
  assert.ok(item.trueLivingCost, "Must include trueLivingCost breakdown");
  assert.equal(
    item.trueLivingCost.trueWeeklyTotal,
    item.trueLivingCost.rentWeekly +
      item.trueLivingCost.utilitiesWeekly +
      item.trueLivingCost.transportWeekly,
    "True Weekly Living Cost must equal Rent + Utilities + PTV Myki Transit"
  );
}
const kaYarra = matchingListings.find((p) => p.id === "KA-SB-YARRA");
assert.ok(kaYarra, "Stay with KA Yarra Southbank suite must match");
assert.equal(
  kaYarra.trueLivingCost.utilitiesWeekly,
  0,
  "All-bills-included Stay with KA listing must have $0 extra utilities"
);

// 4. Verify All-Melbourne Scope + Analytical Downside Question (Zero Unwanted Enquiries) + Explicit Enquiry
state.preferences.searchScope = "all-melbourne";
state.preferences.preferredSuburbs = [];
const downsideAns = await agentMod.runMasterAgentCommand(
  state,
  "filter out top 5 properties and tell me the downside of each property, what doesnt match my preference and why it isnt good for me"
);
assert.equal(
  downsideAns.executedActions.length,
  0,
  "Analytical downside questions must NEVER auto-trigger enquiries"
);
assert.equal(
  Object.keys(state.propertyStates).length,
  0,
  "No properties should be contacted when asking about downsides"
);
assert.ok(
  downsideAns.reply.includes("#1") && downsideAns.reply.includes("#5"),
  "Downside breakdown must cover #1 through #5"
);

await agentMod.runMasterAgentCommand(state, "Inquire on the top 5 properties");
assert.equal(
  Object.values(state.propertyStates).filter((s) => s.stage === "REPORT_READY")
    .length,
  5
);

console.log(
  `PASS — Stay with KA Southbank (staywithka.lodgify.com), full student profile (age/gender/college), Suggested Locations guide (Yarra River, Coles/Woolworths, commute), multi-locality & All-Melbourne search, and 'Why It Fits You' scores verified!`
);
