"use client";

import { useMemo, useState } from "react";
import { IsoId, STATE_TO_ISO } from "@/lib/iso-config";
import {
  EIA_REGIONS,
  NationalLayer,
  STATE_TO_REGION,
} from "@/lib/eia-regions";
import { US_STATES, US_VIEWBOX } from "@/lib/us-geo";
import { fmtGw, fmtPct, relativeTime } from "@/lib/format";
import type { IsoSnapshot } from "@/lib/normalize";

// Sequential single-hue (green) ramp for carbon-free %, dim -> bright. The
// domain is stretched over the realistic ~10–70% range so regions are visually
// distinguishable rather than all landing on the same couple of steps.
const CLEAN_STEPS = ["#274d41", "#1f8f6a", "#22b184", "#49d3a2", "#8bf0cb"];
function cleanColor(pct: number): string {
  const t = Math.max(0, Math.min(1, (pct - 10) / (70 - 10)));
  const i = Math.min(CLEAN_STEPS.length - 1, Math.floor(t * CLEAN_STEPS.length));
  return CLEAN_STEPS[i];
}

// Anchor per ISO (live markers) and per EIA region (flow endpoints), from the
// centroids of their member states — all static geometry.
function anchorsFrom(map: Record<string, string>): Record<string, { x: number; y: number }> {
  const groups: Record<string, { x: number; y: number }[]> = {};
  for (const s of US_STATES) {
    const key = map[s.abbr];
    if (!key) continue;
    (groups[key] ??= []).push({ x: s.cx, y: s.cy });
  }
  const out: Record<string, { x: number; y: number }> = {};
  for (const [k, pts] of Object.entries(groups)) {
    out[k] = {
      x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
      y: pts.reduce((a, p) => a + p.y, 0) / pts.length,
    };
  }
  return out;
}
const ISO_ANCHORS = anchorsFrom(STATE_TO_ISO);
const REGION_ANCHORS = anchorsFrom(STATE_TO_REGION);

