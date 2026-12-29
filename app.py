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


@app.route("/")
def home():
    return "StockFolio backend is running!"


@app.route("/api/price/<ticker>")
def get_price(ticker):
    quote = get_tradable_quote(clean_ticker(ticker))
    return {"ticker": quote["ticker"], "price": quote["price"], "name": quote["name"]}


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
    create_account(session_id, balance)
    return {"cash_balance": balance, "initialized": True}


def create_account(session_id, balance, holdings=(), gains=()):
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


@app.route("/api/account/deposit", methods=["POST"])
@with_session
def deposit_cash(session_id):
    # this is the add money feature, just tops up whatever balance the session already has
    amount = round(positive_number(get_body().get("amount"), "Deposit amount"), 2)
    with transaction() as conn:
        require_account(conn, session_id)
        balance = change_cash(conn, session_id, amount)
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

    create_account(session_id, round(float(cash), 2), holdings, gains)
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
        balance = change_cash(conn, session_id, -cost)
    return {"message": "Holding added", "buy_price": buy_price, "cost": cost, "cash_balance": balance}, 201


@app.route("/api/holdings/<int:holding_id>/sell", methods=["POST"])
@with_session
def sell_holding(session_id, holding_id):
    shares = positive_number(get_body().get("shares"), "Shares")

    def find_holding(conn):
        require_account(conn, session_id)
        row = conn.execute(
            "SELECT * FROM holdings WHERE id = ? AND session_id = ?", (holding_id, session_id)
        ).fetchone()
        if row is None:
            raise ApiError("Holding not found", 404)
        if shares > row["shares"] + SHARE_DUST:
            raise ApiError(f"You only have {row['shares']:g} shares of {row['ticker']} to sell.")
        return row

    with transaction() as conn:
        ticker = find_holding(conn)["ticker"]

    # no price means no sale. this used to fall back to 0 and give the shares away for nothing
    try:
        price = market.get_quote(ticker)["price"]
    except market.TickerNotFound:
        raise ApiError(f"Could not find a price for '{ticker}'", 404)

    with transaction() as conn:
        holding = find_holding(conn)  # again, it couldve changed while the price was loading
        remaining = holding["shares"] - shares
        if remaining <= SHARE_DUST:
            shares = holding["shares"]
            conn.execute("DELETE FROM holdings WHERE id = ?", (holding_id,))
        else:
            conn.execute("UPDATE holdings SET shares = ? WHERE id = ?", (round(remaining, 8), holding_id))

        gain_loss = round((price - holding["buy_price"]) * shares, 2)
        conn.execute(
            "INSERT INTO realized_gains (session_id, ticker, shares, buy_price, sell_price, gain_loss, date) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (session_id, ticker, shares, holding["buy_price"], price, gain_loss, datetime.now(timezone.utc).isoformat()),
        )
        balance = change_cash(conn, session_id, round(price * shares, 2))
    return {"message": "Sold", "sell_price": price, "gain_loss": gain_loss, "cash_balance": balance}


@app.route("/api/realized-gains", methods=["GET"])
@with_session
def get_realized_gains(session_id):
    with transaction() as conn:
        return {"realized_gains": fetch_rows(conn, GAINS_QUERY, session_id)}


@app.route("/api/reset", methods=["DELETE"])
@with_session
def reset_data(session_id):
    with transaction() as conn:
        for table in ("holdings", "realized_gains", "account"):
            conn.execute(f"DELETE FROM {table} WHERE session_id = ?", (session_id,))
    return {"message": "All data reset"}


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

    quotes = market.get_quotes([h["ticker"] for h in holdings])
    return {
        "initialized": account is not None,
        "cash_balance": account["cash_balance"] if account else 0,
        "portfolio": [add_live_numbers(h, quotes[h["ticker"]]) for h in holdings],
        "realized_gains": gains,
    }


@app.route("/api/portfolio/history", methods=["GET"])
@with_session
def get_portfolio_history(session_id):
    range_key = request.args.get("range", "1M")
    if range_key not in market.RANGE_MAP:
        raise ApiError(f"Range must be one of {', '.join(market.RANGE_MAP)}")
    ticker_filter = request.args.get("ticker", "ALL")

    with transaction() as conn:
        holdings = fetch_rows(conn, HOLDINGS_QUERY, session_id)

    shares_by_ticker = {}
    for h in holdings:
        if ticker_filter in ("ALL", h["ticker"]):
            shares_by_ticker[h["ticker"]] = shares_by_ticker.get(h["ticker"], 0) + h["shares"]
    if not shares_by_ticker:
        return {"history": [], "missing": []}

    history, missing = market.get_value_history(shares_by_ticker, range_key)
    if not history:
        raise market.MarketDataUnavailable(f"no history for {missing}")
    return {"history": history, "missing": missing}


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1", port=int(os.environ.get("PORT", 5001)))
