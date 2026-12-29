import test from "node:test";
import assert from "node:assert/strict";
import { getPositions, getSample, getTotals } from "./portfolio.js";

const holding = (ticker, shares, buyPrice, price, dayChange = 0) => ({
  ticker, name: ticker, sector: "Technology", shares, buy_price: buyPrice, current_price: price,
  current_value: shares * price, day_change: dayChange, day_change_percent: 0, price_status: "live",
});

test("buying the same stock twice shows as one position at the average cost", () => {
  const [aapl, ...rest] = getPositions([holding("AAPL", 1, 100, 200), holding("AAPL", 3, 200, 200)]);
  assert.equal(rest.length, 0);
  assert.equal(aapl.shares, 4);
  assert.equal(aapl.averageCost, 175);
  assert.equal(aapl.value, 800);
  assert.equal(aapl.gain, 100);
  assert.equal(aapl.gainPercent.toFixed(2), "14.29");
});

test("fractions of a share add up cleanly", () => {
  const [btc] = getPositions([holding("BTC-USD", 0.1, 10, 10), holding("BTC-USD", 0.2, 10, 10)]);
  assert.equal(btc.shares, 0.3);
});

test("total gain is measured against the money put in, not the money invested", () => {
  // put in 1000, bought 500 of stock thats now 600, and an earlier sale made 50
  const data = { cash_balance: 550, portfolio: [holding("AAPL", 5, 100, 120, 20)], realized_gains: [{ gain_loss: 50 }] };
  const totals = getTotals(data, getPositions(data.portfolio));
  assert.equal(totals.account, 1150);
  assert.equal(totals.unrealized, 100);
  assert.equal(totals.realized, 50);
  assert.equal(totals.totalGain, 150);
  assert.equal(totals.totalPercent, 15);
  assert.equal(totals.dayPercent.toFixed(2), "3.45"); // 20 on top of 580
});

test("an account with only cash is flat", () => {
  const totals = getTotals({ cash_balance: 1000, portfolio: [], realized_gains: [] }, []);
  assert.equal(totals.account, 1000);
  assert.equal(totals.totalPercent, 0);
  assert.equal(totals.dayPercent, 0);
});

test("the sample portfolio adds up to what was deposited", () => {
  const { cash_balance, holdings, realized_gains, activity } = getSample();
  const stillInvested = holdings.reduce((total, h) => total + h.shares * h.buy_price, 0);
  const gained = realized_gains.reduce((total, s) => total + s.shares * (s.sell_price - s.buy_price), 0);
  assert.equal((cash_balance + stillInvested - gained).toFixed(2), activity[0].amount.toFixed(2));
});
