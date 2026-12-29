import pytest

import market


def test_quotes_are_cached(yahoo):
    market.get_quote("AAPL")
    market.get_quote("AAPL")
    assert yahoo.calls == 1


def test_stale_price_is_only_for_display(yahoo, monkeypatch):
    market.get_quote("AAPL")
    monkeypatch.setattr(market._quotes, "ttl", 0)
    yahoo.down = True
    assert market.get_quote("AAPL", allow_stale=True)["stale"] is True
    with pytest.raises(market.MarketDataUnavailable):
        market.get_quote("AAPL")


def test_one_bad_ticker_doesnt_sink_the_rest(yahoo):
    quotes = market.get_quotes(["AAPL", "NOPE", "AAPL"])
    assert quotes["AAPL"]["price"] == 200
    assert quotes["NOPE"] is None


def test_history_carries_the_last_price_over_a_gap(yahoo):
    yahoo.history["AAPL"] = [("2026-01-05T14:30", 10), ("2026-01-06T14:30", None), ("2026-01-07T14:30", 12)]
    yahoo.history["XOM"] = [("2026-01-05T14:30", 100), ("2026-01-06T14:30", 101), ("2026-01-07T14:30", 102)]
    result = market.get_value_history({"AAPL": 1, "XOM": 1}, "1M")
    assert [p["value"] for p in result["points"]] == [110, 111, 114]
    assert result["missing"] == []


def test_history_starts_once_every_ticker_exists(yahoo):
    yahoo.history["XOM"] = [("2026-01-05T14:30", 100), ("2026-01-06T14:30", 100), ("2026-01-07T14:30", 100)]
    yahoo.history["AAPL"] = [("2026-01-06T14:30", 10), ("2026-01-07T14:30", 11)]
    result = market.get_value_history({"AAPL": 1, "XOM": 1}, "ALL")
    assert [(p["date"], p["value"]) for p in result["points"]] == [("2026-01-06", 110), ("2026-01-07", 111)]


def test_history_reports_what_it_left_out(yahoo):
    yahoo.history["AAPL"] = [("2026-01-05T14:30", 10)]
    result = market.get_value_history({"AAPL": 1, "NOPE": 5}, "1M")
    assert [p["value"] for p in result["points"]] == [10]
    assert result["missing"] == ["NOPE"]


def test_intraday_points_keep_their_time(yahoo):
    yahoo.history["AAPL"] = [("2026-01-05T14:30", 10)]
    result = market.get_value_history({"AAPL": 1}, "1D")
    assert result["points"][0]["date"] == "2026-01-05T14:30:00Z"


def test_search_hides_what_cant_be_bought(yahoo):
    yahoo.add("AAPL.TO", 1, 1)
    yahoo.add("AAPL=F", 1, 1, type_="FUTURE")
    assert market.search("aapl") == [{"ticker": "AAPL", "name": "AAPL Inc."}]


def test_second_host_is_tried_when_the_first_refuses(monkeypatch):
    class Response:
        def __init__(self, status, body=None):
            self.status_code, self.body = status, body

        def json(self):
            return self.body

    class Session:
        urls = []

        def get(self, url, **kwargs):
            self.urls.append(url)
            return Response(429) if "query1" in url else Response(200, {"ok": True})

    session = Session()
    monkeypatch.setattr(market, "_session", lambda: session)
    assert market._get_json("/x", {}) == {"ok": True}
    assert len(session.urls) == 2


def test_benchmark_is_left_out_when_it_doesnt_go_back_far_enough(yahoo):
    yahoo.history["AAPL"] = [("2026-01-05T14:30", 10), ("2026-01-06T14:30", 11)]
    yahoo.history["^GSPC"] = [("2026-01-06T14:30", 6000)]
    points = market.get_value_history({"AAPL": 1}, "ALL")["points"]
    assert [p["benchmark"] for p in points] == [None, None]


def test_long_sparklines_are_thinned_out():
    values = list(range(500))
    thin = market._thin_out(values, 40)
    assert (len(thin), thin[0], thin[-1]) == (40, 0, 499)
