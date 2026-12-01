# Known limitations

- The included upstream operational forecast artifact contains one model (`ecmwf_wam`); inter-model disagreement and matched model comparisons cannot be estimated.
- The active release contains 54 snapshot dates and 976 site/model/target histories. Snapshot and target coverage are finite and mostly short-horizon; longer historical periods in the dataset belong to separate reanalysis files and are not operational forecast snapshots.
- The source has date identifiers, not publication timestamps or exact model initialization times. Reconstruction is snapshot-date based.
- No independent wave observations are included or matched. Accuracy metrics and observed threshold-event verification are unavailable.
- The source contains daily aggregates. It cannot establish hourly conditions or hourly access.
- Source-registry sea coordinates are location metadata; they do not make nearby model points harbour in situ observations.
- Threshold crossings are hypothetical analytical scenarios, not maritime safety classifications.
- Inferential model tests, clustered confidence intervals and comprehensive event detection require broader model coverage and explicit matched-cohort designs.
- The frontend provides a functional observatory, data-backed research views and a MapLibre harbour map. Signature matrix brush/zoom, SVG/PNG export, command palette, keyboard shortcuts and advanced multi-model comparison interactions are not yet implemented.
