import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  buyHolding, clearBackup, deposit, loadPortfolio, resetAccount, saveBackup, sellHolding, startAccount,
} from "./api.js";
import { formatChange, formatPrice, formatShares } from "./format.js";
import { getMarketStatus } from "./marketHours.js";
import BuyForm from "./components/BuyForm.jsx";
import Header from "./components/Header.jsx";
import Holdings from "./components/Holdings.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import Setup from "./components/Setup.jsx";
import SoldTrades from "./components/SoldTrades.jsx";
import "./App.css";

// the chart library is most of the download, so it only loads once theres something to draw
const Charts = lazy(() => import("./components/Charts.jsx"));

const REFRESH_EVERY = 60_000;

// buying the same stock twice makes two holdings, but charts and rankings should treat it as one
function groupByTicker(holdings) {
  const groups = new Map();
  for (const h of holdings) {
    const g = groups.get(h.ticker) || { ticker: h.ticker, value: 0, cost: 0 };
    g.value += h.current_value;
    g.cost += h.shares * h.buy_price;
    groups.set(h.ticker, g);
  }
  return [...groups.values()].map((g) => ({ ...g, gainPercent: ((g.value - g.cost) / g.cost) * 100 }));
}

function PriceWarning({ holdings }) {
  const tickersWith = (status) => [
    ...new Set(holdings.filter((h) => h.price_status === status).map((h) => h.ticker)),
  ].join(", ");
  const stale = tickersWith("stale");
  const unavailable = tickersWith("unavailable");
  if (!stale && !unavailable) return null;

  return (
    <div className="market-banner" role="status">
      {stale && <p>Can&apos;t refresh prices right now for {stale}. Showing the last known price.</p>}
      {unavailable && <p>Can&apos;t load prices right now for {unavailable}. Counted at what you paid until they&apos;re back.</p>}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [market, setMarket] = useState(() => getMarketStatus());
  const latestLoad = useRef(0);

  const refresh = useCallback(() => {
    const thisLoad = ++latestLoad.current;
    const isLatest = () => thisLoad === latestLoad.current; // false once something newer is on its way
    return loadPortfolio().then(
      (next) => {
        if (!isLatest()) return;
        if (next.initialized) saveBackup(next);
        setData(next);
        setLoadError("");
      },
      (err) => isLatest() && setLoadError(err.message)
    );
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // keeps prices moving while the market is open, but not for a tab nobody is looking at
  useEffect(() => {
    const timer = setInterval(() => {
      const status = getMarketStatus();
      setMarket(status);
      if (status.isOpen && !document.hidden) refresh();
    }, REFRESH_EVERY);
    return () => clearInterval(timer);
  }, [refresh]);

  // runs something that changes the account, then reloads so every number on screen matches
  const change = async (action, describe) => {
    setNotice("");
    let result;
    try {
      result = await action();
    } catch (err) {
      if (err.code !== "no_account") throw err;
      // the server went to sleep and lost everything while this tab was open. loading restores it
      await refresh();
      throw new Error("The server restarted, so your portfolio was just restored. Try that again.", { cause: err });
    }
    if (describe) setNotice(describe(result));
    await refresh();
  };

  const handleReset = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to reset all data? This will permanently delete every holding and all realized gains history, and take you back to the starting screen."
    );
    if (!confirmed) return;
    await resetAccount();
    clearBackup();
    setNotice("");
    await refresh();
  };

  if (!data) {
    const retry = () => {
      setLoadError("");
      refresh();
    };
    return <LoadingScreen error={loadError} onRetry={retry} />;
  }

  if (!data.initialized) {
    return <Setup onStart={(balance) => change(() => startAccount(balance))} />;
  }

  const holdings = data.portfolio;
  const positions = groupByTicker(holdings);

  return (
    <main className="app">
      <Header
        holdings={holdings}
        positions={positions}
        realizedGains={data.realized_gains}
        cash={data.cash_balance}
        onDeposit={(amount) => change(() => deposit(amount))}
        onReset={handleReset}
      />

      {!market.isOpen && (
        <div className="market-banner">
          The stock market is closed. Stock prices are from the last close. Next open: {market.nextOpen}
        </div>
      )}
      <PriceWarning holdings={holdings} />
      {loadError && (
        <div className="error-banner" role="alert">
          <span>{loadError} These numbers may be out of date.</span>
          <button className="secondary-btn" onClick={refresh}>Try Again</button>
        </div>
      )}
      {notice && <div className="notice" role="status">{notice}</div>}

      <BuyForm
        cash={data.cash_balance}
        onBuy={(order) =>
          change(
            () => buyHolding(order),
            (r) => `Bought ${formatShares(order.shares)} ${order.ticker.toUpperCase()} at ${formatPrice(r.buy_price)}.`
          )
        }
      />

      {holdings.length > 0 && (
        <Suspense fallback={<section className="card charts-placeholder">Loading charts...</section>}>
          <Charts holdings={holdings} positions={positions} refreshKey={data} />
        </Suspense>
      )}

      <Holdings
        holdings={holdings}
        onSell={(holding, shares) =>
          change(
            () => sellHolding(holding.id, shares),
            (r) =>
              `Sold ${formatShares(shares)} ${holding.ticker} at ${formatPrice(r.sell_price)}. Realized ${formatChange(r.gain_loss)}.`
          )
        }
      />

      <SoldTrades trades={data.realized_gains} />
    </main>
  );
}
