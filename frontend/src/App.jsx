function App() {
  const holdings = [
    { ticker: "AAPL", shares: 10, currentPrice: 313.33 },
    { ticker: "TSLA", shares: 5, currentPrice: 328.58 },
  ];

  return (
    <div>
      <h1>Portfolio Tracker</h1>
      <ul>
        {holdings.map((h) => (
          <li key={h.ticker}>
            {h.ticker} — {h.shares} shares @ ${h.currentPrice}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;