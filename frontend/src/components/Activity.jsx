import { useState } from "react";
import { formatChange, formatDay, formatDollars, formatPrice, formatShares, signClass } from "../format.js";

const SHOWN = 6;

const describe = (e) =>
  e.type === "deposit"
    ? "Added money"
    : `${e.type === "buy" ? "Bought" : "Sold"} ${formatShares(e.shares)} ${e.ticker} at ${formatPrice(e.price)}`;

export default function Activity({ entries }) {
  const [showAll, setShowAll] = useState(false);
  if (entries.length === 0) return null;

  const newest = [...entries].reverse();
  return (
    <section>
      <h2>Activity</h2>
      <ul className="activity">
        {(showAll ? newest : newest.slice(0, SHOWN)).map((e) => (
          <li key={e.id}>
            <span>{describe(e)}<small>{formatDay(e.date)}</small></span>
            <span className="number">
              {formatChange(e.type === "buy" ? -e.amount : e.amount)}
              {e.type === "sell" && (
                <small className={signClass(e.gain_loss)}>
                  {e.gain_loss < 0 ? "loss" : "gain"} of {formatDollars(Math.abs(e.gain_loss))}
                </small>
              )}
            </span>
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
