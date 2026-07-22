"use client";

import { useRef, useState } from "react";

interface SparklineProps {
  values: number[];
  color?: string;
  height?: number;
  /** Fill the area under the line. */
  area?: boolean;
  /** Tooltip text builder for the hovered index. */
  tip?: (i: number) => string;
}

/**
 * Compact single-series sparkline (no axes). 2px line, soft area fill, live
 * end-dot, optional crosshair + tooltip on hover.
 */
export function Sparkline({
  values,
  color = "var(--accent)",
  height = 40,
  area = true,
  tip,
}: SparklineProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [hi, setHi] = useState<number | null>(null);

  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) {
    return <div style={{ height }} aria-hidden />;
  }

  const W = 100;
  const H = 100;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const n = values.length;

  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - ((v - min) / span) * (H - 8) - 4;

  const pts = values.map((v, i) => (Number.isFinite(v) ? [x(i), y(v)] : null));
  let d = "";
  pts.forEach((p) => {
    if (!p) return;
    d += d ? ` L${p[0].toFixed(1)},${p[1].toFixed(1)}` : `M${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  });
  const areaD =
    d && area ? `${d} L${W},${H} L0,${H} Z` : "";

  const lastIdx = pts.map((p, i) => (p ? i : -1)).filter((i) => i >= 0).pop()!;
  const gradId = `sg-${Math.round(min)}-${Math.round(max)}-${n}`;

  function onMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    setHi(Math.max(0, Math.min(n - 1, Math.round(frac * (n - 1)))));
  }

  return (
    <div className="relative w-full" style={{ height }}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        onMouseMove={onMove}
        onMouseLeave={() => setHi(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {areaD && <path d={areaD} fill={`url(#${gradId})`} />}
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pts[lastIdx] && (
          <circle
            cx={pts[lastIdx]![0]}
            cy={pts[lastIdx]![1]}
            r={2.5}
            fill={color}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {hi !== null && pts[hi] && (
          <>
            <line
              x1={pts[hi]![0]}
              y1={0}
              x2={pts[hi]![0]}
              y2={H}
              stroke="var(--text-muted)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              opacity={0.5}
            />
            <circle
              cx={pts[hi]![0]}
              cy={pts[hi]![1]}
              r={3}
              fill="var(--surface-1)"
              stroke={color}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}
      </svg>
      {hi !== null && tip && pts[hi] && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border px-2 py-1 text-[11px] whitespace-nowrap tnum"
          style={{
            left: `${(hi / (n - 1)) * 100}%`,
            top: -4,
            background: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text-primary)",
          }}
        >
          {tip(hi)}
        </div>
      )}
    </div>
  );
}
