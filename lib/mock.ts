// Synthetic-but-plausible grid data, used when EIA_API_KEY is not set so
// the dashboard is fully demoable. Values move with wall-clock time (solar
// tracks the sun; small jitter each refresh) so the "live" feel is real even
// without the API.

import { FuelKey } from "./fuel-colors";
import { ISOS, IsoId } from "./iso-config";
import type {
  FuelSlice,
  InterchangeData,
  IsoSnapshot,
} from "./normalize";
import { computeTotals, GridSnapshot } from "./snapshot";
import { EIA_REGIONS, NationalLayer, RegionFuel } from "./eia-regions";

interface Baseline {
  loadMw: number;
  // Approximate fraction of generation per fuel at a neutral moment.
  mix: Partial<Record<FuelKey, number>>;
  // Approximate net interchange (MW), + = export.
  interchangeMw: number;
}

const BASELINES: Record<IsoId, Baseline> = {
  caiso: {
    loadMw: 30000,
    mix: { natural_gas: 0.4, solar: 0.18, wind: 0.06, nuclear: 0.08, hydro: 0.1, storage: 0.04, other: 0.14 },
    interchangeMw: -6000,
  },
  ercot: {
    loadMw: 58000,
    mix: { natural_gas: 0.44, wind: 0.24, solar: 0.1, nuclear: 0.09, coal: 0.1, other: 0.03 },
    interchangeMw: 400,
  },
  pjm: {
    loadMw: 95000,
    mix: { natural_gas: 0.42, nuclear: 0.34, coal: 0.14, wind: 0.03, solar: 0.03, hydro: 0.02, other: 0.02 },
    interchangeMw: 3000,
  },
  miso: {
    loadMw: 78000,
    mix: { natural_gas: 0.32, coal: 0.28, nuclear: 0.16, wind: 0.16, solar: 0.03, other: 0.05 },
    interchangeMw: -1500,
  },
  spp: {
    loadMw: 32000,
    mix: { wind: 0.38, natural_gas: 0.3, coal: 0.18, nuclear: 0.07, solar: 0.04, other: 0.03 },
    interchangeMw: 2200,
  },
  nyiso: {
    loadMw: 19000,
    mix: { natural_gas: 0.44, nuclear: 0.22, hydro: 0.23, wind: 0.04, solar: 0.03, other: 0.04 },
    interchangeMw: -1800,
  },
  isone: {
    loadMw: 14000,
    mix: { natural_gas: 0.48, nuclear: 0.26, hydro: 0.08, solar: 0.07, wind: 0.06, other: 0.05 },
    interchangeMw: -1200,
  },
};

