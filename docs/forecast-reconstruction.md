# Forecast reconstruction

A history is keyed by harbour, operational model, target calendar date and forecast variable. Records are ordered by snapshot date. The as-of state for cutoff `c` chooses the latest eligible snapshot with `snapshot_date <= c` and never reads a later snapshot.

When the source supplies only dates, the result is a snapshot-date reconstruction. It cannot establish an exact hour of historical availability or a model initialization timestamp. Dataset repository commit and `snapshot_id` identify different things.

Lead time is calendar arithmetic: `target date - snapshot date`. Zero-day values are retained and marked by their lead value. Negative lead values are preserved and flagged; standard prospective statistics exclude them. A comparison across a multi-day snapshot gap records the actual gap instead of pretending that a missing daily run existed.

The daily source variables are aggregates. They do not establish conditions at a particular hour or vessel accessibility.
