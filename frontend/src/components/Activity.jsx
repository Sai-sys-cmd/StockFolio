import { useState } from "react";
import { formatChange, formatDay, formatPrice, formatShares, plainDollars, signClass } from "../format.js";

const SHOWN = 8;

const describe = (e) =>
  e.type === "deposit"
    ? "Added money"
    : `${e.type === "buy" ? "Bought" : "Sold"} ${formatShares(e.shares)} ${e.ticker} at ${formatPrice(e.price)}`;

export default function Activity({ entries }) {
  const [showAll, setShowAll] = useState(false);
  const newest = [...entries].reverse();

  return (
    <section className="pane">
      <h2>Activity</h2>
      {entries.length === 0 && <p className="empty">Everything you buy, sell and add gets logged here.</p>}
      <ul className="activity">
        {(showAll ? newest : newest.slice(0, SHOWN)).map((e) => (
          <li key={e.id}>
            <time dateTime={e.date}>{formatDay(e.date)}</time>
            <span>
              {describe(e)}
              {e.type === "sell" && (
                <small className={signClass(e.gain_loss)}> {e.gain_loss < 0 ? "loss" : "gain"} of {plainDollars(e.gain_loss)}</small>
              )}
            </span>
            <span className="number">{formatChange(e.type === "buy" ? -e.amount : e.amount)}</span>
          </li>
        ))}
      </ul>
      {entries.length > SHOWN && (
        <button type="button" className="text-button" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show less" : `Show all ${entries.length}`}
        </button>
      )}
    </section>
  );
}
