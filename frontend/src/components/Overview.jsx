import { useState } from "react";
import { formatChange, formatDollars, formatPercent, plainDollars, plainPercent, plural } from "../format.js";
import Chart, { RangePicker } from "./Chart.jsx";
import HistoryCaption from "./HistoryCaption.jsx";
import Logo from "./Logo.jsx";
import Wave from "./Wave.jsx";

export default function Overview({ totals, history, range, onRange, market, holdingCount, menu, onAddMoney }) {
  const [compare, setCompare] = useState(true);
  const { points, missing, error, loading } = history;
  const hasHoldings = holdingCount > 0;

  return (
    <header className="overview">
      <div className="wrap">
        <div className="topbar">
          <Logo />
          {menu}
        </div>

        <div className="headline">
          <div>
            <h1>
              <span className="visually-hidden">Your account is worth </span>
              {formatDollars(totals.account)}
            </h1>
            <p className="since">
              {Math.abs(totals.totalGain) < 0.005
                ? "Right where you started."
                : `${totals.totalGain < 0 ? "Down" : "Up"} ${plainDollars(totals.totalGain)} (${plainPercent(totals.totalPercent)}) since you started.`}
            </p>
            {!market.isOpen && <p className="caption">The stock market is closed until {market.nextOpen}.</p>}
          </div>
          {hasHoldings && (
            <div className="chart-controls">
              <RangePicker value={range} onChange={onRange} />
              <label className="compare">
                <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
                Compare with the S&amp;P 500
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
            <Wave height={220} />
            {!hasHoldings && <p className="caption">Buy something and its history gets drawn here.</p>}
          </div>
        )}
        {hasHoldings && error && <p className="caption" role="alert">The chart couldn&apos;t load. {error}</p>}
        {missing.length > 0 && <p className="caption">No price history for {missing.join(", ")}, so the chart leaves it out.</p>}

        <dl className="totals">
          <div>
            <dt>Cash</dt>
            <dd>{formatDollars(totals.cash)}</dd>
            <dd><button type="button" className="text-button" onClick={onAddMoney}>Add money</button></dd>
          </div>
          <div>
            <dt>Invested</dt>
            <dd>{formatDollars(totals.invested)}</dd>
            <dd>in {plural(holdingCount, "holding")}</dd>
          </div>
          <div>
            <dt>{market.isOpen ? "Today" : "Last trading day"}</dt>
            <dd>{formatChange(totals.dayChange)}</dd>
            <dd>{formatPercent(totals.dayPercent)}</dd>
          </div>
          <div>
            <dt>Unrealized gain</dt>
            <dd>{formatChange(totals.unrealized)}</dd>
            <dd>on what you still hold</dd>
          </div>
          <div>
            <dt>Realized gain</dt>
            <dd>{formatChange(totals.realized)}</dd>
            <dd>locked in by selling</dd>
          </div>
        </dl>
      </div>
    </header>
  );
}
