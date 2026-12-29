import { RANGES } from "./ranges.js";

// what the help screen lists, everything here has to work when typed exactly like this
export const COMMANDS = [
  ["aapl", "Look up a stock, by ticker or name"],
  ["buy 5 aapl", "Buy shares at the current price"],
  ["buy $500 nvda", "Buy however many shares that gets you"],
  ["sell 2 aapl", "Sell shares, or a dollar amount with $"],
  ["sell all aapl", "Sell everything you have of one stock"],
  ["watch tsla", "Add to your watchlist, unwatch takes it off"],
  ["add 1000", "Add money to your account"],
  ["1y", "Change the chart to 1d, 1w, 1m, 3m, 1y or all"],
  ["export", "Download your activity as a CSV"],
  ["reset", "Start over"],
  ["help", "Show this list"],
];

const FILLER = new Set(["of", "share", "shares", "worth", "in"]);
const AMOUNT = /^\$?(\d[\d,]*\.?\d*|\.\d+)$/;

const readAmount = (word) => ({ amount: Number(word.replace(/[$,]/g, "")), unit: word.startsWith("$") ? "dollars" : "shares" });

// "buy 5 aapl", "buy $500 of nvda" and "buy aapl 5" all mean what youd expect
function parseTrade(type, words) {
  const rest = words.filter((w) => !FILLER.has(w));
  const amountWord = rest.find((w) => AMOUNT.test(w)) ?? (type === "sell" && rest.includes("all") ? "all" : undefined);
  const [ticker, ...extra] = rest.filter((w) => w !== amountWord);
  if (!ticker || extra.length) return { type: "unclear", message: `Try "${type} 5 aapl" or "${type} $500 aapl".` };
  if (!amountWord) return { type, ticker: ticker.toUpperCase() };
  const { amount, unit } = amountWord === "all" ? { amount: "all", unit: "shares" } : readAmount(amountWord);
  if (amount === 0) return { type: "unclear", message: "That has to be more than zero." };
  return { type, ticker: ticker.toUpperCase(), amount, unit };
}

// turns what was typed into something App.jsx can run. null if theres nothing to run
export function parseCommand(text) {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const [first, ...rest] = words;

  if (first === "buy" || first === "sell") return parseTrade(first, rest);
  if (first === "watch" || first === "unwatch") {
    return rest.length === 1
      ? { type: first, ticker: rest[0].toUpperCase() }
      : { type: "unclear", message: `Try "${first} tsla".` };
  }
  if (first === "add" || first === "deposit") {
    if (rest.length === 0) return { type: "add" };
    const { amount } = AMOUNT.test(rest[0]) ? readAmount(rest[0]) : {};
    return amount > 0 ? { type: "add", amount } : { type: "unclear", message: 'Try "add 1000".' };
  }
  if (words.length === 1) {
    if (RANGES[first.toUpperCase()]) return { type: "range", range: first.toUpperCase() };
    if (["help", "export", "reset"].includes(first)) return { type: first };
  }
  // open is only needed for the few tickers that are also commands, like ALL for allstate
  const query = (first === "open" && rest.length ? rest : words).join(" ");
  return { type: "open", query };
}

// what pressing enter is about to do, shown next to the command while typing
export function describeCommand(command) {
  if (!command) return "";
  const { type, ticker, amount, unit, query, range } = command;
  const howMuch = unit === "dollars" ? `$${amount?.toLocaleString("en-US")} of ` : amount ? `${amount} ` : "";
  switch (type) {
    case "buy":
    case "sell":
      return amount ? `${type} ${howMuch}${ticker}` : `fill in the order for ${ticker}`;
    case "watch":
      return `watch ${ticker}`;
    case "unwatch":
      return `stop watching ${ticker}`;
    case "add":
      return amount ? `add $${amount.toLocaleString("en-US")}` : "add money";
    case "range":
      return `show ${range === "ALL" ? "all time" : range}`;
    case "open":
      return `look up ${query}`;
    case "export":
      return "download your activity";
    case "reset":
      return "start over";
    case "help":
      return "see every command";
    default:
      return "";
  }
}
