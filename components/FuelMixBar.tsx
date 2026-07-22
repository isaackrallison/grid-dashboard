"use client";

import { useState } from "react";
import { FUEL_BY_KEY, fuelColor } from "@/lib/fuel-colors";
import { fmtMw, fmtPct } from "@/lib/format";
import type { FuelSlice } from "@/lib/normalize";

/**
 * Horizontal stacked bar of the generation mix. Thin mark, 2px surface gaps
 * between segments, rounded ends, per-segment hover tooltip. Identity is never
 * color-alone — the legend + tooltip name every fuel.
 */
export function FuelMixBar({
  slices,
  height = 14,
}: {
  slices: FuelSlice[];
  height?: number;
}) {
  const [hover, setHover] = useState<{ i: number; x: number } | null>(null);
  const shown = slices.filter((s) => s.pct >= 0.4);

  return (
    <div className="relative w-full">
      <div
        className="flex w-full overflow-hidden"
        style={{ height, gap: 2 }}
        role="img"
        aria-label={
          "Generation mix: " +
          shown.map((s) => `${FUEL_BY_KEY[s.key].label} ${fmtPct(s.pct)}`).join(", ")
        }
      >
        {shown.map((s, i) => (
          <div
            key={s.key}
            className="h-full transition-[width] duration-500 first:rounded-l-[3px] last:rounded-r-[3px]"
            style={{ width: `${s.pct}%`, background: fuelColor(s.key) }}
            onMouseEnter={(e) =>
              setHover({ i, x: e.nativeEvent.offsetX })
            }
            onMouseMove={(e) => setHover({ i, x: e.nativeEvent.offsetX })}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </div>

      {hover && shown[hover.i] && (
        <div
          className="pointer-events-none absolute -top-2 z-20 -translate-x-1/2 -translate-y-full rounded-md border px-2 py-1 text-xs whitespace-nowrap tnum"
          style={{
            left: `${shown.slice(0, hover.i + 1).reduce((a, s) => a + s.pct, 0) - shown[hover.i].pct / 2}%`,
            background: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text-primary)",
          }}
        >
          <span
            className="mr-1.5 inline-block h-2 w-2 rounded-[2px] align-middle"
            style={{ background: fuelColor(shown[hover.i].key) }}
          />
          {FUEL_BY_KEY[shown[hover.i].key].label} · {fmtPct(shown[hover.i].pct, 1)} ·{" "}
          {fmtMw(shown[hover.i].mw)}
        </div>
      )}
    </div>
  );
}

export function FuelLegend({ slices }: { slices: FuelSlice[] }) {
  const shown = slices.filter((s) => s.pct >= 1).slice(0, 8);
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]" style={{ color: "var(--text-secondary)" }}>
      {shown.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-[2px]"
            style={{ background: fuelColor(s.key) }}
          />
          {FUEL_BY_KEY[s.key].label}
          <span className="tnum" style={{ color: "var(--text-muted)" }}>
            {fmtPct(s.pct)}
          </span>
        </span>
      ))}
    </div>
  );
}
