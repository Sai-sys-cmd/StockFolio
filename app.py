from flask import Flask, request
import yfinance as yf
from database import init_db, get_connection

app = Flask(__name__)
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

if __name__ == "__main__":
    app.run(debug=True, port=5001)