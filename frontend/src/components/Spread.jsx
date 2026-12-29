import { formatDollars, formatShare } from "../format.js";

// a meter per sector, measured against the whole account so cash counts too
export default function Spread({ positions, cash, account }) {
  const sectors = new Map();
  for (const p of positions) {
    const s = sectors.get(p.sector) || { name: p.sector, value: 0, tickers: [] };
    s.value += p.value;
    s.tickers.push(p.ticker);
    sectors.set(p.sector, s);
  }
  const rows = [...sectors.values()].sort((a, b) => b.value - a.value);
  if (cash > 0) rows.push({ name: "Cash", value: cash, tickers: [], isCash: true });

  return (
    <section className="pane">
      <h2>Where your money is</h2>
      <ul className="meters">
        {rows.map((r) => (
          <li key={r.name}>
            <span>{r.name} <small>{r.tickers.join(" ")}</small></span>
            <span className="number">{formatDollars(r.value)}</span>
            <span className="number dim">{formatShare((r.value / account) * 100)}</span>
            <div className={r.isCash ? "meter cash" : "meter"} aria-hidden="true">
              <i style={{ width: `${(r.value / account) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
