import { MELBOURNE_CATALOG } from "./melbourne-catalog";
import {
  appendAuditLog,
  createSupabaseCrmClient,
  PORTAL_TO_PARTNER_ID,
} from "./supabase-crm";
import type {
  CampusId,
  CatalogListing,
  HiddenCallReveal,
  PortalSource,
  RoomType,
  TriToggle,
} from "./types";

const CACHE_TTL_MS = 5 * 60 * 1000;

type CatalogCacheEntry = {
  listings: CatalogListing[];
  source: "supabase-postgres" | "static-fallback";
  syncedAt: string;
  expiresAt: number;
};

const GLOBAL_CATALOG_STATE = globalThis as unknown as {
  __homivoListingsCache?: CatalogCacheEntry | null;
};

export function invalidateListingsCache(): void {
  GLOBAL_CATALOG_STATE.__homivoListingsCache = null;
}

export function deduplicateListings(
  listings: CatalogListing[]
): CatalogListing[] {
  const seenKey = new Set<string>();
  const deduped: CatalogListing[] = [];
  for (const item of listings) {
    const extId = (item.referenceCode || item.id).trim().toLowerCase();
    const key = `${item.sourcePortal.toLowerCase()}::${extId}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    deduped.push(item);
  }
  return deduped;
}

export function detectPriceChanges(
  incoming: Pick<CatalogListing, "id" | "weeklyRent">[],
  existingRentById: Map<string, number>
): { listing_id: string; previous_weekly_rent: number; new_weekly_rent: number }[] {
  const changes: {
    listing_id: string;
    previous_weekly_rent: number;
    new_weekly_rent: number;
  }[] = [];

  for (const item of incoming) {
    const prev = existingRentById.get(item.id);
    if (typeof prev === "number" && prev > 0 && prev !== item.weeklyRent) {
      changes.push({
        listing_id: item.id,
        previous_weekly_rent: prev,
        new_weekly_rent: item.weeklyRent,
      });
    }
  }
  return changes;
}

function rowToCatalogListing(row: Record<string, unknown>): CatalogListing {
  const payload = (row.catalog_payload ?? {}) as {
    quotedRent?: number;
    quotedPeriod?: "WEEK" | "CALENDAR_MONTH";
    rawDescription?: string;
    campusTransitMinutes?: Record<CampusId, number>;
    unknownFieldsBeforeCall?: string[];
    hiddenCallReveal?: HiddenCallReveal;
  };

  const defaultTransit: Record<CampusId, number> = {
    "rmit-city": 14,
    "unimelb-parkville": 16,
    "monash-caulfield": 26,
    "monash-clayton": 42,
    "swinburne-hawthorn": 24,
    "deakin-burwood": 38,
    "latrobe-bundoora": 16,
    "vu-footscray": 17,
  };

  const weeklyRent = Number(row.weekly_rent) || 400;

  return {
    id: String(row.id),
    title: String(row.title),
    suburb: String(row.suburb),
    postcode: String(row.postcode || "3000"),
    address: String(row.address),
    sourcePortal: String(row.source_portal) as PortalSource,
    listingUrl: String(row.listing_url),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    galleryUrls: Array.isArray(row.gallery_urls)
      ? (row.gallery_urls as string[])
      : undefined,
    isLiveListing: Boolean(row.is_live_listing),
    rawDescription: payload.rawDescription,
    isFeaturedPartner: Boolean(row.is_featured_partner),
    sponsorBadge: row.sponsor_badge ? String(row.sponsor_badge) : undefined,
    agencyName: String(row.agency_name || ""),
    agentContactName: String(row.agent_contact_name || "Leasing Desk"),
    agencyPhone: String(row.agency_phone || ""),
    referenceCode: String(row.reference_code || row.id),
    quotedRent: payload.quotedRent ?? weeklyRent,
    quotedPeriod: payload.quotedPeriod ?? "WEEK",
    weeklyRent,
    bond: Number(row.bond ?? weeklyRent * 4),
    availableFrom: String(row.available_from || "2027-02-01"),
    minLeaseWeeks: Number(row.min_lease_weeks ?? 26),
    maxLeaseWeeks: Number(row.max_lease_weeks ?? 52),
    roomType: String(row.room_type || "Private bedroom") as RoomType,
    bedrooms: Number(row.bedrooms ?? 1),
    bathrooms: Number(row.bathrooms ?? 1),
    maxOccupants: Number(row.max_occupants ?? 1),
    isEntireProperty: Boolean(row.is_entire_property),
    privateBathroom: String(row.private_bathroom || "UNKNOWN") as TriToggle,
    furnished: String(row.furnished || "UNKNOWN") as TriToggle,
    billsIncluded: String(row.bills_included || "UNKNOWN") as TriToggle,
    estimatedBillsWeekly: Number(row.estimated_bills_weekly ?? 25),
    amenities: Array.isArray(row.amenities) ? (row.amenities as string[]) : [],
    campusTransitMinutes: payload.campusTransitMinutes ?? defaultTransit,
    transitSummary: String(row.transit_summary || ""),
    unknownFieldsBeforeCall: Array.isArray(payload.unknownFieldsBeforeCall)
      ? payload.unknownFieldsBeforeCall
      : [],
    hiddenCallReveal: payload.hiddenCallReveal ?? {
      actualBillsIncluded: row.bills_included === "TRUE",
      extraWeeklyBillsIfExcluded: row.bills_included === "TRUE" ? 0 : 28,
      agentPersonalityNote: "Verified via Homivo Melbourne catalog.",
    },
    lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : undefined,
    lastVerifiedAt: row.last_verified_at
      ? String(row.last_verified_at)
      : undefined,
    listingStatus: (row.status as CatalogListing["listingStatus"]) ?? "ACTIVE",
  };
}

export async function getActiveMelbourneCatalog(): Promise<{
  listings: CatalogListing[];
  source: "supabase-postgres" | "static-fallback";
  syncedAt: string;
}> {
  const cached = GLOBAL_CATALOG_STATE.__homivoListingsCache;
  if (cached && cached.expiresAt > Date.now()) {
    return {
      listings: cached.listings,
      source: cached.source,
      syncedAt: cached.syncedAt,
    };
  }

  const supa = createSupabaseCrmClient();
  if (supa) {
    try {
      const { data, error } = await supa
        .from("listings")
        .select("*")
        .eq("status", "ACTIVE")
        .order("is_featured_partner", { ascending: false })
        .order("last_seen_at", { ascending: false })
        .limit(300);

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped = data.map((row) =>
          rowToCatalogListing(row as Record<string, unknown>)
        );
        const syncedAt = mapped[0]?.lastSeenAt ?? new Date().toISOString();
        GLOBAL_CATALOG_STATE.__homivoListingsCache = {
          listings: mapped,
          source: "supabase-postgres",
          syncedAt,
          expiresAt: Date.now() + CACHE_TTL_MS,
        };
        return { listings: mapped, source: "supabase-postgres", syncedAt };
      }
    } catch {
      // Fall back gracefully to static catalog if Supabase is temporarily unreachable
    }
  }

  const now = new Date().toISOString();
  const fallback = MELBOURNE_CATALOG.map((item) => ({
    ...item,
    lastSeenAt: item.lastSeenAt ?? now,
    lastVerifiedAt: item.lastVerifiedAt ?? now,
    listingStatus: "ACTIVE" as const,
  }));

  GLOBAL_CATALOG_STATE.__homivoListingsCache = {
    listings: fallback,
    source: "static-fallback",
    syncedAt: now,
    expiresAt: Date.now() + 30_000,
  };
  return { listings: fallback, source: "static-fallback", syncedAt: now };
}

export async function syncListingsToPostgres(params: {
  listings: CatalogListing[];
  source: string;
  triggerType: "seed" | "admin_manual" | "scheduled_cron";
  actorId: string;
  notes?: string;
}): Promise<{
  ok: boolean;
  upsertedCount: number;
  priceChangesCount: number;
  markedStaleCount: number;
  syncedAt: string;
  error?: string;
}> {
  const supa = createSupabaseCrmClient();
  const startedAt = new Date().toISOString();
  if (!supa) {
    return {
      ok: false,
      upsertedCount: 0,
      priceChangesCount: 0,
      markedStaleCount: 0,
      syncedAt: startedAt,
      error: "Supabase is not configured.",
    };
  }

  const deduped = deduplicateListings(params.listings);
  const now = new Date().toISOString();

  // Fetch existing rents for price-change history detection
  const { data: existingRows } = await supa
    .from("listings")
    .select("id, weekly_rent")
    .limit(500);

  const existingRentById = new Map<string, number>(
    (existingRows ?? []).map((r) => [String(r.id), Number(r.weekly_rent)])
  );

  const priceChanges = detectPriceChanges(deduped, existingRentById);

  const rows = deduped.map((item) => ({
    id: item.id,
    external_id: (item.referenceCode || item.id).trim(),
    source_portal: item.sourcePortal,
    partner_id: PORTAL_TO_PARTNER_ID[item.sourcePortal] ?? null,
    title: item.title,
    suburb: item.suburb,
    postcode: item.postcode || "3000",
    address: item.address,
    listing_url: item.listingUrl,
    image_url: item.imageUrl ?? null,
    gallery_urls: item.galleryUrls ?? [],
    status: "ACTIVE",
    is_live_listing: Boolean(item.isLiveListing),
    is_featured_partner: Boolean(item.isFeaturedPartner),
    sponsor_badge: item.sponsorBadge ?? null,
    agency_name: item.agencyName,
    agent_contact_name: item.agentContactName,
    agency_phone: item.agencyPhone,
    reference_code: item.referenceCode || item.id,
    weekly_rent: Math.max(50, Math.round(item.weeklyRent)),
    bond: Math.max(0, Math.round(item.bond || 0)),
    available_from: item.availableFrom || "2027-02-01",
    min_lease_weeks: item.minLeaseWeeks || 26,
    max_lease_weeks: item.maxLeaseWeeks || 52,
    room_type: item.roomType,
    bedrooms: item.bedrooms ?? 1,
    bathrooms: item.bathrooms ?? 1,
    max_occupants: item.maxOccupants ?? 1,
    is_entire_property: Boolean(item.isEntireProperty),
    private_bathroom: item.privateBathroom,
    furnished: item.furnished,
    bills_included: item.billsIncluded,
    estimated_bills_weekly: item.estimatedBillsWeekly ?? 25,
    amenities: item.amenities ?? [],
    transit_summary: item.transitSummary ?? "",
    catalog_payload: {
      quotedRent: item.quotedRent,
      quotedPeriod: item.quotedPeriod,
      rawDescription: item.rawDescription,
      campusTransitMinutes: item.campusTransitMinutes,
      unknownFieldsBeforeCall: item.unknownFieldsBeforeCall,
      hiddenCallReveal: item.hiddenCallReveal,
    },
    last_seen_at: now,
    last_verified_at: now,
    updated_at: now,
  }));

  // Upsert in chunks of 40 to keep payload sizes clean
  for (let i = 0; i < rows.length; i += 40) {
    const chunk = rows.slice(i, i + 40);
    const { error } = await supa
      .from("listings")
      .upsert(chunk, { onConflict: "id" });
    if (error) {
      await supa.from("listing_sync_runs").insert({
        source: params.source,
        trigger_type: params.triggerType,
        status: "FAILED",
        upserted_count: i,
        price_changes_count: 0,
        marked_stale_count: 0,
        notes: error.message,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
      });
      return {
        ok: false,
        upsertedCount: i,
        priceChangesCount: 0,
        markedStaleCount: 0,
        syncedAt: now,
        error: error.message,
      };
    }
  }

  if (priceChanges.length > 0) {
    await supa.from("listing_price_history").insert(
      priceChanges.map((c) => ({
        ...c,
        observed_at: now,
      }))
    );
  }

  // Mark listings unseen for >14 days as STALE automatically
  const staleCutoff = new Date(
    Date.now() - 14 * 24 * 60 * 60 * 1000
  ).toISOString();
  const { data: staled } = await supa
    .from("listings")
    .update({ status: "STALE", updated_at: now })
    .eq("status", "ACTIVE")
    .eq("is_featured_partner", false)
    .lt("last_seen_at", staleCutoff)
    .select("id");

  const markedStaleCount = staled?.length ?? 0;

  await supa.from("listing_sync_runs").insert({
    source: params.source,
    trigger_type: params.triggerType,
    status: "SUCCESS",
    upserted_count: rows.length,
    price_changes_count: priceChanges.length,
    marked_stale_count: markedStaleCount,
    notes:
      params.notes ||
      `Synced ${rows.length} deduplicated Melbourne listings into Sydney Postgres.`,
    started_at: startedAt,
    completed_at: new Date().toISOString(),
  });

  await appendAuditLog({
    actorType: params.triggerType === "scheduled_cron" ? "system" : "admin",
    actorId: params.actorId,
    action: "listings.synced",
    entityType: "listings",
    entityId: params.source,
    metadata: {
      upsertedCount: rows.length,
      priceChangesCount: priceChanges.length,
      markedStaleCount,
    },
  });

  invalidateListingsCache();

  return {
    ok: true,
    upsertedCount: rows.length,
    priceChangesCount: priceChanges.length,
    markedStaleCount,
    syncedAt: now,
  };
}

export async function getListingsPipelineStats(): Promise<{
  activeListingsCount: number;
  staleListingsCount: number;
  lastSyncedAt: string | null;
  lastSyncSource: string | null;
  recentPriceChanges: number;
}> {
  const supa = createSupabaseCrmClient();
  if (!supa) {
    return {
      activeListingsCount: MELBOURNE_CATALOG.length,
      staleListingsCount: 0,
      lastSyncedAt: null,
      lastSyncSource: "static-fallback",
      recentPriceChanges: 0,
    };
  }

  const [activeRes, staleRes, lastRunRes, priceRes] = await Promise.all([
    supa
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("status", "ACTIVE"),
    supa
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("status", "STALE"),
    supa
      .from("listing_sync_runs")
      .select("source, completed_at")
      .eq("status", "SUCCESS")
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supa
      .from("listing_price_history")
      .select("id", { count: "exact", head: true }),
  ]);

  return {
    activeListingsCount: activeRes.count ?? 0,
    staleListingsCount: staleRes.count ?? 0,
    lastSyncedAt: lastRunRes.data?.completed_at
      ? String(lastRunRes.data.completed_at)
      : null,
    lastSyncSource: lastRunRes.data?.source
      ? String(lastRunRes.data.source)
      : null,
    recentPriceChanges: priceRes.count ?? 0,
  };
}
