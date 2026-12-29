import { useState } from "react";
import { formatChange, formatDollars, formatPercent, formatPrice, formatShares, signClass } from "../format.js";
import { useSubmit } from "../useSubmit.js";

function SellForm({ holding, onSell }) {
  const [amount, setAmount] = useState("");
  const { submit, busy, error } = useSubmit(async () => {
    await onSell(holding, Number(amount));
    setAmount("");
  });

  return (
    <>
      <form className="sell-form" onSubmit={submit}>
        <input
          type="number" min="0" step="any" required placeholder="Qty" aria-label={`Shares of ${holding.ticker} to sell`}
          value={amount} onChange={(e) => setAmount(e.target.value)}
        />
        <button type="button" className="max-btn" onClick={() => setAmount(String(holding.shares))}>Max</button>
        <button type="submit" className="sell-btn" disabled={busy}>{busy ? "Selling..." : "Sell"}</button>
      </form>
      {error && <p className="form-error sell-error" role="alert">{error}</p>}
    </>
  );
}

export default function Holdings({ holdings, onSell }) {
  return (
    <section className="card">
      <h2>Holdings</h2>
      {holdings.length === 0 ? (
        <p className="empty">Nothing here yet. Add your first holding above.</p>
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticker</th><th>Sector</th><th>Shares</th><th>Buy Price</th>
                <th>Current Price</th><th>Today</th><th>Value</th><th>Gain/Loss</th><th>Sell</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((h) => {
                const noPrice = h.price_status === "unavailable";
                return (
                  <tr key={h.id}>
                    <td className="ticker-cell" title={h.name}>{h.ticker}</td>
                    <td>{h.sector}</td>
                    <td>{formatShares(h.shares)}</td>
                    <td>{formatPrice(h.buy_price)}</td>
                    <td>{noPrice ? "Unavailable" : formatPrice(h.current_price)}</td>
                    <td className={noPrice ? "" : signClass(h.day_change)}>
                      {noPrice ? "-" : formatPercent(h.day_change_percent)}
                    </td>
                    <td>{formatDollars(h.current_value)}</td>
                    <td className={noPrice ? "" : signClass(h.gain_loss)}>
                      {noPrice ? "-" : `${formatChange(h.gain_loss)} (${formatPercent(h.gain_loss_percent)})`}
                    </td>
                    <td><SellForm holding={h} onSell={onSell} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
