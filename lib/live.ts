// Server-side assembly of live snapshots/history from gridstatus.io. Each ISO
// and each dataset is fetched independently and degrades on its own: one failed
// dataset yields a null field, not a failed page.

import "server-only";

import { queryDataset } from "./gridstatus";
import { ISOS, IsoConfig, IsoId, ISO_BY_ID } from "./iso-config";
import {
  IsoSnapshot,
  normalizeFuelMix,
  normalizeInterchange,
  normalizeLoad,
  normalizePrice,
} from "./normalize";
import { computeTotals, GridSnapshot } from "./snapshot";
import type { HistoryPoint } from "./mock";

async function safe<T>(label: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    console.warn(`[grid] ${label} failed:`, (err as Error).message);
    return null;
  }
}

async function buildIsoSnapshot(cfg: IsoConfig): Promise<IsoSnapshot> {
  const lmp = cfg.datasets.lmp;
  const itcDataset = cfg.datasets.interchange;
  const [fuelRows, loadRows, priceRows, itcRows] = await Promise.all([
    safe(`${cfg.id} fuel_mix`, () =>
      queryDataset(cfg.datasets.fuelMix, { latest: true }),
    ),
    safe(`${cfg.id} load`, () =>
      queryDataset(cfg.datasets.load, { latest: true }),
    ),
    lmp
      ? safe(`${cfg.id} lmp`, () =>
          queryDataset(lmp.id, {
            latest: true,
            filterColumn: lmp.filterColumn,
            filterValue: lmp.filterValues,
            filterOperator: lmp.filterValues.length > 1 ? "in" : "=",
            limit: 60,
          }),
        )
      : Promise.resolve(null),
    itcDataset
      ? safe(`${cfg.id} interchange`, () =>
          queryDataset(itcDataset, { latest: true, limit: 100 }),
        )
      : Promise.resolve(null),
  ]);

  const fuelMix = fuelRows ? normalizeFuelMix(fuelRows) : null;
  const load = loadRows ? normalizeLoad(loadRows) : null;
  const price = priceRows ? normalizePrice(priceRows) : null;
  const interchange = itcRows ? normalizeInterchange(itcRows) : null;

  // Status reflects the core metrics (mix, load, price). Interchange is a bonus
  // — several ISOs legitimately have no net-interchange feed, so its absence
  // must not mark them "partial".
  const core = [fuelMix, load, price].filter(Boolean).length;
  const status: IsoSnapshot["status"] =
    core === 0 ? "unavailable" : core < 3 ? "partial" : "live";

  return {
    id: cfg.id,
    name: cfg.name,
    fullName: cfg.fullName,
    interconnection: cfg.interconnection,
    pos: cfg.pos,
    fuelMix,
    load,
    price,
    interchange,
    status,
  };
}

export async function buildLiveSnapshot(): Promise<GridSnapshot> {
  const isos = await Promise.all(ISOS.map(buildIsoSnapshot));
  return {
    generatedAt: new Date().toISOString(),
    source: "live",
    isos,
    totals: computeTotals(isos),
  };
}

function toBucketMap(
  rows: Awaited<ReturnType<typeof queryDataset>>,
  valueOf: (row: Record<string, unknown>) => number | null,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const t =
      (row.interval_start_utc as string) ??
      (row.interval_end_utc as string) ??
      null;
    const v = valueOf(row);
    if (t && v !== null) map.set(t, v);
  }
  return map;
}

export async function buildLiveHistory(
  id: IsoId,
  hours = 24,
): Promise<HistoryPoint[]> {
  const cfg = ISO_BY_ID[id];
  const end = new Date();
  const start = new Date(end.getTime() - hours * 60 * 60 * 1000);
  const window = {
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    resampleFrequency: "1h",
    limit: 5000,
  };

  const lmp = cfg.datasets.lmp;
  const [loadRows, priceRows, fuelRows] = await Promise.all([
    safe(`${id} load history`, () =>
      queryDataset(cfg.datasets.load, window),
    ),
    lmp
      ? safe(`${id} lmp history`, () =>
          queryDataset(lmp.id, {
            ...window,
            filterColumn: lmp.filterColumn,
            filterValue: lmp.filterValues,
            filterOperator: lmp.filterValues.length > 1 ? "in" : "=",
          }),
        )
      : Promise.resolve(null),
    safe(`${id} fuel history`, () =>
      queryDataset(cfg.datasets.fuelMix, window),
    ),
  ]);

  const loadMap = toBucketMap(loadRows ?? [], (r) => {
    const e = Object.entries(r).find(([c]) => /^load(_mw)?$/i.test(c));
    return e ? Number(e[1]) : null;
  });
  const priceMap = toBucketMap(priceRows ?? [], (r) => {
    const e = Object.entries(r).find(([c]) => /^lmp$|lmp|price/i.test(c));
    return e ? Number(e[1]) : null;
  });

  // Fuel history -> clean %.
  const cleanMap = new Map<string, number>();
  for (const row of fuelRows ?? []) {
    const mix = normalizeFuelMix([row]);
    const t =
      (row.interval_start_utc as string) ?? (row.interval_end_utc as string);
    if (mix && t) cleanMap.set(t, mix.cleanPct);
  }

  const times = [...new Set([...loadMap.keys(), ...priceMap.keys(), ...cleanMap.keys()])].sort();
  return times.map((time) => ({
    time,
    loadMw: loadMap.get(time) ?? NaN,
    avgLmp: priceMap.get(time) ?? NaN,
    cleanPct: cleanMap.get(time) ?? NaN,
  }));
}
