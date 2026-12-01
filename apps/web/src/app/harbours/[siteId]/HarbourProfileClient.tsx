"use client";

import ForecastWaterfall from "@/components/ForecastWaterfall";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
type Forecast = {
  forecast_id: string;
  site_id: string;
  site_name: string;
  latitude: number;
  longitude: number;
  model_id: string;
  target_date_local: string;
  snapshot_date: string;
  lead_days: number;
  wave_height_max_m: number | null;
  wave_period_max_s: number | null;
  wave_direction_dominant_deg: number | null;
};
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
export default function HarbourProfile({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  const { siteId } = use(params);
  const [rows, setRows] = useState<Forecast[]>([]);
  const [meta, setMeta] = useState<Record<string, string | number>>({});
  const [error, setError] = useState("");
  const [target, setTarget] = useState("");
  useEffect(() => {
    if (!siteId) return;
    const c = new AbortController();
    Promise.all([
      fetch(`${API}/sites/${encodeURIComponent(siteId)}`, { signal: c.signal }),
      fetch(
        `${API}/forecasts?site_id=${encodeURIComponent(siteId)}&limit=1000`,
        { signal: c.signal },
      ),
    ])
      .then(async ([a, b]) => {
        if (!a.ok || !b.ok) throw new Error();
        return [await a.json(), await b.json()] as const;
      })
      .then(([m, d]) => {
        const records: Forecast[] = d.data ?? [];
        const counts = new Map<string, number>();
        for (const row of records) {
          if (row.lead_days >= 0 && row.wave_height_max_m !== null)
            counts.set(
              row.target_date_local,
              (counts.get(row.target_date_local) ?? 0) + 1,
            );
        }
        const bestTarget =
          [...counts].sort(
            (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
          )[0]?.[0] ??
          records[0]?.target_date_local ??
          "";
        setMeta(m);
        setRows(records);
        setTarget(bestTarget);
      })
      .catch(() =>
        setError(`Could not load harbour ${siteId} from the source archive.`),
      );
    return () => c.abort();
  }, [siteId]);
  const history = useMemo(
    () =>
      rows
        .filter((r) => r.target_date_local === target)
        .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date)),
    [rows, target],
  );
  const values = history
    .map((r) => r.wave_height_max_m)
    .filter((x): x is number => x !== null);
  const lo = Math.min(...values, 0),
    hi = Math.max(...values, 1);
  const path = values
    .map(
      (v, i) =>
        `${i ? "L" : "M"} ${28 + i * (620 / Math.max(values.length - 1, 1))} ${190 - ((v - lo) / Math.max(hi - lo, 0.08)) * 145}`,
    )
    .join(" ");
  return (
    <main className="workspace">
      <aside className="side-rail">
        <Link className="rail-brand brand" href="/">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          <span>
            WAVE<span className="brand-light">TRACE</span>
            <small>RESEARCH WORKSPACE</small>
          </span>
        </Link>
        <nav className="rail-nav">
          <div className="rail-section">ANALYSE</div>
          <Link href="/observatory">
            <span>◉</span>Observatory
          </Link>
          <Link href="/harbours" className="active">
            <span>⌖</span>Harbours
          </Link>
          <Link href="/revisions">
            <span>↗</span>Revisions
          </Link>
          <Link href="/methodology">
            <span>ⓘ</span>Methodology
          </Link>
        </nav>
        <div className="rail-bottom">
          Sri Lanka Fisheries Weather Daily
          <br />
          CC BY 4.0
        </div>
      </aside>
      <section className="main-workspace">
        <header className="topbar">
          <div className="crumb">
            WAVETRACE / HARBOURS / <b>{siteId.toUpperCase()}</b>
          </div>
          <div className="top-status">
            <span className="status-indicator">
              <i /> LOCATION PROFILE
            </span>
            <Link className="release-chip" href="/observatory">
              OBSERVATORY ↗
            </Link>
          </div>
        </header>
        <div className="workspace-body">
          <div className="page-heading">
            <div>
              <span className="micro-label">
                VERIFIED HARBOUR CATALOGUE / PROFILE
              </span>
              <h1>{String(meta.name ?? (siteId || "Harbour"))}</h1>
              <p>
                Operational marine forecast coverage and snapshot evolution.
              </p>
            </div>
            <div className="date-badge">{siteId.toUpperCase()}</div>
          </div>
          {error && <div className="error-state">{error}</div>}
          <div className="stat-row">
            <div className="stat-item">
              <span>FORECAST RECORDS</span>
              <strong>{rows.length.toLocaleString()}</strong>
            </div>
            <div className="stat-item">
              <span>ARCHIVED SNAPSHOTS</span>
              <strong>{new Set(rows.map((r) => r.snapshot_date)).size}</strong>
            </div>
            <div className="stat-item">
              <span>MODEL IDENTIFIERS</span>
              <strong>{new Set(rows.map((r) => r.model_id)).size}</strong>
            </div>
            <div className="stat-item">
              <span>COORDINATES · SOURCE METADATA</span>
              <strong>
                {Number(meta.latitude ?? 0).toFixed(3)}°
                <small>{Number(meta.longitude ?? 0).toFixed(3)}°</small>
              </strong>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">
                  TARGET DATE / ARCHIVED SNAPSHOTS
                </span>
                <div className="panel-title">
                  Wave height forecast evolution
                </div>
              </div>
              <select
                aria-label="Target date"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                {Array.from(new Set(rows.map((r) => r.target_date_local)))
                  .sort()
                  .map((d) => (
                    <option key={d}>{d}</option>
                  ))}
              </select>
            </div>
            <div className="history-chart" style={{ height: 290 }}>
              {values.length === 0 ? (
                <div className="empty-state">
                  No wave height history is available for this target.
                </div>
              ) : (
                <svg
                  viewBox="0 0 680 220"
                  role="img"
                  aria-label={`Wave height forecast for ${target} at ${siteId}`}
                >
                  <line x1="25" x2="662" y1="190" y2="190" stroke="#38515d" />
                  {[45, 90, 135, 180].map((y) => (
                    <line
                      key={y}
                      x1="25"
                      x2="662"
                      y1={y}
                      y2={y}
                      stroke="#1f3540"
                      strokeDasharray="2 5"
                    />
                  ))}
                  <path
                    d={path}
                    fill="none"
                    stroke="#39dcc4"
                    strokeWidth="2.5"
                  />
                  {values.map((v, i) => (
                    <g key={history[i]?.forecast_id}>
                      <circle
                        cx={28 + i * (620 / Math.max(values.length - 1, 1))}
                        cy={190 - ((v - lo) / Math.max(hi - lo, 0.08)) * 145}
                        r="3.5"
                        fill="#39dcc4"
                      >
                        <title>
                          {history[i]?.snapshot_date}: {v.toFixed(2)} m
                        </title>
                      </circle>
                    </g>
                  ))}
                  <text
                    x="28"
                    y="211"
                    fill="#8da8b9"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {history[0]?.snapshot_date}
                  </text>
                  <text
                    x="548"
                    y="211"
                    fill="#8da8b9"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {history.at(-1)?.snapshot_date}
                  </text>
                  <text
                    x="28"
                    y="29"
                    fill="#8da8b9"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {hi.toFixed(2)} m
                  </text>
                </svg>
              )}
            </div>
            <div className="matrix-note">
              Only archived forecast snapshots are plotted. No interpolation
              between runs.
            </div>
          </div>
          <ForecastWaterfall history={history} targetDate={target} />
          <div className="source-line">
            Coordinates are source registry sea coordinates. Nearby offshore
            point estimates are not treated as harbour in situ observations.{" "}
            <Link className="method-link" href="/verification">
              Verification availability →
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
