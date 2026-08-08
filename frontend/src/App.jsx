import { useState, useEffect } from "react";

function App() {
  const [holdings, setHoldings] = useState([]);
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

  useEffect(() => {
    fetchPortfolio();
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

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <div>
      <h1>Portfolio Tracker</h1>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Ticker"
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

      <ul>
        {holdings.map((h) => (
          <li key={h.id}>
            {h.ticker} — {h.shares} shares @ ${h.current_price}
            (Gain/Loss: ${h.gain_loss.toFixed(2)})
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;