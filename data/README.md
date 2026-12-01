# Data licensing and attribution

The code and the supplied marine forecast data have separate licenses.

Software in this repository is licensed under the [MIT License](../LICENSE). The dataset publisher identifies the included Sri Lankan fisheries weather and marine data as [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and attributes upstream data to Open-Meteo (ERA5 and ECMWF).

The raw release, normalized forecasts, revision records, coverage summaries and derived Parquet files in this directory contain or derive from that dataset. Retain attribution to Tharindu Perera and the dataset, the upstream Open-Meteo attribution, the dataset license, the pinned upstream commit and the relevant file checksums when redistributing those data artifacts. Review upstream dataset and provider terms before adding other data sources; the MIT software license does not change their terms.

`data/manifests/active.json` identifies the selected upstream revision. Release files and their checksums are recorded in the corresponding manifest under `data/manifests/`.
