import { useState } from "react";
import {
  formatChange, formatDollars, formatPercent, formatPrice, formatShare, formatShares, plural, signClass,
} from "../format.js";
import Sparkline from "./Sparkline.jsx";

const COLUMNS = [
  { key: "ticker", label: "Stock" },
  { key: null, label: "Trend", className: "wide-only" },
  { key: "shares", label: "Shares", className: "wide-only number" },
  { key: "dayPercent", label: "Price", className: "wide-only number" },
  { key: "value", label: "Value", className: "number" },
  { key: "gain", label: "Gain", className: "number" },
];

export default function Holdings({ positions, invested, sparklines, onOpen }) {
  const [sort, setSort] = useState({ key: "value", down: true });

  const sorted = [...positions].sort((a, b) => {
    const order = sort.key === "ticker" ? a.ticker.localeCompare(b.ticker) : a[sort.key] - b[sort.key];
    return sort.down ? -order : order;
  });
  // numbers are more useful biggest first, names from a to z
  const sortBy = (key) => setSort((old) => ({ key, down: old.key === key ? !old.down : key !== "ticker" }));

  if (positions.length === 0) {
    return (
      <section>
        <h2>Holdings</h2>
        <p className="empty">Nothing yet. Search for a company you know and buy a share or two.</p>
      </section>
    );
  }

  return (
    <section>
      <h2>Holdings</h2>
      <table className="holdings">
        <thead>
          <tr>
            {COLUMNS.map(({ key, label, className }) => (
              <th
                key={label} scope="col" className={className}
                aria-sort={key && sort.key === key ? (sort.down ? "descending" : "ascending") : undefined}
              >
                {key ? <button type="button" onClick={() => sortBy(key)}>{label}</button> : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => {
            const noPrice = p.priceStatus === "unavailable";
            return (
              <tr key={p.ticker}>
                <td>
                  <button type="button" className="row-link" onClick={() => onOpen(p.ticker)}>{p.ticker}</button>
                  <small className="wide-only">{p.name}</small>
                  <small className="narrow-only">{plural(p.shares, "share")}</small>
                </td>
                <td className="wide-only"><Sparkline values={sparklines[p.ticker]} /></td>
                <td className="wide-only number">
                  {formatShares(p.shares)}
                  <small>cost {formatPrice(p.averageCost)}</small>
                </td>
                <td className="wide-only number">
                  {noPrice ? "No price" : formatPrice(p.price)}
                  {!noPrice && <small className={signClass(p.dayPercent)}>{formatPercent(p.dayPercent)}</small>}
                </td>
                <td className="number">
                  {formatDollars(p.value)}
                  <small>{formatShare((p.value / invested) * 100)} of holdings</small>
                </td>
                <td className={`number ${noPrice ? "" : signClass(p.gain)}`}>
                  {noPrice ? "Unknown" : formatChange(p.gain)}
                  {!noPrice && <small className={signClass(p.gain)}>{formatPercent(p.gainPercent)}</small>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
