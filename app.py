from flask import Flask, request
from flask_cors import CORS
from datetime import datetime
import yfinance as yf
from database import init_db, get_connection

app = Flask(__name__)
CORS(app)  # without this react cant talk to flask, different ports count as different origins
init_db()

# how far back to pull history and what interval to use
RANGE_MAP = {
    "1D": {"period": "1d", "interval": "5m"},
    "1W": {"period": "5d", "interval": "1d"},
    "1M": {"period": "1mo", "interval": "1d"},
    "3M": {"period": "3mo", "interval": "1d"},
    "1Y": {"period": "1y", "interval": "1wk"},
    "ALL": {"period": "max", "interval": "1mo"},
}

def is_valid_ticker(ticker):
    try:
        info = yf.Ticker(ticker).info
        return info.get("currentPrice") is not None
    except Exception:
        return False

def get_session_id():
    # every request has to tell me who it is, this is how everyones data stays separate
    return request.headers.get("X-Session-Id")

@app.route("/")
def home():
    return "StockFolio backend is running!"

@app.route("/api/price/<ticker>")
def get_price(ticker):
    stock = yf.Ticker(ticker)
    price = stock.info.get("currentPrice")
    if price is None:
        return {"error": f"Could not find price for ticker '{ticker}'"}, 404
    return {"ticker": ticker, "price": price}

@app.route("/api/account", methods=["GET"])
def get_account():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    conn = get_connection()
    row = conn.execute(
        "SELECT cash_balance, initialized FROM account WHERE session_id = ?", (session_id,)
    ).fetchone()
    conn.close()

    if row is None:
        return {"cash_balance": 0, "initialized": False}
    return {"cash_balance": row["cash_balance"], "initialized": bool(row["initialized"])}

@app.route("/api/account/init", methods=["POST"])
def init_account():
    # picking a starting balance, only happens once per session or after a reset
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    data = request.get_json()
    starting_balance = data.get("starting_balance")
    if not starting_balance or starting_balance <= 0:
        return {"error": "Starting balance must be a positive number"}, 400

    conn = get_connection()
    conn.execute(
        "INSERT INTO account (session_id, cash_balance, initialized) VALUES (?, ?, 1) "
        "ON CONFLICT(session_id) DO UPDATE SET cash_balance = ?, initialized = 1",
        (session_id, starting_balance, starting_balance)
    )
    conn.commit()
    conn.close()
    return {"cash_balance": starting_balance, "initialized": True}, 200

@app.route("/api/account/deposit", methods=["POST"])
def deposit_cash():
    # this is the add money feature, just tops up whatever balance the session already has
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    data = request.get_json()
    amount = data.get("amount")
    if not amount or amount <= 0:
        return {"error": "Deposit amount must be a positive number"}, 400

    conn = get_connection()
    conn.execute(
        "INSERT INTO account (session_id, cash_balance, initialized) VALUES (?, ?, 1) "
        "ON CONFLICT(session_id) DO UPDATE SET cash_balance = cash_balance + ?",
        (session_id, amount, amount)
    )
    conn.commit()
    row = conn.execute("SELECT cash_balance FROM account WHERE session_id = ?", (session_id,)).fetchone()
    conn.close()
    return {"cash_balance": row["cash_balance"]}, 200

@app.route("/api/holdings", methods=["POST"])
def add_holding():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    data = request.get_json()
    ticker = data.get("ticker", "").strip().upper()
    shares = data.get("shares")
    buy_price = data.get("buy_price")

    if not ticker:
        return {"error": "Ticker is required"}, 400
    if not shares or shares <= 0:
        return {"error": "Shares must be a positive number"}, 400
    if not buy_price or buy_price <= 0:
        return {"error": "Buy price must be a positive number"}, 400
    if not is_valid_ticker(ticker):
        return {"error": f"'{ticker}' is not a valid ticker"}, 400

    cost = round(shares * buy_price, 2)

    conn = get_connection()
    account = conn.execute("SELECT cash_balance FROM account WHERE session_id = ?", (session_id,)).fetchone()
    cash_balance = account["cash_balance"] if account else 0

    if cost > cash_balance:
        conn.close()
        return {
            "error": f"Insufficient cash balance. This purchase costs ${cost:.2f}, but you only have ${cash_balance:.2f} available."
        }, 400

    conn.execute(
        "INSERT INTO holdings (session_id, ticker, shares, buy_price, date_added) VALUES (?, ?, ?, ?, ?)",
        (session_id, ticker, shares, buy_price, data["date_added"])
    )
    conn.execute("UPDATE account SET cash_balance = cash_balance - ? WHERE session_id = ?", (cost, session_id))
    conn.commit()
    conn.close()
    return {"message": "Holding added"}, 201

@app.route("/api/holdings", methods=["GET"])
def get_holdings():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    conn = get_connection()
    rows = conn.execute("SELECT * FROM holdings WHERE session_id = ?", (session_id,)).fetchall()
    conn.close()
    return {"holdings": [dict(row) for row in rows]}

@app.route("/api/holdings/<int:holding_id>", methods=["DELETE"])
def delete_holding(holding_id):
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    conn = get_connection()
    conn.execute("DELETE FROM holdings WHERE id = ? AND session_id = ?", (holding_id, session_id))
    conn.commit()
    conn.close()
    return {"message": "Holding deleted"}