// Deterministic per-key pseudo-random in [-1, 1], seeded by time bucket so the
// whole snapshot shifts together on each refresh but stays smooth.
function wobble(seed: string, bucket: number): number {
  let h = 2166136261 ^ bucket;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

// Solar factor 0..1 following a rough daily arc (peak ~13:00 local-ish, using
// a US-central offset for a single national curve).
function solarFactor(date: Date): number {
  const hour = (date.getUTCHours() - 6 + 24) % 24; // approx central time
  const x = (hour - 13) / 5;
  return Math.max(0, Math.exp(-x * x));
}

// Daily load shape: morning ramp, evening peak.
function loadFactor(date: Date): number {
  const hour = (date.getUTCHours() - 6 + 24) % 24;
  const evening = Math.exp(-(((hour - 19) / 4) ** 2));
  const midday = Math.exp(-(((hour - 14) / 5) ** 2));
  return 0.72 + 0.2 * evening + 0.12 * midday;
}

function buildIso(id: IsoId, at: Date, bucket: number): IsoSnapshot {
  const cfg = ISOS.find((i) => i.id === id)!;
  const base = BASELINES[id];
  const sun = solarFactor(at);
  const lf = loadFactor(at);
  const time = at.toISOString();

  const load = base.loadMw * lf * (1 + 0.03 * wobble(id + "load", bucket));

  // Build mix, boosting solar with the sun and renormalizing.
  const rawMix: Partial<Record<FuelKey, number>> = {};
  let sum = 0;
  for (const [key, frac] of Object.entries(base.mix) as [FuelKey, number][]) {
    let f = frac * (1 + 0.15 * wobble(id + key, bucket));
    if (key === "solar") f *= 0.25 + 1.6 * sun;
    if (key === "wind") f *= 0.8 + 0.5 * (wobble(id + "windgust", bucket) + 1);
    f = Math.max(0, f);
    rawMix[key] = f;
    sum += f;
  }

  const totalGen = load * 1.02; // generation ~ load + small export/loss margin
  const slices: FuelSlice[] = (Object.entries(rawMix) as [FuelKey, number][])
    .map(([key, f]) => {
      const pct = (f / sum) * 100;
      return { key, mw: (pct / 100) * totalGen, pct };
    })
    .sort((a, b) => b.mw - a.mw);

  const cleanPct = slices
    .filter((s) => ["solar", "wind", "hydro", "nuclear", "storage"].includes(s.key))
    .reduce((a, s) => a + s.pct, 0);

  const interchange: InterchangeData = {
    netMw: base.interchangeMw * (1 + 0.25 * wobble(id + "itc", bucket)),
    time,
  };

  return {
    id,
    name: cfg.name,
    fullName: cfg.fullName,
    interconnection: cfg.interconnection,
    pos: cfg.pos,
    fuelMix: { total: totalGen, cleanPct, slices, time },
    load: { mw: load, time },
    interchange,
    status: "live",
  };
}

export function buildMockSnapshot(now = new Date()): GridSnapshot {
  const bucket = Math.floor(now.getTime() / 60000); // shifts each minute
  const isos = ISOS.map((iso) => buildIso(iso.id, now, bucket));
  return {
    generatedAt: now.toISOString(),
    source: "mock",
    isos,
    totals: computeTotals(isos),
  };
}

export interface HistoryPoint {
  time: string;
  loadMw: number;
  cleanPct: number;
}

// Mock national (EIA) layer for cold start / no key.
const REGION_CLEAN_BASE: Record<string, number> = {
  CAL: 58, NW: 74, SW: 34, TEX: 40, CENT: 46, MIDW: 34, MIDA: 40,
  NE: 46, NY: 55, CAR: 46, SE: 24, FLA: 20, TEN: 56,
};
const MOCK_FLOWS: [string, string, number][] = [
  ["MIDW", "MIDA", 3800], ["MIDA", "NY", 1600], ["NY", "NE", 700],
  ["CENT", "MIDW", 2100], ["TEN", "SE", 2400], ["MIDW", "TEN", 1500],
  ["SE", "FLA", 1800], ["CAR", "SE", 900], ["SW", "CAL", 5200], ["NW", "CAL", 3600],
];

export function buildMockNational(now = new Date()): NationalLayer {
  const bucket = Math.floor(now.getTime() / 60000);
  const sun = solarFactor(now);
  const regions: Record<string, RegionFuel> = {};
  for (const code of Object.keys(EIA_REGIONS)) {
    let cf = REGION_CLEAN_BASE[code] ?? 35;
    cf += 10 * sun * (code === "CAL" || code === "SW" || code === "TEX" ? 1 : 0.3);
    cf += 4 * wobble(code + "cf", bucket);
    regions[code] = {
      region: code,
      carbonFreePct: Math.max(2, Math.min(98, cf)),
      totalMw: 20000 + 60000 * (0.5 + 0.5 * Math.abs(wobble(code + "mw", bucket))),
      time: now.toISOString(),
    };
  }
  const flows = MOCK_FLOWS.map(([from, to, base]) => ({
    from,
    to,
    mw: base * (1 + 0.2 * wobble(from + to, bucket)),
  }));
  return {
    generatedAt: now.toISOString(),
    source: "mock",
    asOf: now.toISOString(),
    regions,
    flows,
  };
}

// A trailing window of history for the detail panel (default 24h @ 15-min).
export function buildMockHistory(id: IsoId, hours = 24, now = new Date()): HistoryPoint[] {
  const points: HistoryPoint[] = [];
  const stepMs = 15 * 60 * 1000;
  const start = now.getTime() - hours * 60 * 60 * 1000;
  for (let t = start; t <= now.getTime(); t += stepMs) {
    const at = new Date(t);
    const bucket = Math.floor(t / 60000);
    const iso = buildIso(id, at, bucket);
    points.push({
      time: at.toISOString(),
      loadMw: iso.load!.mw,
      cleanPct: iso.fuelMix!.cleanPct,
    });
  }
  return points;
}
