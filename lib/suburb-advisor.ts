import {
  MELBOURNE_CAMPUSES,
  type CampusId,
  type CatalogListing,
  type SearchPreferences,
  type SuburbRecommendation,
} from "./types";

type SuburbProfile = {
  suburb: string;
  postcode: string;
  tagline: string;
  soloMin: number;
  soloMax: number;
  groupPpMin: number;
  groupPpMax: number;
  commuteByCampus: Record<CampusId, { mins: number; mode: string }>;
  groceries: string;
  lifestyle: string;
  transitPerk: string;
};

const MELBOURNE_SUBURB_PROFILES: SuburbProfile[] = [
  {
    suburb: "Southbank",
    postcode: "3006",
    tagline: "Riverside high-rise living with resort pools, Yarra promenade & easy CBD walk",
    soloMin: 360,
    soloMax: 460,
    groupPpMin: 270,
    groupPpMax: 360,
    commuteByCampus: {
      "rmit-city": { mins: 10, mode: "Direct Route 96/109/58 Tram or walk via Flinders St" },
      "unimelb-parkville": { mins: 17, mode: "Direct St Kilda Rd / Swanston St Tram" },
      "monash-caulfield": { mins: 19, mode: "5-min walk to Flinders St → Express Caulfield Train" },
      "monash-clayton": { mins: 41, mode: "Flinders St Train → Huntingdale / Clayton Loop" },
      "swinburne-hawthorn": { mins: 19, mode: "Flinders St → Belgrave/Lilydale Train (3 stops)" },
      "deakin-burwood": { mins: 44, mode: "Route 70/75 Tram from Flinders St" },
      "latrobe-bundoora": { mins: 13, mode: "10-min tram to La Trobe City Campus" },
      "vu-footscray": { mins: 12, mode: "Tram to Southern Cross / VU City Tower" },
    },
    groceries: "Woolworths Metro Southbank, Coles Central Flinders St & South Melbourne Market nearby",
    lifestyle: "2–5 min walk to Yarra River Promenade, Crown Melbourne, NGV Arts Precinct & riverside running tracks",
    transitPerk: "Doorstep trams + 5-min walk to Flinders Street Station hub (home to Stay with KA serviced apartments)",
  },
  {
    suburb: "Melbourne CBD",
    postcode: "3000",
    tagline: "Zero-commute Free Tram Zone hub right around RMIT, QV & Melbourne Central",
    soloMin: 330,
    soloMax: 465,
    groupPpMin: 280,
    groupPpMax: 375,
    commuteByCampus: {
      "rmit-city": { mins: 4, mode: "4-min walk inside the Free Tram Zone" },
      "unimelb-parkville": { mins: 11, mode: "Direct Swanston St / Elizabeth St Tram" },
      "monash-caulfield": { mins: 20, mode: "Melbourne Central → Direct Cranbourne/Pakenham Train" },
      "monash-clayton": { mins: 42, mode: "City Loop Train → Clayton Bus Loop" },
      "swinburne-hawthorn": { mins: 18, mode: "City Loop → Glenferrie Station (14 mins)" },
      "deakin-burwood": { mins: 45, mode: "Route 75 Tram along Flinders St" },
      "latrobe-bundoora": { mins: 5, mode: "5-min walk to La Trobe City Campus (Collins St)" },
      "vu-footscray": { mins: 5, mode: "5-min walk to VU City Tower (Flinders/Queen St)" },
    },
    groceries: "Woolworths QV, Coles Melbourne Central, ALDI Franklin St & Queen Victoria Market fresh produce",
    lifestyle: "Flagstaff Gardens, State Library Victoria study halls, Chinatown late-night eats & Yarra River",
    transitPerk: "100% inside the Free Tram Zone ($0 daily Myki cost for CBD lectures) + 24/7 weekend trains",
  },
  {
    suburb: "Carlton",
    postcode: "3053",
    tagline: "Melbourne's classic student village wedged directly between UniMelb and RMIT",
    soloMin: 315,
    soloMax: 435,
    groupPpMin: 255,
    groupPpMax: 335,
    commuteByCampus: {
      "rmit-city": { mins: 8, mode: "8-min walk down Swanston St or 2 tram stops" },
      "unimelb-parkville": { mins: 5, mode: "5-min walk straight onto UniMelb campus" },
      "monash-caulfield": { mins: 29, mode: "Tram to Melbourne Central → Caulfield Train" },
      "monash-clayton": { mins: 50, mode: "Metro Tunnel / Melbourne Central connection" },
      "swinburne-hawthorn": { mins: 27, mode: "Tram + City Loop connection" },
      "deakin-burwood": { mins: 50, mode: "Tram to CBD → Eastbound connection" },
      "latrobe-bundoora": { mins: 12, mode: "Quick Swanston St tram to CBD / Route 86" },
      "vu-footscray": { mins: 15, mode: "Bus 402 / Tram via North Melbourne" },
    },
    groceries: "Woolworths Lygon Court, Readings bookstore & Queen Victoria Market 8-min walk",
    lifestyle: "Lygon Street Little Italy cafes, leafy Carlton Gardens & Cinema Nova student nights",
    transitPerk: "Save $35+/wk on Myki passes by walking to both UniMelb and RMIT City",
  },
  {
    suburb: "Parkville",
    postcode: "3052",
    tagline: "Leafy parkland enclave surrounding the University of Melbourne & Royal Park",
    soloMin: 330,
    soloMax: 445,
    groupPpMin: 265,
    groupPpMax: 340,
    commuteByCampus: {
      "rmit-city": { mins: 12, mode: "Direct Route 19 Tram down Royal Parade" },
      "unimelb-parkville": { mins: 4, mode: "4-min walk to lectures & Baillieu Library" },
      "monash-caulfield": { mins: 33, mode: "Route 19 Tram → City Loop Train" },
      "monash-clayton": { mins: 53, mode: "Parkville Metro / City Loop connection" },
      "swinburne-hawthorn": { mins: 30, mode: "Tram to CBD → Glenferrie Train" },
      "deakin-burwood": { mins: 53, mode: "Tram + Train connection" },
      "latrobe-bundoora": { mins: 15, mode: "Route 19 Tram into CBD" },
      "vu-footscray": { mins: 14, mode: "Direct 402 Bus to Footscray" },
    },
    groceries: "IGA X-press Parkville, Barkly Square Coles/Woolworths (5 min tram) & Queen Vic Market",
    lifestyle: "Huge Royal Park running trails, Melbourne Zoo & quiet study-friendly streets",
    transitPerk: "Route 19 & 59 trams every 3–5 minutes straight into Elizabeth St CBD",
  },
  {
    suburb: "North Melbourne",
    postcode: "3051",
    tagline: "Quiet, high-value café neighborhood walking distance to Queen Vic Market & unis",
    soloMin: 295,
    soloMax: 410,
    groupPpMin: 240,
    groupPpMax: 315,
    commuteByCampus: {
      "rmit-city": { mins: 11, mode: "Route 57 Tram or 14-min walk past Queen Vic Market" },
      "unimelb-parkville": { mins: 10, mode: "10-min walk or Route 401 Shuttle" },
      "monash-caulfield": { mins: 29, mode: "North Melbourne Station → City Loop" },
      "monash-clayton": { mins: 50, mode: "Train via City Loop" },
      "swinburne-hawthorn": { mins: 27, mode: "Train via Flinders/Richmond" },
      "deakin-burwood": { mins: 51, mode: "Train + Tram via CBD" },
      "latrobe-bundoora": { mins: 14, mode: "Route 57 Tram into CBD" },
      "vu-footscray": { mins: 8, mode: "1 train stop (5 mins) to Footscray!" },
    },
    groceries: "Woolworths North Melbourne, Errol St grocers & Queen Victoria Market fresh food",
    lifestyle: "Errol Street specialty coffee shops, North Melbourne Recreation Reserve & calm terraced streets",
    transitPerk: "Lower weekly rents than CBD while still 10 mins from RMIT, UniMelb & Footscray",
  },
  {
    suburb: "Brunswick",
    postcode: "3056",
    tagline: "Vibrant, affordable student sharehouse capital with live music & multicultural food",
    soloMin: 270,
    soloMax: 385,
    groupPpMin: 215,
    groupPpMax: 290,
    commuteByCampus: {
      "rmit-city": { mins: 18, mode: "Direct Route 19 / 1 / 6 Tram straight to Swanston/Elizabeth St" },
      "unimelb-parkville": { mins: 13, mode: "Direct Route 19 Tram along Sydney Rd → Royal Parade" },
      "monash-caulfield": { mins: 38, mode: "Upfield Train / Tram → Caulfield connection" },
      "monash-clayton": { mins: 58, mode: "Train connection via CBD" },
      "swinburne-hawthorn": { mins: 34, mode: "Cross-town bus / CBD train" },
      "deakin-burwood": { mins: 55, mode: "Eastbound transit connection" },
      "latrobe-bundoora": { mins: 24, mode: "Bus 508 / Tram 86 connection" },
      "vu-footscray": { mins: 22, mode: "Cross-inner-north bus/train" },
    },
    groceries: "Barkly Square Shopping Centre (Coles, Woolworths, Kmart) & Sydney Rd Middle Eastern grocers",
    lifestyle: "Princes Park running track, cheap student eateries on Sydney Rd & Lygon St East",
    transitPerk: "Best value 3–4 bedroom share houses + Upfield bike path straight to UniMelb & CBD",
  },
  {
    suburb: "Clayton",
    postcode: "3168",
    tagline: "Unbeatable low-cost student hub walking distance to Monash Clayton & M-City",
    soloMin: 235,
    soloMax: 350,
    groupPpMin: 195,
    groupPpMax: 265,
    commuteByCampus: {
      "rmit-city": { mins: 42, mode: "Clayton Station Express Train to Melbourne Central" },
      "unimelb-parkville": { mins: 50, mode: "Cranbourne/Pakenham Line → Metro Tunnel" },
      "monash-caulfield": { mins: 15, mode: "Free Monash Inter-Campus Shuttle Bus or 12m Train" },
      "monash-clayton": { mins: 5, mode: "5-min walk to Monash Clayton lectures & labs!" },
      "swinburne-hawthorn": { mins: 34, mode: "Train via Richmond" },
      "deakin-burwood": { mins: 22, mode: "Direct SmartBus 733 / 703 along Blackburn/Elgar Rd" },
      "latrobe-bundoora": { mins: 48, mode: "Express Train to CBD" },
      "vu-footscray": { mins: 52, mode: "Cross-city Metro train" },
    },
    groceries: "Coles Clayton, Woolworths M-City (with Kmart & Village Cinemas) & Hong Kong Supermarket",
    lifestyle: "M-City retail/cinema complex, Monash Sport gym/pool & budget Asian dining on Clayton Rd",
    transitPerk: "Lowest per-person rent in Melbourne ($200–$260/wk each in 4-bed townhouses!)",
  },
  {
    suburb: "Caulfield",
    postcode: "3162",
    tagline: "Safe, leafy express-train junction right outside Monash Caulfield",
    soloMin: 290,
    soloMax: 410,
    groupPpMin: 235,
    groupPpMax: 315,
    commuteByCampus: {
      "rmit-city": { mins: 21, mode: "16-min Express Train from Caulfield to Melbourne Central" },
      "unimelb-parkville": { mins: 29, mode: "Express Train + short Swanston St tram" },
      "monash-caulfield": { mins: 4, mode: "4-min walk to Monash Caulfield & Library" },
      "monash-clayton": { mins: 16, mode: "Free Monash Shuttle Bus or 3 train stops" },
      "swinburne-hawthorn": { mins: 20, mode: "Train via Richmond (4 stops)" },
      "deakin-burwood": { mins: 27, mode: "Route 3 Tram / Bus connection" },
      "latrobe-bundoora": { mins: 24, mode: "Express Train to CBD" },
      "vu-footscray": { mins: 30, mode: "Direct Metro cross-city train" },
    },
    groceries: "Coles Caulfield Plaza (right opposite campus & station) + Chadstone Shopping Centre shuttle",
    lifestyle: "Caulfield Park lake/sports ovals, free Chadstone Fashion Capital bus & quiet study vibe",
    transitPerk: "4 train lines converge at Caulfield Station — trains to CBD every 3–4 minutes",
  },
  {
    suburb: "Hawthorn",
    postcode: "3122",
    tagline: "Bustling Glenferrie Rd student strip surrounding Swinburne & close to Yarra River",
    soloMin: 295,
    soloMax: 415,
    groupPpMin: 245,
    groupPpMax: 320,
    commuteByCampus: {
      "rmit-city": { mins: 18, mode: "12-min Train from Glenferrie Station to City Loop" },
      "unimelb-parkville": { mins: 26, mode: "Glenferrie Train + quick tram" },
      "monash-caulfield": { mins: 21, mode: "Route 16 Tram or Train via Richmond" },
      "monash-clayton": { mins: 35, mode: "Train connection via Richmond" },
      "swinburne-hawthorn": { mins: 3, mode: "3-min walk to Swinburne Campus & Glenferrie Rd" },
      "deakin-burwood": { mins: 20, mode: "Direct Route 75 Tram along Burwood Rd" },
      "latrobe-bundoora": { mins: 21, mode: "Train to CBD" },
      "vu-footscray": { mins: 27, mode: "Train via City Loop" },
    },
    groceries: "Woolworths & Coles both right on Glenferrie Rd + Lido Cinemas",
    lifestyle: "Yarra River Fairview Park picnic lawns, Central Gardens & 50+ student cafes on Glenferrie Rd",
    transitPerk: "12-minute train ride into Melbourne CBD + direct Route 75 tram to Burwood",
  },
];

