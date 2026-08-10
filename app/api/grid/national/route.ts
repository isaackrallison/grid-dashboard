import { NextResponse } from "next/server";
import { hasEiaKey } from "@/lib/eia-api";
import { buildNationalLayer } from "@/lib/eia";
import { buildMockNational } from "@/lib/mock";
import type { NationalLayer } from "@/lib/eia-regions";

export const dynamic = "force-dynamic";

// EIA data is hourly and lagged many hours, so this layer barely changes — a
// long cache is plenty and keeps row usage tiny. Same serve-stale +
// background-refresh pattern as the snapshot route.
const TTL_MS = 12 * 60 * 60_000; // 12 hours (EIA lags ~1 day; keeps rows tiny)
let cache: { at: number; data: NationalLayer } | null = null;
let refreshing = false;

async function refreshInBackground() {
  if (refreshing) return;
  refreshing = true;
  try {
    const data = await buildNationalLayer();
    if (Object.keys(data.regions).length >= 6 || !cache) {
      cache = { at: Date.now(), data };
    }
  } catch (err) {
    console.error("[grid] national refresh failed:", err);
  } finally {
    refreshing = false;
  }
}

export async function GET() {
  if (!hasEiaKey()) {
    return NextResponse.json(buildMockNational());
  }

  const fresh = cache && Date.now() - cache.at < TTL_MS;
  if (!fresh) void refreshInBackground();

  if (cache) {
    return NextResponse.json(cache.data, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=7200" },
    });
  }
  return NextResponse.json(buildMockNational());
}
