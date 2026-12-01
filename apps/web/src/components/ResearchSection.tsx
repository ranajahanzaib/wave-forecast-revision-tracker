"use client";

import type { Site } from "@/components/HarbourMap";
import HarbourMap from "@/components/HarbourMap";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
const titles: Record<string, string> = {
  revisions: "Revision event explorer",
  stability: "Forecast stability",
  "lead-time": "Lead-time analysis",
  models: "Model comparison",
  harbours: "Harbour network",
  thresholds: "Threshold analysis",
  verification: "Forecast verification",
  "data-explorer": "Data explorer",
  sources: "Sources & coverage",
};
const definitions: Record<string, string> = {
  revisions:
    "Consecutive available forecast snapshots for the same harbour, model, target date and variable. Gap-spanning transitions remain identified.",
  stability:
    "Descriptive revision magnitude across the available forecast archive. Stability is not accuracy and no universal model score is reported.",
  "lead-time":
    "Revision magnitude is grouped by the current snapshot lead. Each plotted value reports its transition count.",
  models:
    "Model differences require overlapping forecasts from multiple operational models; comparisons depend on available source overlap.",
  harbours:
    "Verified harbour locations and record coverage discovered from upstream metadata.",
  thresholds:
    "Thresholds are hypothetical analytical scenarios. They are not validated maritime safety classifications.",
  verification:
    "Independent forecast verification requires compatible observations matched by time, location and measurement type.",
  "data-explorer":
    "Filtered operational forecast records with source revision and snapshot-based lead time.",
  sources:
    "Source provenance, units, licensing and release scope for the active archive.",
};
function endpoint(
  section: string,
  param: string,
  thresholdVar: string,
  offset: number,
) {
  switch (section) {
    case "revisions":
      return `${API}/revisions/events?variable=wave_height_max_m&limit=180&min_abs_revision=${param}`;
    case "stability":
      return `${API}/stability`;
    case "lead-time":
      return `${API}/lead-time?variable=wave_height_max_m`;
    case "models":
      return `${API}/models`;
    case "harbours":
      return `${API}/sites`;
    case "thresholds":
      return `${API}/thresholds/analysis?threshold=${param}&variable=${thresholdVar}`;
    case "verification":
      return `${API}/verification/availability`;
    case "data-explorer":
      return `${API}/forecasts?limit=100&offset=${offset}`;
    case "sources":
      return `${API}/dataset`;
    default:
      return `${API}/dataset`;
  }
}
function display(v: unknown) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
export default function ResearchSection({ section }: { section: string }) {
  const title = titles[section] ?? "Research workspace";
  const [param, setParam] = useState(section === "thresholds" ? "1.5" : "0.25");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [thresholdVar, setThresholdVar] = useState("wave_height_max_m");
  const requestKey = `${section}|${param}|${thresholdVar}|${offset}`;
  const [result, setResult] = useState<{
    key: string;
    data: Record<string, unknown>;
    error: string;
  }>({ key: "", data: {}, error: "" });
  const loading = result.key !== requestKey;
  const data = useMemo(() => (loading ? {} : result.data), [loading, result]);
  const error = loading ? "" : result.error;
  useEffect(() => {
    const c = new AbortController();
    fetch(endpoint(section, param, thresholdVar, offset), { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw new Error("API request failed");
        return r.json();
      })
      .then((x) => setResult({ key: requestKey, data: x, error: "" }))
      .catch((e) => {
        if (e.name !== "AbortError")
          setResult({
            key: requestKey,
            data: {},
            error:
              "Connect the WaveTrace API to read the archived forecast data.",
          });
      });
    return () => c.abort();
  }, [requestKey, section, param, thresholdVar, offset]);
  const rows = useMemo(() => {
    const candidates =
      data.data ??
      data.models ??
      data.sites ??
      data.snapshots ??
      data.history ??
      [];
    return (Array.isArray(candidates) ? candidates : []).filter(
      (r: Record<string, unknown>) =>
        !search ||
        JSON.stringify(r).toLowerCase().includes(search.toLowerCase()),
    ) as Record<string, unknown>[];
  }, [data, search]);
  const columns = useMemo(
    () =>
      Array.from(new Set(rows.flatMap((row) => Object.keys(row)))).slice(0, 8),
    [rows],
  );
  const sites = section === "harbours";
  const events = section === "revisions";
  const threshold = section === "thresholds";
  const explorer = section === "data-explorer";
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
          {[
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
          ].map(([n, u, i]) => (
            <Link
              key={u}
              href={u}
              className={u === `/${section}` ? "active" : ""}
            >
              <span>{i}</span>
              {n}
            </Link>
          ))}
        </nav>
        <div className="rail-bottom">
          <strong>WAVETRACE SOURCE</strong>Sri Lanka Fisheries Weather Daily
          <br />
          Open-Meteo · CC BY 4.0
        </div>
      </aside>
      <section className="main-workspace">
        <header className="topbar">
          <div className="crumb">
            WAVETRACE <span> / </span> <b>{section.toUpperCase()}</b>
          </div>
          <div className="top-status">
            <span className="status-indicator">
              <i /> SOURCE ARCHIVE
            </span>
            <Link className="release-chip" href="/observatory">
              OBSERVATORY ↗
            </Link>
          </div>
        </header>
        <div className="workspace-body research-page">
          <div className="page-heading">
            <div>
              <span className="micro-label">
                MARINE FORECAST INTELLIGENCE / ANALYTICAL VIEW
              </span>
              <h1>{title}</h1>
              <p>
                {definitions[section] ??
                  "Explore the source dataset and its analytical provenance."}
              </p>
            </div>
          </div>
          {(events || threshold || explorer) && (
            <div className="research-controls">
              {threshold && (
                <label>
                  VARIABLE
                  <select
                    aria-label="Threshold variable"
                    value={thresholdVar}
                    onChange={(e) => {
                      setThresholdVar(e.target.value);
                    }}
                  >
                    <option value="wave_height_max_m">Wave height · m</option>
                    <option value="wave_period_max_s">Wave period · s</option>
                  </select>
                </label>
              )}
              <label>
                {events
                  ? "MINIMUM REVISION (m)"
                  : threshold
                    ? `THRESHOLD (${thresholdVar === "wave_period_max_s" ? "s" : "m"})`
                    : "SEARCH RECORDS"}
                {explorer ? (
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter this page"
                  />
                ) : (
                  <input
                    type="number"
                    min="0"
                    step="0.05"
                    value={param}
                    onChange={(e) => {
                      setParam(e.target.value);
                    }}
                  />
                )}
              </label>
              {events && (
                <p>
                  Event threshold is a filter on measured absolute change; it is
                  not an alert about an observed ocean event.
                </p>
              )}
            </div>
          )}
          {error && <div className="error-state">{error}</div>}
          {loading && (
            <div className="panel empty-state">
              Loading source-backed analysis…
            </div>
          )}
          {!loading && !error && (
            <>
              {sites && <HarbourMap sites={rows as unknown as Site[]} />}
              {section === "stability" && (
                <div className="stat-row">
                  <div className="stat-item">
                    <span>ELIGIBLE HEIGHT TRANSITIONS</span>
                    <strong>{display(data.revision_count)}</strong>
                  </div>
                  <div className="stat-item">
                    <span>MEAN ABS. REVISION</span>
                    <strong>
                      {typeof data.mean_absolute_revision === "number"
                        ? data.mean_absolute_revision.toFixed(3)
                        : "—"}
                      <small>m</small>
                    </strong>
                  </div>
                  <div className="stat-item">
                    <span>LARGEST ABS. REVISION</span>
                    <strong>
                      {typeof data.maximum_absolute_revision === "number"
                        ? data.maximum_absolute_revision.toFixed(2)
                        : "—"}
                      <small>m</small>
                    </strong>
                  </div>
                  <div className="stat-item">
                    <span>FORECAST ACCURACY</span>
                    <strong>UNVERIFIED</strong>
                  </div>
                </div>
              )}
              {threshold && (
                <div className="stat-row">
                  <div className="stat-item">
                    <span>THRESHOLD</span>
                    <strong>
                      {display(data.threshold)}
                      <small>{display(data.unit)}</small>
                    </strong>
                  </div>
                  <div className="stat-item">
                    <span>UPWARD CROSSINGS</span>
                    <strong>{display(data.upward_crossings)}</strong>
                  </div>
                  <div className="stat-item">
                    <span>DOWNWARD CROSSINGS</span>
                    <strong>{display(data.downward_crossings)}</strong>
                  </div>
                  <div className="stat-item">
                    <span>INTERPRETATION</span>
                    <strong>SCENARIO ONLY</strong>
                  </div>
                </div>
              )}
              {section === "models" && (
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <span className="panel-kicker">
                        DISCOVERED OPERATIONAL MODELS
                      </span>
                      <div className="panel-title">Coverage by model</div>
                    </div>
                    <span className="panel-meta">
                      {display(
                        data.models && Array.isArray(data.models)
                          ? data.models.length
                          : 0,
                      )}{" "}
                      model(s)
                    </span>
                  </div>
                  <div className="empty-state">
                    {Array.isArray(data.models) && data.models.length === 1
                      ? `Only ${String(data.models[0])} is present in this source release; pairwise disagreement and comparative stability cannot be estimated.`
                      : "Model coverage is not available."}
                  </div>
                </div>
              )}
              {section === "verification" && (
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <span className="panel-kicker">
                        INDEPENDENT OBSERVATION MATCHING
                      </span>
                      <div className="panel-title">
                        Verification availability
                      </div>
                    </div>
                    <span className="panel-meta">NO MATCHED SAMPLES</span>
                  </div>
                  <div className="empty-state">
                    <strong>
                      Accuracy metrics are unavailable for this release.
                    </strong>
                    <br />
                    {display(data.reason)}
                    <br />
                    <br />A CSV or Parquet observation import adapter is
                    documented in the repository; no observations or accuracy
                    values are fabricated.
                  </div>
                </div>
              )}
              {(sites || events || explorer || section === "lead-time") && (
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <span className="panel-kicker">
                        {sites
                          ? "LOCATION CATALOGUE"
                          : events
                            ? "CHANGE EVENTS"
                            : explorer
                              ? "OPERATIONAL FORECAST ROWS"
                              : "REVISION BY CURRENT LEAD"}
                      </span>
                      <div className="panel-title">
                        {sites
                          ? "Harbours discovered from source metadata"
                          : events
                            ? "Largest eligible forecast revisions"
                            : explorer
                              ? "Filtered source records"
                              : "Lead-time transition summary"}
                      </div>
                    </div>
                    <span className="panel-meta">
                      {display(
                        data.total ?? data.eligible_revisions ?? rows.length,
                      )}{" "}
                      records
                    </span>
                  </div>
                  {rows.length === 0 ? (
                    <div className="empty-state">
                      No records are available for this view.
                    </div>
                  ) : (
                    <div className="research-table-wrap">
                      <table className="research-table">
                        <thead>
                          <tr>
                            {sites && <th>HARBOUR</th>}
                            {columns.map((c) => (
                              <th key={c}>
                                {c.replaceAll("_", " ").toUpperCase()}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r, i) => (
                            <tr
                              key={String(
                                r.site_id ??
                                  r.forecast_id ??
                                  r.snapshot_date ??
                                  i,
                              )}
                            >
                              {sites && (
                                <td>
                                  <Link
                                    className="table-link"
                                    href={`/harbours/${String(r.site_id)}`}
                                  >
                                    {display(r.name ?? r.site_id)}
                                  </Link>
                                </td>
                              )}
                              {columns.map((c) => (
                                <td key={c}>{display(r[c])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {explorer && (
                    <div className="table-footer">
                      <span>
                        Showing {Math.min(offset + 1, Number(data.total ?? 0))}–
                        {Math.min(offset + 100, Number(data.total ?? 0))} of{" "}
                        {Number(data.total ?? 0).toLocaleString()} source rows ·
                        page {Math.floor(offset / 100) + 1}
                      </span>
                      <div>
                        <a
                          className="method-link"
                          href={`${API}/forecasts?limit=100&offset=${offset}&format=csv`}
                        >
                          Export this page · CSV ↗
                        </a>
                        <button
                          className="reset-filter"
                          disabled={offset === 0}
                          onClick={() => setOffset(Math.max(0, offset - 100))}
                        >
                          PREVIOUS
                        </button>
                        <button
                          className="reset-filter"
                          disabled={offset + 100 >= Number(data.total ?? 0)}
                          onClick={() => setOffset(offset + 100)}
                        >
                          NEXT
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {section === "sources" && (
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <span className="panel-kicker">REPRODUCIBLE RELEASE</span>
                      <div className="panel-title">
                        Source and measurement semantics
                      </div>
                    </div>
                  </div>
                  <div className="method-block" style={{ padding: 20 }}>
                    <h2>Upstream release</h2>
                    <p>
                      <a
                        className="method-link"
                        href="https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily"
                      >
                        Sri Lanka Fisheries Weather Daily
                      </a>
                      <br />
                      Commit {display(data.dataset_release)} · CC BY 4.0
                      <br />
                      Publisher attribution: data sourced from Open-Meteo (ERA5
                      and ECMWF).
                    </p>
                  </div>
                  <div className="method-block" style={{ padding: 20 }}>
                    <h2>Fields and units</h2>
                    <p>
                      Daily maximum wave height in metres; daily maximum wave
                      period in seconds; dominant wave direction in degrees.
                      Open-Meteo reports wave directions as the direction waves
                      come from, clockwise from north.
                    </p>
                  </div>
                  <div className="method-block" style={{ padding: 20 }}>
                    <h2>Coverage boundary</h2>
                    <p>
                      {display(data.records)} forecast rows,{" "}
                      {display(data.snapshot_count)} snapshot dates,{" "}
                      {display(data.site_count)} sites and{" "}
                      {display(data.model_count)} operational model. Reanalysis
                      and recent estimates are kept outside the operational
                      forecast archive.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
          <div className="source-line">
            Source:{" "}
            <a href="https://huggingface.co/datasets/tharinduperera/sl-fisheries-weather-daily">
              Sri Lanka Fisheries Weather Daily
            </a>{" "}
            · CC BY 4.0 · Snapshot-date based historical reconstruction.
          </div>
        </div>
      </section>
    </main>
  );
}
