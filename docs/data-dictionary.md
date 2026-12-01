# Data dictionary

## Canonical forecast record

| Field                         | Meaning                                                            | Unit / semantics                              |
| ----------------------------- | ------------------------------------------------------------------ | --------------------------------------------- |
| `forecast_id`                 | Stable digest of the natural record key                            | SHA-256 prefix                                |
| `site_id` / `site_name`       | Harbour identifier and source registry label                       | Source metadata                               |
| `latitude` / `longitude`      | Source registry sea coordinates                                    | Decimal degrees                               |
| `model_id`                    | Operational forecast model identifier                              | Source string                                 |
| `target_date_local`           | Calendar date forecast describes                                   | Local date; no hour                           |
| `snapshot_id`                 | Upstream forecast snapshot identifier                              | Kept separate from dataset commit             |
| `snapshot_date`               | Parsed calendar date represented by snapshot ID                    | Snapshot-date based; not publication time     |
| `lead_days`                   | Target date minus snapshot date                                    | Calendar days; may be zero or negative        |
| `wave_height_max_m`           | Daily maximum wave-height metric                                   | Metres                                        |
| `wave_period_max_s`           | Daily maximum wave-period metric                                   | Seconds                                       |
| `wave_direction_dominant_deg` | Dominant daily wave direction                                      | Degrees from north, clockwise; direction from |
| `source_type`                 | Operational forecast, reanalysis, recent estimate or weather class | Classes are never conflated                   |
| `source_revision`             | Immutable upstream dataset commit                                  | Hugging Face commit hash                      |
| `source_file`                 | Relative source Parquet path                                       | Preserved provenance                          |
| `source_row_reference`        | One-based row within source Parquet file                           | Provenance only                               |
| `ingested_at`                 | Local UTC processing timestamp                                     | Not forecast issue time                       |
| `quality_flags`               | Validation findings for this record                                | Empty list means no record-level flag         |

The upstream forecast artifact presently uses `site_id`, `date_local`, `model`, `snapshot_id`, `wave_height_max`, `wave_period_max` and `wave_direction_dominant`. Units and direction semantics are checked against Open-Meteo Marine API documentation; source field names are not rewritten in raw files.

## Revision record

Each transition contains site, model, target, variable, previous/current snapshot, both values, signed and absolute change, rate per snapshot-gap day, previous/current lead days, interval kind and unit. Direction revisions use a circular signed angle in `[-180°, 180°)`.

## Observation record

Observation imports require `observation_id`, `station_id`, coordinates, timezone-aware `observed_at_utc`, variable, value, unit, quality flag, measurement type, source and source revision. An observation is not considered a verification match until spatial, temporal, unit and measurement compatibility are independently checked.
