// Central configuration for every ISO we render.
//
// Dataset IDs follow the gridstatus.io convention `{iso}_{topic}`. They are the
// single source of truth for the app — if the live catalog (GET /v1/datasets)
// uses a slightly different id for a given ISO, adjust it here and nothing else
// changes. Any dataset that errors or is unavailable degrades gracefully to
// `null` in the snapshot, so a wrong id never breaks the page.

export type IsoId =
  | "caiso"
  | "ercot"
  | "pjm"
  | "miso"
  | "isone"
  | "nyiso"
  | "spp";

/** How to fetch a small, cheap set of pricing hubs from an LMP dataset.
 *  A single filterValue uses `=`, multiple use `in`. Keeping this to a handful
 *  of hubs is what keeps LMP inside the free-tier row budget. */
export interface LmpConfig {
  id: string;
  filterColumn: string;
  filterValues: string[];
}

export interface IsoConfig {
  id: IsoId;
  /** Short label shown on the map node. */
  name: string;
  /** Full name for tooltips / detail panel. */
  fullName: string;
  /** Which of the three US interconnections this ISO belongs to. */
  interconnection: "western" | "texas" | "eastern";
  /** Node position on the 1000x360 map viewBox (roughly geographic). */
  pos: { x: number; y: number };
  datasets: {
    fuelMix: string;
    load: string;
    lmp?: LmpConfig;
    /** Interchange dataset id; omitted for ISOs with no simple net feed
     *  (CAISO, ERCOT, NYISO). */
    interchange?: string;
  };
}

export const ISOS: IsoConfig[] = [
  {
    id: "caiso",
    name: "CAISO",
    fullName: "California ISO",
    interconnection: "western",
    pos: { x: 95, y: 183 },
    datasets: {
      fuelMix: "caiso_fuel_mix",
      load: "caiso_load",
      lmp: {
        id: "caiso_lmp_real_time_5_min",
        filterColumn: "location",
        filterValues: ["TH_NP15_GEN-APND", "TH_SP15_GEN-APND", "TH_ZP26_GEN-APND"],
      },
      // CAISO has no simple net-interchange dataset in the catalog.
    },
  },
  {
    id: "spp",
    name: "SPP",
    fullName: "Southwest Power Pool",
    interconnection: "eastern",
    pos: { x: 505, y: 150 },
    datasets: {
      fuelMix: "spp_fuel_mix",
      load: "spp_load",
      lmp: {
        id: "spp_lmp_real_time_5_min",
        filterColumn: "location_type",
        filterValues: ["Hub"],
      },
      interchange: "spp_interchange_real_time",
    },
  },
  {
    id: "ercot",
    name: "ERCOT",
    fullName: "Electric Reliability Council of Texas",
    interconnection: "texas",
    pos: { x: 505, y: 272 },
    datasets: {
      fuelMix: "ercot_fuel_mix",
      load: "ercot_load",
      lmp: {
        id: "ercot_lmp_by_settlement_point",
        filterColumn: "location",
        filterValues: ["HB_HOUSTON", "HB_NORTH", "HB_SOUTH", "HB_WEST"],
      },
      // ERCOT is islanded (only small DC ties); no net-interchange dataset used.
    },
  },
  {
    id: "miso",
    name: "MISO",
    fullName: "Midcontinent ISO",
    interconnection: "eastern",
    pos: { x: 640, y: 148 },
    datasets: {
      fuelMix: "miso_fuel_mix",
      load: "miso_load",
      lmp: {
        id: "miso_lmp_real_time_5_min",
        filterColumn: "location",
        filterValues: [
          "ARKANSAS.HUB",
          "ILLINOIS.HUB",
          "INDIANA.HUB",
          "LOUISIANA.HUB",
          "MICHIGAN.HUB",
          "MINN.HUB",
          "MS.HUB",
          "TEXAS.HUB",
        ],
      },
      interchange: "miso_interchange_5_min",
    },
  },
  {
    id: "pjm",
    name: "PJM",
    fullName: "PJM Interconnection",
    interconnection: "eastern",
    pos: { x: 795, y: 186 },
    datasets: {
      fuelMix: "pjm_fuel_mix",
      load: "pjm_load",
      lmp: {
        id: "pjm_lmp_real_time_5_min",
        filterColumn: "location_type",
        filterValues: ["HUB"],
      },
      interchange: "pjm_tie_flows_5_min",
    },
  },
  {
    id: "nyiso",
    name: "NYISO",
    fullName: "New York ISO",
    interconnection: "eastern",
    pos: { x: 860, y: 128 },
    datasets: {
      fuelMix: "nyiso_fuel_mix",
      load: "nyiso_load",
      lmp: {
        id: "nyiso_lmp_real_time_5_min",
        filterColumn: "location_type",
        filterValues: ["Zone"],
      },
      // NYISO has no simple net-interchange dataset in the catalog.
    },
  },
  {
    id: "isone",
    name: "ISO-NE",
    fullName: "ISO New England",
    interconnection: "eastern",
    pos: { x: 920, y: 107 },
    datasets: {
      fuelMix: "isone_fuel_mix",
      load: "isone_load",
      lmp: {
        id: "isone_lmp_real_time_5_min",
        filterColumn: "location_type",
        filterValues: ["HUB"],
      },
      interchange: "isone_interchange_15_min",
    },
  },
];

export const ISO_BY_ID: Record<IsoId, IsoConfig> = Object.fromEntries(
  ISOS.map((iso) => [iso.id, iso]),
) as Record<IsoId, IsoConfig>;

// Adjacent-ISO links used to draw interchange flow arcs on the map. Flows in
// the snapshot are *net* per ISO (not pairwise), so an arc's animated direction
// is inferred from which endpoint is the net exporter — a visual approximation,
// not a measured tie-line flow.
export const ISO_LINKS: [IsoId, IsoId][] = [
  ["caiso", "spp"],
  ["spp", "ercot"],
  ["spp", "miso"],
  ["miso", "ercot"],
  ["miso", "pjm"],
  ["pjm", "nyiso"],
  ["nyiso", "isone"],
];
