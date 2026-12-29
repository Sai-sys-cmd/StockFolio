import test from "node:test";
import assert from "node:assert/strict";
import { COMMANDS, describeCommand, parseCommand } from "./commands.js";

const cases = {
  "buy 5 aapl": { type: "buy", ticker: "AAPL", amount: 5, unit: "shares" },
  "BUY aapl 5": { type: "buy", ticker: "AAPL", amount: 5, unit: "shares" },
  "buy $1,500.50 of nvda": { type: "buy", ticker: "NVDA", amount: 1500.5, unit: "dollars" },
  "buy .5 shares of btc-usd": { type: "buy", ticker: "BTC-USD", amount: 0.5, unit: "shares" },
  "  sell   all aapl ": { type: "sell", ticker: "AAPL", amount: "all", unit: "shares" },
  "sell $200 aapl": { type: "sell", ticker: "AAPL", amount: 200, unit: "dollars" },
  "sell aapl": { type: "sell", ticker: "AAPL" },
  "sell 5 all": { type: "sell", ticker: "ALL", amount: 5, unit: "shares" }, // allstate, not everything
  "watch tsla": { type: "watch", ticker: "TSLA" },
  "unwatch tsla": { type: "unwatch", ticker: "TSLA" },
  "add 1000": { type: "add", amount: 1000 },
  "deposit $50": { type: "add", amount: 50 },
  add: { type: "add" },
  "1y": { type: "range", range: "1Y" },
  all: { type: "range", range: "ALL" },
  "open all": { type: "open", query: "all" },
  aapl: { type: "open", query: "aapl" },
  "coca cola": { type: "open", query: "coca cola" },
  help: { type: "help" },
};

for (const [text, expected] of Object.entries(cases)) {
  test(`"${text}"`, () => assert.deepEqual(parseCommand(text), expected));
}

test("nothing typed means nothing to run", () => {
  assert.equal(parseCommand("   "), null);
});

test("anything that isnt clearly a trade never becomes one", () => {
  for (const text of ["buy", "sell", "sell all", "buy 5", "buy 0 aapl", "buy 5 6 aapl", "buy -5 aapl", "buy 5 aapl msft", "buy all aapl", "add lots", "watch"]) {
    const command = parseCommand(text);
    assert.equal(command.type, "unclear", text);
    assert.ok(command.message, text);
  }
});

test("every command in the help list works and says what it will do", () => {
  for (const [text] of COMMANDS) {
    const command = parseCommand(text);
    assert.notEqual(command.type, "unclear", text);
    assert.ok(describeCommand(command), text);
  }
});
