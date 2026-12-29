import { useCallback, useEffect, useRef, useState } from "react";
import {
  buyStock, clearBackup, deposit, findTicker, getQuoteOrSuggest, loadPortfolio, resetAccount, restoreAccount, saveBackup,
  sellStock, startAccount, unwatchStock, watchStock,
} from "./api.js";
import { formatDollars, formatPrice, formatShares } from "./format.js";
import { getMarketStatus } from "./marketHours.js";
import { downloadActivity, getPositions, getSample, getTotals, sharesFor } from "./portfolio.js";
import { useHistory } from "./useHistory.js";
import Activity from "./components/Activity.jsx";
import AddMoney from "./components/AddMoney.jsx";
import CommandLine from "./components/CommandLine.jsx";
import Help from "./components/Help.jsx";
import Holdings from "./components/Holdings.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import Logo from "./components/Logo.jsx";
import Menu from "./components/Menu.jsx";
import Overview from "./components/Overview.jsx";
import Setup from "./components/Setup.jsx";
import Spread from "./components/Spread.jsx";
import StartOver from "./components/StartOver.jsx";
import StatusBar from "./components/StatusBar.jsx";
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
    <div className="pane warning" role="status">
      <p>
        {stale && `Can't refresh ${stale} right now, so you're seeing the last known price. `}
        {unavailable && `Can't get a price for ${unavailable} right now. Counted at what you paid until it's back.`}
      </p>
    </div>
  );
}

function Dashboard({ data, market, updatedAt, loadError, onRetry, change, onReset }) {
  const [range, setRange] = useState("3M");
  const [draft, setDraft] = useState({ id: 0, side: "buy", ticker: "" });
  const [open, setOpen] = useState(null); // "money", "reset", "help", or { ticker }
  const history = useHistory(null, range, data);

  const positions = getPositions(data.portfolio);
  const totals = getTotals(data, positions);
  const watched = data.watchlist.map((w) => w.ticker);

  const close = () => setOpen(null);
  const openStock = (ticker) => setOpen({ ticker });
  const exportActivity = () => downloadActivity(data.activity);
  // puts it in the order form instead of trading straight away
  const fillIn = (side, ticker) => setDraft({ id: draft.id + 1, side, ticker });

  const addMoney = (amount) => change(() => deposit(amount), () => `Added ${formatDollars(amount)}.`);
  const watch = (ticker, on) =>
    change(() => (on ? watchStock : unwatchStock)(ticker), () => `${on ? "Watching" : "Stopped watching"} ${ticker}.`);
  const buy = (order) =>
    change(() => buyStock(order), (r) => `Bought ${formatShares(order.shares)} ${order.ticker} at ${formatPrice(r.buy_price)}.`);
  const sell = (order) =>
    change(
      () => sellStock(order),
      (r) => `Sold ${formatShares(order.shares)} ${order.ticker} at ${formatPrice(r.sell_price)}, a ${r.gain_loss < 0 ? "loss" : "gain"} of ${formatDollars(Math.abs(r.gain_loss))}.`
    );

  const runCommand = async ({ type, ticker, amount, unit, query, range }) => {
    const position = positions.find((p) => p.ticker === ticker);
    if (type === "sell" && !position) throw new Error(`You don't own any ${ticker}.`);
    if (type === "sell" && unit === "dollars" && position.priceStatus === "unavailable") {
      throw new Error(`No price for ${ticker} right now, so this can't be sold yet.`);
    }

    if (type === "open") openStock(await findTicker(query));
    else if (type === "range") setRange(range);
    else if (type === "export") exportActivity();
    else if (type === "help" || type === "reset") setOpen(type);
    else if (type === "add" && !amount) setOpen("money");
    else if (type === "add") await addMoney(amount);
    else if (type === "unwatch") await watch(ticker, false);
    else if (type === "sell" && !amount) fillIn("sell", ticker);
    else if (type === "sell") {
      const shares = amount === "all" ? position.shares : unit === "dollars" ? sharesFor(amount, position.price) : amount;
      await sell({ ticker, shares });
    } else {
      const { price } = await getQuoteOrSuggest(ticker); // only buy and watch are left, both need it to exist
      if (type === "watch") await watch(ticker, true);
      else if (amount) await buy({ ticker, shares: unit === "dollars" ? sharesFor(amount, price) : amount });
      else fillIn("buy", ticker);
    }
  };

  return (
    <>
      <header className="topbar">
        <Logo />
        <CommandLine onRun={runCommand} />
        <Menu
          onAddMoney={() => setOpen("money")} onExport={exportActivity}
          onHelp={() => setOpen("help")} onStartOver={() => setOpen("reset")}
        />
      </header>

      <main className="panes">
        <PriceWarning positions={positions} />
        {loadError && (
          <div className="pane warning" role="alert">
            <p>{loadError} These numbers may be out of date.</p>
            <button type="button" className="text-button" onClick={onRetry}>Try again</button>
          </div>
        )}
        <div className="account">
          <Overview
            totals={totals} history={history} range={range} onRange={setRange} market={market}
            holdingCount={positions.length} onAddMoney={() => setOpen("money")}
          />
        </div>
        <div className="side">
          <Ticket
            key={draft.id} draft={draft} positions={positions} cash={totals.cash}
            onAddMoney={() => setOpen("money")} onOpen={openStock} onBuy={buy} onSell={sell}
          />
          <Watchlist items={data.watchlist} onOpen={openStock} />
        </div>
        <div className="detail">
          <Holdings positions={positions} invested={totals.invested} sparklines={history.sparklines} onOpen={openStock} />
          <div className="split">
            <Spread positions={positions} cash={totals.cash} account={totals.account} />
            <Activity entries={data.activity} />
          </div>
        </div>
      </main>
      <StatusBar market={market} updatedAt={updatedAt} />

      {open === "money" && <AddMoney onClose={close} onDeposit={addMoney} />}
      {open === "reset" && <StartOver onClose={close} onReset={onReset} />}
      {open === "help" && <Help onClose={close} />}
      {open?.ticker && (
        <StockDialog
          key={open.ticker} ticker={open.ticker} onClose={close} onWatch={watch}
          position={positions.find((p) => p.ticker === open.ticker)} watched={watched.includes(open.ticker)}
          onTrade={(side, ticker) => {
            close();
            fillIn(side, ticker);
          }}
        />
      )}
    </>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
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
        setUpdatedAt(new Date());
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
      <Dashboard
        data={data} market={market} updatedAt={updatedAt} loadError={loadError}
        onRetry={refresh} change={change} onReset={reset}
      />
      <div className="toast" role="status">{toast && <p>{toast}</p>}</div>
    </>
  );
}
