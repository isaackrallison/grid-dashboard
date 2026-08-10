"use client";

import { useCallback, useMemo, useState } from "react";
import { Header } from "./Header";
import { UsGridMap } from "./UsGridMap";
import { IsoCard } from "./IsoCard";
import { DetailPanel } from "./DetailPanel";
import { useSnapshot, useHistory, useNational } from "@/hooks/usePolling";
import type { HistoryPoint } from "@/lib/mock";
import type { GridSnapshot } from "@/lib/snapshot";

const MAX_POINTS = 240;

export function Dashboard() {
  const [selected, setSelected] = useState<string | null>(null);
  // Rolling per-ISO buffer that grows over the session from each snapshot,
  // feeding the card sparklines with zero extra API calls.
  const [series, setSeries] = useState<Record<string, HistoryPoint[]>>({});

  // Append each newly fetched snapshot to every ISO's rolling series. Runs in
  // SWR's success callback (not an effect) so the buffer grows as data arrives.
  const appendSnapshot = useCallback((d: GridSnapshot) => {
    setSeries((prev) => {
      const next = { ...prev };
      for (const iso of d.isos) {
        const buf = next[iso.id] ? [...next[iso.id]] : [];
        const last = buf[buf.length - 1];
        if (last && last.time === d.generatedAt) continue;
        buf.push({
          time: d.generatedAt,
          loadMw: iso.load?.mw ?? NaN,
          cleanPct: iso.fuelMix?.cleanPct ?? NaN,
        });
        next[iso.id] = buf.slice(-MAX_POINTS);
      }
      return next;
    });
  }, []);

  const { data, error } = useSnapshot(appendSnapshot);

  // The 24h history is fetched lazily — only for the ISO whose detail panel is
  // open — so the initial page load never bursts past the rate limit.
  const { data: history, isLoading: historyLoading } = useHistory(selected);
  const { data: national } = useNational();

  const updatedAt = useMemo(
    () => (data ? new Date(data.generatedAt).getTime() : null),
    [data],
  );

  const selectedIso = data?.isos.find((i) => i.id === selected) ?? null;
  const detailSeries =
    history?.iso === selected ? history.points : series[selected ?? ""] ?? [];

  return (
    <div className="min-h-full">
      <Header snapshot={data} updatedAt={updatedAt} />

      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4">
        {error && !data && (
          <div
            className="rounded-lg border p-4 text-sm"
            style={{ borderColor: "var(--critical)", color: "var(--text-secondary)" }}
          >
            Couldn’t reach the grid feed. Retrying…
          </div>
        )}

        {data && (
          <>
            <UsGridMap
              isos={data.isos}
              national={national}
              generatedAt={data.generatedAt}
              selectedId={selected}
              onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
            />

            {selectedIso && (
              <DetailPanel
                iso={selectedIso}
                series={detailSeries}
                loading={historyLoading}
                onClose={() => setSelected(null)}
              />
            )}

            <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {data.isos.map((iso) => (
                <IsoCard
                  key={iso.id}
                  iso={iso}
                  series={series[iso.id] ?? []}
                  selected={selected === iso.id}
                  onSelect={() => setSelected((cur) => (cur === iso.id ? null : iso.id))}
                />
              ))}
            </section>

            <footer className="pt-2 pb-6 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
              {data.source === "mock"
                ? "Synthetic demo data"
                : "Live grid data from EIA Open Data (hourly): per-ISO fuel mix, demand & interchange · national fill & inter-region flows"}
            </footer>
          </>
        )}

        {!data && !error && (
          <div className="py-24 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            Connecting to the grid…
          </div>
        )}
      </main>
    </div>
  );
}
