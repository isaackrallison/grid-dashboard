"use client";

import { Sparkline } from "./Sparkline";
import { FuelMixBar } from "./FuelMixBar";
import { PriceBadge } from "./PriceBadge";
import { FUEL_BY_KEY, fuelColor } from "@/lib/fuel-colors";
import { fmtGw, fmtMw, fmtPct, fmtUsd, relativeTime } from "@/lib/format";
import type { IsoSnapshot } from "@/lib/normalize";
import type { HistoryPoint } from "@/lib/mock";

function MiniChart({
  title,
  values,
  color,
  tip,
  headline,
}: {
  title: string;
  values: number[];
  color: string;
  tip: (i: number) => string;
  headline: string;
}) {
  return (
    <div className="rounded-lg border p-3" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          {title}
        </span>
        <span className="text-sm font-semibold tnum" style={{ color: "var(--text-primary)" }}>
          {headline}
        </span>
      </div>
      <div className="mt-2">
        <Sparkline values={values} color={color} height={56} tip={tip} />
      </div>
    </div>
  );
}

export function DetailPanel({
  iso,
  series,
  loading,
  onClose,
}: {
  iso: IsoSnapshot;
  series: HistoryPoint[];
  loading: boolean;
  onClose: () => void;
}) {
  const times = series.map((p) => p.time);
  const t = (i: number) => new Date(times[i]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border p-4"
      style={{ borderColor: "var(--accent)", background: "var(--surface-1)" }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
            {iso.fullName}
          </h2>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {iso.load?.time ? `as of ${relativeTime(iso.load.time)}` : ""} · last 24h
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-md border px-2 py-1 text-xs"
          style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
        >
          ✕ Close
        </button>
      </div>

      {/* Current headline row */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div>
          <div className="text-2xl font-semibold tnum" style={{ color: "var(--text-primary)" }}>
            {iso.load ? fmtGw(iso.load.mw) : "—"}
          </div>
          <div className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>demand</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tnum" style={{ color: "var(--accent)" }}>
            {iso.fuelMix ? fmtPct(iso.fuelMix.cleanPct) : "—"}
          </div>
          <div className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>carbon-free</div>
        </div>
        {iso.price && <PriceBadge usd={iso.price.avgLmp} />}
        {iso.interchange && (
          <div className="text-xs tnum" style={{ color: "var(--text-secondary)" }}>
            net {iso.interchange.netMw >= 0 ? "export" : "import"} {fmtMw(Math.abs(iso.interchange.netMw))}
          </div>
        )}
      </div>

      {loading && series.length < 2 ? (
        <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
          loading 24h history…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <MiniChart
            title="Demand"
            values={series.map((p) => p.loadMw)}
            color="var(--fuel-hydro)"
            headline={iso.load ? fmtGw(iso.load.mw) : "—"}
            tip={(i) => `${t(i)} · ${fmtMw(series[i].loadMw)}`}
          />
          <MiniChart
            title="Avg LMP"
            values={series.map((p) => p.avgLmp)}
            color="var(--serious)"
            headline={iso.price ? fmtUsd(iso.price.avgLmp) : "—"}
            tip={(i) => `${t(i)} · ${fmtUsd(series[i].avgLmp)}`}
          />
          <MiniChart
            title="Carbon-free %"
            values={series.map((p) => p.cleanPct)}
            color="var(--accent)"
            headline={iso.fuelMix ? fmtPct(iso.fuelMix.cleanPct) : "—"}
            tip={(i) => `${t(i)} · ${fmtPct(series[i].cleanPct)}`}
          />
        </div>
      )}

      {/* Current mix breakdown */}
      {iso.fuelMix && (
        <div className="flex flex-col gap-2">
          <span className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
            generation mix now
          </span>
          <FuelMixBar slices={iso.fuelMix.slices} height={18} />
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
            {iso.fuelMix.slices
              .filter((s) => s.pct >= 0.5)
              .map((s) => (
                <div key={s.key} className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
                    <span className="inline-block h-2 w-2 rounded-[2px]" style={{ background: fuelColor(s.key) }} />
                    {FUEL_BY_KEY[s.key].label}
                  </span>
                  <span className="tnum" style={{ color: "var(--text-primary)" }}>
                    {fmtPct(s.pct, 1)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
