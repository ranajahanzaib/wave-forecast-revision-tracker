# Data provenance

Primary dataset: [Sri Lanka Fisheries Weather Daily](https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily), repository identifier `tharinduperera/sl-fisheries-weather-daily`. The dataset card declares CC BY 4.0 and says the data are sourced from Open-Meteo (ERA5 and ECMWF).

Each acquisition records the resolved upstream commit and per-file SHA-256 checksum in `data/manifests/upstream-{commit}.json`. `data/manifests/active.json` names the selected release. Raw releases are kept in separate immutable directories; normalized forecasts and revisions preserve `source_revision`, source file and row reference. Pipeline settings and unit semantics are documented beside the generated release summary.

The source may contain data classes other than operational forecasts. This pipeline discovers files only under `data/marine_forecasts`, and keeps reanalysis, recent marine estimates, weather forecasts and weather reanalysis outside that processing selection. Review upstream licenses and source-specific terms before redistributing any added files.
