"use client";

import useSWR from "swr";
import type { GridSnapshot } from "@/lib/snapshot";
import type { HistoryPoint } from "@/lib/mock";
import type { NationalLayer } from "@/lib/eia-regions";

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${r.status}`);
    return r.json();
  });

// The server caches snapshots for 10 min, so the client polls at 90s just to
// refresh the "updated Xs ago" label and pick up new snapshots promptly —
// most polls are served from the shared server cache (no upstream cost).
export const REFRESH_MS = 90_000;

export function useSnapshot(onData?: (d: GridSnapshot) => void) {
  return useSWR<GridSnapshot>("/api/grid/snapshot", fetcher, {
    refreshInterval: REFRESH_MS,
    revalidateOnFocus: true,
    keepPreviousData: true,
    dedupingInterval: 5_000,
    onSuccess: onData,
  });
}

export function useNational() {
  // Server-cached ~3h; poll occasionally to pick up the refreshed layer.
  return useSWR<NationalLayer>("/api/grid/national", fetcher, {
    refreshInterval: 5 * 60_000,
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
}

export function useHistory(iso: string | null) {
  return useSWR<{ iso: string; points: HistoryPoint[] }>(
    iso ? `/api/grid/history/${iso}` : null,
    fetcher,
    { revalidateOnFocus: false, keepPreviousData: false },
  );
}
