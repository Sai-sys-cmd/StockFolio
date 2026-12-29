from concurrent.futures import ThreadPoolExecutor

import pytest

import market


def test_buy_at_market_price(api):
    api.start(1000)
    response = api.buy("aapl ", 2)
    assert response.status_code == 201
    assert response.json["buy_price"] == 200
    assert response.json["cash_balance"] == 600

    data = api.portfolio()
    holding = data["portfolio"][0]
    assert data["cash_balance"] == 600
    assert (holding["ticker"], holding["sector"], holding["current_value"]) == ("AAPL", "Technology", 400)
    assert (holding["day_change"], holding["day_change_percent"]) == (20, 5.26)


def test_buy_at_custom_price(api):
    api.start(1000)
    api.buy("AAPL", 2, 150)
    data = api.portfolio()
    assert data["cash_balance"] == 700
    assert data["portfolio"][0]["gain_loss"] == 100
    assert data["portfolio"][0]["gain_loss_percent"] == 33.33


def test_etf_can_be_bought(api):
    api.start()
    assert api.buy("SPY", 1).status_code == 201
    assert api.portfolio()["portfolio"][0]["sector"] == "ETF"


@pytest.mark.parametrize("ticker, status, message", [
    ("NOPE", 404, "Could not find a price"),
    ("SHOP.TO", 400, "trades in CAD"),
    ("^GSPC", 400, "can't be bought"),
    ("", 400, "Ticker is required"),
    ("../etc", 400, "not a valid ticker"),
    (None, 400, "Ticker is required"),
])
def test_bad_tickers(api, ticker, status, message):
    api.start()
    response = api.buy(ticker, 1)
    assert response.status_code == status
    assert message in response.json["error"]


@pytest.mark.parametrize("bad", [0, -1, "5", None, True, [], 1e300, float("inf"), float("nan")])
def test_bad_numbers_are_rejected_everywhere(api, bad):
    assert api.post("/api/account/init", {"starting_balance": bad}).status_code == 400
    api.start()
    assert api.post("/api/account/deposit", {"amount": bad}).status_code == 400
    assert api.buy("AAPL", bad).status_code == 400
    api.buy("AAPL", 1)
    holding_id = api.portfolio()["portfolio"][0]["id"]
    assert api.post(f"/api/holdings/{holding_id}/sell", {"shares": bad}).status_code == 400
    assert api.portfolio()["cash_balance"] == 9800


def test_cannot_spend_more_than_cash(api):
    api.start(100)
    response = api.buy("AAPL", 1)
    assert response.status_code == 400
    assert "Insufficient cash" in response.json["error"]
    assert api.portfolio()["portfolio"] == []


def test_simultaneous_buys_cannot_overspend(api):
    api.start(1000)
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: api.as_session("me").buy("AAPL", 1).status_code, range(12)))
    assert codes.count(201) == 5
    assert api.portfolio()["cash_balance"] == 0


def test_sell_some_then_all(api, yahoo):
    api.start(1000)
    api.buy("AAPL", 3, 100)
    holding_id = api.portfolio()["portfolio"][0]["id"]

    response = api.post(f"/api/holdings/{holding_id}/sell", {"shares": 1})
    assert response.json["gain_loss"] == 100
    data = api.portfolio()
    assert (data["cash_balance"], data["portfolio"][0]["shares"]) == (900, 2)

    api.post(f"/api/holdings/{holding_id}/sell", {"shares": 2})
    data = api.portfolio()
    assert (data["cash_balance"], data["portfolio"]) == (1300, [])
    assert [g["gain_loss"] for g in data["realized_gains"]] == [100, 200]


def test_fractional_shares_leave_nothing_behind(api):
    api.start()
    api.buy("AAPL", 0.3)
    holding_id = api.portfolio()["portfolio"][0]["id"]
    for _ in range(3):
        assert api.post(f"/api/holdings/{holding_id}/sell", {"shares": 0.1}).status_code == 200
    assert api.portfolio()["portfolio"] == []


def test_cannot_sell_more_than_owned(api):
    api.start()
    api.buy("AAPL", 1)
    holding_id = api.portfolio()["portfolio"][0]["id"]
    response = api.post(f"/api/holdings/{holding_id}/sell", {"shares": 2})
    assert response.status_code == 400
    assert "only have 1 shares" in response.json["error"]


