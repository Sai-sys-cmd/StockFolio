import { formatChange, formatDay, formatPrice, formatShares, signClass } from "../format.js";

export default function SoldTrades({ trades }) {
  if (trades.length === 0) return null;

  return (
    <section className="card">
      <h2>Sold Trades</h2>
      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr><th>Date</th><th>Ticker</th><th>Shares</th><th>Buy Price</th><th>Sell Price</th><th>Gain/Loss</th></tr>
          </thead>
          <tbody>
            {[...trades].reverse().map((t) => (
              <tr key={t.id}>
                <td>{formatDay(t.date)}</td>
                <td className="ticker-cell">{t.ticker}</td>
                <td>{formatShares(t.shares)}</td>
                <td>{formatPrice(t.buy_price)}</td>
                <td>{formatPrice(t.sell_price)}</td>
                <td className={signClass(t.gain_loss)}>{formatChange(t.gain_loss)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
