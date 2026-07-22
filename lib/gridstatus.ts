// Server-only client for the gridstatus.io Hosted API.
//
// The API key lives only here (read from process.env) and is never sent to the
// browser — the frontend talks exclusively to our own /api/grid/* routes.

import "server-only";

const BASE_URL = "https://api.gridstatus.io/v1";

export function hasApiKey(): boolean {
  return Boolean(process.env.GRIDSTATUS_API_KEY);
}

export type Row = Record<string, unknown>;

export interface QueryParams {
  /** `time=latest` shortcut, or explicit start/end. */
  latest?: boolean;
  startTime?: string;
  endTime?: string;
  columns?: string[];
  filterColumn?: string;
  filterValue?: string | string[];
  filterOperator?: "=" | "in" | ">" | "<";
  limit?: number;
  resampleFrequency?: string;
}

class GridStatusError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GridStatusError";
  }
}

function buildUrl(datasetId: string, params: QueryParams): string {
  const url = new URL(`${BASE_URL}/datasets/${datasetId}/query`);
  const q = url.searchParams;

  if (params.latest) q.set("time", "latest");
  if (params.startTime) q.set("start_time", params.startTime);
  if (params.endTime) q.set("end_time", params.endTime);
  if (params.columns?.length) q.set("columns", params.columns.join(","));
  if (params.filterColumn) q.set("filter_column", params.filterColumn);
  if (params.filterValue !== undefined) {
    const value = Array.isArray(params.filterValue)
      ? params.filterValue.join(",")
      : params.filterValue;
    q.set("filter_value", value);
  }
  if (params.filterOperator) q.set("filter_operator", params.filterOperator);
  if (params.limit) q.set("limit", String(params.limit));
  if (params.resampleFrequency)
    q.set("resample_frequency", params.resampleFrequency);
  q.set("return_format", "json");

  return url.toString();
}

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(() => r(), ms));

// ---- Request pacing --------------------------------------------------------
// The free tier allows 30 requests/minute. Rather than bursting (which trips
// 429s even under 30/min), we space every request ~2.2s apart (~27/min). This
// makes a full snapshot take ~55s, which is why snapshots are fetched in the
// background and served stale (see the snapshot route).
const MIN_SPACING_MS = 2200;
let gate: Promise<void> = Promise.resolve();

function acquireSlot(): Promise<void> {
  const prev = gate;
  gate = prev.then(() => sleep(MIN_SPACING_MS));
  // Wait for the previous caller's slot; the spacing delay is chained after.
  return prev;
}

/**
 * Query a dataset's time-series rows. Retries 429 / 5xx / network errors with
 * exponential backoff. Throws GridStatusError on unrecoverable failures so
 * callers can degrade a single ISO without failing the whole snapshot.
 */
export async function queryDataset(
  datasetId: string,
  params: QueryParams,
  { retries = 1 }: { retries?: number } = {},
): Promise<Row[]> {
  const apiKey = process.env.GRIDSTATUS_API_KEY;
  if (!apiKey) {
    throw new GridStatusError("GRIDSTATUS_API_KEY is not set", 401);
  }

  const url = buildUrl(datasetId, params);
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      await acquireSlot();
      const res = await fetch(url, {
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
        },
        // Our route handlers own caching; don't let fetch cache stale rows.
        cache: "no-store",
      });

      if (res.status === 429 || res.status >= 500) {
        lastError = new GridStatusError(
          `gridstatus ${datasetId} -> HTTP ${res.status}`,
          res.status,
        );
        await sleep(2 ** attempt * 400);
        continue;
      }

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new GridStatusError(
          `gridstatus ${datasetId} -> HTTP ${res.status} ${body.slice(0, 200)}`,
          res.status,
        );
      }

      const json = (await res.json()) as { data?: Row[] };
      return json.data ?? [];
    } catch (err) {
      lastError = err;
      // Non-retryable client errors (4xx other than 429) bubble immediately.
      if (err instanceof GridStatusError && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (attempt < retries) await sleep(2 ** attempt * 400);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new GridStatusError(`gridstatus ${datasetId} failed`, 500);
}

export { GridStatusError };
