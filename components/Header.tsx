"use client";

import { useEffect, useState } from "react";
import { StatTile } from "./StatTile";
import { ThemeToggle } from "./ThemeToggle";
import { fmtGw, fmtPct, fmtUsd, relativeTime } from "@/lib/format";
import type { GridSnapshot } from "@/lib/snapshot";

export function Header({
  snapshot,
  updatedAt,
}: {
  snapshot: GridSnapshot | undefined;
  updatedAt: number | null;
}) {
  // Re-render the "updated Xs ago" label every second.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const totals = snapshot?.totals;

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur"
      style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--plane) 82%, transparent)" }}
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            className="live-dot inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--accent)" }}
          />
          <div>
            <h1 className="text-sm font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
              US Power Grid
              <span className="ml-2 align-middle text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--accent)" }}>
                Live
              </span>
            </h1>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {snapshot?.source === "mock" ? "Demo data" : "gridstatus.io"}
              {updatedAt ? ` · updated ${relativeTime(new Date(updatedAt).toISOString())}` : " · connecting…"}
            </p>
          </div>
        </div>

        <div className="order-last ml-auto flex items-center gap-2 sm:order-none">
          <ThemeToggle />
        </div>

        <div
          className="flex flex-1 flex-wrap items-stretch divide-x rounded-lg border sm:flex-nowrap"
          style={{ borderColor: "var(--border)", background: "var(--surface-1)" }}
        >
          <StatTile
            label="US Generation"
            value={totals ? fmtGw(totals.generationMw) : "—"}
            sub="all ISOs, now"
          />
          <StatTile
            label="Carbon-free"
            value={totals ? fmtPct(totals.cleanPct) : "—"}
            accent="var(--accent)"
            sub="of generation"
          />
          <StatTile
            label="Total Demand"
            value={totals ? fmtGw(totals.loadMw) : "—"}
            sub="system load"
          />
          <StatTile
            label="Peak Price"
            value={totals?.peakPriceValue != null ? fmtUsd(totals.peakPriceValue) : "—"}
            accent="var(--serious)"
            sub={totals?.peakPriceIso ? `${totals.peakPriceIso} · $/MWh` : "$/MWh"}
          />
        </div>
      </div>
    </header>
  );
}
