import math
import os
import re
from datetime import date, datetime, timezone
from functools import wraps

from flask import Flask, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

import market
from database import init_db, transaction

app = Flask(__name__)
CORS(app)  # without this react cant talk to flask, different ports count as different origins
init_db()

MAX_AMOUNT = 1_000_000_000_000  # keeps silly numbers like 1e300 out of the db
TICKER_PATTERN = re.compile(r"[A-Z0-9^][A-Z0-9.\-=^]{0,19}")
SHARE_DUST = 1e-8  # anything smaller than this is just float rounding, not a real share
MAX_WATCHLIST = 30


class ApiError(Exception):
    def __init__(self, message, status=400, code=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


# every error comes back as json, so the frontend always has a message it can show
@app.errorhandler(ApiError)
def handle_api_error(err):
    body = {"error": err.message}
    if err.code:
        body["code"] = err.code
    return body, err.status


@app.errorhandler(market.MarketDataUnavailable)
def handle_market_down(err):
    app.logger.warning("market data unavailable: %s", err)
    return {"error": "Can't reach the market data provider right now. Try again in a minute."}, 503


@app.errorhandler(HTTPException)
def handle_http_error(err):
    return {"error": err.description}, err.code


@app.errorhandler(Exception)
def handle_unexpected(err):
    app.logger.exception("unhandled error")
    return {"error": "Something went wrong on the server."}, 500


def with_session(view):
    # every request has to tell me who it is, this is how everyones data stays separate
    @wraps(view)
    def wrapper(*args, **kwargs):
        session_id = request.headers.get("X-Session-Id", "").strip()
        if not session_id or len(session_id) > 100:
            raise ApiError("Missing session")
        return view(session_id, *args, **kwargs)

    return wrapper


def get_body():
    data = request.get_json()
    if not isinstance(data, dict):
        raise ApiError("Expected a JSON object")
    return data


def positive_number(value, label):
    # bool counts as an int in python, so True would sneak through as 1 without that check
    is_number = isinstance(value, (int, float)) and not isinstance(value, bool)
    if not is_number or not math.isfinite(value) or value <= 0:
        raise ApiError(f"{label} must be a positive number")
    if value > MAX_AMOUNT:
        raise ApiError(f"{label} is too large")
    return float(value)


def clean_ticker(value):
    ticker = value.strip().upper() if isinstance(value, str) else ""
    if not ticker:
        raise ApiError("Ticker is required")
    if not TICKER_PATTERN.fullmatch(ticker):
        raise ApiError(f"'{ticker[:20]}' is not a valid ticker")
    return ticker


def get_tradable_quote(ticker):
    try:
        quote = market.get_quote(ticker)
    except market.TickerNotFound:
        raise ApiError(f"Could not find a price for '{ticker}'", 404)
    if quote["type"] not in market.TRADABLE_TYPES:
        raise ApiError(f"'{ticker}' can't be bought. Try a stock, ETF, fund or crypto.")
    if quote["currency"] != "USD":
        # adding canadian dollars to us dollars would make every total wrong
        raise ApiError(f"'{ticker}' trades in {quote['currency']}. Only USD listings are supported.")
    return quote


def require_account(conn, session_id):
    row = conn.execute("SELECT cash_balance FROM account WHERE session_id = ?", (session_id,)).fetchone()
    if row is None:
        # the frontend looks for this code, it means the server lost its data and needs a restore
        raise ApiError("No account set up yet", 409, "no_account")
    return row["cash_balance"]


def change_cash(conn, session_id, amount):
    conn.execute(
        "UPDATE account SET cash_balance = ROUND(cash_balance + ?, 2) WHERE session_id = ?", (amount, session_id)
    )
    return require_account(conn, session_id)


def fetch_rows(conn, query, session_id):
    return [dict(row) for row in conn.execute(query, (session_id,)).fetchall()]


HOLDINGS_QUERY = "SELECT id, ticker, shares, buy_price, date_added FROM holdings WHERE session_id = ? ORDER BY id"
GAINS_QUERY = (
    "SELECT id, ticker, shares, buy_price, sell_price, gain_loss, date "
    "FROM realized_gains WHERE session_id = ? ORDER BY date, id"
)
ACTIVITY_QUERY = "SELECT id, type, ticker, shares, price, amount, date FROM activity WHERE session_id = ? ORDER BY id"
WATCHLIST_QUERY = "SELECT ticker FROM watchlist WHERE session_id = ? ORDER BY rowid"


def now():
    return datetime.now(timezone.utc).isoformat()


def log_activity(conn, session_id, type_, amount, ticker=None, shares=None, price=None):
    conn.execute(
        "INSERT INTO activity (session_id, type, ticker, shares, price, amount, date) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (session_id, type_, ticker, shares, price, amount, now()),
    )


@app.route("/")
def home():
    return "StockFolio backend is running!"


@app.route("/api/quote/<ticker>")
def get_quote(ticker):
    quote = get_tradable_quote(clean_ticker(ticker))
    return {**quote, "sector": market.get_sector(quote["ticker"], quote["type"])}


@app.route("/api/quote/<ticker>/history")
def get_quote_history(ticker):
    return build_history({clean_ticker(ticker): 1})


@app.route("/api/search")
def search_tickers():
    query = request.args.get("q", "").strip()[:50]
    return {"results": market.search(query) if query else []}


@app.route("/api/account", methods=["GET"])
@with_session
def get_account(session_id):
    with transaction() as conn:
        row = conn.execute("SELECT cash_balance FROM account WHERE session_id = ?", (session_id,)).fetchone()
    return {"cash_balance": row["cash_balance"] if row else 0, "initialized": row is not None}


@app.route("/api/account/init", methods=["POST"])
@with_session
def init_account(session_id):
    # picking a starting balance, only happens once per session or after a reset
    balance = round(positive_number(get_body().get("starting_balance"), "Starting balance"), 2)
    create_account(session_id, balance, activity=[("deposit", None, None, None, balance, now())])
    return {"cash_balance": balance, "initialized": True}


def create_account(session_id, balance, holdings=(), gains=(), activity=(), watchlist=()):
    with transaction() as conn:
        created = conn.execute(
            "INSERT INTO account (session_id, cash_balance, initialized) VALUES (?, ?, 1) "
            "ON CONFLICT(session_id) DO NOTHING",
            (session_id, balance),
        )
        if created.rowcount == 0:
            raise ApiError("This account is already set up", 409, "account_exists")
        conn.executemany(
            "INSERT INTO holdings (session_id, ticker, shares, buy_price, date_added) VALUES (?, ?, ?, ?, ?)",
            [(session_id, *holding) for holding in holdings],
        )
        conn.executemany(
            "INSERT INTO realized_gains (session_id, ticker, shares, buy_price, sell_price, gain_loss, date) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            [(session_id, *gain) for gain in gains],
        )
        conn.executemany(
            "INSERT INTO activity (session_id, type, ticker, shares, price, amount, date) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [(session_id, *entry) for entry in activity],
        )
        conn.executemany(
            "INSERT OR IGNORE INTO watchlist (session_id, ticker) VALUES (?, ?)",
            [(session_id, ticker) for ticker in watchlist],
        )


@app.route("/api/account/deposit", methods=["POST"])
@with_session
def deposit_cash(session_id):
    # this is the add money feature, just tops up whatever balance the session already has
    amount = round(positive_number(get_body().get("amount"), "Deposit amount"), 2)
    with transaction() as conn:
        require_account(conn, session_id)
        balance = change_cash(conn, session_id, amount)
        log_activity(conn, session_id, "deposit", amount)
    return {"cash_balance": balance}


@app.route("/api/account/restore", methods=["POST"])
@with_session
def restore_account(session_id):
    # free hosting wipes the db whenever the server sleeps, so the browser keeps a copy and sends it
    # back here. only works on an empty session, so it can never overwrite real data
    data = get_body()
    cash = data.get("cash_balance")
    if cash != 0:  # spending every last cent is allowed
        cash = positive_number(cash, "Cash balance")

    holdings = [
        (
            clean_ticker(h.get("ticker")),
            positive_number(h.get("shares"), "Shares"),
            positive_number(h.get("buy_price"), "Buy price"),
            clean_date(h.get("date_added")),
        )
        for h in list_of_objects(data, "holdings")
    ]
    gains = []
    for g in list_of_objects(data, "realized_gains"):
        shares = positive_number(g.get("shares"), "Shares")
        buy_price = positive_number(g.get("buy_price"), "Buy price")
        sell_price = positive_number(g.get("sell_price"), "Sell price")
        gain_loss = round((sell_price - buy_price) * shares, 2)
        gains.append((clean_ticker(g.get("ticker")), shares, buy_price, sell_price, gain_loss, clean_date(g.get("date"))))

    activity = []
    for entry in list_of_objects(data, "activity"):
        amount, when = positive_number(entry.get("amount"), "Amount"), clean_date(entry.get("date"))
        if entry.get("type") == "deposit":
            activity.append(("deposit", None, None, None, amount, when))
        elif entry.get("type") == "buy":
            shares = positive_number(entry.get("shares"), "Shares")
            price = positive_number(entry.get("price"), "Price")
            activity.append(("buy", clean_ticker(entry.get("ticker")), shares, price, amount, when))
        else:
            raise ApiError("Invalid activity")

    watchlist = data.get("watchlist", [])
    if not isinstance(watchlist, list) or len(watchlist) > MAX_WATCHLIST:
        raise ApiError("Invalid watchlist")
    watchlist = [clean_ticker(ticker) for ticker in watchlist]

    create_account(session_id, round(float(cash), 2), holdings, gains, activity, watchlist)
    return {"message": "Portfolio restored"}, 201


def list_of_objects(data, key):
    items = data.get(key, [])
    if not isinstance(items, list) or len(items) > 5000 or not all(isinstance(i, dict) for i in items):
        raise ApiError(f"Invalid {key}")
    return items


def clean_date(value):
    try:
        datetime.fromisoformat(value)
    except (TypeError, ValueError):
        raise ApiError("Invalid date")
    return value


@app.route("/api/holdings", methods=["GET"])
@with_session
def get_holdings(session_id):
    with transaction() as conn:
        return {"holdings": fetch_rows(conn, HOLDINGS_QUERY, session_id)}


@app.route("/api/holdings", methods=["POST"])
@with_session
def add_holding(session_id):
    data = get_body()
    ticker = clean_ticker(data.get("ticker"))
    shares = positive_number(data.get("shares"), "Shares")
    buy_price = data.get("buy_price")
    if buy_price is not None:
        buy_price = positive_number(buy_price, "Buy price")

    # checks the ticker is real either way, and fills in the price if none was given
    quote = get_tradable_quote(ticker)
    if buy_price is None:
        buy_price = quote["price"]

    cost = round(shares * buy_price, 2)
    if cost < 0.01:
        raise ApiError("That order is too small, it has to cost at least $0.01.")

    with transaction() as conn:
        cash = require_account(conn, session_id)
        if cost > cash:
            raise ApiError(
                f"Insufficient cash balance. This purchase costs ${cost:,.2f}, "
                f"but you only have ${cash:,.2f} available."
            )
        conn.execute(
            "INSERT INTO holdings (session_id, ticker, shares, buy_price, date_added) VALUES (?, ?, ?, ?, ?)",
            (session_id, ticker, shares, buy_price, date.today().isoformat()),
        )
        log_activity(conn, session_id, "buy", cost, ticker, shares, buy_price)
        balance = change_cash(conn, session_id, -cost)
    return {"message": "Holding added", "buy_price": buy_price, "cost": cost, "cash_balance": balance}, 201


@app.route("/api/sell", methods=["POST"])
@with_session
def sell(session_id):
    data = get_body()
    ticker = clean_ticker(data.get("ticker"))
    shares = positive_number(data.get("shares"), "Shares")

    def find_lots(conn):
        # buying the same stock twice makes two lots, a sale can use up more than one of them
        require_account(conn, session_id)
        lots = conn.execute(
            "SELECT id, shares, buy_price FROM holdings WHERE session_id = ? AND ticker = ? ORDER BY id",
            (session_id, ticker),
        ).fetchall()
        owned = sum(lot["shares"] for lot in lots)
        if not lots:
            raise ApiError(f"You don't own any {ticker}.", 404)
        if shares > owned + SHARE_DUST:
            raise ApiError(f"You only have {round(owned, 8):g} shares of {ticker} to sell.")
        return lots

    with transaction() as conn:
        find_lots(conn)

    # no price means no sale. this used to fall back to 0 and give the shares away for nothing
    try:
        price = market.get_quote(ticker)["price"]
    except market.TickerNotFound:
        raise ApiError(f"Could not find a price for '{ticker}'", 404)

    with transaction() as conn:
        left = shares
        cost = 0
        for lot in find_lots(conn):  # again, it couldve changed while the price was loading. oldest first
            used = min(lot["shares"], left)
            if lot["shares"] - used <= SHARE_DUST:
                conn.execute("DELETE FROM holdings WHERE id = ?", (lot["id"],))
            else:
                conn.execute("UPDATE holdings SET shares = ? WHERE id = ?", (round(lot["shares"] - used, 8), lot["id"]))
            cost += used * lot["buy_price"]
            left -= used
            if left <= SHARE_DUST:
                break

        proceeds = round(price * shares, 2)
        gain_loss = round(price * shares - cost, 2)
        conn.execute(
            "INSERT INTO realized_gains (session_id, ticker, shares, buy_price, sell_price, gain_loss, date) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (session_id, ticker, shares, cost / shares, price, gain_loss, now()),
        )
        balance = change_cash(conn, session_id, proceeds)
    return {"message": "Sold", "sell_price": price, "gain_loss": gain_loss, "cash_balance": balance}


@app.route("/api/watchlist/<ticker>", methods=["PUT"])
@with_session
def watch(session_id, ticker):
    ticker = get_tradable_quote(clean_ticker(ticker))["ticker"]
    with transaction() as conn:
        require_account(conn, session_id)
        if len(fetch_rows(conn, WATCHLIST_QUERY, session_id)) >= MAX_WATCHLIST:
            raise ApiError(f"You can watch up to {MAX_WATCHLIST} at a time. Remove one first.")
        conn.execute("INSERT OR IGNORE INTO watchlist (session_id, ticker) VALUES (?, ?)", (session_id, ticker))
    return {"message": "Watching", "ticker": ticker}


@app.route("/api/watchlist/<ticker>", methods=["DELETE"])
@with_session
def unwatch(session_id, ticker):
    with transaction() as conn:
        require_account(conn, session_id)
        conn.execute("DELETE FROM watchlist WHERE session_id = ? AND ticker = ?", (session_id, clean_ticker(ticker)))
    return {"message": "Removed"}


@app.route("/api/realized-gains", methods=["GET"])
@with_session
def get_realized_gains(session_id):
    with transaction() as conn:
        return {"realized_gains": fetch_rows(conn, GAINS_QUERY, session_id)}


@app.route("/api/reset", methods=["DELETE"])
@with_session
def reset_data(session_id):
    with transaction() as conn:
        for table in ("holdings", "realized_gains", "activity", "watchlist", "account"):
            conn.execute(f"DELETE FROM {table} WHERE session_id = ?", (session_id,))
    return {"message": "All data reset"}


def merge_activity(entries, gains):
    # sells live in realized_gains, everything else in activity. this puts them in one timeline
    sells = [
        {
            "id": f"sell-{g['id']}", "type": "sell", "ticker": g["ticker"], "shares": g["shares"], "price": g["sell_price"],
            "amount": round(g["shares"] * g["sell_price"], 2), "gain_loss": g["gain_loss"], "date": g["date"],
        }
        for g in gains
    ]
    others = [{**e, "id": f"{e['type']}-{e['id']}"} for e in entries]
    return sorted(others + sells, key=lambda entry: entry["date"])


def add_live_numbers(holding, quote):
    shares, buy_price = holding["shares"], holding["buy_price"]
    # if theres no price at all, value it at what was paid instead of pretending its worth nothing
    price = quote["price"] if quote else buy_price
    previous_close = quote["previous_close"] if quote else buy_price

    cost = shares * buy_price
    gain_loss = shares * price - cost
    return {
        **holding,
        "name": quote["name"] if quote else holding["ticker"],
        "sector": quote["sector"] if quote else "Unknown",
        "price_status": "unavailable" if not quote else "stale" if quote["stale"] else "live",
        "current_price": price,
        "current_value": round(shares * price, 2),
        "gain_loss": round(gain_loss, 2),
        "gain_loss_percent": round(gain_loss / cost * 100, 2),
        "day_change": round((price - previous_close) * shares, 2),
        "day_change_percent": round((price - previous_close) / previous_close * 100, 2),
    }


@app.route("/api/portfolio", methods=["GET"])
@with_session
def get_portfolio(session_id):
    # everything the dashboard needs, read in one go so the numbers always agree with each other
    with transaction() as conn:
        account = conn.execute("SELECT cash_balance FROM account WHERE session_id = ?", (session_id,)).fetchone()
        holdings = fetch_rows(conn, HOLDINGS_QUERY, session_id)
        gains = fetch_rows(conn, GAINS_QUERY, session_id)
        activity = fetch_rows(conn, ACTIVITY_QUERY, session_id)
        watched = [row["ticker"] for row in fetch_rows(conn, WATCHLIST_QUERY, session_id)]

    quotes = market.get_quotes([h["ticker"] for h in holdings] + watched)
    return {
        "initialized": account is not None,
        "cash_balance": account["cash_balance"] if account else 0,
        "portfolio": [add_live_numbers(h, quotes[h["ticker"]]) for h in holdings],
        "realized_gains": gains,
        "activity": merge_activity(activity, gains),
        "watchlist": [{"ticker": ticker, "quote": quotes[ticker]} for ticker in watched],
    }


def build_history(shares_by_ticker):
    range_key = request.args.get("range", "1M")
    if range_key not in market.RANGE_MAP:
        raise ApiError(f"Range must be one of {', '.join(market.RANGE_MAP)}")
    if not shares_by_ticker:
        return {"points": [], "sparklines": {}, "missing": []}

    history = market.get_value_history(shares_by_ticker, range_key)
    if not history["points"]:
        raise market.MarketDataUnavailable(f"no history for {history['missing']}")
    return history


@app.route("/api/portfolio/history", methods=["GET"])
@with_session
def get_portfolio_history(session_id):
    with transaction() as conn:
        holdings = fetch_rows(conn, HOLDINGS_QUERY, session_id)

    shares_by_ticker = {}
    for h in holdings:
        shares_by_ticker[h["ticker"]] = shares_by_ticker.get(h["ticker"], 0) + h["shares"]
    return build_history(shares_by_ticker)


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1", port=int(os.environ.get("PORT", 5001)))
