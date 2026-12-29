import { formatPercent, formatPrice, signClass } from "../format.js";

const change = (q) => ((q.price - q.previous_close) / q.previous_close) * 100;

export default function Watchlist({ items, onOpen }) {
  return (
    <section className="pane">
      <h2>Watchlist</h2>
      {items.length === 0 ? (
        <p className="empty">Look up any stock and choose Watch to follow it here without buying.</p>
      ) : (
        <ul className="watchlist">
          {items.map(({ ticker, quote }) => (
            <li key={ticker}>
              <button type="button" className="row-link" onClick={() => onOpen(ticker)}>{ticker}</button>
              <span className="name">{quote?.name}</span>
              <span className={quote ? "number" : "number dim"}>{quote ? formatPrice(quote.price) : "No price"}</span>
              {quote && <span className={`number ${signClass(change(quote))}`}>{formatPercent(change(quote))}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
