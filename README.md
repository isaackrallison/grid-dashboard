# US Power Grid — Live

A live, national visualization of the US electric grid built on
[gridstatus.io](https://www.gridstatus.io/datasets) data. It shows, across all
seven major ISOs (CAISO, ERCOT, PJM, MISO, ISO-NE, NYISO, SPP):

- **Generation mix** — the live share of solar, wind, hydro, nuclear, storage, gas, and coal
- **Demand** — real-time system load, with a rolling trend
- **Prices** — average locational marginal price (LMP), color-coded by how hot the market is
- **Interchange** — net power import/export per ISO, animated as flows on the map

The hero is a national grid map: each ISO is a glowing node **sized by demand** and
**colored by carbon-free share or price** (toggle top-left), with marching flow arcs
between neighbors. Click any node or card to drill into 24h history.

## Runs with or without an API key

- **No key:** the app serves realistic **synthetic demo data** that moves with the
  time of day, so everything works out of the box.
- **With a key:** it pulls **live data** from gridstatus.io.

### Add your gridstatus.io API key

1. Create a free account at **[gridstatus.io](https://www.gridstatus.io)** and copy
   the key from the **Settings** page (free tier ≈ 1M rows/month).
2. Copy `.env.example` to `.env.local` and set the value:
   ```bash
   cp .env.example .env.local
   # then edit .env.local:
   # GRIDSTATUS_API_KEY=your_key_here
   ```
3. Restart the dev server. The header will switch from "Demo data" to "gridstatus.io".

The key is read only in server code (`lib/gridstatus.ts`) and never shipped to the browser.

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
```

## How it stays inside the free tier

- The browser only calls our own `/api/grid/*` routes — never gridstatus.io directly.
- The snapshot uses `time=latest` (one row per ISO per dataset) and is cached ~60s
  server-side, so many viewers share one upstream fetch.
- 24h history is fetched only on drill-down, resampled hourly, cached 5 min.

## Verifying dataset IDs (live mode)

Dataset IDs live in **`lib/iso-config.ts`** and follow the `{iso}_{topic}`
convention. If any ISO shows "partial"/"unavailable" with a real key, list the live
catalog and adjust the id — nothing else changes:

```bash
curl -H "x-api-key: $GRIDSTATUS_API_KEY" \
  "https://api.gridstatus.io/v1/datasets" | jq '.data[].id' | grep ercot
```

## Structure

| Path | Role |
|------|------|
| `lib/gridstatus.ts` | Server API client (key, retry/backoff) |
| `lib/iso-config.ts` | ISOs, dataset IDs, map coordinates, links |
| `lib/normalize.ts` | Raw rows → common `IsoSnapshot` (keyword heuristics) |
| `lib/fuel-colors.ts` | Fuel categories + fixed palette + raw-column matcher |
| `lib/live.ts` / `lib/mock.ts` | Live assembly / synthetic fallback |
| `app/api/grid/*` | Cached proxy routes |
| `components/*` | Map, cards, charts, detail panel, header |

## Deploy on Vercel

Push the repo, import it in Vercel, and set `GRIDSTATUS_API_KEY` as an environment
variable. No other configuration is needed.
