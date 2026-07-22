import { NextResponse } from "next/server";
import { hasApiKey } from "@/lib/gridstatus";
import { buildLiveSnapshot } from "@/lib/live";
import { buildMockSnapshot } from "@/lib/mock";
import type { GridSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";

// Underlying grid data updates ~every 5 min, and the free tier is ~1M
// rows/month + 30 requests/min. A full snapshot is ~25 paced requests (~55s),
// so we NEVER build it inline. Instead we keep a module-level cache, serve it
// (even slightly stale) instantly, and refresh in the background at most once
// per TTL. Cold start returns synthetic data until the first refresh lands.
const TTL_MS = 10 * 60_000;
let cache: { at: number; data: GridSnapshot } | null = null;
let refreshing = false;

async function refreshInBackground() {
  if (refreshing) return;
  refreshing = true;
  try {
    const data = await buildLiveSnapshot();
    const healthy = data.isos.filter((i) => i.status !== "unavailable").length;
    // Adopt a healthy snapshot always; adopt a poor one only if we have nothing.
    if (healthy >= 4 || !cache) cache = { at: Date.now(), data };
  } catch (err) {
    console.error("[grid] background refresh failed:", err);
  } finally {
    refreshing = false;
  }
}

export async function GET() {
  if (!hasApiKey()) {
    return NextResponse.json(buildMockSnapshot());
  }

  const fresh = cache && Date.now() - cache.at < TTL_MS;
  if (!fresh) void refreshInBackground(); // fire-and-forget; never blocks

  if (cache) {
    return NextResponse.json(cache.data, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600" },
    });
  }

  // Cold start: no live data yet. Serve synthetic data (clearly labeled) so the
  // page renders instantly; the background refresh will populate live data,
  // which the client picks up on its next poll.
  return NextResponse.json(buildMockSnapshot());
}
