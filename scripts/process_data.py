#!/usr/bin/env python3
"""Normalize the pinned marine forecast release and calculate revision products."""
from __future__ import annotations

import csv
import hashlib
import json
from datetime import date, datetime, timezone
from pathlib import Path

import polars as pl

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
OUT = ROOT / "data/processed"
SOURCE = "tharinduperera/sl-fisheries-weather-daily"
DEFAULT_REVISION = "04baf4a936fbae9934d047b77e1c715ed8a195c3"
VARIABLES = {
    "wave_height_max": ("wave_height_max_m", "m"),
    "wave_period_max": ("wave_period_max_s", "s"),
    "wave_direction_dominant": ("wave_direction_dominant_deg", "deg_from_north_clockwise"),
}


def sha(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def circular_delta(a: float, b: float) -> float:
    return (b - a + 180.0) % 360.0 - 180.0


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    active_path = ROOT / "data/manifests/active.json"
    active = json.loads(active_path.read_text()) if active_path.exists() else {}
    revision = active.get("revision", DEFAULT_REVISION)
    release_root = RAW / "releases" / revision
    if not release_root.exists():
        release_root = RAW
    sites_path = release_root / "metadata/sites.csv" if (release_root / "metadata/sites.csv").exists() else RAW / "sites.csv"
    files = sorted((release_root / "data/marine_forecasts").rglob("*.parquet")) if (release_root / "data/marine_forecasts").exists() else sorted((release_root / "marine_forecasts").rglob("*.parquet"))
    if not files:
        raise SystemExit("No marine forecast Parquet files found. Run make data-download.")
    sites = {row["site_id"]: row for row in csv.DictReader(sites_path.open())}
    source_frames = [
        pl.read_parquet(path).with_row_index("_source_row_reference").with_columns(
            (pl.col("_source_row_reference") + 1).alias("_source_row_reference"),
            pl.lit(str(path.relative_to(ROOT))).alias("_source_file"),
        )
        for path in files
    ]
    frame = pl.concat(source_frames, how="diagonal_relaxed")
    expected = {"site_id", "date_local", "model", "snapshot_id", *VARIABLES}
    missing = expected - set(frame.columns)
    if missing:
        raise SystemExit(f"Upstream schema changed; missing columns: {sorted(missing)}")

    issues: list[dict] = []
    records: list[dict] = []
    seen: dict[tuple, dict] = {}
    duplicate_count = 0
    for row_number, row in enumerate(frame.iter_rows(named=True), start=1):
        reasons: list[str] = []
        try:
            target = date.fromisoformat(str(row["date_local"])[:10])
            snapshot = date.fromisoformat(str(row["snapshot_id"])[:10])
        except (TypeError, ValueError):
            reasons.append("invalid_date_or_snapshot")
            target = snapshot = None
        if not row.get("model"):
            reasons.append("missing_model")
        if row.get("site_id") not in sites:
            reasons.append("unknown_site")
        key = (row.get("site_id"), row.get("model"), str(row.get("date_local")), str(row.get("snapshot_id")))
        if key in seen:
            duplicate_count += 1
            prior = seen[key]
            mismatch = any(prior.get(k) != row.get(k) for k in VARIABLES)
            issues.append({"row": row_number, "identity": list(key), "reason": "conflicting_duplicate" if mismatch else "duplicate", "action": "excluded"})
            continue
        seen[key] = row
        vals = {}
        for upstream, (canonical, unit) in VARIABLES.items():
            value = row.get(upstream)
            if value is not None:
                value = float(value)
            if value is not None and ((upstream == "wave_height_max" and value < 0) or (upstream == "wave_period_max" and value < 0) or (upstream == "wave_direction_dominant" and not 0 <= value <= 360)):
                reasons.append(f"invalid_{upstream}")
                value = None
            vals[canonical] = value
        # Daily wave direction follows the Open-Meteo convention: coming from, 0° north, clockwise.
        site = sites.get(row.get("site_id"), {})
        rec = {
            "forecast_id": hashlib.sha256("|".join(key).encode()).hexdigest()[:20],
            "site_id": row.get("site_id"), "site_name": site.get("name", row.get("site_id")),
            "latitude": float(site["lat_sea"]) if site.get("lat_sea") else None,
            "longitude": float(site["lon_sea"]) if site.get("lon_sea") else None,
            "model_id": row.get("model"), "target_date_local": target.isoformat() if target else str(row.get("date_local")),
            "snapshot_id": str(row.get("snapshot_id")), "snapshot_date": snapshot.isoformat() if snapshot else None,
            "lead_days": (target - snapshot).days if target and snapshot else None,
            **vals, "source_type": "operational_forecast", "source_revision": revision,
            "source_file": row["_source_file"],
            "source_row_reference": int(row["_source_row_reference"]), "ingested_at": datetime.now(timezone.utc).isoformat(),
            "quality_flags": reasons,
        }
        if rec["lead_days"] is not None and rec["lead_days"] < 0:
            rec["quality_flags"].append("target_precedes_snapshot")
        records.append(rec)
        for reason in reasons:
            issues.append({"row": row_number, "identity": list(key), "reason": reason, "action": "flagged"})

    revisions: list[dict] = []
    groups: dict[tuple, list[dict]] = {}
    for rec in records:
        for variable, _, unit in (("wave_height_max_m", "wave_height_max", "m"), ("wave_period_max_s", "wave_period_max", "s"), ("wave_direction_dominant_deg", "wave_direction_dominant", "deg")):
            value = rec[variable]
            if value is not None:
                groups.setdefault((rec["site_id"], rec["model_id"], rec["target_date_local"], variable), []).append({"record": rec, "value": value, "unit": unit})
    for (site_id, model, target, variable), points in groups.items():
        points.sort(key=lambda p: p["record"]["snapshot_date"] or "")
        for prev, curr in zip(points, points[1:]):
            a, b = prev["record"], curr["record"]
            gap = (date.fromisoformat(b["snapshot_date"]) - date.fromisoformat(a["snapshot_date"])).days
            if gap <= 0:
                issues.append({"identity": [site_id, model, target, a["snapshot_id"], b["snapshot_id"]], "reason": "non_increasing_snapshot_order", "action": "excluded_revision"})
                continue
            delta = circular_delta(prev["value"], curr["value"]) if variable.endswith("_deg") else curr["value"] - prev["value"]
            revisions.append({"site_id": site_id, "model_id": model, "target_date_local": target, "variable": variable,
                "previous_snapshot": a["snapshot_id"], "current_snapshot": b["snapshot_id"],
                "previous_value": prev["value"], "current_value": curr["value"], "signed_revision": delta,
                "absolute_revision": abs(delta), "revision_rate_per_day": delta / gap, "snapshot_gap_days": gap,
                "previous_lead_days": a["lead_days"], "current_lead_days": b["lead_days"],
                "interval_kind": "daily" if gap == 1 else "gap_spanning", "unit": prev["unit"], "source_revision": revision})

    def write(name: str, value: object) -> None:
        (OUT / name).write_text(json.dumps(value, separators=(",", ":")), encoding="utf-8")

    write("forecasts.json", records)
    write("revisions.json", revisions)
    pl.DataFrame(records).write_parquet(OUT / "forecasts.parquet", compression="zstd")
    pl.DataFrame(revisions).write_parquet(OUT / "revisions.parquet", compression="zstd")
    snapshot_dates = sorted({r["snapshot_date"] for r in records if r["snapshot_date"]})
    target_dates = sorted({r["target_date_local"] for r in records})
    site_ids = sorted({r["site_id"] for r in records})
    models = sorted({r["model_id"] for r in records})
    revision_mags = [r["absolute_revision"] for r in revisions if r["variable"] == "wave_height_max_m"]
    import statistics
    summary = {
        "dataset_release": revision, "repository": SOURCE, "records": len(records), "revision_records": len(revisions),
        "site_ids": site_ids, "models": models, "snapshots": snapshot_dates, "target_dates": target_dates,
        "snapshot_count": len(snapshot_dates), "target_count": len(target_dates), "site_count": len(site_ids), "model_count": len(models),
        "forecast_histories": len({(r["site_id"], r["model_id"], r["target_date_local"]) for r in records}),
        "mean_absolute_wave_height_revision_m": statistics.fmean(revision_mags) if revision_mags else None,
        "max_absolute_wave_height_revision_m": max(revision_mags, default=None),
        "mean_absolute_wave_period_revision_s": statistics.fmean([r["absolute_revision"] for r in revisions if r["variable"] == "wave_period_max_s"]) if revisions else None,
        "observation_verification": {"available": False, "reason": "No independent observation source is included or matched in this release."},
        "quality_issue_count": len(issues), "duplicate_count": duplicate_count,
        "source_artifacts": [{"path": str(p.relative_to(ROOT)), "sha256": sha(p), "bytes": p.stat().st_size} for p in [*files, sites_path]],
        "units": {"wave_height_max_m": "m", "wave_period_max_s": "s", "wave_direction_dominant_deg": "degrees from north, clockwise"},
    }
    write("summary.json", summary)
    write("quality_report.json", {"dataset_release": revision, "issues": issues, "issue_count": len(issues), "accepted_records": len(records)})
    print(json.dumps({k: summary[k] for k in ("records", "revision_records", "site_count", "models", "snapshot_count", "forecast_histories", "quality_issue_count")}, indent=2))


if __name__ == "__main__":
    main()