export function buildSuburbRecommendations(
  catalog: CatalogListing[],
  prefs: SearchPreferences
): SuburbRecommendation[] {
  const isGroup = prefs.searchMode === "group" && (prefs.groupSize ?? 1) > 1;
  const campusName =
    MELBOURNE_CAMPUSES.find((c) => c.id === prefs.campus)?.shortName ?? "your college";

  const recs = MELBOURNE_SUBURB_PROFILES.map((sp) => {
    const commuteInfo = sp.commuteByCampus[prefs.campus] ?? {
      mins: 22,
      mode: "Direct PTV Tram / Train",
    };

    const minTyp = isGroup ? sp.groupPpMin : sp.soloMin;
    const maxTyp = isGroup ? sp.groupPpMax : sp.soloMax;
    const midTyp = Math.round((minTyp + maxTyp) / 2);

    const budgetFitLabel: SuburbRecommendation["budgetFitLabel"] =
      prefs.maxWeeklyBudget >= midTyp
        ? "Great Budget Fit"
        : prefs.maxWeeklyBudget >= minTyp - 15
          ? "Within Stretch"
          : "Premium Area";

    // Count matching catalog listings in this suburb (case-insensitive prefix/match)
    const matchingListingsCount = catalog.filter((c) => {
      const sameSuburb = c.suburb.toLowerCase() === sp.suburb.toLowerCase();
      if (!sameSuburb) return false;
      if (isGroup) {
        const cap = c.maxOccupants ?? c.bedrooms ?? 1;
        return Boolean(c.isEntireProperty) && cap >= prefs.groupSize;
      }
      return true;
    }).length;

    // Calculate personalized Suburb Fit Score (0–99)
    const commutePoints = Math.max(20, Math.min(100, 106 - commuteInfo.mins * 1.9));
    const budgetPoints =
      prefs.maxWeeklyBudget >= midTyp
        ? 98
        : prefs.maxWeeklyBudget >= minTyp
          ? 80
          : Math.max(35, 75 - (minTyp - prefs.maxWeeklyBudget));
    const inventoryBonus = Math.min(10, matchingListingsCount * 1.5);
    const fitScore = Math.min(
      99,
      Math.round(commutePoints * 0.5 + budgetPoints * 0.4 + inventoryBonus)
    );

    const whyGoodForYou: string[] = [
      `${commuteInfo.mins} min commute to ${campusName} (${commuteInfo.mode})`,
      isGroup
        ? `Typical ${prefs.groupSize}-person split is $${sp.groupPpMin}–$${sp.groupPpMax}/wk each vs. your $${prefs.maxWeeklyBudget}/wk budget`
        : `Typical student rooms/studios run $${sp.soloMin}–$${sp.soloMax}/wk vs. your $${prefs.maxWeeklyBudget}/wk budget`,
      `Everyday groceries: ${sp.groceries}`,
      `Lifestyle: ${sp.lifestyle}`,
    ];

    return {
      suburb: sp.suburb,
      postcode: sp.postcode,
      tagline: sp.tagline,
      fitScore,
      commuteMinutes: commuteInfo.mins,
      commuteMode: commuteInfo.mode,
      typicalWeeklyRentSolo: `$${sp.soloMin}–$${sp.soloMax}/wk`,
      typicalWeeklyRentGroupPerPerson: `$${sp.groupPpMin}–$${sp.groupPpMax}/wk each`,
      budgetFitLabel,
      matchingListingsCount,
      whyGoodForYou,
      nearbyHighlights: [
        {
          category: "Campus" as const,
          text: `${commuteInfo.mins}m to ${campusName} · ${commuteInfo.mode}`,
        },
        { category: "Groceries" as const, text: sp.groceries },
        { category: "Lifestyle" as const, text: sp.lifestyle },
        { category: "Transit" as const, text: sp.transitPerk },
      ],
    };
  });

  return recs.sort((a, b) => b.fitScore - a.fitScore || a.commuteMinutes - b.commuteMinutes);
}

export function getSuburbLifestyleHook(suburb: string): string {
  const found = MELBOURNE_SUBURB_PROFILES.find(
    (s) => s.suburb.toLowerCase() === suburb.toLowerCase()
  );
  if (!found) {
    return "Close to local Melbourne PTV transit, supermarkets & cafes";
  }
  if (found.suburb === "Southbank") {
    return "Near Yarra River promenade, Crown, Woolworths Metro & CBD trams";
  }
  if (found.suburb === "Melbourne CBD") {
    return "Inside Free Tram Zone near Coles Melbourne Central, QV & State Library";
  }
  if (found.suburb === "Carlton") {
    return "Walk to Lygon St cafes, Woolworths Lygon Court & Queen Vic Market";
  }
  if (found.suburb === "Parkville") {
    return "Beside Royal Park trails & direct Route 19 tram into CBD";
  }
  if (found.suburb === "Clayton") {
    return "Near Coles Clayton, M-City Woolworths/Kmart & Monash bus loop";
  }
  if (found.suburb === "Caulfield") {
    return "Beside Coles Caulfield Plaza, Caulfield Park & express CBD trains";
  }
  return `${found.groceries.split(",")[0]} · ${found.lifestyle.split(",")[0]}`;
}
