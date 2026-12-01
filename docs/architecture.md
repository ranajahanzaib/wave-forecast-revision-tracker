# Architecture

WaveTrace separates immutable source acquisition, normalization, deterministic calculations, statistical evaluation, storage and presentation.

```mermaid
flowchart TB
  HF[Hugging Face at resolved commit] --> ING[Rust ingestion]
  ING --> RAW[Immutable release directory + SHA-256 manifests]
  RAW --> POLARS[Polars validation and normalization]
  POLARS --> PARQUET[Canonical forecast/revision Parquet]
  PARQUET --> DUCK[DuckDB single-writer analytical tables/views]
  PARQUET --> API[Go read-only API]
  DUCK --> API
  API --> WEB[Next.js / React]
  PARQUET --> PY[Python verification/statistics]
```

`data/raw/releases/{commit}` preserves each acquired release. `data/manifests/active.json` identifies the release used by processing. A processing run writes normalized Parquet and derived revisions before the warehouse is built. DuckDB is published from a temporary file then renamed atomically. Independent workers do not write to the same warehouse.

The Go API uses typed route behavior and bounded pagination. Public API query fields are constrained; public SQL execution is not exposed. API records carry dataset release and source provenance. Forecast and reanalysis source classes remain separate.

## Service boundaries

- `crates/ingestion`: commit discovery, retrying downloads, checksums and immutable raw artifacts.
- `crates/normalization`: canonical forecast fields and prospective/zero-day semantics.
- `crates/revision-engine`: cutoff reconstruction, temporal ordering, scalar and circular changes.
- `crates/forecast-metrics`: descriptive revision, stability, circular and disagreement calculations.
- `crates/data-cli`: upstream download and filtered history reconstruction commands.
- `scripts/process_data.py`: Polars Parquet ingestion, validation, canonical normalization, revisions and coverage products.
- `analysis/`: independent observation import validation and statistical helpers.
- `services/api`: HTTP API over a prepared release.
- `apps/web`: editorial landing, observatory and linked analytical views.

## Release activation

Resolve and archive a release first. Validate schema and records next. Build analytical artifacts and the warehouse as a single-writer step. Only then should an operator expose the release through the API. The active JSON summary and Parquet artifacts carry the upstream revision, and the source manifest preserves artifact checksums.
