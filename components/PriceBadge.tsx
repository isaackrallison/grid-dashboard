"use client";

import { fmtUsd, priceStatus } from "@/lib/format";

const LABEL: Record<string, string> = {
  good: "low",
  warning: "moderate",
  serious: "elevated",
  critical: "spiking",
};

const GLYPH: Record<string, string> = {
  good: "▪",
  warning: "▴",
  serious: "▲",
  critical: "⚡",
};

/**
 * Locational marginal price chip. Status color is paired with a glyph + word,
 * so meaning never rests on color alone.
 */
export function PriceBadge({ usd, compact = false }: { usd: number; compact?: boolean }) {
  const role = priceStatus(usd);
  const color = `var(--${role})`;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 tnum"
      style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}
      title={`Avg LMP ${fmtUsd(usd)} / MWh — ${LABEL[role]}`}
    >
      <span aria-hidden style={{ color }}>{GLYPH[role]}</span>
      <span style={{ color: "var(--text-primary)" }}>{fmtUsd(usd)}</span>
      {!compact && (
        <span className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          {LABEL[role]}
        </span>
      )}
    </span>
  );
}
