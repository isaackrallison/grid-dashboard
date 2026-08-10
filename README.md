# US Power Grid — Live

A live, national visualization of the US electric grid built on
[EIA Open Data](https://www.eia.gov/opendata/) (the U.S. Energy Information
Administration's EIA-930 hourly grid feed). It shows, across all seven major
ISOs (CAISO, ERCOT, PJM, MISO, ISO-NE, NYISO, SPP):

- **Generation mix** — the live share of solar, wind, hydro, nuclear, storage, gas, and coal
- **Demand** — system load, with a rolling trend
- **Interchange** — net power import/export per ISO, animated as flows on the map

The hero is a **real US map**: states are shaded by the grid operator (ISO) that runs
them and **colored live by carbon-free share**, with a glowing per-region marker
**sized by demand** and marching **flow arcs** for interchange between regions.
Non-ISO states (much of the West and Southeast) are shown neutral. Click any region
or card to drill into 24h history.

> **Note on prices:** EIA does not publish locational marginal prices (LMP), so
> this dashboard carries no price metric. Everything shown — fuel mix, demand,
> and interchange — comes from EIA-930.

Two data layers feed the map, both from EIA:

- **ISO layer** (per balancing authority, hourly): the 7 glowing region markers
  (demand) and the per-ISO cards / detail panels. Each ISO maps to its EIA-930
  balancing authority (e.g. CAISO → `CISO`, ERCOT → `ERCO`); the BA mapping lives
  in `lib/eia-iso.ts`. Fuel mix comes from EIA's `fuel-type-data`, demand and net
  interchange from `region-data` (types `D` and `TI`).
- **National layer** (EIA-930 regions, hourly): shades **all 50 states** by their
  EIA region's carbon-free share and draws **real measured directional flows**
  between regions (`fromba → toba → MW`, aggregated to region pairs). This is why
  the whole country lights up, not just the 7 ISOs. Fetched by `/api/grid/national`
  and cached 12h (the data barely changes).

> The map geometry is generated once from `us-atlas` (Albers USA projection) into
> `lib/us-geo.ts`. Regenerate with `npm run gen:geo`. State→ISO / State→EIA-region /
> BA→region mappings live in `lib/iso-config.ts` and `lib/eia-regions.ts` (approximate —
> operators don't follow state lines exactly).

## Runs with or without an API key

- **No key:** the app serves realistic **synthetic demo data** that moves with the
  time of day, so everything works out of the box.
- **With a key:** it pulls **live data** from EIA.

### API key (free)

One key powers the whole dashboard — set it in `.env.local`
(`cp .env.example .env.local`):

- **`EIA_API_KEY`** — free + instant at
  **[eia.gov/opendata/register.php](https://www.eia.gov/opendata/register.php)**
  (enter an email, the key is emailed to you immediately). Without it the whole
  dashboard runs on synthetic demo data.

Restart the dev server after editing. The key is read only in server code and
never shipped to the browser.

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
```

## How it stays fast (and inside the free tier)

- The browser only calls our own `/api/grid/*` routes — never EIA directly.
- The snapshot is two EIA calls (fuel mix + region data for all 7 BAs at once),
  built in the background and cached ~10 min server-side, so many viewers share
  one upstream fetch.
- 24h history is fetched only on drill-down and cached 5 min.
- EIA is hourly and lagged (demand ~1h, fuel mix / interchange several hours), so
  each field keeps its own most-recent period rather than forcing one timestamp.

## Structure

| Path | Role |
|------|------|
| `lib/eia-api.ts` | EIA Open Data API v2 client (key, retry/backoff) |
| `lib/eia-iso.ts` | ISO layer: per-BA snapshot + 24h history from EIA |
| `lib/eia.ts` | National layer: whole-US region fuel mix + inter-region flows |
| `lib/iso-config.ts` | ISOs, map coordinates, state→ISO / adjacency tables |
| `lib/eia-regions.ts` | EIA-930 region model + BA→region mappings |
| `lib/normalize.ts` | Common `IsoSnapshot` shape (shared by live + mock) |
| `lib/fuel-colors.ts` | Fuel categories + fixed palette |
| `lib/mock.ts` | Synthetic fallback (no key / cold start) |
| `app/api/grid/*` | Cached proxy routes |
| `components/*` | Map, cards, charts, detail panel, header |

## Deploy on Vercel

Push the repo, import it in Vercel, and set `EIA_API_KEY` as an environment
variable. No other configuration is needed.