export function UsGridMap({
  isos,
  national,
  generatedAt,
  selectedId,
  onSelect,
}: {
  isos: IsoSnapshot[];
  national: NationalLayer | undefined;
  generatedAt: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [hoverState, setHoverState] = useState<string | null>(null);

  const byId = useMemo(
    () => new Map<string, IsoSnapshot>(isos.map((i) => [i.id, i])),
    [isos],
  );
  const maxLoad = Math.max(...isos.map((i) => i.load?.mw ?? 0), 1);
  const nodeR = (iso: IsoSnapshot) => 13 + 24 * Math.sqrt((iso.load?.mw ?? 0) / maxLoad);
  const maxFlow = Math.max(1, ...(national?.flows ?? []).map((f) => f.mw));

  const { w, h } = US_VIEWBOX;

  // Fill color for a state by carbon-free share: prefer national (whole
  // country); fall back to the live ISO's clean %.
  function stateFill(abbr: string): { fill: string; on: boolean } {
    const isoId = STATE_TO_ISO[abbr] as IsoId | undefined;
    const reg = STATE_TO_REGION[abbr];
    const rf = national?.regions[reg];
    if (rf) return { fill: cleanColor(rf.carbonFreePct), on: true };
    const iso = isoId ? byId.get(isoId) : undefined;
    if (iso?.fuelMix) return { fill: cleanColor(iso.fuelMix.cleanPct), on: true };
    return { fill: "var(--surface-2)", on: false };
  }

  const iconColorForIso = (iso: IsoSnapshot) =>
    cleanColor(iso.fuelMix?.cleanPct ?? 0);

  const hovered = hoverIso ? byId.get(hoverIso) : null;
  const hoverStateObj = hoverState ? US_STATES.find((s) => s.abbr === hoverState) : null;
  const hoverRegion = hoverState ? national?.regions[STATE_TO_REGION[hoverState]] : undefined;

  const useEiaFlows = (national?.flows?.length ?? 0) > 0;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border"
      style={{ borderColor: "var(--border)", background: "radial-gradient(120% 120% at 30% 0%, var(--surface-1), var(--plane))" }}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="xMidYMid meet"
        className="block h-auto w-full"
        role="img"
        aria-label="US map of grid regions and power flows"
      >
        <defs>
          <filter id="nodeGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker id="flowArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--accent)" />
          </marker>
        </defs>

        {/* States */}
        <g>
          {US_STATES.map((s) => {
            const { fill, on } = stateFill(s.abbr);
            const isoId = STATE_TO_ISO[s.abbr];
            const active = isoId && (selectedId === isoId || hoverIso === isoId);
            return (
              <path
                key={s.abbr}
                d={s.d}
                fill={fill}
                fillOpacity={on ? (active ? 0.95 : 0.62) : 0.22}
                stroke="var(--plane)"
                strokeWidth={0.6}
                style={{ cursor: isoId ? "pointer" : "default", transition: "fill-opacity 0.2s" }}
                onMouseEnter={() => {
                  setHoverState(s.abbr);
                  setHoverIso(isoId ?? null);
                }}
                onMouseLeave={() => {
                  setHoverState(null);
                  setHoverIso(null);
                }}
                onClick={() => isoId && onSelect(isoId)}
              />
            );
          })}
        </g>

        {/* Flows: real EIA directional region flows (clean view), else ISO net arcs */}
        {useEiaFlows
          ? national!.flows.map((f) => {
              const a = REGION_ANCHORS[f.from];
              const b = REGION_ANCHORS[f.to];
              if (!a || !b) return null;
              const width = 1.2 + 4.5 * (f.mw / maxFlow);
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2 - 22;
              return (
                <path
                  key={`${f.from}-${f.to}`}
                  d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={width}
                  strokeDasharray="2 8"
                  strokeLinecap="round"
                  markerEnd="url(#flowArrow)"
                  className="flow-line"
                  opacity={0.7}
                />
              );
            })
          : null}

        {/* ISO live markers */}
        {isos.map((iso) => {
          const anchor = ISO_ANCHORS[iso.id];
          if (!anchor) return null;
          const r = nodeR(iso);
          const color = iconColorForIso(iso);
          const isSel = selectedId === iso.id;
          return (
            <g
              key={iso.id}
              transform={`translate(${anchor.x},${anchor.y})`}
              className="cursor-pointer"
              onClick={() => onSelect(iso.id)}
              onMouseEnter={() => setHoverIso(iso.id)}
              onMouseLeave={() => setHoverIso(null)}
            >
              <circle
                key={generatedAt}
                r={r}
                fill="none"
                stroke={color}
                strokeWidth={2}
                style={{ ["--r0" as string]: `${r}px`, ["--r1" as string]: `${r + 22}px`, animation: "nodePing 2s ease-out" } as React.CSSProperties}
              />
              <circle r={r} fill={color} opacity={0.92} filter="url(#nodeGlow)" />
              <circle r={r} fill="none" stroke={isSel ? "var(--text-primary)" : "#0d0d0d"} strokeWidth={isSel ? 2.5 : 1.5} />
              <text textAnchor="middle" y={3} fontSize={Math.max(11, r * 0.5)} fontWeight={700} fill="#0d0d0d">
                {iso.name}
              </text>
              <text textAnchor="middle" y={r + 14} fontSize={12} fontWeight={600} fill="var(--text-primary)" className="tnum">
                {iso.load ? fmtGw(iso.load.mw) : "—"}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="absolute top-3 left-3 rounded-lg border px-2.5 py-1 text-xs font-medium" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--surface-1) 82%, transparent)", color: "var(--text-secondary)" }}>
        Carbon-free %
      </div>

      <div className="absolute right-3 bottom-3 max-w-[52%] text-right text-[11px]" style={{ color: "var(--text-muted)" }}>
        Whole US shaded by carbon-free share · arrows = real net flow (EIA
        {national?.asOf ? `, ${relativeTime(national.asOf)}` : ""}) · nodes = live ISO demand
      </div>

      {/* Hover tooltip */}
      {(hovered || hoverStateObj) && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 rounded-lg border px-3 py-2 text-xs shadow-lg"
          style={{
            left: `${((hovered ? ISO_ANCHORS[hovered.id].x : hoverStateObj!.cx) / w) * 100}%`,
            top: `${((hovered ? ISO_ANCHORS[hovered.id].y : hoverStateObj!.cy) / h) * 100}%`,
            background: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text-primary)",
          }}
        >
          {hovered ? (
            <>
              <div className="font-semibold">{hovered.fullName}</div>
              <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 tnum" style={{ color: "var(--text-secondary)" }}>
                <span>Demand</span>
                <span className="text-right">{hovered.load ? fmtGw(hovered.load.mw) : "—"}</span>
                <span>Carbon-free</span>
                <span className="text-right">{hovered.fuelMix ? fmtPct(hovered.fuelMix.cleanPct) : "—"}</span>
                {hovered.interchange && (
                  <>
                    <span>Net flow</span>
                    <span className="text-right">
                      {hovered.interchange.netMw >= 0 ? "exp " : "imp "}
                      {fmtGw(Math.abs(hovered.interchange.netMw))}
                    </span>
                  </>
                )}
              </div>
            </>
          ) : (
            <div>
              <span className="font-semibold">{hoverStateObj!.name}</span>
              {hoverRegion ? (
                <div className="mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  {EIA_REGIONS[hoverRegion.region]} · {fmtPct(hoverRegion.carbonFreePct)} carbon-free
                </div>
              ) : (
                <span style={{ color: "var(--text-muted)" }}> · no ISO / region data</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
