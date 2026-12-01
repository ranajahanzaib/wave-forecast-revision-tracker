"use client";

import type {
  GeoJSONSource as GeoJSONSourceType,
  Map as MapLibreMapType,
} from "maplibre-gl";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

export type Site = {
  site_id: string;
  name: string;
  latitude: number;
  longitude: number;
  records: number;
};
type SiteMetric = Site & {
  value: number;
  sample_count: number;
  forecast_records: number;
};
type MetricKey =
  | "wave_height_max_m"
  | "mean_absolute_revision"
  | "threshold_crossings";
type FeatureProperties = {
  site_id: string;
  name: string;
  value: number;
  sample_count: number;
  unit: string;
};

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
const metricLabels: Record<MetricKey, string> = {
  wave_height_max_m: "Latest wave height",
  mean_absolute_revision: "Mean absolute revision",
  threshold_crossings: "Threshold crossings",
};
const units: Record<MetricKey, string> = {
  wave_height_max_m: "m",
  mean_absolute_revision: "m",
  threshold_crossings: "crossings",
};

export default function HarbourMap({ sites }: { sites: Site[] }) {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMapType | null>(null);
  const sitesRef = useRef(sites);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [metric, setMetric] = useState<MetricKey>("wave_height_max_m");
  const [targetDate, setTargetDate] = useState("all");
  const [threshold, setThreshold] = useState(1.5);
  const [targetDates, setTargetDates] = useState<string[]>([]);
  const [dateError, setDateError] = useState("");
  const [selected, setSelected] = useState<SiteMetric | null>(null);
  const [metricResult, setMetricResult] = useState<{
    key: string;
    values: SiteMetric[];
    error: string;
  }>({ key: "", values: [], error: "" });
  const numberFormat = useMemo(
    () => new Intl.NumberFormat("en", { maximumFractionDigits: 2 }),
    [],
  );
  const requestKey = `${metric}|${targetDate}|${threshold}`;
  const loading = metricResult.key !== requestKey;
  const values = useMemo(
    () => (loading ? [] : metricResult.values),
    [loading, metricResult.values],
  );
  const error = dateError || (loading ? "" : metricResult.error);

  useEffect(() => {
    sitesRef.current = sites;
  }, [sites]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API}/dataset`, { signal: controller.signal })
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Coverage is unavailable")),
      )
      .then((coverage) =>
        setTargetDates(
          Array.isArray(coverage.target_dates) ? coverage.target_dates : [],
        ),
      )
      .catch((cause: unknown) => {
        if (!(cause instanceof Error) || cause.name !== "AbortError")
          setDateError("Could not load the available target dates.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let instance: MapLibreMapType | null = null;
    void import("maplibre-gl")
      .then(({ Map, NavigationControl, setWorkerUrl }) => {
        if (cancelled || !mapElement.current) return;
        setWorkerUrl(
          new URL(
            "maplibre-gl/dist/maplibre-gl-worker.mjs",
            import.meta.url,
          ).toString(),
        );
        instance = new Map({
          container: mapElement.current,
          style: "https://tiles.openfreemap.org/styles/dark",
          center: [80.65, 7.85],
          zoom: 5.2,
          minZoom: 4,
          maxZoom: 13,
          attributionControl: { compact: true },
          maxBounds: [
            [72, -2],
            [90, 16],
          ],
        });
        map.current = instance;
        instance.addControl(
          new NavigationControl({ showCompass: false }),
          "top-right",
        );
        instance.on("load", () => {
          if (!instance) return;
          instance.fitBounds(
            [
              [79.3, 5.6],
              [81.6, 10.1],
            ],
            { padding: 36, animate: false },
          );
          instance.addSource("harbour-metrics", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          instance.addLayer({
            id: "harbour-metric-circles",
            type: "circle",
            source: "harbour-metrics",
            paint: {
              "circle-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                5,
                5.5,
                10,
                10,
              ],
              "circle-color": "#39dcc4",
              "circle-opacity": 0.88,
              "circle-stroke-color": "#e7f5f8",
              "circle-stroke-width": 1.25,
            },
          });
          instance.addLayer({
            id: "harbour-labels",
            type: "symbol",
            source: "harbour-metrics",
            layout: {
              "text-field": ["get", "site_id"],
              "text-size": 10,
              "text-offset": [0, 1.2],
              "text-allow-overlap": false,
            },
            paint: {
              "text-color": "#c6d8dd",
              "text-halo-color": "#07121b",
              "text-halo-width": 1.2,
            },
          });
          instance.on("click", "harbour-metric-circles", (event) => {
            const properties = event.features?.[0]?.properties as
              | FeatureProperties
              | undefined;
            if (!properties) return;
            const site = sitesRef.current.find(
              (candidate) => candidate.site_id === properties.site_id,
            );
            if (site)
              setSelected({
                ...site,
                value: Number(properties.value),
                sample_count: Number(properties.sample_count),
                forecast_records: site.records,
              });
          });
          instance.on("mouseenter", "harbour-metric-circles", () => {
            instance!.getCanvas().style.cursor = "pointer";
          });
          instance.on("mouseleave", "harbour-metric-circles", () => {
            instance!.getCanvas().style.cursor = "";
          });
          setMapReady(true);
        });
        instance.on("error", () => {
          if (!cancelled)
            setMapError(
              "The basemap could not be reached. Harbour values remain available in the location list.",
            );
        });
      })
      .catch(() => {
        if (!cancelled)
          setMapError(
            "The map renderer could not be loaded. Harbour values remain available in the location list.",
          );
      });
    return () => {
      cancelled = true;
      instance?.remove();
      if (map.current === instance) map.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ metric, threshold: String(threshold) });
    if (targetDate !== "all") query.set("target_date", targetDate);
    fetch(`${API}/sites/metrics?${query}`, { signal: controller.signal })
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Harbour metric request failed")),
      )
      .then((payload) => {
        if (controller.signal.aborted) return;
        setMetricResult({
          key: requestKey,
          values: Array.isArray(payload.data) ? payload.data : [],
          error: "",
        });
      })
      .catch((cause: unknown) => {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setMetricResult({
          key: requestKey,
          values: [],
          error:
            "Could not calculate this harbour metric from the active forecast release.",
        });
      });
    return () => controller.abort();
  }, [metric, targetDate, threshold, requestKey]);

  useEffect(() => {
    if (!mapReady || !map.current) return;
    const source = map.current.getSource("harbour-metrics") as
      | GeoJSONSourceType
      | undefined;
    if (!source) return;
    const features = values.map((site) => ({
      type: "Feature" as const,
      geometry: {
        type: "Point" as const,
        coordinates: [site.longitude, site.latitude] as [number, number],
      },
      properties: {
        site_id: site.site_id,
        name: site.name,
        value: site.value,
        sample_count: site.sample_count,
        unit: units[metric],
      },
    }));
    source.setData({ type: "FeatureCollection", features });
    if (features.length) {
      const available = values
        .map((site) => site.value)
        .filter(Number.isFinite);
      const low = Math.min(...available);
      const high = Math.max(...available);
      const middle = low === high ? low + 0.001 : (low + high) / 2;
      const upper = low === high ? low + 0.002 : high;
      map.current.setPaintProperty("harbour-metric-circles", "circle-color", [
        "interpolate",
        ["linear"],
        ["get", "value"],
        low,
        "#4285ff",
        middle,
        "#39dcc4",
        upper,
        "#ff8b70",
      ]);
    }
  }, [mapReady, metric, values]);

  const metricById = new Map(values.map((site) => [site.site_id, site]));
  return (
    <section
      className="panel harbour-map-panel"
      aria-labelledby="harbour-map-title"
    >
      <div className="panel-head harbour-map-header">
        <div>
          <span className="panel-kicker">GEOSPATIAL HARBOUR INTELLIGENCE</span>
          <div className="panel-title" id="harbour-map-title">
            Forecast conditions across Sri Lanka
          </div>
        </div>
        <div className="harbour-map-controls">
          <label>
            MAP METRIC
            <select
              aria-label="Harbour map metric"
              value={metric}
              onChange={(event) => setMetric(event.target.value as MetricKey)}
            >
              {Object.entries(metricLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            TARGET DATE
            <select
              aria-label="Harbour map target date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
            >
              <option value="all">All available targets</option>
              {targetDates.map((date) => (
                <option key={date} value={date}>
                  {date}
                </option>
              ))}
            </select>
          </label>
          {metric === "threshold_crossings" && (
            <label>
              HEIGHT THRESHOLD
              <input
                aria-label="Map wave-height threshold"
                type="number"
                min="0"
                step="0.1"
                value={threshold}
                onChange={(event) => setThreshold(Number(event.target.value))}
              />
            </label>
          )}
        </div>
      </div>
      {(loading || error || mapError) && (
        <div
          className={
            error
              ? "error-state harbour-map-status"
              : "matrix-note harbour-map-status"
          }
          role={error ? "alert" : "status"}
        >
          {error || mapError || "Calculating site-level map values…"}
        </div>
      )}
      <div className="harbour-map-layout">
        <div
          className="harbour-map-canvas"
          ref={mapElement}
          data-map-ready={mapReady}
          aria-label="Interactive map of Sri Lankan fishing harbours"
        />
        <aside className="harbour-map-inspector">
          <span className="panel-kicker">
            {metricLabels[metric].toUpperCase()}
          </span>
          {selected ? (
            <>
              <h3>{selected.name}</h3>
              <div className="map-selected-value">
                {numberFormat.format(selected.value)}{" "}
                <small>{units[metric]}</small>
              </div>
              <p>
                {selected.sample_count.toLocaleString()}{" "}
                {metric === "wave_height_max_m"
                  ? "target histories"
                  : metric === "mean_absolute_revision"
                    ? "forecast transitions"
                    : "threshold events"}{" "}
                · {selected.forecast_records.toLocaleString()} forecast rows
              </p>
              <Link
                className="method-link"
                href={`/harbours/${selected.site_id}`}
              >
                Open harbour profile →
              </Link>
            </>
          ) : (
            <p>
              Select a harbour marker to inspect its measured value, denominator
              and profile.
            </p>
          )}
          <div className="map-scale">
            <span>LOW</span>
            <i />
            <span>HIGH</span>
          </div>
          <p className="map-attribution">
            Basemap: OpenFreeMap · OpenMapTiles · OpenStreetMap. Marker values
            use the active source release; the basemap does not represent
            forecast water fields.
          </p>
        </aside>
      </div>
      <div
        className="harbour-map-list"
        aria-label="Harbour locations and mapped values"
      >
        {sites.map((site) => {
          const value = metricById.get(site.site_id);
          return (
            <button
              key={site.site_id}
              className={selected?.site_id === site.site_id ? "selected" : ""}
              onClick={() => value && setSelected(value)}
              disabled={!value}
            >
              <span>
                <strong>{site.name}</strong>
                <small>
                  {site.site_id} · {site.records.toLocaleString()} forecast rows
                </small>
              </span>
              <b>
                {value
                  ? `${numberFormat.format(value.value)} ${units[metric]}`
                  : "—"}
              </b>
            </button>
          );
        })}
      </div>
    </section>
  );
}
