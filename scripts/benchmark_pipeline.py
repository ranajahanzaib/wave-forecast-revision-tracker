#!/usr/bin/env python3
"""Measure the repeatable local WaveTrace data and API workflow."""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def timed(name: str, action) -> dict:
    start = time.perf_counter()
    result = action()
    return {"stage": name, "seconds": round(time.perf_counter() - start, 4), **(result or {})}


def run(*args: str) -> None:
    subprocess.run(args, cwd=ROOT, check=True)


def main() -> None:
    import polars as pl

    active = json.loads((ROOT / "data/manifests/active.json").read_text())
    release = ROOT / "data/raw/releases" / active["revision"] / "data/marine_forecasts"
    sources = sorted(release.rglob("*.parquet"))
    stages = []

    def scan() -> dict:
        rows = sum(pl.scan_parquet(str(path)).select(pl.len()).collect().item() for path in sources)
        return {"source_files": len(sources), "source_rows": rows, "source_bytes": sum(p.stat().st_size for p in sources)}

    stages.append(timed("source_parquet_scan", scan))
    stages.append(timed("normalize_and_reconstruct", lambda: run(sys.executable, "scripts/process_data.py")))
    stages.append(timed("duckdb_warehouse_publish", lambda: run(sys.executable, "scripts/build_warehouse.py")))

    api_env = os.environ.copy()
    api_env["API_ADDR"] = "127.0.0.1:18080"
    api_env["WAVETRACE_ROOT"] = str(ROOT)
    api_env.setdefault("GOCACHE", "/private/tmp/wavetrace-benchmark-go-cache")
    server = subprocess.Popen(["go", "run", "."], cwd=ROOT / "services/api", env=api_env,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = "http://127.0.0.1:18080/api/v1"
    try:
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(base + "/ready", timeout=2) as response:
                    if response.status == 200:
                        break
            except (OSError, urllib.error.URLError):
                time.sleep(.2)
        else:
            raise RuntimeError("API did not become ready on 127.0.0.1:18080")

        def request(path: str) -> dict:
            start = time.perf_counter()
            with urllib.request.urlopen(base + path, timeout=30) as response:
                body = response.read()
                return {"status": response.status, "response_bytes": len(body), "requests": 1,
                        "seconds": round(time.perf_counter() - start, 4)}

        for label, route in (("revision_matrix_api", "/revisions/matrix"),
                             ("forecast_export_csv", "/forecasts?format=csv"),
                             ("dataset_summary_api", "/dataset")):
            result = request(route)
            stages.append({"stage": label, **result})
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()

    processed = ROOT / "data/processed"
    stages.append({"stage": "artifact_inventory", "files": {
        path.name: {"bytes": path.stat().st_size} for path in sorted(processed.glob("*.parquet"))
    }})
    print(json.dumps({"dataset_release": active["revision"], "measured_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                      "stages": stages,
                      "notes": ["Single local run; timings depend on host, filesystem cache, and Go compilation state.",
                                "Browser matrix rendering is measured by the Playwright workspace journey."]}, indent=2))


if __name__ == "__main__":
    main()
