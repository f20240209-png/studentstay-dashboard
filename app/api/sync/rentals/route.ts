import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/admin-auth";
import fs from "node:fs";
import path from "node:path";

export async function POST(request: Request) {
  const denied = await guardAdminApi(request);
  if (denied) return denied;

  const apiKey = process.env.RAPIDAPI_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "RAPIDAPI_KEY is not configured in environment variables. Using pre-synced live Melbourne cache.",
      },
      { status: 400 }
    );
  }

  try {
    const queries: Record<string, string>[] = [
      { searchLocation: "Carlton, VIC 3053", maxPrice: "550", sortType: "relevance" },
      { searchLocation: "Carlton, VIC 3053", minBedrooms: "3", maxPrice: "1650", sortType: "relevance" },
      { searchLocation: "Clayton, VIC 3168", maxPrice: "1400", sortType: "relevance" },
    ];

    const allRaw = [];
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
        allRaw.push(...(json?.tieredResults?.flatMap((t: { results?: unknown[] }) => t.results ?? []) ?? []));
      }
    }

    const seen = new Set<string>();
    const unique = [];
    for (const item of allRaw) {
      const id = String((item as { listingId?: string })?.listingId || "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      unique.push(item);
    }

    if (unique.length > 0) {
      try {
        const cachePath = path.join(process.cwd(), "lib", "live-melbourne-cache.json");
        fs.writeFileSync(
          cachePath,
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
      } catch {
        // Read-only serverless fs ignores disk write and returns count
      }
    }

    return NextResponse.json({
      ok: true,
      syncedCount: unique.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Live sync failed" },
      { status: 500 }
    );
  }
}
