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
  localStorage.setItem(
    BACKUP_KEY,
    JSON.stringify({
      cash_balance: data.cash_balance,
      holdings: data.portfolio.map((h) => pick(h, ["ticker", "shares", "buy_price", "date_added"])),
      realized_gains: data.realized_gains.map((g) => pick(g, ["ticker", "shares", "buy_price", "sell_price", "date"])),
    })
  );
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

// loads everything the dashboard shows. if the server forgot about me, gives it my copy back first
export async function loadPortfolio() {
  const data = await request("/api/portfolio");
  const backup = data.initialized ? null : readBackup();
  if (!backup) return data;

  try {
    await request("/api/account/restore", { method: "POST", body: backup });
  } catch (err) {
    if (err.status === 400) clearBackup(); // unreadable, no point trying it again next time
    else if (err.code !== "account_exists") throw err; // another tab already restored it, thats fine
  }
  return request("/api/portfolio");
}

export const getHistory = (range, ticker) =>
  request(`/api/portfolio/history?${new URLSearchParams({ range, ticker })}`);
export const getPrice = (ticker) => request(`/api/price/${encodeURIComponent(ticker)}`);
export const searchTickers = (q) => request(`/api/search?${new URLSearchParams({ q })}`);
export const startAccount = (starting_balance) =>
  request("/api/account/init", { method: "POST", body: { starting_balance } });
export const deposit = (amount) => request("/api/account/deposit", { method: "POST", body: { amount } });
export const buyHolding = (order) => request("/api/holdings", { method: "POST", body: order });
export const sellHolding = (id, shares) =>
  request(`/api/holdings/${id}/sell`, { method: "POST", body: { shares } });
export const resetAccount = () => request("/api/reset", { method: "DELETE" });
