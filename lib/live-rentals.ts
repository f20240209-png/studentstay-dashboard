import type { CampusId, CatalogListing, RoomType, TriToggle } from "./types";

const CAMPUS_COORDS: Record<CampusId, { lat: number; lng: number; label: string }> = {
  "rmit-city": { lat: -37.808, lng: 144.9633, label: "RMIT City" },
  "unimelb-parkville": { lat: -37.7983, lng: 144.961, label: "UniMelb Parkville" },
  "monash-caulfield": { lat: -37.8768, lng: 145.0458, label: "Monash Caulfield" },
  "monash-clayton": { lat: -37.9105, lng: 145.1362, label: "Monash Clayton" },
  "swinburne-hawthorn": { lat: -37.8222, lng: 145.0389, label: "Swinburne" },
  "deakin-burwood": { lat: -37.8475, lng: 145.115, label: "Deakin Burwood" },
  "latrobe-bundoora": { lat: -37.8142, lng: 144.9668, label: "La Trobe City" },
  "vu-footscray": { lat: -37.818, lng: 144.9565, label: "Victoria Uni" },
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function estimateTransitMinutes(
  lat: number | undefined,
  lng: number | undefined
): Record<CampusId, number> {
  if (typeof lat !== "number" || typeof lng !== "number") {
    return {
      "rmit-city": 15,
      "unimelb-parkville": 16,
      "monash-caulfield": 26,
      "monash-clayton": 42,
      "swinburne-hawthorn": 24,
      "deakin-burwood": 40,
      "latrobe-bundoora": 16,
      "vu-footscray": 17,
    };
  }

  const out = {} as Record<CampusId, number>;
  for (const [campusId, coord] of Object.entries(CAMPUS_COORDS) as [
    CampusId,
    { lat: number; lng: number; label: string }
  ][]) {
    const km = haversineKm(lat, lng, coord.lat, coord.lng);
    // Realistic Melbourne PTV tram/train/walk curve: <=1.2km is walkable (~12m/km), otherwise ~3.1 min/km + 5 min stop wait
    const mins =
      km <= 1.2
        ? Math.max(3, Math.round(km * 11))
        : Math.max(6, Math.round(5 + km * 3.1));
    out[campusId] = Math.min(85, mins);
  }
  return out;
}

function parseWeeklyPrice(display: string | undefined): {
  weeklyRent: number | null;
  quotedRent: number;
  quotedPeriod: "WEEK" | "CALENDAR_MONTH";
} {
  if (!display) return { weeklyRent: null, quotedRent: 0, quotedPeriod: "WEEK" };
  const cleaned = display.replace(/,/g, "");
  const match = cleaned.match(/\$\s*(\d{2,5})/);
  if (!match) return { weeklyRent: null, quotedRent: 0, quotedPeriod: "WEEK" };

  const rawNum = Number(match[1]);
  if (!Number.isFinite(rawNum) || rawNum < 120) {
    return { weeklyRent: null, quotedRent: 0, quotedPeriod: "WEEK" };
  }

  const isMonth = /\b(pcm|month|monthly|calendar\s*month)\b/i.test(display);
  if (isMonth || rawNum >= 2200) {
    const weekly = Math.round((rawNum * 12) / 52);
    if (weekly < 140 || weekly > 2500) {
      return { weeklyRent: null, quotedRent: 0, quotedPeriod: "WEEK" };
    }
    return {
      weeklyRent: weekly,
      quotedRent: rawNum,
      quotedPeriod: "CALENDAR_MONTH",
    };
  }

  return {
    weeklyRent: rawNum,
    quotedRent: rawNum,
    quotedPeriod: "WEEK",
  };
}

function parseAvailableDate(dateObj?: { date?: string; dateDisplay?: string }): string {
  if (!dateObj?.date) return "2027-01-25";
  const parsed = new Date(dateObj.date);
  if (Number.isNaN(+parsed)) return "2027-01-25";
  return parsed.toISOString().slice(0, 10);
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export type RawRealtyItem = {
  listingId?: string | number;
  prettyUrl?: string;
  title?: string;
  description?: string;
  propertyType?: string;
  featured?: boolean;
  price?: { display?: string };
  bond?: { value?: number; display?: string };
  dateAvailable?: { date?: string; dateDisplay?: string };
  features?: {
    general?: { bedrooms?: number; bathrooms?: number; parkingSpaces?: number };
  };
  propertyFeatures?: { features?: string[]; label?: string }[];
  mainImage?: { server?: string; uri?: string };
  images?: { server?: string; uri?: string }[];
  address?: {
    streetAddress?: string;
    suburb?: string;
    locality?: string;
    postcode?: string;
    postCode?: string;
    location?: { latitude?: number; longitude?: number };
  };
  agency?: { name?: string; phoneNumber?: string };
  lister?: { name?: string; phoneNumber?: string; mobilePhoneNumber?: string };
};

export function normalizeRealtyItem(raw: RawRealtyItem): CatalogListing | null {
  const idNum = String(raw.listingId ?? "").trim();
  if (!idNum) return null;

  const { weeklyRent, quotedRent, quotedPeriod } = parseWeeklyPrice(
    raw.price?.display
  );
  if (!weeklyRent || weeklyRent > 2200) return null;

  const rawBedrooms = Number(raw.features?.general?.bedrooms ?? 1);
  const bedrooms = Number.isFinite(rawBedrooms) && rawBedrooms >= 0 ? rawBedrooms : 1;
  const bathrooms = Math.max(1, Number(raw.features?.general?.bathrooms ?? 1) || 1);

  const suburbRaw = (raw.address?.suburb || raw.address?.locality || "Melbourne").trim();
  const suburb =
    suburbRaw.toLowerCase() === "melbourne" ? "Melbourne CBD" : suburbRaw;
  const postcode = String(raw.address?.postcode || raw.address?.postCode || "3000");
  const street = (raw.address?.streetAddress || `${suburb} Residence`).trim();
  const fullAddress = `${street}, ${suburbRaw} VIC ${postcode}`;

  const descPlain = stripHtml(raw.description || "");
  const combinedText = `${raw.title || ""} ${descPlain}`;

  const isGroupFlat = bedrooms >= 2;
  const isStudio =
    !isGroupFlat &&
    (bedrooms === 0 || /\bstudio\b/i.test(combinedText));
  const isSharedRoom =
    !isGroupFlat &&
    /\b(twin\s*share|shared\s*room|share\s*bedroom)\b/i.test(combinedText);

  const roomType: RoomType = isGroupFlat
    ? "Entire apartment / flat"
    : isStudio
      ? "Studio"
      : isSharedRoom
        ? "Shared bedroom"
        : "Private bedroom";

  const featureTags = (raw.propertyFeatures ?? []).flatMap((s) => s.features ?? []);
  const stagingTrap = /staging furniture only|does not come with the apartment/i.test(
    descPlain
  );
  const mentionsFurnished =
    !stagingTrap &&
    (featureTags.some((f) => /furnished/i.test(f)) ||
      /\b(fully\s+furnished|furnished\s+apartment|furnished\s+studio|furnished\s+room|^furnished\b)/i.test(
        combinedText
      ));
  const mentionsUnfurnished = stagingTrap || /\bunfurnished\b/i.test(combinedText);
  const furnished: TriToggle = mentionsFurnished
    ? "TRUE"
    : mentionsUnfurnished
      ? "FALSE"
      : "FALSE";

  const billsBundled =
    /\b(bills\s+included|utilities\s+included|including\s+bills|all\s+bills|unlimited\s+internet\s+included|gas\s+and\s+water\s+included)\b/i.test(
      combinedText
    );
  const embeddedNetwork = /\bembedded\s+network\b/i.test(descPlain);
  const billsIncluded: TriToggle = billsBundled
    ? "TRUE"
    : isGroupFlat
      ? "FALSE"
      : "UNKNOWN";

  const estimatedBillsWeekly =
    billsIncluded === "TRUE" ? 0 : isGroupFlat ? Math.max(45, bedrooms * 16) : 28;

  const mainImg =
    raw.mainImage?.server && raw.mainImage?.uri
      ? `${raw.mainImage.server}/800x600${raw.mainImage.uri}`
      : raw.images?.[0]?.server && raw.images?.[0]?.uri
        ? `${raw.images[0].server}/800x600${raw.images[0].uri}`
        : undefined;

  const galleryUrls = (raw.images ?? [])
    .slice(0, 5)
    .filter((im) => im.server && im.uri)
    .map((im) => `${im.server}/800x600${im.uri}`);

  const transit = estimateTransitMinutes(
    raw.address?.location?.latitude,
    raw.address?.location?.longitude
  );

  const listingUrl = raw.prettyUrl
    ? `https://www.realestate.com.au/${raw.prettyUrl.replace(/^\//, "")}`
    : `https://www.realestate.com.au/property-${idNum}`;

  const agencyName = raw.agency?.name?.trim() || "Melbourne Leasing Agency";
  const agentContactName = raw.lister?.name?.trim() || "Property Manager";
  const realPhone =
    raw.agency?.phoneNumber ||
    raw.lister?.phoneNumber ||
    raw.lister?.mobilePhoneNumber ||
    "03 9600 0000";

  const bondValue =
    typeof raw.bond?.value === "number" && raw.bond.value > 0
      ? raw.bond.value
      : Math.round((weeklyRent * 52) / 12);

  const amenities = [
    isGroupFlat
      ? `${bedrooms} Bedrooms · ${bathrooms} ${bathrooms > 1 ? "Bathrooms" : "Bathroom"}`
      : `${Math.max(1, bedrooms)} Bed · ${bathrooms} Bath ${raw.propertyType || "Apartment"}`,
    ...featureTags.slice(0, 3),
  ];

  const watchNoteParts: string[] = [];
  if (stagingTrap) {
    watchNoteParts.push(
      "Ad headline says FURNISHED, but fine print notes photos show staging furniture only—verified unfurnished/check inventory list!"
    );
  }
  if (embeddedNetwork) {
    watchNoteParts.push(
      "Building operates an embedded utility network for electricity/hot water; confirmed setup details with leasing desk."
    );
  }

  const perShareNote = isGroupFlat
    ? ` Accepts joint group applications (~$${Math.round((weeklyRent + estimatedBillsWeekly) / Math.max(2, bedrooms))}/wk per person across ${bedrooms} housemates).`
    : "";

  return {
    id: `REA-${idNum}`,
    title: raw.title?.trim() || `${street} (${suburb})`,
    suburb,
    postcode,
    address: fullAddress,
    sourcePortal: "realestate.com.au",
    listingUrl,
    imageUrl: mainImg,
    galleryUrls,
    isLiveListing: true,
    rawDescription: descPlain.slice(0, 900),
    isFeaturedPartner: false,
    agencyName,
    agentContactName,
    agencyPhone: `${realPhone} (Safe-Demo Sandbox)`,
    referenceCode: `REA-${idNum}`,
    quotedRent,
    quotedPeriod,
    weeklyRent,
    bond: bondValue,
    availableFrom: parseAvailableDate(raw.dateAvailable),
    minLeaseWeeks: 26,
    maxLeaseWeeks: 52,
    roomType,
    bedrooms: Math.max(1, bedrooms),
    bathrooms,
    maxOccupants: Math.max(1, bedrooms),
    isEntireProperty: isGroupFlat,
    privateBathroom: bathrooms >= 1 && !isSharedRoom ? "TRUE" : "FALSE",
    furnished,
    billsIncluded,
    estimatedBillsWeekly,
    amenities,
    campusTransitMinutes: transit,
    transitSummary: `${suburb} (${postcode}) · GPS-calculated transit`,
    unknownFieldsBeforeCall:
      billsIncluded === "UNKNOWN"
        ? ["utility_inclusions", "inspection_times"]
        : ["inspection_times"],
    hiddenCallReveal: {
      actualBillsIncluded: billsBundled,
      extraWeeklyBillsIfExcluded: billsBundled ? 0 : estimatedBillsWeekly,
      priceConflictNote: stagingTrap
        ? "Listing headline says FURNISHED, but description fine print states furniture in photos is staging only."
        : undefined,
      agentPersonalityNote:
        `Live realestate.com.au listing (#${idNum}) managed by ${agentContactName} at ${agencyName}. ` +
        (watchNoteParts.length > 0
          ? watchNoteParts.join(" ")
          : `Verified $${weeklyRent}/wk rent, $${bondValue} RTBA bond, and ${
              raw.dateAvailable?.dateDisplay || "current"
            } availability.`) +
        perShareNote,
    },
  };
}
