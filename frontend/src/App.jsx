import { useState, useEffect } from "react";

function App() {
  const [holdings, setHoldings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://localhost:5001/api/portfolio")
      .then((res) => res.json())
      .then((data) => {
        setHoldings(data.portfolio);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <div>
      <h1>Portfolio Tracker</h1>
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