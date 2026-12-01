"use client";

import { useMemo, useState } from "react";

type RecordPoint = {
  forecast_id: string;
  snapshot_date: string;
  lead_days: number;
  wave_height_max_m: number | null;
  wave_period_max_s: number | null;
};
type Bar = {
  label: string;
  date: string;
  from: number;
  to: number;
  change: number;
  valueAfter: number;
  gap: number;
  forecastId: string;
  total: boolean;
};

const fmt = (value: number) => value.toFixed(2);

export default function ForecastWaterfall({
  history,
  targetDate,
}: {
  history: RecordPoint[];
  targetDate: string;
}) {
  const [variable, setVariable] = useState<
    "wave_height_max_m" | "wave_period_max_s"
  >("wave_height_max_m");
  const [threshold, setThreshold] = useState(1.5);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const unit = variable === "wave_height_max_m" ? "m" : "s";
  const bars = useMemo(() => {
    const points = history
      .filter((row) => row.lead_days >= 0 && row[variable] !== null)
      .slice()
      .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
    if (!points.length) return [];
    const first = points[0];
    const firstValue = first[variable] as number;
    const result: Bar[] = [
      {
        label: "Initial",
        date: first.snapshot_date,
        from: 0,
        to: firstValue,
        change: firstValue,
        valueAfter: firstValue,
        gap: 0,
        forecastId: first.forecast_id,
        total: true,
      },
    ];
    for (let index = 1; index < points.length; index++) {
      const previous = points[index - 1];
      const current = points[index];
      const before = previous[variable] as number;
      const after = current[variable] as number;
      const change = after - before;
      const gap = Math.round(
        (Date.parse(`${current.snapshot_date}T00:00:00Z`) -
          Date.parse(`${previous.snapshot_date}T00:00:00Z`)) /
          86_400_000,
      );
      result.push({
        label: `${change > 0 ? "+" : ""}${fmt(change)}`,
        date: current.snapshot_date,
        from: Math.min(before, after),
        to: Math.max(before, after),
        change,
        valueAfter: after,
        gap,
        forecastId: current.forecast_id,
        total: false,
      });
    }
    const last = points.at(-1)!;
    const lastValue = last[variable] as number;
    result.push({
      label: "Latest",
      date: last.snapshot_date,
      from: 0,
      to: lastValue,
      change: lastValue,
      valueAfter: lastValue,
      gap: 0,
      forecastId: last.forecast_id,
      total: true,
    });
    return result;
  }, [history, variable]);
  const extent = Math.max(
    threshold,
    ...bars.flatMap((bar) => [bar.from, bar.to]),
    0.1,
  );
  const selected =
    selectedIndex === null ? null : (bars[selectedIndex] ?? null);
  const chart = { left: 42, right: 658, top: 27, bottom: 188 };
  const y = (value: number) =>
    chart.bottom - (value / extent) * (chart.bottom - chart.top);
  const step = bars.length ? (chart.right - chart.left) / bars.length : 0;
  const width = Math.min(34, step * 0.58);

  return (
    <section
      className="panel waterfall-panel"
      aria-labelledby="waterfall-title"
    >
      <div className="panel-head">
        <div>
          <span className="panel-kicker">CUMULATIVE SNAPSHOT CHANGE</span>
          <div className="panel-title" id="waterfall-title">
            Forecast revision waterfall · {targetDate}
          </div>
        </div>
        <div className="waterfall-controls">
          <label>
            VARIABLE
            <select
              aria-label="Waterfall variable"
              value={variable}
              onChange={(event) =>
                setVariable(event.target.value as typeof variable)
              }
            >
              <option value="wave_height_max_m">Wave height · m</option>
              <option value="wave_period_max_s">Wave period · s</option>
            </select>
          </label>
          <label>
            REFERENCE THRESHOLD
            <input
              aria-label="Waterfall threshold"
              type="number"
              min="0"
              step="0.1"
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
            />
          </label>
        </div>
      </div>
      {!bars.length ? (
        <div className="empty-state">
          No eligible archived forecast values for this target and variable.
        </div>
      ) : (
        <>
          <div className="waterfall-chart">
            <svg
              viewBox="0 0 680 226"
              role="img"
              aria-label={`${unit === "m" ? "Wave height" : "Wave period"} revision waterfall for ${targetDate}`}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
                <g key={fraction}>
                  <line
                    x1={chart.left}
                    x2={chart.right}
                    y1={y(extent * fraction)}
                    y2={y(extent * fraction)}
                    stroke="#243b47"
                    strokeDasharray="2 5"
                  />
                  <text
                    x="7"
                    y={y(extent * fraction) + 3}
                    fill="#8da8b9"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {fmt(extent * fraction)}
                  </text>
                </g>
              ))}
              {threshold <= extent && (
                <g>
                  <line
                    x1={chart.left}
                    x2={chart.right}
                    y1={y(threshold)}
                    y2={y(threshold)}
                    stroke="#f4be62"
                    strokeDasharray="5 4"
                  />
                  <text
                    x={chart.right - 2}
                    y={y(threshold) - 5}
                    textAnchor="end"
                    fill="#f4be62"
                    fontSize="9"
                  >
                    REFERENCE {fmt(threshold)} {unit}
                  </text>
                </g>
              )}
              {bars.map((bar, index) => {
                const x = chart.left + step * index + (step - width) / 2;
                const top = y(bar.to);
                const bottom = y(bar.from);
                const height = Math.max(2, bottom - top);
                const color = bar.total
                  ? "#39dcc4"
                  : bar.change >= 0
                    ? "#ff8b70"
                    : "#57b8ff";
                const isSelected = selectedIndex === index;
                return (
                  <g
                    key={`${bar.forecastId}-${index}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${bar.total ? bar.label : `${bar.change > 0 ? "Increase" : bar.change < 0 ? "Decrease" : "No change"} ${fmt(Math.abs(bar.change))} ${unit}`}, ${bar.date}${bar.gap ? `, ${bar.gap} day snapshot gap` : ""}`}
                    onClick={() => setSelectedIndex(index)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedIndex(index);
                      }
                    }}
                  >
                    <title>
                      {bar.total
                        ? `${bar.label} forecast: ${fmt(bar.to)} ${unit}`
                        : `Revision ${bar.change > 0 ? "+" : ""}${fmt(bar.change)} ${unit}; ${bar.gap} calendar day${bar.gap === 1 ? "" : "s"} between snapshots`}
                    </title>
                    <rect
                      x={x}
                      y={top}
                      width={width}
                      height={height}
                      fill={color}
                      fillOpacity={isSelected ? 1 : 0.78}
                      stroke={isSelected ? "#edf5fa" : "none"}
                      strokeWidth="1.5"
                    />
                    <text
                      x={x + width / 2}
                      y="207"
                      textAnchor="middle"
                      fill={isSelected ? "#edf5fa" : "#8da8b9"}
                      fontSize="8"
                      fontFamily="monospace"
                    >
                      {index === 0 || index === bars.length - 1
                        ? bar.label.toUpperCase()
                        : bar.date.slice(5)}
                    </text>
                    {!bar.total && index < bars.length - 2 && (
                      <line
                        x1={x + width}
                        x2={x + step}
                        y1={y(bar.change >= 0 ? bar.to : bar.from)}
                        y2={y(bar.change >= 0 ? bar.to : bar.from)}
                        stroke="#55717e"
                        strokeDasharray="2 3"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="waterfall-detail" aria-live="polite">
            {selected ? (
              <>
                <strong>
                  {selected.total
                    ? `${selected.label} forecast`
                    : `Revision ${selected.change > 0 ? "+" : ""}${fmt(selected.change)} ${unit}`}
                </strong>
                <span>
                  {selected.date} · source row {selected.forecastId}
                  {selected.gap
                    ? ` · ${selected.gap} calendar day snapshot gap`
                    : ""}{" "}
                  · cumulative value {fmt(selected.valueAfter)} {unit}
                </span>
              </>
            ) : (
              <span>
                Select a bar to inspect its source snapshot and value.
              </span>
            )}
            <b>Initial + signed revisions = latest</b>
          </div>
          <div className="matrix-note">
            Only archived values are shown. Each revision spans the listed
            available snapshots; date gaps are disclosed and no missing run is
            interpolated. The threshold is an analytical reference, not a safety
            classification.
          </div>
        </>
      )}
    </section>
  );
}
