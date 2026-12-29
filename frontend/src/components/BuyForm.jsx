import { useEffect, useState } from "react";
import { getPrice, searchTickers } from "../api.js";
import { formatDollars } from "../format.js";
import { useSubmit } from "../useSubmit.js";

export default function BuyForm({ cash, onBuy }) {
  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [price, setPrice] = useState("");
  const [suggestions, setSuggestions] = useState([]);

  // waits for a pause in typing before searching, no point looking up every single letter
  useEffect(() => {
    const query = ticker.trim();
    if (!query) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchTickers(query)
        .then((data) => !cancelled && setSuggestions(data.results))
        .catch(() => {}); // suggestions are a bonus, typing the ticker still works
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ticker]);

  const buy = useSubmit(async () => {
    await onBuy({
      ticker: ticker.trim(),
      shares: Number(shares),
      ...(price && { buy_price: Number(price) }), // left out means the server uses the live price
    });
    setTicker("");
    setShares("");
    setPrice("");
  });

  const lookup = useSubmit(async () => {
    if (!ticker.trim()) throw new Error("Type a ticker first, then click Use Market Price.");
    const data = await getPrice(ticker.trim());
    setPrice(String(data.price));
  });

  const cost = shares && price ? Number(shares) * Number(price) : null;
  const tooExpensive = cost !== null && Math.round(cost * 100) > Math.round(cash * 100);
  const error = buy.error || lookup.error;

  return (
    <section className="card">
      <h2>Add Holding</h2>
      <form className="holding-form" onSubmit={buy.submit}>
        <input
          type="text" required placeholder="Ticker (e.g. AAPL)" aria-label="Ticker" list="ticker-suggestions"
          autoComplete="off" autoCapitalize="characters" spellCheck="false"
          value={ticker} onChange={(e) => setTicker(e.target.value)}
        />
        <datalist id="ticker-suggestions">
          {suggestions.map((s) => <option key={s.ticker} value={s.ticker}>{s.name}</option>)}
        </datalist>
        <input
          type="number" min="0" step="any" required placeholder="Shares" aria-label="Shares"
          value={shares} onChange={(e) => setShares(e.target.value)}
        />
        <input
          type="number" min="0" step="any" placeholder="Buy price (blank = live)" aria-label="Buy price, leave blank for the live price"
          value={price} onChange={(e) => setPrice(e.target.value)}
        />
        <button type="button" className="secondary-btn" onClick={lookup.submit} disabled={lookup.busy}>
          {lookup.busy ? "Checking..." : "Use Market Price"}
        </button>
        <button type="submit" disabled={buy.busy}>{buy.busy ? "Adding..." : "Add Holding"}</button>
      </form>
      {cost !== null && (
        <p className={tooExpensive ? "cost-preview insufficient" : "cost-preview"}>
          Total cost: {formatDollars(cost)}
          {tooExpensive && ` (more than your ${formatDollars(cash)} cash balance)`}
        </p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
