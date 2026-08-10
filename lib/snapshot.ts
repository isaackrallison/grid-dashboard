// Shared snapshot shape + aggregate computation. Pure and client-safe
// (imported by both the API route and React components).

import type { IsoSnapshot } from "./normalize";

export interface GridTotals {
  generationMw: number;
  loadMw: number;
  cleanPct: number;
}

export interface GridSnapshot {
  generatedAt: string;
  /** "live" = real EIA data; "mock" = synthetic demo data. */
  source: "live" | "mock";
  isos: IsoSnapshot[];
  totals: GridTotals;
}

export function computeTotals(isos: IsoSnapshot[]): GridTotals {
  let generationMw = 0;
  let loadMw = 0;
  let cleanMw = 0;

  for (const iso of isos) {
    if (iso.fuelMix) {
      generationMw += iso.fuelMix.total;
      cleanMw += (iso.fuelMix.cleanPct / 100) * iso.fuelMix.total;
    }
    if (iso.load) loadMw += iso.load.mw;
  }

  return {
    generationMw,
    loadMw,
    cleanPct: generationMw > 0 ? (cleanMw / generationMw) * 100 : 0,
  };
}
