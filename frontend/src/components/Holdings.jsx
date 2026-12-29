import { useState } from "react";
import { formatChange, formatDollars, formatPercent, formatPrice, formatShare, formatShares, signClass } from "../format.js";
import Sparkline from "./Sparkline.jsx";

// how much room each one needs before it shows up, the ones without a class always do
const COLUMNS = [
  { key: "ticker", label: "Stock", text: true },
  { key: "name", label: "Name", text: true, className: "wide" },
  { label: "Trend", text: true, className: "medium" },
  { key: "shares", label: "Shares" },
  { key: "averageCost", label: "Cost", className: "wide" },
  { key: "price", label: "Price", className: "medium" },
  { key: "dayPercent", label: "Day", className: "medium" },
  { key: "value", label: "Value" },
  { key: "weight", label: "Weight", className: "wide" },
  { key: "gain", label: "Gain" },
  { key: "gainPercent", label: "%", className: "small" },
];

export default function Holdings({ positions, invested, sparklines, onOpen }) {
  const [sort, setSort] = useState({ key: "value", down: true });

  const byColumn = (a, b) => {
    const order = typeof a[sort.key] === "string" ? a[sort.key].localeCompare(b[sort.key]) : a[sort.key] - b[sort.key];
    return sort.down ? -order : order;
  };
  const sorted = positions.map((p) => ({ ...p, weight: p.value / invested })).sort(byColumn);
  // numbers are more useful biggest first, names from a to z
  const sortBy = ({ key, text }) => setSort((old) => ({ key, down: old.key === key ? !old.down : !text }));

  if (positions.length === 0) {
    return (
      <section className="pane">
        <h2>Holdings</h2>
        <p className="empty">Nothing yet. Search for a company you know and buy a share or two.</p>
      </section>
    );
  }

  return (
    <section className="pane">
      <h2>Holdings</h2>
      <table className="holdings">
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th
                key={column.label} scope="col" className={`${column.className ?? ""} ${column.text ? "" : "number"}`}
                aria-sort={column.key && sort.key === column.key ? (sort.down ? "descending" : "ascending") : undefined}
              >
                {column.key ? <button type="button" onClick={() => sortBy(column)}>{column.label}</button> : column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => {
            const noPrice = p.priceStatus === "unavailable";
            const gain = noPrice ? "number dim" : `number ${signClass(p.gain)}`;
            return (
              <tr key={p.ticker}>
                <td><button type="button" className="row-link" onClick={() => onOpen(p.ticker)}>{p.ticker}</button></td>
                <td className="wide name">{p.name}</td>
                <td className="medium"><Sparkline values={sparklines[p.ticker]} /></td>
                <td className="number">{formatShares(p.shares)}</td>
                <td className="wide number dim">{formatPrice(p.averageCost)}</td>
                <td className={noPrice ? "medium number dim" : "medium number"}>{noPrice ? "No price" : formatPrice(p.price)}</td>
                <td className={noPrice ? "medium" : `medium number ${signClass(p.dayPercent)}`}>{!noPrice && formatPercent(p.dayPercent)}</td>
                <td className="number">{formatDollars(p.value)}</td>
                <td className="wide number dim">{formatShare(p.weight * 100)}</td>
                <td className={gain}>{noPrice ? "Unknown" : formatChange(p.gain)}</td>
                <td className={`small ${gain}`}>{!noPrice && formatPercent(p.gainPercent)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
