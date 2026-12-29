import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

os.environ["DATABASE_PATH"] = os.path.join(tempfile.mkdtemp(), "test.db")
sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest

import app as app_module
import market
from database import transaction


class FakeYahoo:
    """Stands in for the two yahoo endpoints, so the tests never touch the network."""

    def __init__(self):
        self.down = False
        self.calls = 0
        self.quotes = {}
        self.history = {}
        self.add("AAPL", 200.0, 190.0, sector="Technology")
        self.add("XOM", 100.0, 100.0, sector="Energy")
        self.add("SPY", 500.0, 495.0, type_="ETF")
        self.add("SHOP.TO", 150.0, 149.0, currency="CAD")
        self.add("^GSPC", 7000.0, 6990.0, type_="INDEX")

    def add(self, ticker, price, previous_close, type_="EQUITY", currency="USD", sector=None):
        self.quotes[ticker] = {
            "price": price, "previous_close": previous_close, "type": type_, "currency": currency, "sector": sector,
        }

    def get_json(self, path, params):
        self.calls += 1
        if self.down:
            raise market.MarketDataUnavailable("HTTP 429")
        if path.endswith("/search"):
            return {"quotes": [
                {"symbol": t, "quoteType": q["type"], "sector": q["sector"], "longname": f"{t} Inc."}
                for t, q in self.quotes.items() if params["q"].upper() in t
            ]}

        ticker = path.rsplit("/", 1)[1].replace("%5E", "^")
        if ticker not in self.quotes:
            raise market.TickerNotFound()
        q = self.quotes[ticker]
        points = self.history.get(ticker, [])
        return {"chart": {"result": [{
            "meta": {
                "regularMarketPrice": q["price"], "chartPreviousClose": q["previous_close"],
                "currency": q["currency"], "instrumentType": q["type"], "longName": f"{ticker} Inc.", "gmtoffset": -18000,
                "fiftyTwoWeekHigh": q["price"] * 1.5, "fiftyTwoWeekLow": q["price"] / 2,
            },
            "timestamp": [int(datetime.fromisoformat(d).replace(tzinfo=timezone.utc).timestamp()) for d, _ in points],
            "indicators": {"quote": [{"close": [c for _, c in points]}]},
        }]}}


@pytest.fixture
def yahoo(monkeypatch):
    fake = FakeYahoo()
    monkeypatch.setattr(market, "_get_json", fake.get_json)
    market.clear_caches()
    return fake


@pytest.fixture
def api(yahoo):
    with transaction() as conn:
        for table in ("holdings", "realized_gains", "activity", "watchlist", "account"):
            conn.execute(f"DELETE FROM {table}")
    return Api(app_module.app.test_client())


class Api:
    """Test client that sends a session id with everything."""

    def __init__(self, client, session="me"):
        self.client = client
        self.headers = {"X-Session-Id": session}

    def as_session(self, session):
        return Api(self.client, session)

    def get(self, path):
        return self.client.get(path, headers=self.headers)

    def post(self, path, body=None):
        return self.client.post(path, json=body, headers=self.headers)

    def put(self, path):
        return self.client.put(path, headers=self.headers)

    def delete(self, path):
        return self.client.delete(path, headers=self.headers)

    def start(self, cash=10000):
        assert self.post("/api/account/init", {"starting_balance": cash}).status_code == 200
        return self

    def buy(self, ticker, shares, price=None):
        body = {"ticker": ticker, "shares": shares}
        if price is not None:
            body["buy_price"] = price
        return self.post("/api/holdings", body)

    def sell(self, ticker, shares):
        return self.post("/api/sell", {"ticker": ticker, "shares": shares})

    def portfolio(self):
        response = self.get("/api/portfolio")
        assert response.status_code == 200
        return response.json
