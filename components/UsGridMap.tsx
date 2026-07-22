"use client";

import { useState } from "react";
import { ISO_LINKS } from "@/lib/iso-config";
import { fmtGw, fmtPct, fmtUsd, priceStatus } from "@/lib/format";
import type { IsoSnapshot } from "@/lib/normalize";

type Metric = "clean" | "price";

// Sequential single-hue (green) ramp for carbon-free %, dim -> bright on dark.
const CLEAN_STEPS = ["#2f5d4e", "#1f8f6a", "#22b184", "#49d3a2", "#8bf0cb"];
function cleanColor(pct: number): string {
  const i = Math.min(CLEAN_STEPS.length - 1, Math.floor((pct / 100) * CLEAN_STEPS.length));
  return CLEAN_STEPS[Math.max(0, i)];
}
function priceColor(usd: number): string {
  return `var(--${priceStatus(usd)})`;
}

function nodeColor(iso: IsoSnapshot, metric: Metric): string {
  if (metric === "clean") return cleanColor(iso.fuelMix?.cleanPct ?? 0);
  return iso.price ? priceColor(iso.price.avgLmp) : "var(--text-muted)";
}

// The three US interconnections, drawn as faint backdrop regions.
// Coordinates are in the 1000x360 map viewBox.
const REGIONS = [
  { label: "Western Interconnection", cx: 150, cy: 192, rx: 150, ry: 130 },
  { label: "Texas", cx: 505, cy: 284, rx: 98, ry: 70 },
  { label: "Eastern Interconnection", cx: 765, cy: 165, rx: 235, ry: 150 },
];

