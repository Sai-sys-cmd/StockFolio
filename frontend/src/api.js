const API_BASE = (import.meta.env.VITE_API_BASE || "http://localhost:5001").replace(/\/+$/, "");
const SESSION_KEY = "portfolio_session_id";
const BACKUP_KEY = "portfolio_backup";
const TIMEOUT = 90_000; // the free backend can take a full minute to wake up

function makeId() {
  // randomUUID only exists on https and localhost, so testing from my phone over wifi would crash without this
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

// gives this browser its own id, saved locally, so my data never mixes with anyone elses
function getSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = makeId();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

const SESSION_ID = getSessionId();

export class ApiError extends Error {
  constructor(message, { status = 0, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// every call goes through here, so the session id is always attached and failures always end up as
// an error with a readable message
async function request(path, { method = "GET", body } = {}) {
  const headers = { "X-Session-Id": SESSION_ID };
  if (body) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch {
    throw new ApiError("Can't reach the server. It may still be waking up, try again in a moment.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new ApiError(data?.error || `The server had a problem (${res.status}). Try again in a moment.`, {
      status: res.status,
      code: data?.code,
    });
  }
  return data;
}

// the free host wipes the database whenever the server sleeps, so this browser keeps its own copy
export function saveBackup(data) {
  const pick = (row, keys) => Object.fromEntries(keys.map((k) => [k, row[k]]));
  const backup = {
    cash_balance: data.cash_balance,
    holdings: data.portfolio.map((h) => pick(h, ["ticker", "shares", "buy_price", "date_added"])),
    realized_gains: data.realized_gains.map((g) => pick(g, ["ticker", "shares", "buy_price", "sell_price", "date"])),
    // sells are left out, the server rebuilds those from realized_gains
    activity: data.activity
      .filter((entry) => entry.type !== "sell")
      .map((entry) => pick(entry, ["type", "ticker", "shares", "price", "amount", "date"])),
    watchlist: data.watchlist.map((w) => w.ticker),
  };
  localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
}

export function clearBackup() {
  localStorage.removeItem(BACKUP_KEY);
}

function readBackup() {
  try {
    return JSON.parse(localStorage.getItem(BACKUP_KEY));
  } catch {
    return null;
  }
}

// vercel and render dont finish deploying at the same time, so for a minute or two this can be talking
// to an older backend that doesnt send these yet
const getPortfolio = async () => ({ activity: [], watchlist: [], ...(await request("/api/portfolio")) });

export const restoreAccount = (backup) => request("/api/account/restore", { method: "POST", body: backup });

// loads everything the dashboard shows. if the server forgot about me, gives it my copy back first
export async function loadPortfolio() {
  const data = await getPortfolio();
  const backup = data.initialized ? null : readBackup();
  if (!backup) return data;

  try {
    await restoreAccount(backup);
  } catch (err) {
    if (err.status === 400) clearBackup(); // unreadable, no point trying it again next time
    else if (err.code !== "account_exists") throw err; // another tab already restored it, thats fine
  }
  return getPortfolio();
}

export async function getHistory(ticker, range) {
  const path = ticker ? `/api/quote/${encodeURIComponent(ticker)}/history` : "/api/portfolio/history";
  return { points: [], sparklines: {}, missing: [], ...(await request(`${path}?${new URLSearchParams({ range })}`)) };
}
export const getQuote = (ticker) => request(`/api/quote/${encodeURIComponent(ticker)}`);
export const searchTickers = (q) => request(`/api/search?${new URLSearchParams({ q })}`);

// for commands, where theres no list to pick from. a wrong name gets a suggestion instead of a guess,
// nobody wants to find out they bought the wrong company
export async function getQuoteOrSuggest(ticker) {
  try {
    return await getQuote(ticker);
  } catch (err) {
    if (err.status !== 404) throw err;
    const [match] = (await searchTickers(ticker)).results;
    throw new ApiError(match ? `Nothing called ${ticker}. Did you mean ${match.ticker} (${match.name})?` : `Nothing called ${ticker}.`, 404);
  }
}

// just looking is harmless, so a name like "apple" or "coca cola" is fine here
export async function findTicker(query) {
  if (!query.includes(" ")) {
    const quote = await getQuote(query).catch((err) => {
      if (err.status !== 404) throw err;
    });
    if (quote) return quote.ticker ?? query.toUpperCase();
  }
  const [match] = (await searchTickers(query)).results;
  if (!match) throw new ApiError(`Nothing found for "${query}".`, 404);
  return match.ticker;
}

export const startAccount = (starting_balance) =>
  request("/api/account/init", { method: "POST", body: { starting_balance } });
export const deposit = (amount) => request("/api/account/deposit", { method: "POST", body: { amount } });
export const buyStock = (order) => request("/api/holdings", { method: "POST", body: order });
export const sellStock = (order) => request("/api/sell", { method: "POST", body: order });
export const watchStock = (ticker) => request(`/api/watchlist/${encodeURIComponent(ticker)}`, { method: "PUT" });
export const unwatchStock = (ticker) => request(`/api/watchlist/${encodeURIComponent(ticker)}`, { method: "DELETE" });
export const resetAccount = () => request("/api/reset", { method: "DELETE" });
