// Central configuration for every ISO we render.
//
// Each ISO's live data comes from its EIA-930 balancing authority (the BA code
// mapping lives in lib/eia-iso.ts). This module owns the display metadata:
// labels, interconnection, and map position, plus the state → ISO / adjacency
// tables used to draw the map.

export type IsoId =
  | "caiso"
  | "ercot"
  | "pjm"
  | "miso"
  | "isone"
  | "nyiso"
  | "spp";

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
}

export const ISOS: IsoConfig[] = [
  {
    id: "caiso",
    name: "CAISO",
    fullName: "California ISO",
    interconnection: "western",
    pos: { x: 95, y: 183 },
  },
  {
    id: "spp",
    name: "SPP",
    fullName: "Southwest Power Pool",
    interconnection: "eastern",
    pos: { x: 505, y: 150 },
  },
  {
    id: "ercot",
    name: "ERCOT",
    fullName: "Electric Reliability Council of Texas",
    interconnection: "texas",
    pos: { x: 505, y: 272 },
  },
  {
    id: "miso",
    name: "MISO",
    fullName: "Midcontinent ISO",
    interconnection: "eastern",
    pos: { x: 640, y: 148 },
  },
  {
    id: "pjm",
    name: "PJM",
    fullName: "PJM Interconnection",
    interconnection: "eastern",
    pos: { x: 795, y: 186 },
  },
  {
    id: "nyiso",
    name: "NYISO",
    fullName: "New York ISO",
    interconnection: "eastern",
    pos: { x: 860, y: 128 },
  },
  {
    id: "isone",
    name: "ISO-NE",
    fullName: "ISO New England",
    interconnection: "eastern",
    pos: { x: 920, y: 107 },
  },
];

export const ISO_BY_ID: Record<IsoId, IsoConfig> = Object.fromEntries(
  ISOS.map((iso) => [iso.id, iso]),
) as Record<IsoId, IsoConfig>;

// Approximate primary ISO per US state (grid operators don't follow state
// lines exactly; each state is assigned to the ISO covering most of it). States
// not listed are non-ISO / vertically-integrated markets, shown neutral.
export const STATE_TO_ISO: Record<string, IsoId> = {
  CA: "caiso",
  TX: "ercot",
  NY: "nyiso",
  ME: "isone", NH: "isone", VT: "isone", MA: "isone", RI: "isone", CT: "isone",
  PA: "pjm", NJ: "pjm", MD: "pjm", DE: "pjm", DC: "pjm", VA: "pjm", WV: "pjm",
  OH: "pjm", KY: "pjm",
  MN: "miso", WI: "miso", IA: "miso", IL: "miso", IN: "miso", MI: "miso",
  MO: "miso", AR: "miso", LA: "miso", MS: "miso",
  KS: "spp", OK: "spp", NE: "spp", SD: "spp", ND: "spp",
};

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
