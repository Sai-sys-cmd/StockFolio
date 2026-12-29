import { formatPercent, formatPrice, signClass } from "../format.js";

const change = (q) => ((q.price - q.previous_close) / q.previous_close) * 100;

export default function Watchlist({ items, onOpen }) {
  return (
    <section className="watchlist">
      <h2>Watchlist</h2>
      {items.length === 0 ? (
        <p className="empty">Look up any stock and choose Watch to follow it here without buying.</p>
      ) : (
        <ul>
          {items.map(({ ticker, quote }) => (
            <li key={ticker}>
              <span>
                <button type="button" className="row-link" onClick={() => onOpen(ticker)}>{ticker}</button>
                <small>{quote?.name}</small>
              </span>
              <span className="number">
                {quote ? formatPrice(quote.price) : "No price"}
                {quote && <small className={signClass(change(quote))}>{formatPercent(change(quote))}</small>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