@app.route("/api/holdings/<int:holding_id>/sell", methods=["POST"])
def sell_holding(holding_id):
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    data = request.get_json()
    shares_to_sell = data.get("shares")

    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM holdings WHERE id = ? AND session_id = ?", (holding_id, session_id)
    ).fetchone()
    if row is None:
        conn.close()
        return {"error": "Holding not found"}, 404

    holding = dict(row)
    if not shares_to_sell or shares_to_sell <= 0 or shares_to_sell > holding["shares"]:
        conn.close()
        return {"error": "Invalid number of shares to sell"}, 400

    stock = yf.Ticker(holding["ticker"])
    current_price = stock.info.get("currentPrice", 0)
    gain_loss = round((current_price - holding["buy_price"]) * shares_to_sell, 2)
    proceeds = round(current_price * shares_to_sell, 2)

    conn.execute(
        "INSERT INTO realized_gains (session_id, ticker, shares, buy_price, sell_price, gain_loss, date) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (session_id, holding["ticker"], shares_to_sell, holding["buy_price"], current_price, gain_loss, datetime.now().isoformat())
    )

    remaining_shares = holding["shares"] - shares_to_sell
    if remaining_shares <= 0:
        conn.execute("DELETE FROM holdings WHERE id = ? AND session_id = ?", (holding_id, session_id))
    else:
        conn.execute(
            "UPDATE holdings SET shares = ? WHERE id = ? AND session_id = ?",
            (remaining_shares, holding_id, session_id)
        )

    conn.execute("UPDATE account SET cash_balance = cash_balance + ? WHERE session_id = ?", (proceeds, session_id))

    conn.commit()
    conn.close()
    return {"message": "Sold", "gain_loss": gain_loss}, 200

@app.route("/api/realized-gains", methods=["GET"])
def get_realized_gains():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM realized_gains WHERE session_id = ? ORDER BY date", (session_id,)
    ).fetchall()
    conn.close()
    return {"realized_gains": [dict(row) for row in rows]}

@app.route("/api/reset", methods=["DELETE"])
def reset_data():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    conn = get_connection()
    conn.execute("DELETE FROM holdings WHERE session_id = ?", (session_id,))
    conn.execute("DELETE FROM snapshots WHERE session_id = ?", (session_id,))
    conn.execute("DELETE FROM realized_gains WHERE session_id = ?", (session_id,))
    conn.execute("DELETE FROM account WHERE session_id = ?", (session_id,))
    conn.commit()
    conn.close()
    return {"message": "All data reset"}, 200

def calculate_portfolio(session_id):
    conn = get_connection()
    rows = conn.execute("SELECT * FROM holdings WHERE session_id = ?", (session_id,)).fetchall()
    conn.close()

    result = []
    for row in rows:
        holding = dict(row)
        stock = yf.Ticker(holding["ticker"])
        info = stock.info
        current_price = info.get("currentPrice", 0)
        previous_close = info.get("previousClose", current_price)
        sector = info.get("sector", "Unknown")

        cost_basis = holding["shares"] * holding["buy_price"]
        current_value = holding["shares"] * current_price
        gain_loss = current_value - cost_basis
        gain_loss_percent = (gain_loss / cost_basis * 100) if cost_basis else 0
        day_change = (current_price - previous_close) * holding["shares"]
        day_change_percent = ((current_price - previous_close) / previous_close * 100) if previous_close else 0

        holding["current_price"] = round(current_price, 2)
        holding["sector"] = sector
        holding["current_value"] = round(current_value, 2)
        holding["gain_loss"] = round(gain_loss, 2)
        holding["gain_loss_percent"] = round(gain_loss_percent, 2)
        holding["day_change"] = round(day_change, 2)
        holding["day_change_percent"] = round(day_change_percent, 2)
        result.append(holding)

    return result

@app.route("/api/portfolio", methods=["GET"])
def get_portfolio():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400
    return {"portfolio": calculate_portfolio(session_id)}

@app.route("/api/portfolio/history", methods=["GET"])
def get_portfolio_history():
    session_id = get_session_id()
    if not session_id:
        return {"error": "Missing session"}, 400

    range_key = request.args.get("range", "1M")
    ticker_filter = request.args.get("ticker")
    params = RANGE_MAP.get(range_key, RANGE_MAP["1M"])

    conn = get_connection()
    rows = conn.execute("SELECT * FROM holdings WHERE session_id = ?", (session_id,)).fetchall()
    conn.close()
    holdings = [dict(row) for row in rows]

    if ticker_filter and ticker_filter != "ALL":
        holdings = [h for h in holdings if h["ticker"] == ticker_filter]

    if not holdings:
        return {"history": []}

    totals_by_label = {}
    for h in holdings:
        stock = yf.Ticker(h["ticker"])
        hist = stock.history(period=params["period"], interval=params["interval"])
        for date, day_row in hist.iterrows():
            if params["interval"] == "5m":
                label = date.strftime("%H:%M")
            elif params["interval"] == "1mo":
                label = date.strftime("%Y-%m")
            else:
                label = date.strftime("%Y-%m-%d")
            value = day_row["Close"] * h["shares"]
            totals_by_label[label] = totals_by_label.get(label, 0) + value

    history = [{"date": d, "value": round(v, 2)} for d, v in sorted(totals_by_label.items())]
    return {"history": history}

if __name__ == "__main__":
    app.run(debug=True, port=5001)