from flask import Flask
import yfinance as yf
from database import init_db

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

if __name__ == "__main__":
    app.run(debug=True, port=5001)