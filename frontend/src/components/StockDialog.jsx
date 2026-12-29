import { useEffect, useState } from "react";
import { getQuote } from "../api.js";
import { formatChange, formatDollars, formatPercent, formatPrice, formatVolume, plural, signClass } from "../format.js";
import { useHistory } from "../useHistory.js";
import { useSubmit } from "../useSubmit.js";
import Backdrop from "./Backdrop.jsx";
import Chart, { RangePicker } from "./Chart.jsx";
import Dialog from "./Dialog.jsx";
import HistoryCaption from "./HistoryCaption.jsx";

function PriceRange({ label, low, high, price }) {
  if (!low || !high || high <= low) return null;
  const at = Math.min(Math.max((price - low) / (high - low), 0), 1) * 100;
  return (
    <div className="price-range">
      <dt>{label}</dt>
      <dd>
        <div className="track" aria-hidden="true"><i style={{ left: `${at}%` }} /></div>
        <span>{formatPrice(low)}</span>
        <span>{formatPrice(high)}</span>
      </dd>
    </div>
  );
}

export default function StockDialog({ ticker, position, watched, onWatch, onTrade, onClose }) {
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState("");
  const [range, setRange] = useState("1Y");
  const history = useHistory(ticker, range);
  const watch = useSubmit(() => onWatch(ticker, !watched));

  useEffect(() => {
    let cancelled = false;
    getQuote(ticker).then(
      (data) => !cancelled && setQuote(data),
      (err) => !cancelled && setError(err.message)
    );
    return () => {
      cancelled = true;
    };
  }, [ticker]);

  const change = quote ? quote.price - quote.previous_close : 0;

  return (
    <Dialog title={ticker} className="stock" onClose={onClose}>
      <div className="stock-top">
        <p className="stock-name"><strong>{ticker}</strong> {quote?.name}</p>
        <h2>{quote ? formatPrice(quote.price) : error ? "No price" : "Getting the price"}</h2>
        {error && <p role="alert">{error}</p>}
        {quote && (
          <p className={signClass(change)}>
            {formatChange(change)} ({formatPercent((change / quote.previous_close) * 100)}) on the last trading day
          </p>
        )}
        <RangePicker value={range} onChange={setRange} />
        {history.points.length > 0 ? (
          <div className={history.loading ? "history loading" : "history"}>
            <Chart points={history.points} range={history.range} name={`${ticker} price`} compare height={230} />
            <HistoryCaption points={history.points} range={history.range} subject={`Holding ${ticker}`} compare />
          </div>
        ) : (
          <div className="history"><Backdrop height={230} /></div>
        )}
        {history.error && !error && <p className="caption" role="alert">The chart couldn&apos;t load. {history.error}</p>}
      </div>

      <div className="stock-bottom">
        {quote && (
          <dl className="stats">
            <PriceRange label="Day range" low={quote.day_low} high={quote.day_high} price={quote.price} />
            <PriceRange label="52 week range" low={quote.year_low} high={quote.year_high} price={quote.price} />
            <div><dt>{quote.type === "EQUITY" ? "Sector" : "Type"}</dt><dd>{quote.sector}</dd></div>
            {quote.volume > 0 && <div><dt>Volume</dt><dd>{formatVolume(quote.volume)}</dd></div>}
          </dl>
        )}
        {position && (
          <p className="own">
            You own {plural(position.shares, "share")} worth {formatDollars(position.value)}, bought at {formatPrice(position.averageCost)} on average.
          </p>
        )}
        {watch.error && <p className="error" role="alert">{watch.error}</p>}
        <div className="actions">
          <button type="button" className="primary buy" onClick={() => onTrade("buy", ticker)}>Buy {ticker}</button>
          {position && <button type="button" className="secondary" onClick={() => onTrade("sell", ticker)}>Sell</button>}
          <button type="button" className="secondary" onClick={watch.submit} disabled={watch.busy}>
            {watched ? "Stop watching" : "Watch"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
