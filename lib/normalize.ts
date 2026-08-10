// Common, source-agnostic snapshot types for the ISO layer.
//
// The live data now comes from the EIA Open Data API (see lib/eia-iso.ts),
// which builds these shapes directly; the synthetic fallback (lib/mock.ts)
// builds the same shapes. This module is the shared vocabulary both speak, and
// is client-safe (pure types + the fuel model).

import { FuelKey } from "./fuel-colors";
import type { IsoConfig, IsoId } from "./iso-config";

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
  interchange: InterchangeData | null;
  status: "live" | "partial" | "unavailable";
}
