import { useEffect, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { getHistory } from "../api.js";
import { formatDollars, formatWholeDollars } from "../format.js";

const COLORS = ["#4C6EF5", "#38A3A5", "#D9A441", "#C7594C", "#8977B5", "#5C8374", "#B08968", "#748CAB"];
const RANGES = ["1D", "1W", "1M", "3M", "1Y", "ALL"];
const tooltipProps = {
  contentStyle: { background: "#1a1d27", border: "1px solid #2c313f", borderRadius: 8 },
  labelStyle: { color: "#8b93a7" },
  itemStyle: { color: "#e5e7eb" },
};

// animations are off on every chart, otherwise they replay each time the prices refresh
function PieCard({ title, slices }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const data = slices.map((s, i) => ({ ...s, fill: COLORS[i % COLORS.length] }));
  // labels on tiny slices just pile up on top of each other, those are still in the tooltip
  const label = ({ value }) => (value / total > 0.03 ? formatWholeDollars(value) : null);

  return (
    <section className="card">
      <h2>{title}</h2>
      <ResponsiveContainer width="100%" height={300}>
        <PieChart margin={{ top: 30, right: 30, bottom: 10, left: 30 }}>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius={80} label={label} labelLine={false} isAnimationActive={false} />
          <Tooltip {...tooltipProps} formatter={formatDollars} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </section>
  );
}

const inEastern = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "America/New_York" });
  return (date) => format.format(new Date(date));
};
// these come as plain dates with no time, so they have to be read as utc or they slip back a day
const plainDate = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  return (date) => format.format(new Date(date));
};

const time = { hour: "numeric", minute: "2-digit" };
const monthDay = { month: "short", day: "numeric" };
const monthYear = { month: "short", year: "numeric" };
const fullDate = { ...monthDay, year: "numeric" };

const LABELS = {
  "1D": { tick: inEastern(time), full: inEastern({ ...monthDay, ...time }) },
  "1W": { tick: inEastern(monthDay), full: inEastern({ ...monthDay, ...time }) },
  "1M": { tick: plainDate(monthDay), full: plainDate(fullDate) },
  "3M": { tick: plainDate(monthDay), full: plainDate(fullDate) },
  "1Y": { tick: plainDate(monthYear), full: plainDate(fullDate) },
  ALL: { tick: plainDate(monthYear), full: plainDate(monthYear) },
};

// one tick per label, otherwise a week of 30 minute points says "Dec 28" five times in a row
function pickTicks(points, format) {
  const firsts = points.filter((p, i) => i === 0 || format(p.date) !== format(points[i - 1].date));
  return firsts.map((p) => p.date);
}

function HistoryCard({ tickers, refreshKey }) {
  const [range, setRange] = useState("1M");
  const [selected, setSelected] = useState("ALL");
  const [result, setResult] = useState({ points: [], missing: [], range: "1M" });
  const [loadedFor, setLoadedFor] = useState(null);
  const [error, setError] = useState("");

  const ticker = tickers.includes(selected) ? selected : "ALL"; // it mightve just been sold
  const wanted = `${range} ${ticker}`;

  useEffect(() => {
    let cancelled = false; // clicking through ranges fast can bring the answers back out of order
    getHistory(range, ticker)
      .then((data) => {
        if (cancelled) return;
        setResult({ points: data.history, missing: data.missing, range });
        setError("");
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoadedFor(`${range} ${ticker}`));
    return () => {
      cancelled = true;
    };
  }, [range, ticker, refreshKey]);

  const { points, missing } = result;
  const labels = LABELS[result.range];
  const trend = points.length > 1 && points[points.length - 1].value < points[0].value ? "#c65a5a" : "#5c8374";

  return (
    <section className="card">
      <div className="card-header-row">
        <h2>Value Over Time</h2>
        <div className="chart-controls">
          <select aria-label="What to chart" value={ticker} onChange={(e) => setSelected(e.target.value)}>
            <option value="ALL">Total Portfolio</option>
            {tickers.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <div className="range-buttons">
            {RANGES.map((r) => (
              <button
                key={r} className={r === range ? "range-btn active" : "range-btn"}
                aria-pressed={r === range} onClick={() => setRange(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="hint">What the shares you hold now were worth over this period.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {missing.length > 0 && <p className="form-error">No history available for {missing.join(", ")}, left out of the chart.</p>}
      <div className={loadedFor === wanted ? "chart" : "chart chart-loading"}>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={points} margin={{ top: 24, right: 20, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="valueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={trend} stopOpacity={0.5} />
                <stop offset="95%" stopColor={trend} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#262a38" />
            <XAxis
              dataKey="date" stroke="#888" minTickGap={24} tick={{ fontSize: 12 }}
              ticks={pickTicks(points, labels.tick)} tickFormatter={labels.tick}
            />
            <YAxis
              domain={["auto", "auto"]} stroke="#888" width={80} tickCount={6} tick={{ fontSize: 12 }}
              tickFormatter={(v) => (v < 100 ? formatDollars(v) : formatWholeDollars(v))}
            />
            <Tooltip {...tooltipProps} formatter={(v) => [formatDollars(v), "Value"]} labelFormatter={labels.full} />
            <Area type="monotone" dataKey="value" stroke={trend} strokeWidth={2} fill="url(#valueGradient)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export default function Charts({ holdings, positions, refreshKey }) {
  const sectors = {};
  holdings.forEach((h) => (sectors[h.sector] = (sectors[h.sector] || 0) + h.current_value));

  return (
    <>
      <div className="grid-2">
        <PieCard title="Sector Breakdown" slices={Object.entries(sectors).map(([name, value]) => ({ name, value }))} />
        <PieCard title="Portfolio Allocation" slices={positions.map((p) => ({ name: p.ticker, value: p.value }))} />
      </div>
      <HistoryCard tickers={positions.map((p) => p.ticker)} refreshKey={refreshKey} />
    </>
  );
}
