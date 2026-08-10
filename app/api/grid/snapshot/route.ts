import { NextResponse } from "next/server";
import { hasEiaKey } from "@/lib/eia-api";
import { buildEiaSnapshot } from "@/lib/eia-iso";
import { buildMockSnapshot } from "@/lib/mock";
import type { GridSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";

// EIA data is hourly (demand ~1h behind, fuel mix / interchange several hours),
// so a full snapshot is two API calls and rarely changes within the window. We
// still keep a module-level cache, serve it (even slightly stale) instantly,
// and refresh in the background at most once per TTL. Cold start returns
// synthetic data until the first refresh lands.
const TTL_MS = 10 * 60_000;
let cache: { at: number; data: GridSnapshot } | null = null;
let refreshing = false;

async function refreshInBackground() {
  if (refreshing) return;
  refreshing = true;
  try {
    const data = await buildEiaSnapshot();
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
  if (!hasEiaKey()) {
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
