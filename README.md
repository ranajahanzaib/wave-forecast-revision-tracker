# WaveTrace

**Every forecast has a history.** WaveTrace is a marine forecast revision research workspace for exploring dated forecast snapshots from Sri Lankan fishing harbour locations.

The interface reconstructs forecast histories from operational marine forecast records. It keeps target dates, snapshot dates, revision magnitude, source provenance and observation availability explicit. It is not a conventional latest-conditions dashboard.

![WaveTrace Forecast Observatory](docs/screenshots/overview.png)
_Forecast Observatory showing the snapshot-by-target revision matrix, forecast inspector, and consecutive snapshot transitions for Ambalangoda Fishery Harbour._

## Current source release

The included release is pinned to `04baf4a936fbae9934d047b77e1c715ed8a195c3` of [Sri Lanka Fisheries Weather Daily](https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily). The release contains 5,936 operational forecast rows, 16 harbour locations, 54 snapshot dates, 976 site/model/target histories and one operational model (`ecmwf_wam`). The archive yields 14,880 variable-specific revision transitions. These counts are discovered from the downloaded records and written into `data/processed/summary.json`.

Daily wave height is measured in metres, wave period in seconds and dominant wave direction in degrees. Open-Meteo defines wave directions as the direction waves come from, clockwise from north. The source declares CC BY 4.0 and credits Open-Meteo (ERA5 and ECMWF). Reanalysis, recent estimates and weather records are not mixed into operational forecasts.

No independent wave observations are included or matched in this release. Verification metrics, inter-model disagreement and model rankings are therefore unavailable. A smaller revision value is not evidence of better forecast accuracy.

## Start locally

Requirements: Node.js compatible with Next.js 16, pnpm, Rust/Cargo, Go and Python 3.12+ with uv.

```bash
make setup
make dev                # web: http://localhost:3000, API: http://localhost:8080
```

`make setup` installs the toolchains’ locked dependencies, downloads the pinned public release, processes the forecasts and revisions, and publishes the DuckDB warehouse. Run the individual data commands below only when refreshing or rebuilding the archive.

To resolve and download the current upstream commit instead:

```bash
make data-download      # Rust downloader resolves the current commit, pins it, checks SHA-256
make data-process       # Polars normalization, revisions, quality report and Parquet outputs
make warehouse          # atomically publishes a single-writer DuckDB warehouse
```

To recreate the included release exactly, pass its commit to `make data-download REVISION=04baf4a936fbae9934d047b77e1c715ed8a195c3`. Dataset revisions are distinct from `snapshot_id` values.

## Workspace

- `/` — editorial introduction with a trace loaded from an actual archived history.
- `/observatory` — interactive snapshot-by-target matrix, historical playback, forecast inspector, revisions and threshold scenarios.
- `/revisions`, `/stability`, `/lead-time`, `/models`, `/harbours`, `/harbours/{siteId}`, `/thresholds`, `/verification`, `/data-explorer`, `/methodology`, `/sources` — focused research views.

The Observatory’s harbour, variable, target date, snapshot cutoff and threshold filters are interactive. Selecting a populated matrix cell updates the forecast evolution and inspector. Playback reveals forecasts in snapshot order. Records use server-side paging at the API; the browser loads only the selected harbour’s records.

## Interface previews

The checked-in screenshots are captured by Playwright against the running workspace across desktop, tablet and mobile viewports.

| Landing Page (Desktop)                                                 | Tablet Observatory                                                     | Mobile Observatory                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![WaveTrace desktop landing page](docs/screenshots/wavetrace-home.png) | ![WaveTrace tablet observatory](docs/screenshots/wavetrace-tablet.png) | ![WaveTrace mobile observatory](docs/screenshots/wavetrace-mobile.png) |

Harbour map with source-backed forecast markers and attribution:

![WaveTrace harbour map](docs/screenshots/wavetrace-harbours.png)

