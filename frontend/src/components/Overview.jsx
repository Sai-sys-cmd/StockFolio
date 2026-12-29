import { useState } from "react";
import { formatChange, formatDollars, formatPercent, plural, signClass } from "../format.js";
import Backdrop from "./Backdrop.jsx";
import Chart, { RangePicker } from "./Chart.jsx";
import HistoryCaption from "./HistoryCaption.jsx";

export default function Overview({ totals, history, range, onRange, market, holdingCount, onAddMoney }) {
  const [compare, setCompare] = useState(true);
  const { points, missing, error, loading } = history;
  const hasHoldings = holdingCount > 0;

  return (
    <>
      <section className="pane overview" aria-label="Your account">
        <div className="headline">
          <div>
            <h1>
              <span className="visually-hidden">Your account is worth </span>
              {formatDollars(totals.account)}
            </h1>
            {Math.abs(totals.totalGain) < 0.005 ? (
              <p className="since">Right where you started</p>
            ) : (
              <p className={`since ${signClass(totals.totalGain)}`}>
                {formatChange(totals.totalGain)} ({formatPercent(totals.totalPercent)}) since you started
              </p>
            )}
          </div>
          {hasHoldings && (
            <div className="chart-controls">
              <RangePicker value={range} onChange={onRange} />
              <label className="check index">
                <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
                S&amp;P 500
              </label>
            </div>
          )}
        </div>

        {hasHoldings && points.length > 0 ? (
          <div className={loading ? "history loading" : "history"}>
            <Chart points={points} range={history.range} name="Value of your holdings" compare={compare} />
            <HistoryCaption points={points} range={history.range} subject="Holding these shares" compare={compare} />
          </div>
        ) : (
          <div className="history">
            <Backdrop height={220} />
            {!hasHoldings && <p className="caption">Buy something and its history gets drawn here.</p>}
          </div>
        )}
        {hasHoldings && error && <p className="caption" role="alert">The chart couldn&apos;t load. {error}</p>}
        {missing.length > 0 && <p className="caption">No price history for {missing.join(", ")}, so the chart leaves it out.</p>}
      </section>

      <dl className="totals">
        <div className="pane">
          <dt>Cash</dt>
          <dd>{formatDollars(totals.cash)}</dd>
          <dd><button type="button" className="text-button" onClick={onAddMoney}>Add money</button></dd>
        </div>
        <div className="pane">
          <dt>Invested</dt>
          <dd>{formatDollars(totals.invested)}</dd>
          <dd>in {plural(holdingCount, "holding")}</dd>
        </div>
        <div className="pane">
          <dt>{market.isOpen ? "Today" : "Last trading day"}</dt>
          <dd className={signClass(totals.dayChange)}>{formatChange(totals.dayChange)}</dd>
          <dd>{formatPercent(totals.dayPercent)}</dd>
        </div>
        <div className="pane">
          <dt>Unrealized gain</dt>
          <dd className={signClass(totals.unrealized)}>{formatChange(totals.unrealized)}</dd>
          <dd>still held</dd>
        </div>
        <div className="pane">
          <dt>Realized gain</dt>
          <dd className={signClass(totals.realized)}>{formatChange(totals.realized)}</dd>
          <dd>from sales</dd>
        </div>
      </dl>
    </>
  );
}
