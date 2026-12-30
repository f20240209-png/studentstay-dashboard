import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { guardCrmApi } from "@/lib/admin-auth";
import { syncListingsToPostgres } from "@/lib/listings-repo";
import { normalizeRealtyItem, type RawRealtyItem } from "@/lib/live-rentals";
import { MELBOURNE_CATALOG } from "@/lib/melbourne-catalog";
import type { CatalogListing } from "@/lib/types";
import { parseJsonBody } from "@/lib/validation";

const syncRequestSchema = z
  .object({
    mode: z.enum(["seed_catalog", "live_rapidapi"]).default("seed_catalog"),
  })
  .optional();

function hasValidCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || expected.length < 16) return false;
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const presented = authHeader.slice(7).trim();
  if (presented.length !== expected.length) return false;
  return timingSafeEqual(
    Buffer.from(presented, "utf8"),
    Buffer.from(expected, "utf8")
  );
}

export async function POST(request: Request) {
  let actorId = "scheduled-cron";
  let triggerType: "admin_manual" | "scheduled_cron" = "scheduled_cron";

  if (!hasValidCronSecret(request)) {
    const auth = await guardCrmApi(request, { requireAdmin: true });
    if (!auth.ok) return auth.response;
    actorId = auth.access.actorId;
    triggerType = "admin_manual";
  }

  let mode: "seed_catalog" | "live_rapidapi" = "seed_catalog";
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const parsed = await parseJsonBody(request, syncRequestSchema);
    if (!parsed.ok) return parsed.response;
    mode = parsed.data?.mode ?? "seed_catalog";
  }

  try {
    if (mode === "seed_catalog") {
      const result = await syncListingsToPostgres({
        listings: MELBOURNE_CATALOG,
        source: "melbourne-curated-and-cached-catalog",
        triggerType,
        actorId,
      });
      return NextResponse.json(result, {
        status: result.ok ? 200 : 500,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const apiKey = process.env.RAPIDAPI_KEY?.trim();
    if (!apiKey) {
      // Gracefully sync the built-in catalog when RAPIDAPI_KEY isn't configured in Vercel
      const result = await syncListingsToPostgres({
        listings: MELBOURNE_CATALOG,
        source: "melbourne-catalog-fallback",
        triggerType,
        actorId,
        notes:
          "RAPIDAPI_KEY not configured — refreshed curated + cached Melbourne listings in Postgres.",
      });
      return NextResponse.json(result, {
        status: result.ok ? 200 : 500,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const queries: Record<string, string>[] = [
      { searchLocation: "Carlton, VIC 3053", maxPrice: "550", sortType: "relevance" },
      { searchLocation: "Carlton, VIC 3053", minBedrooms: "3", maxPrice: "1650", sortType: "relevance" },
      { searchLocation: "Southbank, VIC 3006", maxPrice: "650", sortType: "relevance" },
      { searchLocation: "Clayton, VIC 3168", maxPrice: "1400", sortType: "relevance" },
    ];

    const allRaw: RawRealtyItem[] = [];
    for (const q of queries) {
      const params = new URLSearchParams({
        channel: "rent",
        searchLocationSubtext: "Suburb",
        type: "suburb",
        page: "1",
        pageSize: "30",
        surroundingSuburbs: "true",
        ...q,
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
      if (res.ok) {
        const json = await res.json();
        allRaw.push(
          ...(json?.tieredResults?.flatMap(
            (t: { results?: RawRealtyItem[] }) => t.results ?? []
          ) ?? [])
        );
      }
    }

    const partnerSeed = MELBOURNE_CATALOG.filter((c) => c.isFeaturedPartner);
    const parsedLive = allRaw
      .map(normalizeRealtyItem)
      .filter((item): item is CatalogListing => item !== null);
    const combined =
      parsedLive.length > 0
        ? [...partnerSeed, ...parsedLive]
        : MELBOURNE_CATALOG;

    const result = await syncListingsToPostgres({
      listings: combined,
      source:
        parsedLive.length > 0
          ? "realestate.com.au-rapidapi+partners"
          : "melbourne-catalog-fallback",
      triggerType,
      actorId,
    });

    return NextResponse.json(result, {
      status: result.ok ? 200 : 500,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Live sync failed" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
