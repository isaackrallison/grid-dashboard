// Builder for the national layer: whole-US region fuel mix + real directional
// inter-region flows, from the government source (EIA Open Data API v2). EIA is
// hourly and lagged several hours, so we query wide windows and keep each
// series' most-recent value.

import "server-only";

import { eiaHoursAgo, eiaQuery, EiaRow } from "./eia-api";
import {
  BA_TO_REGION,
  EIA_REGION_CODES,
  MAJOR_INTERCHANGE_BAS,
  NationalLayer,
  RegionFlow,
  RegionFuel,
} from "./eia-regions";

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

// EIA-930 fuel-type codes counted as carbon-free.
const CLEAN_FUELTYPES = new Set(["WAT", "NUC", "SUN", "WND", "GEO", "BIO"]);

// Aggregate directed BA flows (from,to,mw) into net region-pair flows.
function aggregateFlows(pairs: { from: string; to: string; mw: number }[]): RegionFlow[] {
  const net = new Map<string, number>();
  for (const p of pairs) {
    const rf = BA_TO_REGION[p.from];
    const rt = BA_TO_REGION[p.to];
    if (!rf || !rt || rf === rt) continue;
    const [a, b] = rf < rt ? [rf, rt] : [rt, rf];
    const signed = rf < rt ? p.mw : -p.mw;
    net.set(`${a}|${b}`, (net.get(`${a}|${b}`) ?? 0) + signed);
  }
  const flows: RegionFlow[] = [];
  for (const [key, mw] of net) {
    if (Math.abs(mw) < 50) continue;
    const [a, b] = key.split("|");
    flows.push(mw >= 0 ? { from: a, to: b, mw } : { from: b, to: a, mw: -mw });
  }
  return flows.sort((x, y) => y.mw - x.mw);
}

// ---- Government source: EIA Open Data API v2 -------------------------------

async function eiaRegionFuel(): Promise<Record<string, RegionFuel>> {
  const rows = await eiaQuery("electricity/rto/fuel-type-data", {
    data: ["value"],
    facets: { respondent: EIA_REGION_CODES },
    start: eiaHoursAgo(30),
    length: 5000,
  });

  // Tall format: one row per (respondent, fueltype, period). Keep each region's
  // most-recent period and sum its fuel types.
  const latestPeriod = new Map<string, string>();
  const clean = new Map<string, number>();
  const total = new Map<string, number>();
  for (const r of rows as EiaRow[]) {
    const region = r.respondent as string;
    const period = r.period as string;
    if (!latestPeriod.has(region)) latestPeriod.set(region, period);
    if (period !== latestPeriod.get(region)) continue;
    const v = Math.max(0, num(r.value));
    total.set(region, (total.get(region) ?? 0) + v);
    if (CLEAN_FUELTYPES.has(r.fueltype as string)) {
      clean.set(region, (clean.get(region) ?? 0) + v);
    }
  }

  const out: Record<string, RegionFuel> = {};
  for (const [region, tot] of total) {
    if (tot <= 0) continue;
    out[region] = {
      region,
      carbonFreePct: ((clean.get(region) ?? 0) / tot) * 100,
      totalMw: tot,
      time: latestPeriod.get(region)! + ":00:00Z",
    };
  }
  return out;
}

async function eiaRegionFlows(): Promise<RegionFlow[]> {
  const rows = await eiaQuery("electricity/rto/interchange-data", {
    data: ["value"],
    facets: { fromba: MAJOR_INTERCHANGE_BAS },
    start: eiaHoursAgo(72),
    length: 5000,
  });

  // Latest row per (fromba,toba) directed pair (rows arrive newest-first).
  const seen = new Set<string>();
  const pairs: { from: string; to: string; mw: number }[] = [];
  for (const r of rows as EiaRow[]) {
    const from = r.fromba as string;
    const to = r.toba as string;
    const key = `${from}|${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ from, to, mw: num(r.value) });
  }
  return aggregateFlows(pairs);
}

async function buildFromEia(): Promise<NationalLayer> {
  const [regions, flows] = await Promise.all([eiaRegionFuel(), eiaRegionFlows()]);
  const times = Object.values(regions).map((r) => r.time).sort();
  return {
    generatedAt: new Date().toISOString(),
    source: "live",
    asOf: times.length ? times[times.length - 1] : null,
    regions,
    flows,
  };
}

export async function buildNationalLayer(): Promise<NationalLayer> {
  return buildFromEia();
}