def test_no_price_means_no_sale(api, yahoo):
    # this used to sell everything for $0
    api.start(1000)
    api.buy("AAPL", 2)
    holding_id = api.portfolio()["portfolio"][0]["id"]
    market.clear_caches()
    yahoo.down = True

    assert api.post(f"/api/holdings/{holding_id}/sell", {"shares": 2}).status_code == 503
    yahoo.down = False
    data = api.portfolio()
    assert (data["cash_balance"], data["portfolio"][0]["shares"]) == (600, 2)


def test_yahoo_down_is_not_called_a_bad_ticker(api, yahoo):
    api.start()
    yahoo.down = True
    response = api.buy("AAPL", 1)
    assert response.status_code == 503
    assert "market data provider" in response.json["error"]


def test_portfolio_still_loads_when_yahoo_is_down(api, yahoo):
    api.start(1000)
    api.buy("AAPL", 2, 150)
    market.clear_caches()
    yahoo.down = True
    holding = api.portfolio()["portfolio"][0]
    assert holding["price_status"] == "unavailable"
    assert (holding["current_value"], holding["gain_loss"]) == (300, 0)


def test_sessions_are_separate(api):
    api.start()
    api.buy("AAPL", 1)
    holding_id = api.portfolio()["portfolio"][0]["id"]
    other = api.as_session("someone-else").start(500)
    assert other.portfolio()["portfolio"] == []
    assert other.post(f"/api/holdings/{holding_id}/sell", {"shares": 1}).status_code == 404
    other.delete("/api/reset")
    assert len(api.portfolio()["portfolio"]) == 1


def test_init_only_works_once(api):
    api.start(100)
    assert api.post("/api/account/init", {"starting_balance": 999999}).status_code == 409
    assert api.portfolio()["cash_balance"] == 100


def test_reset_then_start_again(api):
    api.start()
    api.buy("AAPL", 1)
    api.delete("/api/reset")
    assert api.portfolio() == {"initialized": False, "cash_balance": 0, "portfolio": [], "realized_gains": []}
    api.start(50)


def test_restore_after_the_server_loses_its_data(api):
    api.start(1000)
    api.buy("AAPL", 3, 100)
    api.post(f"/api/holdings/{api.portfolio()['portfolio'][0]['id']}/sell", {"shares": 1})
    before = api.portfolio()
    backup = {
        "cash_balance": before["cash_balance"], "holdings": before["portfolio"], "realized_gains": before["realized_gains"],
    }
    api.delete("/api/reset")  # same thing a wiped db looks like

    assert api.buy("AAPL", 1).json["code"] == "no_account"
    assert api.post("/api/account/restore", backup).status_code == 201
    after = api.portfolio()
    for row in before["portfolio"] + before["realized_gains"] + after["portfolio"] + after["realized_gains"]:
        del row["id"]
    assert after == before


def test_restore_never_overwrites(api):
    api.start(100)
    assert api.post("/api/account/restore", {"cash_balance": 5}).status_code == 409
    assert api.portfolio()["cash_balance"] == 100


@pytest.mark.parametrize("bad", [
    {}, {"cash_balance": "5"}, {"cash_balance": 5, "holdings": "x"}, {"cash_balance": 5, "holdings": [1]},
    {"cash_balance": 5, "holdings": [{"ticker": "AAPL", "shares": -1, "buy_price": 1, "date_added": "2026-01-01"}]},
    {"cash_balance": 5, "holdings": [{"ticker": "AAPL", "shares": 1, "buy_price": 1, "date_added": "soon"}]},
])
def test_restore_rejects_junk(api, bad):
    assert api.post("/api/account/restore", bad).status_code == 400
    assert api.portfolio()["initialized"] is False


def test_errors_are_always_json(api):
    assert api.client.get("/api/portfolio").json == {"error": "Missing session"}
    assert "error" in api.get("/api/nope").json
    assert "error" in api.client.post("/api/holdings", data="not json", headers=api.headers).json
    assert "error" in api.post("/api/holdings", [1, 2]).json


def test_history_route(api, yahoo):
    api.start()
    assert api.get("/api/portfolio/history?range=1M").json["history"] == []
    yahoo.history["AAPL"] = [("2026-01-05T14:30", 10), ("2026-01-06T14:30", 20)]
    api.buy("AAPL", 1)
    api.buy("AAPL", 2)  # two separate buys of the same stock count together
    assert api.get("/api/portfolio/history?range=1M").json["history"] == [
        {"date": "2026-01-05", "value": 30}, {"date": "2026-01-06", "value": 60},
    ]
    assert api.get("/api/portfolio/history?range=2M").status_code == 400
