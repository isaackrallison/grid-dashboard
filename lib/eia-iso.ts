// Server-side assembly of the ISO layer (snapshot + 24h history) from the EIA
// Open Data API v2 — the government source. Each ISO maps to its EIA-930
// balancing authority; fuel mix comes from `fuel-type-data`, demand and net
// interchange from `region-data` (types D and TI). EIA has no locational price
// (LMP) feed, so the dashboard carries no price metric.
//
// EIA is hourly and lagged: demand is ~1h behind, fuel mix / interchange
// several hours, and each BA publishes on its own cadence — so every field
// keeps its own most-recent period rather than forcing one shared timestamp.

import "server-only";

import { eiaHoursAgo, eiaQuery, EiaRow } from "./eia-api";
import { ISOS, IsoId } from "./iso-config";
import { CLEAN_FUELS, FuelKey } from "./fuel-colors";
import type {
  FuelMixData,
  FuelSlice,
  InterchangeData,
  IsoSnapshot,
  LoadData,
} from "./normalize";
import { computeTotals, GridSnapshot } from "./snapshot";
import type { HistoryPoint } from "./mock";

// EIA-930 balancing-authority code per ISO.
const ISO_TO_BA: Record<IsoId, string> = {
  caiso: "CISO",
  ercot: "ERCO",
  pjm: "PJM",
  miso: "MISO",
  isone: "ISNE",
  nyiso: "NYIS",
  spp: "SWPP",
};
const BA_TO_ISO: Record<string, IsoId> = Object.fromEntries(
  Object.entries(ISO_TO_BA).map(([iso, ba]) => [ba, iso as IsoId]),
) as Record<string, IsoId>;
const ALL_BAS = Object.values(ISO_TO_BA);

// EIA fuel-type code -> canonical fuel category (the app's 8-slot fuel model in
// fuel-colors.ts). Codes with no dedicated slot — petroleum, geothermal,
// biomass, "other" — fold into "other" and are therefore not counted as clean,
// matching the app's CLEAN_FUELS definition.
const FUELTYPE_TO_KEY: Record<string, FuelKey> = {
  SUN: "solar",
  WND: "wind",
  WAT: "hydro",
  NUC: "nuclear",
  BAT: "storage",
  NG: "natural_gas",
  COL: "coal",
  OIL: "other",
  OTH: "other",
  GEO: "other",
  BIO: "other",
};

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

// EIA hourly period "YYYY-MM-DDTHH" -> ISO instant.
function periodToIso(period: string): string {
  return `${period}:00:00Z`;
}

// Roll one period's raw (fueltype, MW) rows into the common FuelMixData shape.
function fuelMixFrom(
  rows: { fueltype: string; value: number }[],
  time: string | null,
): FuelMixData | null {
  const byKey = new Map<FuelKey, number>();
  for (const { fueltype, value } of rows) {
    // Skip zero/negative values (e.g. overnight solar net-metering artifacts)
    // so the mix stays a clean share of positive generation.
    if (value <= 0) continue;
    const key = FUELTYPE_TO_KEY[fueltype] ?? "other";
    byKey.set(key, (byKey.get(key) ?? 0) + value);
  }
  const total = [...byKey.values()].reduce((a, b) => a + b, 0);
  if (total <= 0) return null;

  const slices: FuelSlice[] = [...byKey.entries()]
    .map(([key, mw]) => ({ key, mw, pct: (mw / total) * 100 }))
    .sort((a, b) => b.mw - a.mw);
  const cleanMw = slices
    .filter((s) => CLEAN_FUELS.includes(s.key))
    .reduce((a, s) => a + s.mw, 0);

  return { total, cleanPct: (cleanMw / total) * 100, slices, time };
}

// Latest fuel mix per ISO. Rows arrive newest-first (period desc), so the first
// period seen for a BA is its freshest; keep only that period's rows.
async function fetchFuelMix(): Promise<Map<IsoId, FuelMixData>> {
  const rows = (await eiaQuery("electricity/rto/fuel-type-data", {
    data: ["value"],
    facets: { respondent: ALL_BAS },
    start: eiaHoursAgo(24),
    length: 5000,
  })) as EiaRow[];

  const latestPeriod = new Map<string, string>();
  const grouped = new Map<string, { fueltype: string; value: number }[]>();
  for (const r of rows) {
    const ba = r.respondent as string;
    const period = r.period as string;
    if (!latestPeriod.has(ba)) latestPeriod.set(ba, period);
    if (period !== latestPeriod.get(ba)) continue;
    const list = grouped.get(ba) ?? [];
    list.push({ fueltype: r.fueltype as string, value: num(r.value) });
    grouped.set(ba, list);
  }

  const out = new Map<IsoId, FuelMixData>();
  for (const [ba, list] of grouped) {
    const iso = BA_TO_ISO[ba];
    const mix = fuelMixFrom(list, periodToIso(latestPeriod.get(ba)!));
    if (iso && mix) out.set(iso, mix);
  }
  return out;
}

