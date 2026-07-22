"use client";

import { FuelLegend, FuelMixBar } from "./FuelMixBar";
import { PriceBadge } from "./PriceBadge";
import { Sparkline } from "./Sparkline";
import { fmtGw, fmtPct, fmtMw } from "@/lib/format";
import type { IsoSnapshot } from "@/lib/normalize";
import type { HistoryPoint } from "@/lib/mock";

function FlowChip({ netMw }: { netMw: number }) {
  const exporting = netMw >= 0;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] tnum"
      style={{ background: "var(--surface-2)", color: "var(--text-secondary)" }}
      title={`Net ${exporting ? "export" : "import"} ${fmtMw(Math.abs(netMw))}`}
    >
      <span aria-hidden style={{ color: exporting ? "var(--good)" : "var(--serious)" }}>
        {exporting ? "↑" : "↓"}
      </span>
      {exporting ? "exp" : "imp"} {fmtMw(Math.abs(netMw))}
    </span>
  );
}

export function IsoCard({
  iso,
  series,
  selected,
  onSelect,
}: {
  iso: IsoSnapshot;
  series: HistoryPoint[];
  selected: boolean;
  onSelect: () => void;
}) {
  const loads = series.map((p) => p.loadMw);

  return (
    <button
      onClick={onSelect}
      className="group flex flex-col gap-2.5 rounded-xl border p-3.5 text-left transition-all hover:-translate-y-0.5"
      style={{
        borderColor: selected ? "var(--accent)" : "var(--border)",
        background: "var(--surface-1)",
        boxShadow: selected ? "0 0 0 1px var(--accent), 0 8px 24px rgba(0,0,0,0.25)" : "none",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{
              background:
                iso.status === "live"
                  ? "var(--accent)"
                  : iso.status === "partial"
                    ? "var(--warning)"
                    : "var(--text-muted)",
            }}
          />
          <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            {iso.name}
          </span>
        </div>
        {iso.interchange && <FlowChip netMw={iso.interchange.netMw} />}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-2xl leading-none font-semibold tnum" style={{ color: "var(--text-primary)" }}>
            {iso.load ? fmtGw(iso.load.mw) : "—"}
          </div>
          <div className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            demand
          </div>
        </div>
        {iso.price && <PriceBadge usd={iso.price.avgLmp} compact />}
      </div>

      {loads.length >= 2 && (
        <Sparkline
          values={loads}
          height={34}
          tip={(i) => fmtMw(series[i].loadMw)}
        />
      )}

      {iso.fuelMix ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              generation mix
            </span>
            <span className="text-[11px] tnum" style={{ color: "var(--accent)" }}>
              {fmtPct(iso.fuelMix.cleanPct)} carbon-free
            </span>
          </div>
          <FuelMixBar slices={iso.fuelMix.slices} />
          <FuelLegend slices={iso.fuelMix.slices} />
        </div>
      ) : (
        <div className="text-xs" style={{ color: "var(--text-muted)" }}>
          mix unavailable
        </div>
      )}
    </button>
  );
}
