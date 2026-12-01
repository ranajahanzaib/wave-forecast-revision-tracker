"use client";

import { scaleSequential } from "d3-scale";
import { interpolateRainbow, interpolateViridis } from "d3-scale-chromatic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Forecast = {
  forecast_id: string;
  site_id: string;
  site_name: string;
  latitude: number;
  longitude: number;
  model_id: string;
  target_date_local: string;
  snapshot_id: string;
  snapshot_date: string;
  lead_days: number;
  wave_height_max_m: number | null;
  wave_period_max_s: number | null;
  wave_direction_dominant_deg: number | null;
};
type Site = {
  site_id: string;
  name: string;
  records: number;
  latitude: number;
  longitude: number;
};
type Paged<T> = { data: T[]; total: number };
type Archive = {
  dataset_release?: string;
  snapshot_count?: number;
  model_count?: number;
  models?: string[];
};
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
const NAV = [
  ["Observatory", "/observatory", "◉"],
  ["Revisions", "/revisions", "↗"],
  ["Stability", "/stability", "⌁"],
  ["Lead time", "/lead-time", "◷"],
  ["Models", "/models", "◇"],
  ["Harbours", "/harbours", "⌖"],
  ["Thresholds", "/thresholds", "⌇"],
  ["Verification", "/verification", "≋"],
  ["Data explorer", "/data-explorer", "▤"],
  ["Methodology", "/methodology", "ⓘ"],
];

function dateShort(s: string) {
  return s?.slice(5) ?? "";
}
function fmt(value: number | null | undefined, d = 2) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toFixed(d);
}
function recordValue(r: Forecast, variable: string): number | null {
  return variable === "wave_period_max_s"
    ? r.wave_period_max_s
    : variable === "wave_direction_dominant_deg"
      ? r.wave_direction_dominant_deg
      : r.wave_height_max_m;
}
function unit(variable: string) {
  return variable === "wave_period_max_s"
    ? "s"
    : variable === "wave_direction_dominant_deg"
      ? "°"
      : "m";
}