// Latest demand (type D) and net interchange (type TI) per ISO. EIA TI is
// positive when the BA is a net exporter — matching InterchangeData.netMw.
async function fetchRegion(): Promise<{
  load: Map<IsoId, LoadData>;
  itc: Map<IsoId, InterchangeData>;
}> {
  const rows = (await eiaQuery("electricity/rto/region-data", {
    data: ["value"],
    facets: { respondent: ALL_BAS, type: ["D", "TI"] },
    start: eiaHoursAgo(24),
    length: 5000,
  })) as EiaRow[];

  const load = new Map<IsoId, LoadData>();
  const itc = new Map<IsoId, InterchangeData>();
  const seen = new Set<string>(); // `${ba}|${type}` — first is newest
  for (const r of rows) {
    const iso = BA_TO_ISO[r.respondent as string];
    if (!iso) continue;
    const type = r.type as string;
    const key = `${r.respondent}|${type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const time = periodToIso(r.period as string);
    if (type === "D") load.set(iso, { mw: num(r.value), time });
    else if (type === "TI") itc.set(iso, { netMw: num(r.value), time });
  }
  return { load, itc };
}

export async function buildEiaSnapshot(): Promise<GridSnapshot> {
  const [fuel, region] = await Promise.all([fetchFuelMix(), fetchRegion()]);

  const isos: IsoSnapshot[] = ISOS.map((cfg) => {
    const fuelMix = fuel.get(cfg.id) ?? null;
    const load = region.load.get(cfg.id) ?? null;
    const interchange = region.itc.get(cfg.id) ?? null;

    // Core metrics are mix + load; interchange is a bonus (some BAs report ~0).
    const core = [fuelMix, load].filter(Boolean).length;
    const status: IsoSnapshot["status"] =
      core === 0 ? "unavailable" : core < 2 ? "partial" : "live";

    return {
      id: cfg.id,
      name: cfg.name,
      fullName: cfg.fullName,
      interconnection: cfg.interconnection,
      pos: cfg.pos,
      fuelMix,
      load,
      interchange,
      status,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    source: "live",
    isos,
    totals: computeTotals(isos),
  };
}

export async function buildEiaHistory(
  id: IsoId,
  hours = 24,
): Promise<HistoryPoint[]> {
  const ba = ISO_TO_BA[id];
  const start = eiaHoursAgo(hours);
  const [fuelRows, loadRows] = (await Promise.all([
    eiaQuery("electricity/rto/fuel-type-data", {
      data: ["value"],
      facets: { respondent: [ba] },
      start,
      length: 5000,
    }),
    eiaQuery("electricity/rto/region-data", {
      data: ["value"],
      facets: { respondent: [ba], type: ["D"] },
      start,
      length: 5000,
    }),
  ])) as [EiaRow[], EiaRow[]];

  const loadMap = new Map<string, number>();
  for (const r of loadRows) loadMap.set(r.period as string, num(r.value));

  // Group fuel rows by period, then derive carbon-free % per period.
  const fuelByPeriod = new Map<string, { fueltype: string; value: number }[]>();
  for (const r of fuelRows) {
    const p = r.period as string;
    const list = fuelByPeriod.get(p) ?? [];
    list.push({ fueltype: r.fueltype as string, value: num(r.value) });
    fuelByPeriod.set(p, list);
  }
  const cleanMap = new Map<string, number>();
  for (const [p, list] of fuelByPeriod) {
    const mix = fuelMixFrom(list, null);
    if (mix) cleanMap.set(p, mix.cleanPct);
  }

  const periods = [
    ...new Set([...loadMap.keys(), ...cleanMap.keys()]),
  ].sort();
  return periods.map((p) => ({
    time: periodToIso(p),
    loadMw: loadMap.get(p) ?? NaN,
    cleanPct: cleanMap.get(p) ?? NaN,
  }));
}
