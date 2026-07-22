"use client";

import { ReactNode } from "react";

/**
 * A single headline figure. No plot — per the dataviz method a bare stat tile
 * is the right form for a single magnitude, and it needs no chart or tooltip.
 */
export function StatTile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="flex flex-col justify-center px-4 py-2 sm:px-5">
      <div
        className="text-[10px] font-medium uppercase tracking-[0.12em]"
        style={{ color: "var(--text-muted)" }}
      >
        {label}
      </div>
      <div
        className="roll mt-0.5 text-2xl leading-none font-semibold tnum sm:text-3xl"
        style={{ color: accent ?? "var(--text-primary)" }}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
          {sub}
        </div>
      )}
    </div>
  );
}
