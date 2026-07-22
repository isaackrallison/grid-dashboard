import { NextRequest, NextResponse } from "next/server";
import { hasApiKey } from "@/lib/gridstatus";
import { buildLiveHistory } from "@/lib/live";
import { buildMockHistory, HistoryPoint } from "@/lib/mock";
import { ISO_BY_ID, IsoId } from "@/lib/iso-config";

export const dynamic = "force-dynamic";

const TTL_MS = 5 * 60_000;
const cache = new Map<string, { at: number; data: HistoryPoint[] }>();

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ iso: string }> },
) {
  const { iso } = await params;
  if (!(iso in ISO_BY_ID)) {
    return NextResponse.json({ error: "unknown iso" }, { status: 404 });
  }
  const id = iso as IsoId;

  if (!hasApiKey()) {
    return NextResponse.json({ iso: id, points: buildMockHistory(id) });
  }

  const now = Date.now();
  const hit = cache.get(id);
  if (hit && now - hit.at < TTL_MS) {
    return NextResponse.json({ iso: id, points: hit.data });
  }

  try {
    const points = await buildLiveHistory(id);
    const data = points.length ? points : buildMockHistory(id);
    cache.set(id, { at: now, data });
    return NextResponse.json({ iso: id, points: data });
  } catch (err) {
    console.error(`[grid] history ${id} failed, falling back to mock:`, err);
    return NextResponse.json({ iso: id, points: buildMockHistory(id) });
  }
}