export function UsGridMap({
  isos,
  generatedAt,
  selectedId,
  onSelect,
}: {
  isos: IsoSnapshot[];
  generatedAt: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [metric, setMetric] = useState<Metric>("clean");
  const [hover, setHover] = useState<string | null>(null);

  const byId = new Map<string, IsoSnapshot>(isos.map((i) => [i.id, i]));
  const maxLoad = Math.max(...isos.map((i) => i.load?.mw ?? 0), 1);
  const nodeR = (iso: IsoSnapshot) =>
    12 + 22 * Math.sqrt((iso.load?.mw ?? 0) / maxLoad);

  const hoveredIso = hover ? byId.get(hover) : null;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border"
      style={{ borderColor: "var(--border)", background: "radial-gradient(120% 120% at 30% 0%, var(--surface-1), var(--plane))" }}
    >
      <svg
        viewBox="0 0 1000 360"
        preserveAspectRatio="xMidYMid meet"
        className="block h-auto w-full"
        role="img"
        aria-label="US grid map of ISOs"
      >
        <defs>
          <filter id="nodeGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="7" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Interconnection backdrops */}
        {REGIONS.map((r) => (
          <g key={r.label}>
            <ellipse
              cx={r.cx}
              cy={r.cy}
              rx={r.rx}
              ry={r.ry}
              fill="var(--surface-2)"
              opacity={0.35}
              stroke="var(--border)"
              strokeDasharray="4 6"
            />
            <text
              x={r.cx}
              y={r.cy - r.ry + 20}
              textAnchor="middle"
              fontSize={12}
              letterSpacing={1}
              fill="var(--text-muted)"
              opacity={0.8}
            >
              {r.label.toUpperCase()}
            </text>
          </g>
        ))}

        {/* Interchange flow arcs */}
        {ISO_LINKS.map(([aId, bId]) => {
          const a = byId.get(aId);
          const b = byId.get(bId);
          if (!a || !b) return null;
          const aNet = a.interchange?.netMw ?? 0;
          const bNet = b.interchange?.netMw ?? 0;
          // Flow marches from the greater net exporter to the lesser.
          const [from, to] = aNet >= bNet ? [a, b] : [b, a];
          const mag = Math.min(Math.abs(aNet), Math.abs(bNet));
          const width = 1 + Math.min(5, mag / 1200);
          const mx = (from.pos.x + to.pos.x) / 2;
          const my = (from.pos.y + to.pos.y) / 2 - 34;
          const active = selectedId === aId || selectedId === bId || hover === aId || hover === bId;
          return (
            <path
              key={`${aId}-${bId}`}
              d={`M${from.pos.x},${from.pos.y} Q${mx},${my} ${to.pos.x},${to.pos.y}`}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={width}
              strokeDasharray="2 10"
              strokeLinecap="round"
              className="flow-line"
              opacity={active ? 0.95 : 0.5}
            />
          );
        })}

        {/* Nodes */}
        {isos.map((iso) => {
          const r = nodeR(iso);
          const color = nodeColor(iso, metric);
          const isSel = selectedId === iso.id;
          return (
            <g
              key={iso.id}
              transform={`translate(${iso.pos.x},${iso.pos.y})`}
              className="cursor-pointer"
              onClick={() => onSelect(iso.id)}
              onMouseEnter={() => setHover(iso.id)}
              onMouseLeave={() => setHover(null)}
            >
              {/* refresh ping — remounts each snapshot */}
              <circle
                key={generatedAt}
                r={r}
                fill="none"
                stroke={color}
                strokeWidth={2}
                style={
                  {
                    ["--r0" as string]: `${r}px`,
                    ["--r1" as string]: `${r + 26}px`,
                    animation: "nodePing 2s ease-out",
                  } as React.CSSProperties
                }
              />
              <circle r={r} fill={color} opacity={0.9} filter="url(#nodeGlow)" />
              <circle
                r={r}
                fill="none"
                stroke={isSel ? "var(--text-primary)" : "var(--plane)"}
                strokeWidth={isSel ? 2.5 : 1.5}
              />
              <text
                textAnchor="middle"
                y={4}
                fontSize={Math.max(10, r * 0.5)}
                fontWeight={700}
                fill="var(--plane)"
              >
                {iso.name}
              </text>
              <text
                textAnchor="middle"
                y={r + 15}
                fontSize={11}
                fill="var(--text-secondary)"
                className="tnum"
              >
                {iso.load ? fmtGw(iso.load.mw) : "—"}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Metric toggle + legend */}
      <div className="absolute top-3 left-3 flex gap-1 rounded-lg border p-1" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--surface-1) 80%, transparent)" }}>
        {(["clean", "price"] as Metric[]).map((m) => (
          <button
            key={m}
            onClick={() => setMetric(m)}
            className="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            style={{
              background: metric === m ? "var(--accent)" : "transparent",
              color: metric === m ? "#06110d" : "var(--text-secondary)",
            }}
          >
            {m === "clean" ? "Carbon-free %" : "Price"}
          </button>
        ))}
      </div>

      <div className="absolute bottom-3 left-3 flex items-center gap-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
        <span>Node size = demand · color = {metric === "clean" ? "carbon-free share" : "avg LMP"}</span>
      </div>

      {/* Hover tooltip */}
      {hoveredIso && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 rounded-lg border px-3 py-2 text-xs shadow-lg"
          style={{
            left: `${(hoveredIso.pos.x / 1000) * 100}%`,
            top: `${(hoveredIso.pos.y / 360) * 100}%`,
            background: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text-primary)",
          }}
        >
          <div className="font-semibold">{hoveredIso.fullName}</div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 tnum" style={{ color: "var(--text-secondary)" }}>
            <span>Demand</span>
            <span className="text-right">{hoveredIso.load ? fmtGw(hoveredIso.load.mw) : "—"}</span>
            <span>Carbon-free</span>
            <span className="text-right">{hoveredIso.fuelMix ? fmtPct(hoveredIso.fuelMix.cleanPct) : "—"}</span>
            <span>Avg price</span>
            <span className="text-right">{hoveredIso.price ? fmtUsd(hoveredIso.price.avgLmp) : "—"}</span>
          </div>
        </div>
      )}
    </div>
  );
}
