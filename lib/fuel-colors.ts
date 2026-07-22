// Canonical fuel categories and their fixed colors.
//
// Following the dataviz method: categorical hues are assigned in a FIXED order
// by fuel identity (never cycled), drawn from the validated reference palette.
// We cap at 8 distinct slots — everything else folds into a neutral "other".
// Colors are exposed as CSS custom properties (see globals.css) so light/dark
// swap in one place; this module owns the canonical order, labels, and the
// raw-column -> category matcher.

export type FuelKey =
  | "solar"
  | "wind"
  | "hydro"
  | "nuclear"
  | "storage"
  | "natural_gas"
  | "coal"
  | "other";

export interface FuelMeta {
  key: FuelKey;
  label: string;
  /** CSS variable name (defined in globals.css, theme-aware). */
  cssVar: string;
  /** Whether this counts toward the "renewable / carbon-free" headline. */
  clean: boolean;
}

// Canonical stacking order: clean sources first, then thermal, then other.
export const FUELS: FuelMeta[] = [
  { key: "solar", label: "Solar", cssVar: "--fuel-solar", clean: true },
  { key: "wind", label: "Wind", cssVar: "--fuel-wind", clean: true },
  { key: "hydro", label: "Hydro", cssVar: "--fuel-hydro", clean: true },
  { key: "nuclear", label: "Nuclear", cssVar: "--fuel-nuclear", clean: true },
  { key: "storage", label: "Storage", cssVar: "--fuel-storage", clean: true },
  { key: "natural_gas", label: "Natural Gas", cssVar: "--fuel-gas", clean: false },
  { key: "coal", label: "Coal", cssVar: "--fuel-coal", clean: false },
  { key: "other", label: "Other", cssVar: "--fuel-other", clean: false },
];

export const FUEL_BY_KEY: Record<FuelKey, FuelMeta> = Object.fromEntries(
  FUELS.map((f) => [f.key, f]),
) as Record<FuelKey, FuelMeta>;

export const CLEAN_FUELS: FuelKey[] = FUELS.filter((f) => f.clean).map(
  (f) => f.key,
);

/** Convenience for inline styles: `color: var(--fuel-wind)`. */
export function fuelColor(key: FuelKey): string {
  return `var(${FUEL_BY_KEY[key].cssVar})`;
}

// Map a raw dataset column name (e.g. "natural_gas", "large_hydro", "batteries")
// to a canonical fuel category. Order matters — check specific before generic.
const MATCHERS: [FuelKey, RegExp][] = [
  ["solar", /solar|photovoltaic|\bpv\b/i],
  ["wind", /wind/i],
  ["nuclear", /nuclear|nuke/i],
  ["storage", /storage|batter|bess/i],
  ["hydro", /hydro|pumped/i],
  ["coal", /coal|lignite/i],
  // Match real natural gas / dual-fuel units, but NOT biogas or landfill_gas
  // (renewables that merely contain the substring "gas").
  ["natural_gas", /natural.?gas|^gas$|combined.?cycle|dual.?fuel/i],
];

export function matchFuel(rawColumn: string): FuelKey {
  for (const [key, re] of MATCHERS) {
    if (re.test(rawColumn)) return key;
  }
  return "other";
}
