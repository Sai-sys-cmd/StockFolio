import { useState } from "react";
import { formatChange, formatDollars, formatPercent, signClass } from "../format.js";
import { useSubmit } from "../useSubmit.js";
import Logo from "./Logo.jsx";

function Stat({ label, className = "", children }) {
  return (
    <div className={`stat ${className}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{children}</span>
    </div>
  );
}

const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);

export default function Header({ holdings, positions, realizedGains, cash, onDeposit, onReset }) {
  const [amount, setAmount] = useState("");
  const { submit, busy, error } = useSubmit(async () => {
    await onDeposit(Number(amount));
    setAmount("");
  });
  const reset = useSubmit(onReset);

  const holdingsValue = sum(holdings, "current_value");
  const dayChange = sum(holdings, "day_change");
  const valueYesterday = holdingsValue - dayChange;
  const dayPercent = valueYesterday ? (dayChange / valueYesterday) * 100 : 0;
  const unrealized = sum(holdings, "gain_loss");
  const realized = sum(realizedGains, "gain_loss");

  const ranked = [...positions].sort((a, b) => b.gainPercent - a.gainPercent);
  const best = ranked[0];
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  return (
    <header className="app-header">
      <div className="app-header-top">
        <div className="app-logo"><Logo /></div>
        <button className="reset-btn" onClick={reset.submit} disabled={reset.busy}>Reset All Data</button>
      </div>
      {reset.error && <p className="form-error" role="alert">{reset.error}</p>}

      <div className="header-stats">
        <Stat label="Account Value">{formatDollars(cash + holdingsValue)}</Stat>
        <Stat label="Cash Balance">{formatDollars(cash)}</Stat>
        <Stat label="Holdings Value">{formatDollars(holdingsValue)}</Stat>
        <Stat label="Today" className={signClass(dayChange)}>
          {formatChange(dayChange)} ({formatPercent(dayPercent)})
        </Stat>
        <Stat label="Unrealized Gain/Loss" className={signClass(unrealized)}>{formatChange(unrealized)}</Stat>
        <Stat label="Realized Gain/Loss" className={signClass(realized)}>{formatChange(realized)}</Stat>
        {best && (
          <Stat label="Best Performer" className={signClass(best.gainPercent)}>
            {best.ticker} {formatPercent(best.gainPercent)}
          </Stat>
        )}
        {worst && (
          <Stat label="Worst Performer" className={signClass(worst.gainPercent)}>
            {worst.ticker} {formatPercent(worst.gainPercent)}
          </Stat>
        )}
      </div>

      <div className="deposit-row">
        <form className="deposit-form" onSubmit={submit}>
          <input
            type="number" min="0.01" step="any" required placeholder="Amount to add" aria-label="Amount to add"
            value={amount} onChange={(e) => setAmount(e.target.value)}
          />
          <button type="submit" disabled={busy}>{busy ? "Adding..." : "Add Money"}</button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </header>
  );
}
