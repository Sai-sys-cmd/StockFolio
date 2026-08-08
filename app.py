from flask import Flask
import yfinance as yf

app = Flask(__name__)

@app.route("/")
def home():
    return "Portfolio Tracker backend is running!"

@app.route("/api/price/<ticker>")
def get_price(ticker):
    stock = yf.Ticker(ticker)
    price = stock.info.get("currentPrice")
    return {"ticker": ticker, "price": price}

if __name__ == "__main__":
    app.run(debug=True, port=5001)