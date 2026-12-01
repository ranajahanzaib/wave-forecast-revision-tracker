#!/usr/bin/env python3
"""Publish a single-writer DuckDB file from validated immutable Parquet artifacts."""
from pathlib import Path
import duckdb

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/warehouse/wavetrace.duckdb"
OUT.parent.mkdir(parents=True, exist_ok=True)
tmp = OUT.with_suffix(".tmp.duckdb")
tmp.unlink(missing_ok=True)
db = duckdb.connect(str(tmp))
db.execute("CREATE TABLE forecast_values AS SELECT * FROM read_parquet(?)", [str(ROOT / "data/processed/forecasts.parquet")])
db.execute("CREATE TABLE forecast_revisions AS SELECT * FROM read_parquet(?)", [str(ROOT / "data/processed/revisions.parquet")])
db.execute("CREATE VIEW forecast_histories AS SELECT site_id, model_id, target_date_local, count(*) snapshot_count, min(snapshot_date) first_snapshot, max(snapshot_date) last_snapshot FROM forecast_values GROUP BY ALL")
db.execute("CREATE VIEW sites AS SELECT site_id, first(site_name) AS name, first(latitude) AS latitude, first(longitude) AS longitude, count(*) forecast_records FROM forecast_values GROUP BY site_id")
db.execute("CREATE VIEW forecast_models AS SELECT model_id, count(*) forecast_records FROM forecast_values GROUP BY model_id")
db.execute("CREATE VIEW forecast_snapshots AS SELECT snapshot_date, count(*) forecast_records FROM forecast_values GROUP BY snapshot_date")
db.close()
tmp.replace(OUT)
print(f"Published {OUT.relative_to(ROOT)}")