Harbour profile with the interactive, snapshot-derived revision waterfall:

![WaveTrace forecast revision waterfall](docs/screenshots/wavetrace-waterfall.png)

## Architecture

```mermaid
flowchart LR
  HF[Hugging Face dataset at pinned commit] --> Rust[Rust ingestion and SHA-256 manifest]
  Rust --> Raw[Immutable raw Parquet and metadata]
  Raw --> Polars[Polars normalization and quality report]
  Polars --> Parquet[Canonical forecast and revision Parquet]
  Parquet --> DuckDB[Single-writer DuckDB warehouse]
  Parquet --> Go[Read-only Go JSON API]
  Go --> Next[Next.js research workspace]
  Parquet --> Stats[Python verification and statistical helpers]
```

The Rust workspace contains ingestion, canonical type definitions, the revision engine, descriptive forecast metrics and a CLI. Polars processes source Parquet; Python provides observation and statistical analysis helpers; DuckDB stores analytical tables and views; Go serves validated, read-only prepared artifacts; Next.js renders the responsive interface.

## Data and calculations

- Lead time is calendar days: target date minus snapshot date.
- A revision compares consecutive available snapshots for the same site, model, target and variable. Missing snapshot dates remain visible through the recorded snapshot gap.
- Direction revision uses the shortest signed circular change. For example, 350° to 10° is a +20° revision.
- Snapshot cutoff reconstruction excludes any later snapshot and does not imply an exact publication time.
- Threshold crossings are user-defined analytical scenarios, never maritime safety classifications.
- Independent forecast verification requires compatible observations. Unsupported statistics are not populated with synthetic values.

See [architecture](docs/architecture.md), [data dictionary](docs/data-dictionary.md), [forecast reconstruction](docs/forecast-reconstruction.md), [revision metrics](docs/revision-metrics.md), [circular statistics](docs/circular-statistics.md), [verification methodology](docs/verification-methodology.md), [statistical methodology](docs/statistical-methodology.md), [provenance](docs/data-provenance.md), [deployment](docs/deployment.md) and [limitations](docs/limitations.md).

## Community and security

See [contribution guidelines](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md) and the [security policy](.github/SECURITY.md). Please use private vulnerability reporting for security issues rather than public issue trackers.

## API and CLI

The Go API listens on `:8080`. It exposes health/readiness, dataset and coverage metadata, sites, models, snapshots, paginated forecast records and histories, as-of reconstruction, revisions/events, descriptive stability and lead-time summaries, threshold analysis, observation availability, data quality, methodology and JSON/CSV exports under `/api/v1/`. Filters are validated query fields; arbitrary SQL is not exposed.

```bash
curl -s http://localhost:8080/api/v1/ready
curl -s "http://localhost:8080/api/v1/forecasts/history?site_id=ambalangoda&model_id=ecmwf_wam&target_date=2026-10-14&variable=wave_height_max_m"
```

The Rust CLI (`wavetrace-data`) can also reconstruct any target history directly from the processed archive:

```bash
cargo run -p wavetrace-data -- history \
  --site ambalangoda \
  --model ecmwf_wam \
  --target 2026-10-14 \
  --variable wave_height_max_m
```

## Developer commands

```bash
make setup
make data-download
make data-validate
make data-process
make analysis
make warehouse
make dev
make test
make lint
make build
make benchmark
make docker-up
```

See `.env.example` for the API address and web API URL. The forecast workflow requires no private credentials.

## Attribution

Dataset files and their derivatives in `data/` are attributed to Tharindu Perera's [Sri Lanka Fisheries Weather Daily](https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily), which declares [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The dataset credits Open-Meteo (ERA5 and ECMWF). Source, upstream commit, file checksum and units accompany the derived release and data exports. Refer to upstream source terms when using or redistributing the data; see [data licensing and attribution](data/README.md).

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use.

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you're working on: work@withrana.com