export default function Observatory() {
  const [sites, setSites] = useState<Site[]>([]);
  const [rows, setRows] = useState<Forecast[]>([]);
  const [siteId, setSiteId] = useState("ambalangoda");
  const [model, setModel] = useState("");
  const [variable, setVariable] = useState("wave_height_max_m");
  const [target, setTarget] = useState("");
  const [snapshot, setSnapshot] = useState("");
  const [threshold, setThreshold] = useState(1.5);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [playing, setPlaying] = useState(false);

  const writeQuery = useCallback(
    (values: Record<string, string>, replace = false) => {
      const query = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(values)) {
        if (value) query.set(key, value);
        else query.delete(key);
      }
      const url = query.size
        ? `?${query.toString()}`
        : window.location.pathname;
      window.history[replace ? "replaceState" : "pushState"]({}, "", url);
    },
    [],
  );
  useEffect(() => {
    const apply = () => {
      const q = new URLSearchParams(window.location.search);
      setSiteId(q.get("site") || "ambalangoda");
      setModel(q.get("model") || "");
      setVariable(q.get("variable") || "wave_height_max_m");
      setTarget(q.get("target") || "");
      setSnapshot(q.get("snapshot") || "");
      setThreshold(Number(q.get("threshold") || 1.5));
    };
    const timer = window.setTimeout(apply, 0);
    window.addEventListener("popstate", apply);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("popstate", apply);
    };
  }, []);

  useEffect(() => {
    fetch(`${API}/sites`)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((x) => setSites(x.data ?? []))
      .catch(() =>
        setApiError(
          "The analytical API is unavailable. Start the API service to load the pinned forecast archive.",
        ),
      );
  }, []);
  useEffect(() => {
    let active = true;
    fetch(`${API}/forecasts?site_id=${encodeURIComponent(siteId)}&limit=1000`)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json() as Promise<Paged<Forecast>>;
      })
      .then((x) => {
        if (!active) return;
        const data = x.data ?? [];
        const counts = new Map<string, number>();
        for (const row of data)
          counts.set(
            row.target_date_local,
            (counts.get(row.target_date_local) ?? 0) + 1,
          );
        const q = new URLSearchParams(window.location.search);
        const requestedTarget = q.get("target");
        const nextTarget =
          requestedTarget &&
          data.some((r) => r.target_date_local === requestedTarget)
            ? requestedTarget
            : (Array.from(counts.entries()).sort(
                (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
              )[0]?.[0] ?? "");
        const targetSnapshots = data
          .filter((r) => r.target_date_local === nextTarget)
          .map((r) => r.snapshot_date)
          .sort();
        const requestedSnapshot = q.get("snapshot");
        const nextSnapshot =
          requestedSnapshot && targetSnapshots.includes(requestedSnapshot)
            ? requestedSnapshot
            : (targetSnapshots.at(-1) ?? "");
        setRows(data);
        setTotal(x.total ?? 0);
        setTarget(nextTarget);
        setSnapshot(nextSnapshot);
        setLoading(false);
        setApiError("");
      })
      .catch(() => {
        if (!active) return;
        setApiError(
          "Forecast records could not be loaded. Check that the Go API is running on port 8080.",
        );
        setRows([]);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [siteId]);

  const snapshots = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.snapshot_date)))
        .filter(Boolean)
        .sort(),
    [rows],
  );
  const targets = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.target_date_local)))
        .filter(Boolean)
        .sort(),
    [rows],
  );
  const matrixRows = useMemo(
    () => rows.filter((r) => r.model_id === model),
    [rows, model],
  );
  const matrixColor = useMemo(() => {
    if (variable === "wave_direction_dominant_deg")
      return scaleSequential(interpolateRainbow).domain([0, 360]);
    const values = rows
      .map((r) => recordValue(r, variable))
      .filter((v): v is number => v !== null);
    const low = values.length ? Math.min(...values) : 0,
      high = values.length ? Math.max(...values) : 1;
    return scaleSequential(interpolateViridis).domain([low, high]);
  }, [rows, variable]);
  const selectedRows = useMemo(
    () =>
      rows
        .filter((r) => r.target_date_local === target && r.model_id === model)
        .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date)),
    [rows, target, model],
  );
  const visibleHistory = useMemo(
    () => selectedRows.filter((r) => !snapshot || r.snapshot_date <= snapshot),
    [selectedRows, snapshot],
  );
  const selected = useMemo(
    () =>
      rows.find(
        (r) =>
          r.target_date_local === target &&
          r.snapshot_date === snapshot &&
          r.model_id === model,
      ),
    [rows, target, snapshot, model],
  );
  const currentValue = selected ? recordValue(selected, variable) : null;
  const revisions = useMemo(
    () =>
      visibleHistory
        .slice(1)
        .map((r, i) => {
          const prev = visibleHistory[i];
          let delta =
            (recordValue(r, variable) ?? 0) -
            (recordValue(prev, variable) ?? 0);
          if (variable === "wave_direction_dominant_deg")
            delta = ((((delta + 180) % 360) + 360) % 360) - 180;
          return {
            from: prev,
            to: r,
            delta,
            gap:
              r.lead_days !== null && prev.lead_days !== null
                ? prev.snapshot_date && r.snapshot_date
                  ? Math.round(
                      (Date.parse(r.snapshot_date) -
                        Date.parse(prev.snapshot_date)) /
                        86400000,
                    )
                  : 1
                : 1,
          };
        })
        .filter(
          (x) =>
            recordValue(x.to, variable) !== null &&
            recordValue(x.from, variable) !== null,
        ),
    [visibleHistory, variable],
  );
  const summary = useMemo(() => {
    const mags = revisions.map((x) => Math.abs(x.delta));
    const mean = mags.length
      ? mags.reduce((a, b) => a + b, 0) / mags.length
      : null;
    const max = mags.length ? Math.max(...mags) : null;
    return { mean, max };
  }, [revisions]);
  const historyChart = useMemo(() => {
    const vals = visibleHistory
      .map((r) => recordValue(r, variable))
      .filter((v): v is number => v !== null);
    const min = vals.length ? Math.min(...vals) : 0,
      max = vals.length ? Math.max(...vals) : 1,
      span = Math.max(
        max - min,
        variable === "wave_direction_dominant_deg" ? 15 : 0.08,
      );
    const points = visibleHistory
      .map((r, i) => {
        const v = recordValue(r, variable);
        return v === null
          ? null
          : {
              x: 34 + i * (650 / Math.max(visibleHistory.length - 1, 1)),
              y: 191 - ((v - min) / span) * 146,
              value: v,
              date: r.snapshot_date,
            };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
    return { points, min, max };
  }, [visibleHistory, variable]);
  const cellMap = useMemo(() => {
    const m = new Map<string, Forecast>();
    for (const r of matrixRows)
      m.set(`${r.snapshot_date}|${r.target_date_local}`, r);
    return m;
  }, [matrixRows]);
  const thresholdCrossings = useMemo(() => {
    if (variable === "wave_direction_dominant_deg") return { up: 0, down: 0 };
    const field = variable;
    const groups = new Map<string, Forecast[]>();
    for (const r of rows.filter((r) => r.model_id === model)) {
      const current = groups.get(r.target_date_local) ?? [];
      current.push(r);
      groups.set(r.target_date_local, current);
    }
    let up = 0,
      down = 0;
    for (const group of groups.values()) {
      group.sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
      for (let i = 1; i < group.length; i++) {
        const before = recordValue(group[i - 1], field),
          after = recordValue(group[i], field);
        if (before === null || after === null) continue;
        if (before < threshold && after >= threshold) up++;
        if (before >= threshold && after < threshold) down++;
      }
    }
    return { up, down };
  }, [rows, threshold, variable, model]);
  const [archive, setArchive] = useState<Archive>({});
  useEffect(() => {
    fetch(`${API}/dataset`)
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => {
        if (!x) return;
        setArchive(x);
        const q = new URLSearchParams(window.location.search);
        const requested = q.get("model");
        setModel(
          Array.isArray(x.models) && x.models.includes(requested)
            ? requested
            : Array.isArray(x.models)
              ? (x.models[0] ?? "")
              : "",
        );
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      const idx = snapshots.indexOf(snapshot);
      if (idx >= snapshots.length - 1) {
        setPlaying(false);
        return;
      }
      const next = snapshots[idx + 1];
      writeQuery({ snapshot: next }, true);
      setSnapshot(next);
      if (idx + 1 >= snapshots.length - 1) setPlaying(false);
    }, 900);
    return () => window.clearInterval(t);
  }, [playing, snapshots, snapshot, writeQuery]);
  useEffect(() => {
    if (!loading && target && snapshot)
      writeQuery(
        {
          site: siteId,
          model,
          variable,
          target,
          snapshot,
          threshold: String(threshold),
        },
        true,
      );
  }, [
    loading,
    siteId,
    model,
    variable,
    target,
    snapshot,
    threshold,
    writeQuery,
  ]);

  const selectCell = (d: string, s: string) => {
    writeQuery({ target: d, snapshot: s });
    setTarget(d);
    setSnapshot(s);
    setPlaying(false);
  };
  const resetFilters = () => {
    const counts = new Map<string, number>();
    for (const row of rows)
      counts.set(
        row.target_date_local,
        (counts.get(row.target_date_local) ?? 0) + 1,
      );
    const nextTarget =
      Array.from(counts.entries()).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      )[0]?.[0] ?? "";
    const nextSnapshot =
      rows
        .filter(
          (r) =>
            r.target_date_local === nextTarget &&
            r.model_id === (archive.models?.[0] ?? ""),
        )
        .map((r) => r.snapshot_date)
        .sort()
        .at(-1) ?? "";
    window.history.pushState({}, "", window.location.pathname);
    setSiteId(
      sites.some((s) => s.site_id === "ambalangoda")
        ? "ambalangoda"
        : (sites[0]?.site_id ?? ""),
    );
    setModel(archive.models?.[0] ?? "");
    setVariable("wave_height_max_m");
    setTarget(nextTarget);
    setSnapshot(nextSnapshot);
    setThreshold(1.5);
  };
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
          {NAV.map(([label, href, icon]) => (
            <Link
              key={label}
              href={href}
              className={href === "/observatory" ? "active" : ""}
            >
              <span>{icon}</span>
              {label}
            </Link>
          ))}
        </nav>
        <div className="rail-bottom">
          <strong>SOURCE RELEASE</strong>
          <span>{String(archive.dataset_release ?? "—").slice(0, 12)}…</span>
          <br />
          Sri Lanka Fisheries Weather Daily
          <br />
          CC BY 4.0 · Open-Meteo
        </div>
      </aside>
      <section className="main-workspace">
        <header className="topbar">
          <div className="crumb">
            WAVETRACE <span> / </span> <b>OBSERVATORY</b>
          </div>
          <div className="top-status">
            <span className="status-indicator">
              <i /> FORECAST ARCHIVE
            </span>
            <span className="release-chip">
              {String(archive.dataset_release ?? "LOADING").slice(0, 8)}
            </span>
          </div>
        </header>
        <div className="filterbar">
          <span className="filter-label">GLOBAL FILTERS</span>
          <select
            aria-label="Harbour"
            value={siteId}
            onChange={(e) => {
              writeQuery({ site: e.target.value });
              setLoading(true);
              setSiteId(e.target.value);
            }}
          >
            {sites.map((s) => (
              <option key={s.site_id} value={s.site_id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Forecast model"
            value={model}
            disabled={(archive.models?.length ?? 0) <= 1}
            onChange={(e) => {
              writeQuery({ model: e.target.value });
              setModel(e.target.value);
            }}
          >
            {(archive.models ?? []).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Forecast variable"
            value={variable}
            onChange={(e) => {
              writeQuery({ variable: e.target.value });
              setVariable(e.target.value);
            }}
          >
            <option value="wave_height_max_m">Wave height · m</option>
            <option value="wave_period_max_s">Wave period · s</option>
            <option value="wave_direction_dominant_deg">
              Dominant direction · °
            </option>
          </select>
          <select
            aria-label="Target date"
            value={target}
            onChange={(e) => {
              writeQuery({ target: e.target.value });
              setTarget(e.target.value);
            }}
          >
            {targets.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            aria-label="Analytical threshold"
            type="number"
            min="0"
            step="0.1"
            value={threshold}
            onChange={(e) => {
              writeQuery({ threshold: String(Number(e.target.value)) }, true);
              setThreshold(Number(e.target.value));
            }}
            title="Analytical threshold, not a safety limit"
          />
          <button className="reset-filter" onClick={resetFilters}>
            RESET
          </button>
        </div>
        <div className="workspace-body">
          <div className="page-heading">
            <div>
              <span className="micro-label">
                MARINE FORECAST INTELLIGENCE / SRI LANKA
              </span>
              <h1>Forecast observatory</h1>
              <p>
                Reconstruct how the operational forecast changed across archived
                snapshot dates.
              </p>
            </div>
            <div className="date-badge">{siteId.toUpperCase()} / DAILY</div>
          </div>
          {apiError && <div className="error-state">{apiError}</div>}
          <div className="stat-row">
            <div className="stat-item">
              <span>FORECAST RECORDS · SELECTED HARBOUR</span>
              <strong>{loading ? "…" : total.toLocaleString()}</strong>
            </div>
            <div className="stat-item">
              <span>RECONSTRUCTABLE HISTORIES</span>
              <strong>
                {loading
                  ? "…"
                  : new Set(rows.map((r) => r.target_date_local)).size}
                <small>targets</small>
              </strong>
            </div>
            <div className="stat-item">
              <span>MEAN ABS. REVISION · THIS TARGET</span>
              <strong>
                {summary.mean === null ? "—" : fmt(summary.mean)}
                <small>{unit(variable)}</small>
              </strong>
            </div>
            <div className="stat-item">
              <span>INDEPENDENT OBSERVATIONS</span>
              <strong>
                —<small>not in release</small>
              </strong>
            </div>
          </div>
          <div className="work-grid">
            <div>
              <section className="panel matrix-panel">
                <div className="panel-head">
                  <div>
                    <span className="panel-kicker">
                      SIGNATURE VIEW / SNAPSHOT × TARGET
                    </span>
                    <div className="panel-title">Forecast revision matrix</div>
                  </div>
                  <div className="panel-meta">
                    {siteId} · {matrixRows.length} records
                  </div>
                </div>
                {loading ? (
                  <div className="empty-state">
                    Loading real snapshot records…
                  </div>
                ) : !matrixRows.length ? (
                  <div className="empty-state">
                    No forecast records match this harbour.
                  </div>
                ) : (
                  <div className="matrix-wrap">
                    <table
                      className="matrix"
                      aria-label="Forecast revision matrix, snapshot date by target date"
                    >
                      <thead>
                        <tr>
                          <th className="row-label">SNAPSHOT ↓ / TARGET →</th>
                          {targets.map((d) => (
                            <th key={d} className="col-label">
                              <button
                                onClick={() => {
                                  writeQuery({ target: d });
                                  setTarget(d);
                                }}
                                aria-label={`Select target ${d}`}
                                style={{
                                  background: "none",
                                  border: 0,
                                  color: target === d ? "#39dcc4" : undefined,
                                  cursor: "pointer",
                                  font: "inherit",
                                }}
                              >
                                {dateShort(d)}
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {snapshots.map((s) => (
                          <tr key={s}>
                            <th className="row-label">{s}</th>
                            {targets.map((d) => {
                              const c = cellMap.get(`${s}|${d}`);
                              if (!c)
                                return (
                                  <td key={d} title="No forecast record">
                                    <span
                                      style={{
                                        display: "block",
                                        width: "100%",
                                        height: "100%",
                                        background: "#14232c",
                                      }}
                                    />
                                  </td>
                                );
                              const v = recordValue(c, variable);
                              const eligible = c.lead_days >= 0;
                              return (
                                <td key={d}>
                                  <button
                                    className={
                                      target === d && snapshot === s
                                        ? "selected"
                                        : ""
                                    }
                                    aria-label={`${d} target, ${s} snapshot, ${fmt(v)} ${unit(variable)}`}
                                    title={`${siteId} · ${d} · snapshot ${s} · lead ${c.lead_days} d · ${fmt(v)} ${unit(variable)}`}
                                    onClick={() => selectCell(d, s)}
                                    style={{
                                      background:
                                        v === null ? "#203746" : matrixColor(v),
                                      opacity: eligible ? 1 : 0.38,
                                    }}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="matrix-legend">
                      {variable === "wave_direction_dominant_deg" ? (
                        <>
                          <span>0° NORTH · CLOCKWISE</span>
                          <i className="gradient-key direction-key" />
                          <span>360°</span>
                        </>
                      ) : (
                        <>
                          <span>LOWER</span>
                          <i className="gradient-key" />
                          <span>HIGHER</span>
                        </>
                      )}
                      <span style={{ marginLeft: "auto" }}>
                        GREY · NO FORECAST
                      </span>
                    </div>
                  </div>
                )}
                <div className="matrix-note">
                  Cell fill encodes selected forecast value; dates without a
                  source record remain empty. Reduced opacity marks
                  zero-day/negative-lead records.
                </div>
              </section>
              <section className="panel history-panel">
                <div className="panel-head">
                  <div>
                    <span className="panel-kicker">
                      TARGET DATE / {target || "—"}
                    </span>
                    <div className="panel-title">
                      Forecast evolution · {variable.replaceAll("_", " ")}
                    </div>
                  </div>
                  <div className="panel-meta">
                    {visibleHistory.length} available snapshots
                  </div>
                </div>
                <div className="history-chart">
                  {!historyChart.points.length ? (
                    <div className="empty-state">
                      No eligible forecast values for this target and variable.
                    </div>
                  ) : (
                    <svg
                      viewBox="0 0 700 220"
                      role="img"
                      aria-label={`Forecast values across ${historyChart.points.length} snapshots`}
                    >
                      <line
                        x1="30"
                        x2="685"
                        y1="191"
                        y2="191"
                        stroke="#38515d"
                      />
                      <line x1="30" x2="30" y1="28" y2="191" stroke="#38515d" />
                      {[0, 1, 2, 3].map((i) => (
                        <line
                          key={i}
                          x1="30"
                          x2="685"
                          y1={45 + i * 46}
                          y2={45 + i * 46}
                          stroke="#1f3540"
                          strokeDasharray="2 5"
                        />
                      ))}
                      <text
                        x="31"
                        y="17"
                        fill="#79919c"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {fmt(historyChart.max)} {unit(variable)}
                      </text>
                      <text
                        x="31"
                        y="211"
                        fill="#79919c"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {visibleHistory[0]?.snapshot_date}
                      </text>
                      <text
                        x="565"
                        y="211"
                        fill="#79919c"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {visibleHistory.at(-1)?.snapshot_date}
                      </text>
                      {historyChart.points.length > 1 && (
                        <path
                          d={historyChart.points
                            .map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`)
                            .join(" ")}
                          fill="none"
                          stroke="#39dcc4"
                          strokeWidth="2.2"
                        />
                      )}
                      {historyChart.points.map((p) => (
                        <g key={p.date}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={p.date === snapshot ? 5 : 3.2}
                            fill={p.date === snapshot ? "#ff8b70" : "#39dcc4"}
                            stroke="#07111a"
                            strokeWidth="2"
                          >
                            <title>
                              {p.date}: {p.value.toFixed(2)} {unit(variable)}
                            </title>
                          </circle>
                        </g>
                      ))}
                    </svg>
                  )}
                </div>
                <div
                  className="panel-head"
                  style={{ minHeight: 47, borderTop: "1px solid #203642" }}
                >
                  <div className="panel-meta">
                    SNAPSHOT CUTOFF · {snapshot || "—"} ·{" "}
                    {visibleHistory.at(-1)?.lead_days ?? "—"} DAY LEAD
                  </div>
                  <div
                    style={{ display: "flex", gap: 8, alignItems: "center" }}
                  >
                    <button
                      className="play-button"
                      onClick={() => {
                        if (snapshot === snapshots.at(-1)) {
                          const first = snapshots[0] ?? "";
                          writeQuery({ snapshot: first }, true);
                          setSnapshot(first);
                        }
                        setPlaying((v) => !v);
                      }}
                      aria-label={
                        playing ? "Pause playback" : "Play forecast history"
                      }
                    >
                      {playing ? "Ⅱ" : "▶"}
                    </button>
                    <input
                      aria-label="Snapshot playback"
                      type="range"
                      min="0"
                      max={Math.max(snapshots.length - 1, 0)}
                      value={Math.max(0, snapshots.indexOf(snapshot))}
                      onChange={(e) => {
                        const next = snapshots[Number(e.target.value)] ?? "";
                        writeQuery({ snapshot: next }, true);
                        setSnapshot(next);
                        setPlaying(false);
                      }}
                    />
                  </div>
                </div>
              </section>
            </div>
            <aside className="side-panel">
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <span className="panel-kicker">SELECTED SNAPSHOT</span>
                    <div className="panel-title">Forecast inspector</div>
                  </div>
                  <div className="panel-meta">{selected?.model_id ?? "—"}</div>
                </div>
                {selected ? (
                  <div className="inspector">
                    <div className="inspector-label">
                      {selected.site_name} / {selected.target_date_local}
                    </div>
                    <div className="inspector-value">
                      {fmt(currentValue)}
                      <small>{unit(variable)}</small>
                    </div>
                    <div className="inspector-delta">
                      {selected.snapshot_date} snapshot · {selected.lead_days}{" "}
                      calendar-day lead
                    </div>
                    <div className="inspector-grid">
                      <div className="inspector-cell">
                        <span>PREVIOUS VALUE</span>
                        <strong>
                          {fmt(
                            visibleHistory.at(-2)
                              ? recordValue(visibleHistory.at(-2)!, variable)
                              : null,
                          )}{" "}
                          {unit(variable)}
                        </strong>
                      </div>
                      <div className="inspector-cell">
                        <span>CHANGE</span>
                        <strong>
                          {revisions.length
                            ? `${revisions.at(-1)!.delta > 0 ? "+" : ""}${fmt(revisions.at(-1)!.delta)} ${unit(variable)}`
                            : "—"}
                        </strong>
                      </div>
                      <div className="inspector-cell">
                        <span>LOCATION</span>
                        <strong>
                          {fmt(selected.latitude, 3)}°,{" "}
                          {fmt(selected.longitude, 3)}°
                        </strong>
                      </div>
                      <div className="inspector-cell">
                        <span>RECORD TYPE</span>
                        <strong>OPERATIONAL</strong>
                      </div>
                    </div>
                    <div className="source-line">
                      Source row{" "}
                      {rows.find((r) => r.forecast_id === selected.forecast_id)
                        ?.forecast_id ?? "·"}
                      <br />
                      Release{" "}
                      {String(archive.dataset_release ?? "").slice(0, 12)}
                    </div>
                  </div>
                ) : (
                  <div className="empty-state">
                    Select a populated cell in the matrix.
                  </div>
                )}
              </section>
              <section className="panel" style={{ marginTop: 13 }}>
                <div className="panel-head">
                  <div>
                    <span className="panel-kicker">SEQUENCE / THIS TARGET</span>
                    <div className="panel-title">Recent revisions</div>
                  </div>
                  <div className="panel-meta">
                    {revisions.length} transitions
                  </div>
                </div>
                <div className="revision-list">
                  {revisions.length === 0 ? (
                    <div className="empty-state">
                      No successive revision pairs are available before this
                      snapshot cutoff.
                    </div>
                  ) : (
                    revisions
                      .slice()
                      .reverse()
                      .slice(0, 12)
                      .map((x) => (
                        <div
                          className="revision-item"
                          key={`${x.from.snapshot_id}-${x.to.snapshot_id}`}
                        >
                          <span className="rev-date">
                            {dateShort(x.to.snapshot_date)}
                          </span>
                          <span className="rev-path">
                            {x.from.snapshot_date} → {x.to.snapshot_date}
                            {x.gap > 1 ? ` · ${x.gap}d gap` : ""}
                          </span>
                          <strong
                            className={`rev-value ${x.delta >= 0 ? "up" : "down"}`}
                          >
                            {x.delta > 0 ? "+" : ""}
                            {fmt(x.delta)}
                          </strong>
                        </div>
                      ))
                  )}
                </div>
              </section>
              <section className="panel coverage-panel">
                <div className="panel-head">
                  <div>
                    <span className="panel-kicker">RELEASE SCOPE</span>
                    <div className="panel-title">Coverage snapshot</div>
                  </div>
                </div>
                <div className="site-list">
                  <div className="site-row">
                    <span>Snapshot dates</span>
                    <strong>
                      {archive.snapshot_count ?? snapshots.length}
                    </strong>
                  </div>
                  <div className="site-row">
                    <span>Operational models</span>
                    <strong>{archive.model_count ?? 1}</strong>
                  </div>
                  <div className="site-row">
                    <span>
                      Threshold ≥ {threshold.toFixed(1)} {unit(variable)}
                    </span>
                    <strong>
                      {thresholdCrossings.up + thresholdCrossings.down}{" "}
                      crossings
                    </strong>
                  </div>
                  <div className="site-row">
                    <span>Upward / downward</span>
                    <small>
                      {thresholdCrossings.up} / {thresholdCrossings.down}
                    </small>
                  </div>
                  <div className="site-row">
                    <span>Inter-model spread</span>
                    <small>NOT ESTIMABLE · 1 MODEL</small>
                  </div>
                  <div className="site-row">
                    <span>Observed verification</span>
                    <small>NO MATCHED OBSERVATIONS</small>
                  </div>
                </div>
                <div className="notice">
                  <strong>ANALYTICAL LIMIT</strong>Revision magnitude describes
                  forecast change; it does not measure forecast quality. The
                  configured threshold is not a maritime safety classification.
                </div>
              </section>
            </aside>
          </div>
          <div className="source-line">
            Data:{" "}
            <a href="https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily">
              Sri Lanka Fisheries Weather Daily
            </a>{" "}
            · Open-Meteo (ERA5 and ECMWF) · CC BY 4.0. Snapshot-date
            reconstruction; no publication timestamps supplied.
          </div>
        </div>
      </section>
    </main>
  );
}
