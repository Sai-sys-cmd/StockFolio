import { useCallback, useEffect, useRef, useState } from "react";
import {
  buyStock, clearBackup, deposit, loadPortfolio, resetAccount, restoreAccount, saveBackup, sellStock, startAccount,
  unwatchStock, watchStock,
} from "./api.js";
import { formatChange, formatDollars, formatPrice, formatShares } from "./format.js";
import { getMarketStatus } from "./marketHours.js";
import { downloadActivity, getPositions, getSample, getTotals } from "./portfolio.js";
import { useHistory } from "./useHistory.js";
import Activity from "./components/Activity.jsx";
import AddMoney from "./components/AddMoney.jsx";
import Holdings from "./components/Holdings.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import Menu from "./components/Menu.jsx";
import Overview from "./components/Overview.jsx";
import Setup from "./components/Setup.jsx";
import Spread from "./components/Spread.jsx";
import StartOver from "./components/StartOver.jsx";
import StockDialog from "./components/StockDialog.jsx";
import Ticket from "./components/Ticket.jsx";
import Watchlist from "./components/Watchlist.jsx";
import "./App.css";

const REFRESH_EVERY = 60_000;
const TOAST_FOR = 6_000;

function PriceWarning({ positions }) {
  const tickersWith = (status) => positions.filter((p) => p.priceStatus === status).map((p) => p.ticker).join(", ");
  const stale = tickersWith("stale");
  const unavailable = tickersWith("unavailable");
  if (!stale && !unavailable) return null;

  return (
    <div className="warning" role="status">
      <p>
        {stale && `Can't refresh ${stale} right now, so you're seeing the last known price. `}
        {unavailable && `Can't get a price for ${unavailable} right now. Counted at what you paid until it's back.`}
      </p>
    </div>
  );
}

function Dashboard({ data, market, loadError, onRetry, change, onReset }) {
  const [range, setRange] = useState("3M");
  const [draft, setDraft] = useState({ id: 0, side: "buy", ticker: "" });
  const [open, setOpen] = useState(null); // "money", "reset", or { ticker }
  const history = useHistory(null, range, data);

  const positions = getPositions(data.portfolio);
  const totals = getTotals(data, positions);
  const close = () => setOpen(null);
  const openStock = (ticker) => setOpen({ ticker });
  const watched = data.watchlist.map((w) => w.ticker);

  return (
    <>
      <Overview
        totals={totals} history={history} range={range} onRange={setRange} market={market}
        holdingCount={positions.length} onAddMoney={() => setOpen("money")}
        menu={
          <Menu
            onAddMoney={() => setOpen("money")}
            onExport={() => downloadActivity(data.activity)}
            onStartOver={() => setOpen("reset")}
          />
        }
      />

      <main className="wrap">
        <PriceWarning positions={positions} />
        {loadError && (
          <div className="warning" role="alert">
            <p>{loadError} These numbers may be out of date.</p>
            <button type="button" className="text-button" onClick={onRetry}>Try again</button>
          </div>
        )}

        <div className="page">
          <Ticket
            key={draft.id} draft={draft} positions={positions} cash={totals.cash} onAddMoney={() => setOpen("money")} onOpen={openStock}
            onBuy={(order) =>
              change(() => buyStock(order), (r) => `Bought ${formatShares(order.shares)} ${order.ticker} at ${formatPrice(r.buy_price)}.`)
            }
            onSell={(order) =>
              change(
                () => sellStock(order),
                (r) => `Sold ${formatShares(order.shares)} ${order.ticker} at ${formatPrice(r.sell_price)}, a ${r.gain_loss < 0 ? "loss" : "gain"} of ${formatDollars(Math.abs(r.gain_loss))}.`
              )
            }
          />

          <div className="main">
            <Holdings positions={positions} invested={totals.invested} sparklines={history.sparklines} onOpen={openStock} />
            <Spread positions={positions} cash={totals.cash} account={totals.account} />
            <Activity entries={data.activity} />
          </div>

          <Watchlist items={data.watchlist} onOpen={openStock} />
        </div>
      </main>

      {open === "money" && (
        <AddMoney
          onClose={close}
          onDeposit={(amount) => change(() => deposit(amount), () => `Added ${formatChange(amount).slice(1)}.`)}
        />
      )}
      {open === "reset" && <StartOver onClose={close} onReset={onReset} />}
      {open?.ticker && (
        <StockDialog
          key={open.ticker} ticker={open.ticker} onClose={close}
          position={positions.find((p) => p.ticker === open.ticker)}
          watched={watched.includes(open.ticker)}
          onWatch={(ticker, on) => change(() => (on ? watchStock : unwatchStock)(ticker))}
          onTrade={(side, ticker) => {
            close();
            setDraft({ id: draft.id + 1, side, ticker });
          }}
        />
      )}
    </>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState("");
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

  // keeps prices moving while theres something trading, but not for a tab nobody is looking at
  const hasCrypto = data?.portfolio.some((h) => h.sector === "Crypto") ?? false; // crypto never closes
  useEffect(() => {
    const timer = setInterval(() => {
      const status = getMarketStatus();
      setMarket(status);
      if ((status.isOpen || hasCrypto) && !document.hidden) refresh();
    }, REFRESH_EVERY);
    return () => clearInterval(timer);
  }, [refresh, hasCrypto]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), TOAST_FOR);
    return () => clearTimeout(timer);
  }, [toast]);

  // runs something that changes the account, then reloads so every number on screen matches
  const change = async (action, describe) => {
    let result;
    try {
      result = await action();
    } catch (err) {
      if (err.code !== "no_account") throw err;
      // the server went to sleep and lost everything while this tab was open. loading restores it
      await refresh();
      throw new Error("The server restarted, so your portfolio was just restored. Try that again.", { cause: err });
    }
    if (describe) setToast(describe(result));
    await refresh();
  };

  const reset = async () => {
    await resetAccount();
    clearBackup();
    setToast("");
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
    return (
      <Setup
        onStart={(balance) => change(() => startAccount(balance))}
        onSample={() => change(() => restoreAccount(getSample()))}
      />
    );
  }

  return (
    <>
      <Dashboard data={data} market={market} loadError={loadError} onRetry={refresh} change={change} onReset={reset} />
      <div className="toast" role="status">{toast && <p>{toast}</p>}</div>
    </>
  );
}
