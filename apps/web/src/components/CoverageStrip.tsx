"use client";

import { useEffect, useState } from "react";
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
type Coverage = {
  sites?: string[];
  snapshots?: string[];
  forecast_records?: number;
  models?: string[];
};
export default function CoverageStrip() {
  const [coverage, setCoverage] = useState<Coverage>({});
  useEffect(() => {
    fetch(`${API}/coverage`)
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => x && setCoverage(x))
      .catch(() => {});
  }, []);
  const items = [
    ["FORECAST RECORDS", coverage.forecast_records?.toLocaleString() ?? "—"],
    ["HARBOURS", coverage.sites?.length?.toString() ?? "—"],
    ["SNAPSHOT DATES", coverage.snapshots?.length?.toString() ?? "—"],
    ["OPERATIONAL MODELS", coverage.models?.length?.toString() ?? "—"],
  ];
  return (
    <section className="signal-strip" id="coverage">
      <div className="signal-title">
        <span className="micro-label">CURRENT ARCHIVE</span>
        <strong>Coverage discovered from source.</strong>
        <span className="subtle">
          Counts are recalculated from the pinned release
        </span>
      </div>
      {items.map(([label, value]) => (
        <div className="signal-stat" key={label}>
          <strong>{value}</strong>
          <span>{label.toLowerCase()}</span>
        </div>
      ))}
    </section>
  );
}
