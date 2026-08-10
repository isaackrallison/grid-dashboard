// Small client-safe formatting helpers.

export function fmtMw(mw: number): string {
  if (!Number.isFinite(mw)) return "—";
  if (Math.abs(mw) >= 1000) return `${(mw / 1000).toFixed(1)} GW`;
  return `${Math.round(mw)} MW`;
}

export function fmtGw(mw: number): string {
  if (!Number.isFinite(mw)) return "—";
  return `${(mw / 1000).toFixed(1)} GW`;
}

export function fmtPct(v: number, digits = 0): string {
  if (!Number.isFinite(v)) return "—";
  return `${v.toFixed(digits)}%`;
}

export function fmtSignedMw(mw: number): string {
  if (!Number.isFinite(mw)) return "—";
  const sign = mw > 0 ? "+" : mw < 0 ? "−" : "";
  return `${sign}${fmtMw(Math.abs(mw))}`;
}

export function relativeTime(iso: string, now = Date.now()): string {
  const diffSec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}
