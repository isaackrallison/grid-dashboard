// Turn each ISO's raw, differently-shaped rows into one common snapshot type.
//
// Different ISOs name their columns differently (natural_gas vs gas,
// large_hydro vs hydro, load vs demand, net_actual_interchange vs interchange).
// Rather than hardcode every variant, we use keyword heuristics so a new column
// name degrades sensibly instead of breaking.

import { CLEAN_FUELS, FuelKey, matchFuel } from "./fuel-colors";
import type { IsoConfig, IsoId } from "./iso-config";
import type { Row } from "./gridstatus";

export interface FuelSlice {
  key: FuelKey;
  mw: number;
  pct: number;
}

export interface FuelMixData {
  total: number;
  cleanPct: number;
  slices: FuelSlice[];
  time: string | null;
}

export interface LoadData {
  mw: number;
  time: string | null;
}

export interface PriceData {
  avgLmp: number;
  minLmp: number;
  maxLmp: number;
  locations: number;
  time: string | null;
}

export interface InterchangeData {
  /** Positive = net export, negative = net import. */
  netMw: number;
  time: string | null;
}

export interface IsoSnapshot {
  id: IsoId;
  name: string;
  fullName: string;
  interconnection: IsoConfig["interconnection"];
  pos: { x: number; y: number };
  fuelMix: FuelMixData | null;
  load: LoadData | null;
  price: PriceData | null;
  interchange: InterchangeData | null;
  status: "live" | "partial" | "unavailable";
}

// Columns that are never a fuel/measure value.
const META_COLUMN = /interval|_utc|_local|time|publish|index|dataset|^id$/i;
const TOTAL_COLUMN = /total|^net|interchange|\bload\b|demand/i;

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function pickTime(row: Row): string | null {
  for (const key of ["interval_start_utc", "interval_end_utc", "interval_start_local"]) {
    if (typeof row[key] === "string") return row[key] as string;
  }
  for (const [key, value] of Object.entries(row)) {
    if (/utc|time/i.test(key) && typeof value === "string") return value;
  }
  return null;
}

/** Latest row = last in ascending time order; `time=latest` returns one row. */
function latestRow(rows: Row[]): Row | null {
  return rows.length ? rows[rows.length - 1] : null;
}

export function normalizeFuelMix(rows: Row[]): FuelMixData | null {
  const row = latestRow(rows);
  if (!row) return null;

  const byKey = new Map<FuelKey, number>();
  for (const [col, value] of Object.entries(row)) {
    if (META_COLUMN.test(col) || TOTAL_COLUMN.test(col)) continue;
    const mw = num(value);
    if (mw === null) continue;
    // Fuel generation is non-negative; skip negatives (e.g. net storage draw
    // reported in some feeds) to keep the mix a clean share of generation.
    if (mw < 0) continue;
    const key = matchFuel(col);
    byKey.set(key, (byKey.get(key) ?? 0) + mw);
  }

  const total = [...byKey.values()].reduce((a, b) => a + b, 0);
  if (total <= 0) return null;

  const slices: FuelSlice[] = [...byKey.entries()]
    .map(([key, mw]) => ({ key, mw, pct: (mw / total) * 100 }))
    .sort((a, b) => b.mw - a.mw);

  const cleanMw = slices
    .filter((s) => CLEAN_FUELS.includes(s.key))
    .reduce((a, s) => a + s.mw, 0);

  return {
    total,
    cleanPct: (cleanMw / total) * 100,
    slices,
    time: pickTime(row),
  };
}

export function normalizeLoad(rows: Row[]): LoadData | null {
  const row = latestRow(rows);
  if (!row) return null;

  let mw: number | null = null;
  // Prefer an exact "load" column, then demand-like columns (not forecasts).
  const entries = Object.entries(row);
  const exact = entries.find(([c]) => /^load(_mw)?$/i.test(c));
  const fuzzy = entries.find(
    ([c]) => /\b(load|demand|actual)\b/i.test(c) && !/forecast/i.test(c),
  );
  mw = num(exact?.[1]) ?? num(fuzzy?.[1]);
  if (mw === null) return null;

  return { mw, time: pickTime(row) };
}

export function normalizePrice(rows: Row[]): PriceData | null {
  if (!rows.length) return null;
  const values: number[] = [];
  let time: string | null = null;

  for (const row of rows) {
    const lmpEntry =
      Object.entries(row).find(([c]) => /^lmp$/i.test(c)) ??
      Object.entries(row).find(([c]) => /lmp|price/i.test(c));
    const v = num(lmpEntry?.[1]);
    if (v !== null) {
      values.push(v);
      if (!time) time = pickTime(row);
    }
  }

  if (!values.length) return null;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return {
    avgLmp: avg,
    minLmp: Math.min(...values),
    maxLmp: Math.max(...values),
    locations: values.length,
    time,
  };
}

export function normalizeInterchange(rows: Row[]): InterchangeData | null {
  if (!rows.length) return null;

  // Case 1: a single-row feed with an explicit net column (e.g. MISO's
  // net_actual_interchange).
  const row = latestRow(rows)!;
  const netEntry = Object.entries(row).find(([c]) =>
    /net_actual|net_scheduled|net.*interchange/i.test(c),
  );
  if (rows.length === 1 && netEntry) {
    const v = num(netEntry[1]);
    if (v !== null) return { netMw: v, time: pickTime(row) };
  }

  // Case 2: one row per tie/interface/region — sum the flow column across the
  // latest interval to get a net figure (PJM tie flows, ISO-NE interfaces,
  // SPP regions).
  const flowCol =
    ["actual_interchange", "interchange", "actual", "net_actual_interchange"].find(
      (c) => c in row && num(row[c]) !== null,
    ) ??
    Object.keys(row).find(
      (c) => !META_COLUMN.test(c) && num(row[c]) !== null && /interchange|flow|actual/i.test(c),
    );
  if (!flowCol) {
    const v = num(netEntry?.[1]);
    return v !== null ? { netMw: v, time: pickTime(row) } : null;
  }

  const latestTime = pickTime(row);
  let sum = 0;
  let counted = 0;
  for (const r of rows) {
    // Only sum rows from the latest interval so mixed intervals don't inflate.
    if (latestTime && pickTime(r) !== latestTime) continue;
    const v = num(r[flowCol]);
    if (v !== null) {
      sum += v;
      counted++;
    }
  }
  return counted ? { netMw: sum, time: latestTime } : null;
}
