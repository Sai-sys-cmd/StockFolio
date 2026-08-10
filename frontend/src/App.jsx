import { useState, useEffect } from "react";
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
} from "recharts";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";

// gives this browser its own id, saved locally, so my data never mixes with anyone elses
function getSessionId() {
  let id = localStorage.getItem("portfolio_session_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("portfolio_session_id", id);
  }
  return id;
}

const SESSION_ID = getSessionId();

// wraps fetch so i dont forget to attach my session id on every single call
function apiFetch(path, options = {}) {
  return fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      "X-Session-Id": SESSION_ID,
    },
  });
}

const COLORS = ["#4C6EF5", "#38A3A5", "#D9A441", "#C7594C", "#8977B5", "#5C8374", "#B08968", "#748CAB"];
const tooltipStyle = { background: "#1a1d27", border: "1px solid #2c313f", borderRadius: 8, color: "#e5e7eb" };
const RANGES = ["1D", "1W", "1M", "3M", "1Y", "ALL"];

// little helpers so im not repeating this formatting stuff everywhere
const dollarFormat = (v) => `$${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const pieLabel = (entry) => `$${Math.round(entry.value).toLocaleString()}`;
const formatMoney = (v) => `${v < 0 ? "-" : "+"}$${Math.abs(v).toFixed(2)}`;
const formatPercent = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

// hardcoded us market holidays for 2026 and 2027, doesnt update on its own past that
// good enough for now, a real version would pull this from an actual calendar
const MARKET_HOLIDAYS = [
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
  "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31",
  "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
];

// grabs the current date and time as if i was standing in toronto, regardless of where the browser actually is
function getTorontoParts(date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Toronto",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
    hour12: false, weekday: "short",
  });
  const parts = fmt.formatToParts(date);
  const map = {};
  parts.forEach((p) => (map[p.type] = p.value));
  return map;
}

// checks if the market is open right now, toronto time, weekdays 9:30 to 4, minus holidays
function getMarketStatus() {
  const parts = getTorontoParts(new Date());
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const isWeekend = parts.weekday === "Sat" || parts.weekday === "Sun";
  const isHoliday = MARKET_HOLIDAYS.includes(dateStr);
  const minutesNow = parseInt(parts.hour, 10) * 60 + parseInt(parts.minute, 10);
  const isWithinHours = minutesNow >= 9 * 60 + 30 && minutesNow < 16 * 60;
  return { isOpen: !isWeekend && !isHoliday && isWithinHours };
}

// turns a date string into something readable like "Tuesday, August 11 at 9:30 AM ET"
function formatOpenLabel(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = anchor.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const monthDay = anchor.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  return `${weekday}, ${monthDay} at 9:30 AM ET`;
}

// walks forward day by day to find the next real trading day and time
function getNextOpenLabel() {
  const now = new Date();
  for (let i = 0; i < 10; i++) {
    const candidate = new Date(now);
    candidate.setDate(candidate.getDate() + i);
    const parts = getTorontoParts(candidate);
    const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
    const isWeekend = parts.weekday === "Sat" || parts.weekday === "Sun";
    const isHoliday = MARKET_HOLIDAYS.includes(dateStr);
    if (isWeekend || isHoliday) continue;

    if (i === 0) {
      const minutesNow = parseInt(parts.hour, 10) * 60 + parseInt(parts.minute, 10);
      if (minutesNow < 9 * 60 + 30) {
        return formatOpenLabel(dateStr);
      }
      continue;
    }
    return formatOpenLabel(dateStr);
  }
  return "soon";
}

// shows up whenever the market is closed, tells people prices are frozen and when itll reopen
function MarketStatusBanner() {
  const status = getMarketStatus();
  if (status.isOpen) return null;

  return (
    <div className="market-banner">
      Market is currently closed. Prices shown are from the last close. Next open: {getNextOpenLabel()}
    </div>
  );
}

// small chart icon for the header so the logo isnt just plain text
function LogoIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="12" width="4" height="9" rx="1" fill="#4C6EF5" />
      <rect x="10" y="7" width="4" height="14" rx="1" fill="#5C8374" />
      <rect x="17" y="3" width="4" height="18" rx="1" fill="#D9A441" />
    </svg>
  );
}

function App() {
  const [holdings, setHoldings] = useState([]);
  const [history, setHistory] = useState([]);
  const [realizedGains, setRealizedGains] = useState([]);
  const [cashBalance, setCashBalance] = useState(0);
  const [accountInitialized, setAccountInitialized] = useState(false);
  const [loading, setLoading] = useState(true);

  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [formError, setFormError] = useState("");
  const [sellAmounts, setSellAmounts] = useState({});

  const [historyRange, setHistoryRange] = useState("1M");
  const [historyTicker, setHistoryTicker] = useState("ALL");

  const [startingBalanceInput, setStartingBalanceInput] = useState("10000");
  const [setupError, setSetupError] = useState("");

  const [depositAmount, setDepositAmount] = useState("");
  const [depositError, setDepositError] = useState("");

  const fetchPortfolio = () => {
    apiFetch("/api/portfolio")
      .then((res) => res.json())
      .then((data) => setHoldings(data.portfolio));
  };

  const fetchHistory = (range = historyRange, tkr = historyTicker) => {
    apiFetch(`/api/portfolio/history?range=${range}&ticker=${tkr}`)
      .then((res) => res.json())
      .then((data) => setHistory(data.history));
  };

  const fetchRealizedGains = () => {
    apiFetch("/api/realized-gains")
      .then((res) => res.json())
      .then((data) => setRealizedGains(data.realized_gains));
  };

  const fetchAccount = () => {
    // this one decides if i see the dashboard or get sent to setup
    apiFetch("/api/account")
      .then((res) => res.json())
      .then((data) => {
        setCashBalance(data.cash_balance);
        setAccountInitialized(data.initialized);
        setLoading(false);
        if (data.initialized) {
          fetchPortfolio();
          fetchHistory();
          fetchRealizedGains();
        }
      });
  };

  useEffect(() => {
    fetchAccount();
  }, []);

  const handleSetupSubmit = (e) => {
    e.preventDefault();
    setSetupError("");
    const amount = parseFloat(startingBalanceInput);

    if (!amount || amount <= 0) {
      setSetupError("Enter a starting balance greater than $0.");
      return;
    }

    apiFetch("/api/account/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ starting_balance: amount }),
    })
      .then((res) => res.json())
      .then((data) => {
        setCashBalance(data.cash_balance);
        setAccountInitialized(true);
        fetchPortfolio();
        fetchHistory();
        fetchRealizedGains();
      });
  };

  const handleDeposit = (e) => {
    e.preventDefault();
    setDepositError("");
    const amount = parseFloat(depositAmount);

    if (!amount || amount <= 0) {
      setDepositError("Enter an amount greater than $0.");
      return;
    }

    apiFetch("/api/account/deposit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount }),
    })
      .then((res) => res.json())
      .then((data) => {
        setCashBalance(data.cash_balance);
        setDepositAmount("");
      });
  };

  const handleRangeChange = (range) => {
    setHistoryRange(range);
    fetchHistory(range, historyTicker);
  };

  const handleHistoryTickerChange = (tkr) => {
    setHistoryTicker(tkr);
    fetchHistory(historyRange, tkr);
  };

  const handleUseMarketPrice = () => {
    if (!ticker) {
      setFormError("Type a ticker first, then click Use Market Price.");
      return;
    }
    apiFetch(`/api/price/${ticker.toUpperCase()}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.price) {
          setBuyPrice(data.price.toString());
          setFormError("");
        } else {
          setFormError(data.error || "Could not fetch price for that ticker.");
        }
      });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError("");

    apiFetch("/api/holdings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticker: ticker.toUpperCase(),
        shares: parseFloat(shares),
        buy_price: parseFloat(buyPrice),
        date_added: new Date().toISOString().split("T")[0],
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to add holding");
        return data;
      })
      .then(() => {
        setTicker("");
        setShares("");
        setBuyPrice("");
        fetchPortfolio();
        fetchHistory();
        fetchAccount();
      })
      .catch((err) => setFormError(err.message));
  };

  const handleSellChange = (id, value) => {
    setSellAmounts((prev) => ({ ...prev, [id]: value }));
  };

  const handleSell = (id) => {
    const sharesToSell = parseFloat(sellAmounts[id]);
    if (!sharesToSell || sharesToSell <= 0) return;

    apiFetch(`/api/holdings/${id}/sell`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shares: sharesToSell }),
    }).then(() => {
      setSellAmounts((prev) => ({ ...prev, [id]: "" }));
      fetchPortfolio();
      fetchHistory();
      fetchRealizedGains();
      fetchAccount();
    });
  };

  const handleReset = () => {
    const confirmed = window.confirm(
      "Are you sure you want to reset all data? This will permanently delete every holding and all realized gains history, and take you back to the starting screen."
    );
    if (!confirmed) return;

    apiFetch("/api/reset", { method: "DELETE" }).then(() => {
      setHoldings([]);
      setHistory([]);
      setRealizedGains([]);
      setCashBalance(0);
      setAccountInitialized(false);
    });
  };

  const getSectorData = () => {
    const totals = {};
    holdings.forEach((h) => {
      const sector = h.sector || "Unknown";
      totals[sector] = (totals[sector] || 0) + h.current_value;
    });
    return Object.keys(totals).map((name) => ({ name, value: totals[name] }));
  };

  const getAllocationData = () => {
    return holdings.map((h) => ({ name: h.ticker, value: h.current_value }));
  };

  if (loading) {
    return <div className="loading-screen">Loading...</div>;
  }

  if (!accountInitialized) {
    return (
      <div className="setup-screen">
        <div className="setup-card">
          <div className="setup-logo">
            <LogoIcon />
            <h1>StockFolio</h1>
          </div>
          <p className="setup-subtitle">
            A simulated stock portfolio that runs on real, live market prices.
          </p>
          <ul className="setup-instructions">
            <li>Buy and sell mock holdings using prices pulled live from the market</li>
            <li>Track gain and loss, sector breakdown, and portfolio value over time</li>
            <li>Pick your own starting cash balance, you can only buy what you can actually afford</li>
            <li>Nothing here is real. No real money, no real trades, just live prices</li>
          </ul>
          <form className="setup-form" onSubmit={handleSetupSubmit}>
            <label htmlFor="startingBalance">Starting cash balance</label>
            <input
              id="startingBalance"
              type="number"
              placeholder="10000"
              value={startingBalanceInput}
              onChange={(e) => setStartingBalanceInput(e.target.value)}
            />
            <button type="submit">Get Started</button>
          </form>
          {setupError && <p className="form-error">{setupError}</p>}
        </div>
      </div>
    );
  }

  const sectorData = getSectorData();
  const allocationData = getAllocationData();
  const holdingsValue = holdings.reduce((sum, h) => sum + h.current_value, 0);
  const accountValue = cashBalance + holdingsValue;
  const totalGainLoss = holdings.reduce((sum, h) => sum + h.gain_loss, 0);
  const totalDayChange = holdings.reduce((sum, h) => sum + h.day_change, 0);
  const totalDayChangePercent = holdingsValue ? (totalDayChange / (holdingsValue - totalDayChange)) * 100 : 0;
  const totalRealized = realizedGains.reduce((sum, r) => sum + r.gain_loss, 0);

  const bestPerformer = holdings.length
    ? holdings.reduce((a, b) => (a.gain_loss_percent > b.gain_loss_percent ? a : b))
    : null;
  const worstPerformer = holdings.length
    ? holdings.reduce((a, b) => (a.gain_loss_percent < b.gain_loss_percent ? a : b))
    : null;

  const chartTrendColor =
    history.length >= 2 && history[history.length - 1].value < history[0].value ? "#c65a5a" : "#5c8374";

  const tickInterval = history.length > 8 ? Math.ceil(history.length / 8) - 1 : 0;

  const totalCost =
    shares && buyPrice && !isNaN(parseFloat(shares)) && !isNaN(parseFloat(buyPrice))
      ? parseFloat(shares) * parseFloat(buyPrice)
      : null;
  const insufficientFunds = totalCost !== null && Math.round(totalCost * 100) > Math.round(cashBalance * 100);

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header-top">
          <div className="app-logo">
            <LogoIcon />
            <h1>StockFolio</h1>
          </div>
          <button className="reset-btn" onClick={handleReset}>Reset All Data</button>
        </div>

        <div className="header-stats">
          <div className="stat">
            <span className="stat-label">Account Value</span>
            <span className="stat-value">${accountValue.toFixed(2)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Cash Balance</span>
            <span className="stat-value">${cashBalance.toFixed(2)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Holdings Value</span>
            <span className="stat-value">${holdingsValue.toFixed(2)}</span>
          </div>
          <div className={`stat ${totalDayChange >= 0 ? "positive" : "negative"}`}>
            <span className="stat-label">Today</span>
            <span className="stat-value">
              {formatMoney(totalDayChange)} ({formatPercent(totalDayChangePercent)})
            </span>
          </div>
          <div className={`stat ${totalGainLoss >= 0 ? "positive" : "negative"}`}>
            <span className="stat-label">Unrealized Gain/Loss</span>
            <span className="stat-value">{formatMoney(totalGainLoss)}</span>
          </div>
          <div className={`stat ${totalRealized >= 0 ? "positive" : "negative"}`}>
            <span className="stat-label">Realized Gain/Loss</span>
            <span className="stat-value">{formatMoney(totalRealized)}</span>
          </div>
          {bestPerformer && (
            <div className="stat positive">
              <span className="stat-label">Best Performer</span>
              <span className="stat-value">{bestPerformer.ticker} {formatPercent(bestPerformer.gain_loss_percent)}</span>
            </div>
          )}
          {worstPerformer && worstPerformer.ticker !== bestPerformer.ticker && (
            <div className={`stat ${worstPerformer.gain_loss_percent >= 0 ? "positive" : "negative"}`}>
              <span className="stat-label">Worst Performer</span>
              <span className="stat-value">{worstPerformer.ticker} {formatPercent(worstPerformer.gain_loss_percent)}</span>
            </div>
          )}
        </div>

        <div className="deposit-row">
          <form className="deposit-form" onSubmit={handleDeposit}>
            <input
              type="number"
              placeholder="Amount to add"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
            />
            <button type="submit">Add Money</button>
          </form>
          {depositError && <p className="form-error">{depositError}</p>}
        </div>
      </header>

      <MarketStatusBanner />

      <div className="card">
        <h2>Add Holding</h2>
        <form className="holding-form" onSubmit={handleSubmit}>
          <input type="text" placeholder="Ticker (e.g. AAPL)" value={ticker}
            onChange={(e) => setTicker(e.target.value)} />
          <input type="number" placeholder="Shares" value={shares}
            onChange={(e) => setShares(e.target.value)} />
          <input type="number" placeholder="Buy Price" value={buyPrice}
            onChange={(e) => setBuyPrice(e.target.value)} />
          <button type="button" className="secondary-btn" onClick={handleUseMarketPrice}>
            Use Market Price
          </button>
          <button type="submit">Add Holding</button>
        </form>
        {totalCost !== null && (
          <p className={insufficientFunds ? "cost-preview insufficient" : "cost-preview"}>
            Total cost: ${totalCost.toFixed(2)}
            {insufficientFunds && ` (more than your $${cashBalance.toFixed(2)} cash balance)`}
          </p>
        )}
        {formError && <p className="form-error">{formError}</p>}
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Sector Breakdown</h2>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart margin={{ top: 30, right: 30, bottom: 10, left: 30 }}>
              <Pie data={sectorData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={pieLabel}>
                {sectorData.map((entry, index) => (
                  <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={dollarFormat} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h2>Portfolio Allocation</h2>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart margin={{ top: 30, right: 30, bottom: 10, left: 30 }}>
              <Pie data={allocationData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={pieLabel}>
                {allocationData.map((entry, index) => (
                  <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={dollarFormat} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-header-row">
          <h2>Value Over Time</h2>
          <div className="chart-controls">
            <select value={historyTicker} onChange={(e) => handleHistoryTickerChange(e.target.value)}>
              <option value="ALL">Total Portfolio</option>
              {holdings.map((h) => (
                <option key={h.ticker} value={h.ticker}>{h.ticker}</option>
              ))}
            </select>
            <div className="range-buttons">
              {RANGES.map((r) => (
                <button
                  key={r}
                  className={r === historyRange ? "range-btn active" : "range-btn"}
                  onClick={() => handleRangeChange(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={history} margin={{ top: 24, right: 20, left: 30, bottom: 0 }}>
            <defs>
              <linearGradient id="valueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={chartTrendColor} stopOpacity={0.5} />
                <stop offset="95%" stopColor={chartTrendColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#262a38" />
            <XAxis dataKey="date" stroke="#888" interval={tickInterval} minTickGap={20} tick={{ fontSize: 12 }} />
            <YAxis
              domain={["auto", "auto"]}
              stroke="#888"
              tickFormatter={dollarFormat}
              width={115}
              tickCount={6}
              tick={{ fontSize: 12 }}
            />
            <Tooltip contentStyle={tooltipStyle} formatter={dollarFormat} />
            <Area type="monotone" dataKey="value" stroke={chartTrendColor} strokeWidth={2} fill="url(#valueGradient)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <h2>Holdings</h2>
        <div className="table-wrapper">
          <table className="holdings-table">
            <thead>
              <tr>
                <th>Ticker</th><th>Sector</th><th>Shares</th><th>Buy Price</th>
                <th>Current Price</th><th>Today</th><th>Value</th><th>Gain/Loss</th><th>Sell</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((h) => (
                <tr key={h.id}>
                  <td className="ticker-cell">{h.ticker}</td>
                  <td>{h.sector}</td>
                  <td>{h.shares}</td>
                  <td>${h.buy_price.toFixed(2)}</td>
                  <td>${h.current_price.toFixed(2)}</td>
                  <td className={h.day_change >= 0 ? "positive" : "negative"}>
                    {formatPercent(h.day_change_percent)}
                  </td>
                  <td>${h.current_value.toFixed(2)}</td>
                  <td className={h.gain_loss >= 0 ? "positive" : "negative"}>
                    {formatMoney(h.gain_loss)} ({formatPercent(h.gain_loss_percent)})
                  </td>
                  <td className="sell-cell">
                    <input
                      type="number"
                      placeholder="Qty"
                      value={sellAmounts[h.id] || ""}
                      onChange={(e) => handleSellChange(h.id, e.target.value)}
                    />
                    <button className="sell-btn" onClick={() => handleSell(h.id)}>Sell</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default App;