import { formatDollars, formatShare } from "../format.js";

// one bar for the whole account: a block per stock, coloured by sector, and cash drawn as bare lines
export default function Spread({ positions, cash, account }) {
  const sectors = new Map();
  for (const p of positions) {
    const s = sectors.get(p.sector) || { name: p.sector, value: 0, positions: [] };
    s.value += p.value;
    s.positions.push(p);
    sectors.set(p.sector, s);
  }
  const sorted = [...sectors.values()].sort((a, b) => b.value - a.value);
  sorted.forEach((s) => s.positions.sort((a, b) => b.value - a.value));
  if (sorted.length === 0) return null;

  const color = (i) => `var(--sector-${(i % 8) + 1})`;

  return (
    <section>
      <h2>Where your money is</h2>
      <div className="spread" aria-hidden="true">
        {sorted.map((s, i) =>
          s.positions.map((p) => (
            <div key={p.ticker} title={`${p.ticker} ${formatDollars(p.value)}`} style={{ flexGrow: p.value, background: color(i) }} />
          ))
        )}
        {cash > 0 && <div className="cash" title={`Cash ${formatDollars(cash)}`} style={{ flexGrow: cash }} />}
      </div>
      <ul className="sectors">
        {sorted.map((s, i) => (
          <li key={s.name}>
            <i style={{ background: color(i) }} />
            <span>{s.name}<small>{s.positions.map((p) => p.ticker).join(", ")}</small></span>
            <span className="number">{formatShare((s.value / account) * 100)}<small>{formatDollars(s.value)}</small></span>
          </li>
        ))}
        {cash > 0 && (
          <li>
            <i className="cash" />
            <span>Cash<small>not invested</small></span>
            <span className="number">{formatShare((cash / account) * 100)}<small>{formatDollars(cash)}</small></span>
          </li>
        )}
      </ul>
    </section>
  );
}
