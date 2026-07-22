// Shared snapshot shape + aggregate computation. Pure and client-safe
// (imported by both the API route and React components).

import type { IsoSnapshot } from "./normalize";

export interface GridTotals {
  generationMw: number;
  loadMw: number;
  cleanPct: number;
  peakPriceIso: string | null;
  peakPriceValue: number | null;
}

export interface GridSnapshot {
  generatedAt: string;
  /** "live" = real gridstatus.io data; "mock" = synthetic demo data. */
  source: "live" | "mock";
  isos: IsoSnapshot[];
  totals: GridTotals;
}

export function computeTotals(isos: IsoSnapshot[]): GridTotals {
  let generationMw = 0;
  let loadMw = 0;
  let cleanMw = 0;
  let peakPriceIso: string | null = null;
  let peakPriceValue: number | null = null;

  for (const iso of isos) {
    if (iso.fuelMix) {
      generationMw += iso.fuelMix.total;
      cleanMw += (iso.fuelMix.cleanPct / 100) * iso.fuelMix.total;
    }
    if (iso.load) loadMw += iso.load.mw;
    if (iso.price && (peakPriceValue === null || iso.price.avgLmp > peakPriceValue)) {
      peakPriceValue = iso.price.avgLmp;
      peakPriceIso = iso.name;
    }
  }

  return {
    generationMw,
    loadMw,
    cleanPct: generationMw > 0 ? (cleanMw / generationMw) * 100 : 0,
    peakPriceIso,
    peakPriceValue,
  };
}
