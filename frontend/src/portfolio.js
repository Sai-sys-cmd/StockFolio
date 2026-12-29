// buying the same stock twice makes two holdings on the server, but on screen its one position
export function getPositions(holdings) {
  const byTicker = new Map();
  for (const h of holdings) {
    const p = byTicker.get(h.ticker) || {
      ticker: h.ticker, name: h.name, sector: h.sector, price: h.current_price, priceStatus: h.price_status,
      dayPercent: h.day_change_percent, shares: 0, cost: 0, value: 0,
    };
    p.shares += h.shares;
    p.cost += h.shares * h.buy_price;
    p.value += h.current_value;
    byTicker.set(h.ticker, p);
  }
  return [...byTicker.values()].map((p) => ({
    ...p,
    shares: Number(p.shares.toFixed(8)), // 0.1 + 0.2 isnt 0.3 in javascript
    averageCost: p.cost / p.shares,
    gain: p.value - p.cost,
    gainPercent: ((p.value - p.cost) / p.cost) * 100,
  }));
}

const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);

export function getTotals(data, positions) {
  const cash = data.cash_balance;
  const invested = sum(positions, "value");
  const dayChange = sum(data.portfolio, "day_change");
  const unrealized = sum(positions, "gain");
  const realized = sum(data.realized_gains, "gain_loss");
  const account = cash + invested;
  const totalGain = unrealized + realized;
  const putIn = account - totalGain; // every dollar in the account was either added or gained
  return {
    cash, invested, account, unrealized, realized, totalGain, dayChange,
    totalPercent: putIn > 0 ? (totalGain / putIn) * 100 : 0,
    dayPercent: invested - dayChange > 0 ? (dayChange / (invested - dayChange)) * 100 : 0,
  };
}

// always rounds down, so asking for $500 never costs $500.01
export const sharesFor = (dollars, price) => Math.floor((dollars / price) * 1e6) / 1e6;

export function downloadActivity(activity) {
  const rows = activity.map((e) => [e.date, e.type, e.ticker, e.shares, e.price, e.amount, e.gain_loss]);
  const csv = [["Date", "Type", "Ticker", "Shares", "Price", "Amount", "Realized gain"], ...rows]
    .map((row) => row.map((cell) => cell ?? "").join(","))
    .join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "stockfolio-activity.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

// something to look around in without having to buy everything first
export function getSample() {
  const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
  const start = 25_000;
  const buys = [
    ["AAPL", 12, 248.5, 190], ["MSFT", 6, 489, 172], ["XOM", 25, 112.4, 160], ["JNJ", 14, 171.2, 121],
    ["PFE", 60, 29.8, 96], ["SPY", 5, 662, 74], ["BTC-USD", 0.04, 52100, 31],
  ].map(([ticker, shares, price, days]) => ({
    type: "buy", ticker, shares, price, amount: Number((shares * price).toFixed(2)), date: daysAgo(days),
  }));
  const sale = { ticker: "XOM", shares: 5, buy_price: 112.4, sell_price: 158.2, date: daysAgo(18) };
  const spent = sum(buys, "amount");

  return {
    cash_balance: Number((start - spent + sale.shares * sale.sell_price).toFixed(2)),
    holdings: buys.map((b) => ({
      ticker: b.ticker,
      shares: b.ticker === sale.ticker ? b.shares - sale.shares : b.shares,
      buy_price: b.price,
      date_added: b.date.slice(0, 10),
    })),
    realized_gains: [sale],
    activity: [{ type: "deposit", amount: start, date: daysAgo(191) }, ...buys],
    watchlist: ["NVDA", "AMZN", "VTI"],
  };
}
