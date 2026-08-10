// Direct client for the EIA Open Data API v2 (api.eia.gov) — the government
// source behind the national layer. Free API key from
// https://www.eia.gov/opendata/register.php, set as EIA_API_KEY (server-only).

import "server-only";

const BASE = "https://api.eia.gov/v2";

export function hasEiaKey(): boolean {
  return Boolean(process.env.EIA_API_KEY);
}

export type EiaRow = Record<string, unknown>;

interface EiaQueryOpts {
  data?: string[];
  facets?: Record<string, string[]>;
  frequency?: string;
  /** ISO hour, e.g. "2026-07-21T00". */
  start?: string;
  length?: number;
  sortDesc?: boolean;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(() => r(), ms));

/** Query an EIA v2 route's /data endpoint. Returns response.data (array). */
export async function eiaQuery(
  route: string,
  {
    data = ["value"],
    facets = {},
    frequency = "hourly",
    start,
    length = 5000,
    sortDesc = true,
  }: EiaQueryOpts,
  { retries = 2 }: { retries?: number } = {},
): Promise<EiaRow[]> {
  const key = process.env.EIA_API_KEY;
  if (!key) throw new Error("EIA_API_KEY is not set");

  const qs = new URLSearchParams();
  qs.set("api_key", key);
  qs.set("frequency", frequency);
  for (const d of data) qs.append("data[]", d);
  for (const [facet, vals] of Object.entries(facets)) {
    for (const v of vals) qs.append(`facets[${facet}][]`, v);
  }
  if (start) qs.set("start", start);
  if (sortDesc) {
    qs.append("sort[0][column]", "period");
    qs.append("sort[0][direction]", "desc");
  }
  qs.set("offset", "0");
  qs.set("length", String(length));

  const url = `${BASE}/${route}/data?${qs.toString()}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (res.status === 429 || res.status >= 500) {
        await sleep(2 ** attempt * 500);
        continue;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`EIA ${route} -> HTTP ${res.status} ${body.slice(0, 200)}`);
      }
      const json = (await res.json()) as { response?: { data?: EiaRow[] } };
      return json.response?.data ?? [];
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(2 ** attempt * 500);
    }
  }
  return [];
}

/** now - hours, formatted as an EIA hourly period "YYYY-MM-DDTHH" (UTC). */
export function eiaHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600_000).toISOString().slice(0, 13);
}
