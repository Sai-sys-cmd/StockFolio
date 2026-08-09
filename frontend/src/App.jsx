import { useState, useEffect } from "react";
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
} from "recharts";
import "./App.css";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#A28DFF", "#FF6699"];

function App() {
  const [holdings, setHoldings] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(true);

  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [buyPrice, setBuyPrice] = useState("");

  const fetchPortfolio = () => {
    fetch("http://localhost:5001/api/portfolio")
      .then((res) => res.json())
      .then((data) => {
        setHoldings(data.portfolio);
        setLoading(false);
      });
  };

  const fetchSnapshots = () => {
    fetch("http://localhost:5001/api/snapshots")
      .then((res) => res.json())
      .then((data) => setSnapshots(data.snapshots));
  };

  useEffect(() => {
    fetchPortfolio();
    fetchSnapshots();
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    fetch("http://localhost:5001/api/holdings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticker: ticker.toUpperCase(),
        shares: parseFloat(shares),
        buy_price: parseFloat(buyPrice),
        date_added: new Date().toISOString().split("T")[0],
      }),
    }).then(() => {
      setTicker("");
      setShares("");
      setBuyPrice("");
      fetchPortfolio();
    });
  };

  const handleDelete = (id) => {
    fetch(`http://localhost:5001/api/holdings/${id}`, { method: "DELETE" }).then(() => {
      fetchPortfolio();
    });
  };

  const handleSaveSnapshot = () => {
    fetch("http://localhost:5001/api/snapshot", { method: "POST" }).then(() => {
      fetchSnapshots();
    });
  };

  const getSectorData = () => {
    const sectorTotals = {};
    holdings.forEach((h) => {
      const sector = h.sector || "Unknown";
      sectorTotals[sector] = (sectorTotals[sector] || 0) + h.current_value;
    });
    return Object.keys(sectorTotals).map((sector) => ({
      name: sector,
      value: sectorTotals[sector],
    }));
  };

  const getSnapshotData = () => {
    return snapshots.map((s) => {
      const dt = new Date(s.timestamp);
      return {
        label: dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        value: Math.round(s.total_value * 100) / 100,
      };
    });
  };

  if (loading) {
    return <div className="loading-screen">Loading...</div>;
  }

  const sectorData = getSectorData();
  const snapshotData = getSnapshotData();
  const totalValue = holdings.reduce((sum, h) => sum + h.current_value, 0);
  const totalGainLoss = holdings.reduce((sum, h) => sum + h.gain_loss, 0);

  return (
    <div className="app">
      <header className="app-header">
        <h1>Portfolio Tracker</h1>
        <div className="header-stats">
          <div className="stat">
            <span className="stat-label">Total Value</span>
            <span className="stat-value">${totalValue.toFixed(2)}</span>
          </div>
          <div className={`stat ${totalGainLoss >= 0 ? "positive" : "negative"}`}>
            <span className="stat-label">Total Gain/Loss</span>
            <span className="stat-value">
              {totalGainLoss >= 0 ? "+" : ""}${totalGainLoss.toFixed(2)}
            </span>
          </div>
        </div>
      </header>

      <div className="card">
        <h2>Add Holding</h2>
        <form className="holding-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Ticker (e.g. AAPL)"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
          />
          <input
            type="number"
            placeholder="Shares"
            value={shares}
            onChange={(e) => setShares(e.target.value)}
          />
          <input
            type="number"
            placeholder="Buy Price"
            value={buyPrice}
            onChange={(e) => setBuyPrice(e.target.value)}
          />
          <button type="submit">Add Holding</button>
        </form>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Sector Breakdown</h2>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={sectorData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={90}
                label
              >
                {sectorData.map((entry, index) => (
                  <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-header-row">
            <h2>Value Over Time</h2>
            <button className="secondary-btn" onClick={handleSaveSnapshot}>
              Save Snapshot
            </button>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={snapshotData}>
              <defs>
                <linearGradient id="valueGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0088FE" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#0088FE" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis dataKey="label" stroke="#888" />
              <YAxis domain={["auto", "auto"]} stroke="#888" />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#0088FE"
                strokeWidth={2}
                fill="url(#valueGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <h2>Holdings</h2>
        <table className="holdings-table">
          <thead>
            <tr>
              <th>Ticker</th>
              <th>Sector</th>
              <th>Shares</th>
              <th>Buy Price</th>
              <th>Current Price</th>
              <th>Value</th>
              <th>Gain/Loss</th>
              <th></th>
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
                <td>${h.current_value.toFixed(2)}</td>
                <td className={h.gain_loss >= 0 ? "positive" : "negative"}>
                  {h.gain_loss >= 0 ? "+" : ""}${h.gain_loss.toFixed(2)} (
                  {h.gain_loss_percent.toFixed(1)}%)
                </td>
                <td>
                  <button className="delete-btn" onClick={() => handleDelete(h.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default App;