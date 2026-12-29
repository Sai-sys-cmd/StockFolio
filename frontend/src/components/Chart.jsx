import { useMemo, useState } from "react";
import { resample } from "../engraving.js";
import { formatDollars, formatPrice, formatWholeDollars } from "../format.js";
import { niceTicks, pickTicks, RANGES } from "../ranges.js";
import { useWidth } from "../useWidth.js";
import Engraving from "./Engraving.jsx";

const AXIS_HEIGHT = 28;
const GUTTER = 62;

// leaves room under the lowest point so theres always some engraving to see
const FLOOR = 0.18;
const CEILING = 0.94;

export default function Chart({ points, range, name, compare = false, height = 320 }) {
  const [box, width] = useWidth();
  const [active, setActive] = useState(null);

  const canCompare = compare && points[0]?.benchmark != null;
  const { shape, overlay, low, high } = useMemo(() => {
    const values = points.map((p) => p.value);
    const others = canCompare ? points.map((p) => p.benchmark) : [];
    const low = Math.min(...values, ...others);
    const high = Math.max(...values, ...others);
    const toHeight = (v) => (high === low ? 0.5 : FLOOR + ((v - low) / (high - low)) * (CEILING - FLOOR));
    return {
      low, high,
      shape: resample(values.map(toHeight)),
      overlay: canCompare ? resample(others.map(toHeight)) : null,
    };
  }, [points, canCompare]);

  const plotWidth = Math.max(width - GUTTER, 0);
  const plotHeight = height - AXIS_HEIGHT;
  const xOf = (i) => (points.length > 1 ? (i / (points.length - 1)) * plotWidth : 0);
  const yOf = (v) => plotHeight * (1 - (high === low ? 0.5 : FLOOR + ((v - low) / (high - low)) * (CEILING - FLOOR)));

  const labels = RANGES[range];
  const point = points[active]; // undefined once a shorter range loads, which just hides the pointer
  const last = points.length - 1;

  const followPointer = (e) => {
    const { left } = e.currentTarget.getBoundingClientRect();
    const at = Math.round(((e.clientX - left) / plotWidth) * last);
    setActive(Math.min(Math.max(at, 0), last));
  };
  const followKeys = (e) => {
    const from = active ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(Math.max(to, 0), last));
  };

  const described = point || points[last];

  return (
    <div
      ref={box} className="chart" style={{ height }}
      role="slider" tabIndex={0} aria-label={`${name}, use the arrow keys to move through time`}
      aria-valuemin={0} aria-valuemax={last} aria-valuenow={active ?? last}
      aria-valuetext={`${labels.full(described.date)}, ${formatDollars(described.value)}`}
      onPointerMove={followPointer} onPointerDown={followPointer} onPointerLeave={() => setActive(null)}
      onKeyDown={followKeys} onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true">
          <Engraving shape={shape} overlay={overlay} width={plotWidth} height={plotHeight} />
          <g className="chart-labels">
            {niceTicks(low, high, height > 250 ? 4 : 3).map((v) => (
              <text key={v} x={width} y={yOf(v)} dy="0.35em" textAnchor="end">
                {high < 100 ? formatPrice(v) : formatWholeDollars(v)}
              </text>
            ))}
            {pickTicks(points, labels.tick, plotWidth / 80).map(({ i, label }) => (
              <text key={i} x={xOf(i)} y={height - 6} textAnchor={xOf(i) < 24 ? "start" : xOf(i) > plotWidth - 24 ? "end" : "middle"}>
                {label}
              </text>
            ))}
          </g>
          {point && (
            <g>
              <line x1={xOf(active)} x2={xOf(active)} y1="0" y2={plotHeight} stroke="var(--field-ink)" />
              {canCompare && <circle cx={xOf(active)} cy={yOf(point.benchmark)} r="5" fill="var(--field-compare)" />}
              <circle cx={xOf(active)} cy={yOf(point.value)} r="6" fill="var(--field-ink)" stroke="var(--field)" strokeWidth="2" />
            </g>
          )}
        </svg>
      )}
      {point && (
        <div className={xOf(active) > plotWidth / 2 ? "chart-tip left" : "chart-tip"} style={{ left: xOf(active) }}>
          <span>{labels.full(point.date)}</span>
          <strong>{formatDollars(point.value)}</strong>
          {canCompare && <span>S&amp;P 500 {formatDollars(point.benchmark)}</span>}
        </div>
      )}
    </div>
  );
}

export function RangePicker({ value, onChange }) {
  return (
    <div className="ranges" role="group" aria-label="Time range">
      {Object.keys(RANGES).map((r) => (
        <button key={r} type="button" aria-pressed={r === value} onClick={() => onChange(r)}>
          {r === "ALL" ? "All" : r}
        </button>
      ))}
    </div>
  );
}
