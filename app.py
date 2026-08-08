from flask import Flask, request
from flask_cors import CORS
from datetime import datetime
import yfinance as yf
from database import init_db, get_connection

app = Flask(__name__)
CORS(app)
init_db()

@app.route("/")
def home():
    return "Portfolio Tracker backend is running!"

@app.route("/api/price/<ticker>")
def get_price(ticker):
    stock = yf.Ticker(ticker)
    price = stock.info.get("currentPrice")
    if price is None:
        return {"error": f"Could not find price for ticker '{ticker}'"}, 404
    return {"ticker": ticker, "price": price}

@app.route("/api/holdings", methods=["POST"])
def add_holding():
    data = request.get_json()
    conn = get_connection()
    conn.execute(
        "INSERT INTO holdings (ticker, shares, buy_price, date_added) VALUES (?, ?, ?, ?)",
        (data["ticker"], data["shares"], data["buy_price"], data["date_added"])
    )
    conn.commit()
    conn.close()
    return {"message": "Holding added"}, 201

@app.route("/api/holdings", methods=["GET"])
def get_holdings():
    conn = get_connection()
    rows = conn.execute("SELECT * FROM holdings").fetchall()
    conn.close()
    holdings = [dict(row) for row in rows]
    return {"holdings": holdings}

@app.route("/api/holdings/<int:holding_id>", methods=["DELETE"])
def delete_holding(holding_id):
    conn = get_connection()
    conn.execute("DELETE FROM holdings WHERE id = ?", (holding_id,))
    conn.commit()
    conn.close()
    return {"message": "Holding deleted"}

def calculate_portfolio():
    conn = get_connection()
    rows = conn.execute("SELECT * FROM holdings").fetchall()
    conn.close()

    result = []
    for row in rows:
        holding = dict(row)
        stock = yf.Ticker(holding["ticker"])
        info = stock.info
        current_price = info.get("currentPrice", 0)
        sector = info.get("sector", "Unknown")

        cost_basis = holding["shares"] * holding["buy_price"]
        current_value = holding["shares"] * current_price
        gain_loss = current_value - cost_basis
        gain_loss_percent = (gain_loss / cost_basis * 100) if cost_basis else 0

        holding["current_price"] = current_price
        holding["sector"] = sector
        holding["current_value"] = current_value
        holding["gain_loss"] = gain_loss
        holding["gain_loss_percent"] = gain_loss_percent
        result.append(holding)

    return result

@app.route("/api/portfolio", methods=["GET"])
def get_portfolio():
    return {"portfolio": calculate_portfolio()}

@app.route("/api/snapshot", methods=["POST"])
def save_snapshot():
    portfolio = calculate_portfolio()
    total_value = sum(h["current_value"] for h in portfolio)
    timestamp = datetime.now().isoformat()

    conn = get_connection()
    conn.execute(
        "INSERT INTO snapshots (total_value, timestamp) VALUES (?, ?)",
        (total_value, timestamp)
    )
    conn.commit()
    conn.close()
    return {"message": "Snapshot saved", "total_value": total_value}, 201

@app.route("/api/snapshots", methods=["GET"])
def get_snapshots():
    conn = get_connection()
    rows = conn.execute("SELECT * FROM snapshots ORDER BY timestamp").fetchall()
    conn.close()
    return {"snapshots": [dict(row) for row in rows]}

if __name__ == "__main__":
    app.run(debug=True, port=5001)