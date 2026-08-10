// EIA-930 region model, used for the national layer (whole-US fuel mix + real
// directional inter-region flows). Client-safe: pure data + types only.
//
// EIA data is hourly and reported on staggered, multi-hour lags, so this layer
// is "most-recent-available", not real-time — surfaced as `asOf` in the UI.

export interface RegionFuel {
  region: string;
  carbonFreePct: number;
  totalMw: number;
  time: string;
}

export interface RegionFlow {
  from: string;
  to: string;
  /** Net MW flowing from `from` to `to` (already sign-resolved). */
  mw: number;
}

export interface NationalLayer {
  generatedAt: string;
  source: "live" | "mock";
  /** Freshest region data timestamp (ISO), or null. */
  asOf: string | null;
  regions: Record<string, RegionFuel>;
  flows: RegionFlow[];
}

// The 13 EIA-930 regions (the choropleth units).
export const EIA_REGIONS: Record<string, string> = {
  CAL: "California",
  NW: "Northwest",
  SW: "Southwest",
  TEX: "Texas",
  CENT: "Central",
  MIDW: "Midwest",
  MIDA: "Mid-Atlantic",
  NE: "New England",
  NY: "New York",
  CAR: "Carolinas",
  SE: "Southeast",
  FLA: "Florida",
  TEN: "Tennessee",
};
export const EIA_REGION_CODES = Object.keys(EIA_REGIONS);

// State (USPS) -> EIA region. AK/HI have no lower-48 region (left neutral).
export const STATE_TO_REGION: Record<string, string> = {
  CA: "CAL",
  WA: "NW", OR: "NW", ID: "NW", MT: "NW", WY: "NW",
  NV: "SW", UT: "SW", AZ: "SW", NM: "SW", CO: "SW",
  TX: "TEX",
  KS: "CENT", OK: "CENT", NE: "CENT", SD: "CENT", ND: "CENT",
  MN: "MIDW", WI: "MIDW", IA: "MIDW", IL: "MIDW", IN: "MIDW", MI: "MIDW",
  MO: "MIDW", AR: "MIDW", LA: "MIDW", MS: "MIDW", KY: "MIDW",
  OH: "MIDA", WV: "MIDA", VA: "MIDA", MD: "MIDA", DE: "MIDA", DC: "MIDA",
  NJ: "MIDA", PA: "MIDA",
  NY: "NY",
  ME: "NE", NH: "NE", VT: "NE", MA: "NE", RI: "NE", CT: "NE",
  NC: "CAR", SC: "CAR",
  GA: "SE", AL: "SE",
  FL: "FLA",
  TN: "TEN",
};

// Balancing authority -> EIA region, for aggregating BA-level interchange into
// region-to-region flows. Unlisted BAs are ignored (their flows are dropped).
export const BA_TO_REGION: Record<string, string> = {
  // California
  CISO: "CAL", BANC: "CAL", LDWP: "CAL", IID: "CAL", TIDC: "CAL",
  // Northwest
  BPAT: "NW", PACW: "NW", PGE: "NW", PSEI: "NW", SCL: "NW", TPWR: "NW",
  CHPD: "NW", DOPD: "NW", GCPD: "NW", AVA: "NW", IPCO: "NW", NWMT: "NW",
  GWA: "NW", WWA: "NW", AVRN: "NW",
  // Southwest
  AZPS: "SW", SRP: "SW", TEPC: "SW", EPE: "SW", PNM: "SW", WALC: "SW",
  PACE: "SW", PSCO: "SW", NEVP: "SW", DEAA: "SW", HGMA: "SW", GRIF: "SW",
  // Texas
  ERCO: "TEX",
  // Central (SPP)
  SWPP: "CENT", SWPW: "CENT",
  // Midwest
  MISO: "MIDW", AECI: "MIDW", LGEE: "MIDW", SIKE: "MIDW",
  // Mid-Atlantic
  PJM: "MIDA",
  // New England / New York
  ISNE: "NE", NYIS: "NY",
  // Carolinas
  DUK: "CAR", CPLE: "CAR", CPLW: "CAR", SC: "CAR", SCEG: "CAR", YAD: "CAR",
  // Southeast
  SOCO: "SE", SEPA: "SE", SEC: "SE",
  // Florida
  FPL: "FLA", FPC: "FLA", TEC: "FLA", FMPP: "FLA", JEA: "FLA", GVL: "FLA",
  HST: "FLA", TAL: "FLA", NSB: "FLA",
  // Tennessee
  TVA: "TEN",
};

// Major BAs to request interchange for (keeps the query small). One representative
// per region is enough since interchange rows are directional pairs.
export const MAJOR_INTERCHANGE_BAS = [
  "CISO", "BPAT", "PACE", "AZPS", "PACW", "PSCO", "NEVP", // West
  "ERCO",
  "SWPP",
  "MISO", "AECI", "LGEE",
  "PJM", "NYIS", "ISNE",
  "DUK", "CPLE", "SOCO", "TVA", "FPL", "FPC",
];
