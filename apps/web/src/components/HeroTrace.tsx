"use client";

import { useEffect, useMemo, useState } from "react";

type Forecast = {
  snapshot_date: string;
  target_date_local: string;
  wave_height_max_m: number | null;
  model_id: string;
};
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";

export default function HeroTrace() {
  const [rows, setRows] = useState<Forecast[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    fetch(
      `${API}/forecasts/history?site_id=ambalangoda&target_date=2026-10-20&model=ecmwf_wam&limit=1000`,
    )
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((x) => {
        setRows(x.data ?? []);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);
  const chart = useMemo(() => {
    const pts = rows
      .filter((x) => x.wave_height_max_m !== null)
      .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
    const vals = pts.map((p) => p.wave_height_max_m as number);
    const min = Math.min(...vals),
      max = Math.max(...vals);
    const span = Math.max(max - min, 0.08);
    const path = vals
      .map(
        (v, i) =>
          `${i ? "L" : "M"} ${28 + i * (624 / Math.max(vals.length - 1, 1))} ${234 - ((v - min) / span) * 158}`,
      )
      .join(" ");
    return { pts, path, min, max, latest: vals.at(-1) };
  }, [rows]);
  return (
    <div
      className="hero-visual"
      aria-label="Actual wave height forecast revisions at Ambalangoda"
    >
      <div className="visual-head">
        <div>
          <span className="micro-label">AMBALANGODA / WAVE HEIGHT</span>
          <strong>
            {state === "ready" && chart.latest !== undefined
              ? `Target · ${chart.pts[0]?.target_date_local}`
              : "Forecast history"}
          </strong>
        </div>
        <span className="visual-code">06°58′N&nbsp; 79°50′E</span>
      </div>
      <div className="hero-chart">
        <div className="chart-unit">DAILY MAX · M</div>
        <div className="chart-grid">
          <span>
            {state === "ready" && chart.max ? chart.max.toFixed(2) : "—"}
          </span>
          <span>SNAPSHOT HISTORY</span>
          <span>
            {state === "ready" && chart.min ? chart.min.toFixed(2) : "—"}
          </span>
        </div>
        {state === "loading" && (
          <div className="hero-chart-state">
            Loading the archived forecast trace…
          </div>
        )}
        {state === "error" && (
          <div className="hero-chart-state">
            Connect the API to inspect the live archive.
          </div>
        )}
        {state === "ready" && chart.pts.length > 0 && (
          <svg
            viewBox="0 0 680 260"
            role="img"
            aria-label={`${chart.pts.length} real forecast snapshots for ${chart.pts[0].target_date_local}`}
          >
            {[35, 86, 137, 188, 239].map((y) => (
              <line
                key={y}
                x1="0"
                x2="680"
                y1={y}
                y2={y}
                stroke="#28404d"
                strokeWidth="1"
              />
            ))}
            {chart.pts.map((p, i) => (
              <line
                key={p.snapshot_date}
                x1={28 + i * (624 / Math.max(chart.pts.length - 1, 1))}
                x2={28 + i * (624 / Math.max(chart.pts.length - 1, 1))}
                y1="15"
                y2="239"
                stroke="#213845"
                strokeDasharray="2 6"
              />
            ))}
            <path
              d={`${chart.path} L ${28 + (chart.pts.length - 1) * (624 / Math.max(chart.pts.length - 1, 1))} 239 L 28 239 Z`}
              fill="url(#heroFill)"
            />
            <defs>
              <linearGradient id="heroFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#42d9c3" stopOpacity=".18" />
                <stop offset="1" stopColor="#42d9c3" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={chart.path}
              fill="none"
              stroke="#42d9c3"
              strokeWidth="2.5"
            />
            {chart.pts.map((p, i) => (
              <circle
                key={p.snapshot_date}
                cx={28 + i * (624 / Math.max(chart.pts.length - 1, 1))}
                cy={
                  234 -
                  (((p.wave_height_max_m ?? chart.min) - chart.min) /
                    Math.max(chart.max - chart.min, 0.08)) *
                    158
                }
                r={i === chart.pts.length - 1 ? 5 : 3.2}
                fill={i === chart.pts.length - 1 ? "#ff9278" : "#42d9c3"}
                stroke="#0b1720"
                strokeWidth="2"
              />
            ))}
            <g fill="#92a9b7" fontFamily="monospace" fontSize="10">
              <text x="10" y="256">
                {chart.pts[0]?.snapshot_date}
              </text>
              <text x="563" y="256">
                {chart.pts.at(-1)?.snapshot_date}
              </text>
            </g>
          </svg>
        )}
        {state === "ready" && chart.pts.length === 0 && (
          <div className="hero-chart-state">
            No eligible history for this selection.
          </div>
        )}
        <div className="trace-legend">
          <span>
            <i className="legend-teal" /> ECMWF WAM · actual archived values
          </span>
          <span>{chart.pts.length} snapshots</span>
        </div>
      </div>
      <div className="visual-foot">
        <span>SUCCESSIVE SNAPSHOT VALUES · NO INTERPOLATION</span>
        <span>DAILY RESOLUTION</span>
      </div>
      <div className="contour contour-a" />
      <div className="contour contour-b" />
    </div>
  );
}
