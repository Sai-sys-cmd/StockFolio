import { useEffect, useRef, useState } from "react";
import { getQuote } from "../api.js";
import { formatChange, formatDollars, formatPrice, formatShares, plural } from "../format.js";
import { useSubmit } from "../useSubmit.js";
import TickerSearch from "./TickerSearch.jsx";

// always rounds down, so asking for $500 never costs $500.01
const sharesFor = (dollars, price) => Math.floor((dollars / price) * 1e6) / 1e6;

export default function Ticket({ draft, positions, cash, onBuy, onSell, onAddMoney, onOpen }) {
  const [side, setSide] = useState(draft.side);
  const [text, setText] = useState(draft.ticker);
  const [ticker, setTicker] = useState(draft.ticker);
  const [lookup, setLookup] = useState({ ticker: "" });
  const [unit, setUnit] = useState("shares");
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState(null); // null means buy at the live price
  const amountInput = useRef(null);

  const selling = side === "sell";
  const position = positions.find((p) => p.ticker === ticker) ?? (selling ? positions[0] : undefined);

  useEffect(() => {
    if (!ticker) return;
    let cancelled = false;
    getQuote(ticker).then(
      (quote) => !cancelled && setLookup({ ticker, quote }),
      (err) => !cancelled && setLookup({ ticker, error: err.status === 404 ? `Nothing found for "${ticker}". Pick a match from the list.` : err.message })
    );
    return () => {
      cancelled = true;
    };
  }, [ticker]);

  // arriving here from the buy or sell button on a stock, so go straight to the amount
  useEffect(() => {
    if (!draft.id) return;
    amountInput.current?.scrollIntoView({ block: "center" });
    amountInput.current?.focus({ preventScroll: true });
  }, [draft.id]);

  const { quote, error: lookupError } = lookup.ticker === ticker ? lookup : {};
  const livePrice = selling ? (position?.priceStatus === "unavailable" ? undefined : position?.price) : quote?.price;
  const price = !selling && paid !== null ? Number(paid) : livePrice;
  const typed = Number(amount);
  const shares = unit === "shares" ? typed : price ? sharesFor(typed, price) : 0;
  const total = price && shares ? shares * price : null;
  const short = !selling && total !== null ? Math.round((total - cash) * 100) / 100 : 0;
  const tooMany = selling && position && shares > position.shares + 1e-8;

  const { submit, busy, error, clearError } = useSubmit(async () => {
    if (selling) await onSell({ ticker: position.ticker, shares });
    else await onBuy({ ticker, shares, ...(paid !== null && { buy_price: Number(paid) }) });
    setText("");
    setTicker("");
    setAmount("");
    setPaid(null);
  });

  const change = (next) => {
    clearError();
    setSide(next);
    setAmount("");
  };
  const choose = (next) => {
    const upper = next.trim().toUpperCase();
    clearError();
    setText(upper);
    setTicker(upper);
  };

  const ready = total !== null && short <= 0 && !tooMany;
  const name = selling ? position?.ticker : ticker;

  return (
    <section className="ticket" aria-label="Buy or sell">
      <div className="sides" role="group" aria-label="Buy or sell">
        <button type="button" aria-pressed={!selling} onClick={() => change("buy")}>Buy</button>
        <button type="button" aria-pressed={selling} onClick={() => change("sell")}>Sell</button>
      </div>

      {selling && !position ? (
        <p className="ticket-empty">You don&apos;t own anything to sell yet.</p>
      ) : (
        <form onSubmit={submit}>
          {selling ? (
            <label className="field-label">
              Which holding
              <select value={position.ticker} onChange={(e) => choose(e.target.value)}>
                {positions.map((p) => (
                  <option key={p.ticker} value={p.ticker}>{p.ticker}, {plural(p.shares, "share")}</option>
                ))}
              </select>
            </label>
          ) : (
            <TickerSearch
              text={text} onPick={choose}
              onType={(value) => {
                setText(value);
                setTicker("");
              }}
            />
          )}
          <p className="ticket-quote" role="status">
            {!selling && lookupError}
            {!selling && ticker && !quote && !lookupError && "Getting the price"}
            {!selling && quote && (
              <>
                {quote.name} is at {formatPrice(quote.price)}.{" "}
                <button type="button" className="text-button" onClick={() => onOpen(ticker)}>See its chart</button>
              </>
            )}
            {selling && (livePrice ? `Selling at ${formatPrice(livePrice)} each.` : "No price right now, so this can't be sold yet.")}
          </p>

          <div className="amount">
            <label className="field-label">
              {unit === "shares" ? "How many shares" : "How many dollars"}
              <input
                ref={amountInput} type="number" min="0" step="any" required placeholder="0"
                value={amount} onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <div className="units" role="group" aria-label="Amount in">
              <button type="button" aria-pressed={unit === "shares"} onClick={() => setUnit("shares")}>Shares</button>
              <button type="button" aria-pressed={unit === "dollars"} onClick={() => setUnit("dollars")}>Dollars</button>
            </div>
          </div>

          {selling ? (
            <button
              type="button" className="text-button"
              onClick={() => {
                setUnit("shares");
                setAmount(String(position.shares));
              }}
            >
              Sell all {formatShares(position.shares)}
            </button>
          ) : (
            <>
              <label className="check">
                <input type="checkbox" checked={paid !== null} onChange={(e) => setPaid(e.target.checked ? "" : null)} />
                I already bought this at another price
              </label>
              {paid !== null && (
                <label className="field-label">
                  Price you paid per share
                  <input type="number" min="0" step="any" required value={paid} onChange={(e) => setPaid(e.target.value)} />
                </label>
              )}
            </>
          )}

          <div className="stub">
            <dl>
              <div>
                <dt>{selling ? "You get" : "Total"}</dt>
                <dd>{formatDollars(total ?? 0)}</dd>
              </div>
              {unit === "dollars" && total !== null && (
                <div><dt>Shares</dt><dd>{formatShares(shares)}</dd></div>
              )}
              {selling && total !== null && !tooMany && (
                <div><dt>Gain locked in</dt><dd>{formatChange((price - position.averageCost) * shares)}</dd></div>
              )}
              <div>
                <dt>Cash after</dt>
                <dd>{formatDollars(selling ? cash + (total ?? 0) : cash - (total ?? 0))}</dd>
              </div>
            </dl>
            {short > 0 && (
              <p className="error">
                You&apos;re {formatDollars(short)} short.{" "}
                <button type="button" className="text-button" onClick={onAddMoney}>Add money</button>
              </p>
            )}
            {tooMany && <p className="error">You only have {plural(position.shares, "share")}.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="primary" disabled={busy || !ready}>
              {busy ? (selling ? "Selling" : "Buying") : `${selling ? "Sell" : "Buy"} ${name || ""}`}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
