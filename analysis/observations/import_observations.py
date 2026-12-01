"""Validate user supplied CSV/Parquet observation data without inventing matches."""
from __future__ import annotations
import argparse, csv
from datetime import datetime
from pathlib import Path
import polars as pl

REQUIRED={"observation_id","station_id","latitude","longitude","observed_at_utc","variable","value","unit","quality_flag","measurement_type","source","source_revision"}
UNITS={"wave_height":"m","wave_period":"s","wave_direction":"deg_from_north_clockwise"}

def validate(frame:pl.DataFrame)->tuple[pl.DataFrame,list[dict]]:
    missing=REQUIRED-set(frame.columns)
    if missing: raise ValueError(f"missing required fields: {', '.join(sorted(missing))}")
    issues=[];accepted=[]
    for i,row in enumerate(frame.iter_rows(named=True),start=1):
        reason=None
        try:
            ts=datetime.fromisoformat(str(row["observed_at_utc"]).replace("Z","+00:00"))
            if ts.utcoffset() is None: reason="timestamp_missing_timezone"
        except (ValueError,TypeError): reason="invalid_observation_timestamp"
        if row["variable"] not in UNITS: reason=reason or "unsupported_variable"
        elif row["unit"]!=UNITS[row["variable"]]: reason=reason or "unit_mismatch"
        try:
            lat,lon,val=float(row["latitude"]),float(row["longitude"]),float(row["value"])
            if not (-90<=lat<=90 and -180<=lon<=180): reason=reason or "invalid_coordinates"
            if row["variable"]!="wave_direction" and val<0: reason=reason or "negative_measurement"
            if row["variable"]=="wave_direction" and not 0<=val<=360: reason=reason or "invalid_direction"
        except (TypeError,ValueError): reason=reason or "invalid_numeric_value"
        if not row["source"] or not row["measurement_type"]: reason=reason or "missing_provenance_or_measurement_type"
        if reason: issues.append({"row":i,"reason":reason})
        else: accepted.append(row)
    return pl.DataFrame(accepted, schema=frame.schema, orient="row") if accepted else pl.DataFrame(schema=frame.schema),issues

def main():
    p=argparse.ArgumentParser();p.add_argument("input",type=Path);a=p.parse_args()
    frame=pl.read_csv(a.input) if a.input.suffix.lower()==".csv" else pl.read_parquet(a.input)
    clean,issues=validate(frame);out=Path("data/observations");out.mkdir(parents=True,exist_ok=True)
    clean.write_parquet(out/"observations.parquet",compression="zstd")
    pl.DataFrame(issues).write_json(out/"import_quality.json") if issues else (out/"import_quality.json").write_text("[]")
    print(f"accepted={clean.height} rejected={len(issues)}")
if __name__=="__main__":main()
