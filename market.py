"""Everything that talks to Yahoo Finance lives in here.

This used to go through yfinance's .info, which needs a "crumb" token from Yahoo before every
call. Yahoo refuses to hand those to a lot of cloud servers, so it worked on my laptop and broke
once deployed. The chart and search endpoints below dont need a crumb at all.
"""

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from urllib.parse import quote as url_quote

from curl_cffi import requests

HOSTS = ("https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com")
REQUEST_TIMEOUT = 5  # seconds, per host

QUOTE_TTL = 60
HISTORY_TTL = 300
SECTOR_TTL = 24 * 60 * 60
SEARCH_TTL = 60 * 60

# what you can actually buy. indexes, futures and options show up on yahoo too but arent holdings
TRADABLE_TYPES = {"EQUITY", "ETF", "MUTUALFUND", "CRYPTOCURRENCY"}

# only companies have a sector, everything else gets grouped by what it is
SECTOR_BY_TYPE = {"ETF": "ETF", "MUTUALFUND": "Mutual Fund", "CRYPTOCURRENCY": "Crypto"}

# what the portfolio gets compared to. the index itself goes back further than any fund that tracks it
BENCHMARK = "^GSPC"
SPARKLINE_POINTS = 40

# how far back to pull history and what interval to use
RANGE_MAP = {
    "1D": {"range": "1d", "interval": "5m"},
    "1W": {"range": "5d", "interval": "30m"},
    "1M": {"range": "1mo", "interval": "1d"},
    "3M": {"range": "3mo", "interval": "1d"},
    "1Y": {"range": "1y", "interval": "1wk"},
    "ALL": {"range": "max", "interval": "1mo"},
}


class TickerNotFound(Exception):
    """Yahoo answered, and says this ticker doesnt exist."""


class MarketDataUnavailable(Exception):
    """Yahoo didnt give a usable answer. Says nothing about whether the ticker is real."""


class Cache:
    """Tiny thread safe cache. Old entries stick around so there's something to fall back on."""

    def __init__(self, ttl, max_items=1000):
        self.ttl = ttl
        self.max_items = max_items
        self._items = {}
        self._lock = threading.Lock()

    def get(self, key, allow_expired=False):
        with self._lock:
            entry = self._items.get(key)
        if entry is None:
            return None
        saved_at, value = entry
        if allow_expired or time.monotonic() - saved_at < self.ttl:
            return value
        return None

    def set(self, key, value):
        with self._lock:
            self._items.pop(key, None)
            if len(self._items) >= self.max_items:
                self._items.pop(next(iter(self._items)))  # oldest one
            self._items[key] = (time.monotonic(), value)

    def clear(self):
        with self._lock:
            self._items.clear()


_quotes = Cache(QUOTE_TTL)
_histories = Cache(HISTORY_TTL)
_sectors = Cache(SECTOR_TTL)
_searches = Cache(SEARCH_TTL)

_pool = ThreadPoolExecutor(max_workers=8)
_local = threading.local()


def _session():
    # curl sessions cant be shared between threads, so each thread keeps its own
    if not hasattr(_local, "session"):
        _local.session = requests.Session(impersonate="chrome")
    return _local.session


def _get_json(path, params):
    problem = None
    for host in HOSTS:
        try:
            response = _session().get(f"{host}{path}", params=params, timeout=REQUEST_TIMEOUT)
            if response.status_code == 404:
                raise TickerNotFound()
            if response.status_code == 200:
                return response.json()
            problem = f"HTTP {response.status_code}"
        except (requests.exceptions.RequestException, ValueError) as err:
            problem = str(err)
    raise MarketDataUnavailable(problem)


def _get_chart(ticker, range_, interval):
    data = _get_json(
        f"/v8/finance/chart/{url_quote(ticker, safe='')}",
        {"range": range_, "interval": interval},
    )
    results = (data.get("chart") or {}).get("result")
    if not results:
        raise TickerNotFound()
    return results[0]


def get_quote(ticker, allow_stale=False):
    """Current price for one ticker. allow_stale is for display only, never for a trade."""
    cached = _quotes.get(ticker)
    if cached:
        return cached

    try:
        meta = _get_chart(ticker, "1d", "1d")["meta"]
    except MarketDataUnavailable:
        old = _quotes.get(ticker, allow_expired=True) if allow_stale else None
        if old:
            return {**old, "stale": True}
        raise

    price = meta.get("regularMarketPrice")
    if not price:
        raise TickerNotFound()

    result = {
        "ticker": ticker,
        "price": price,
        "previous_close": meta.get("previousClose") or meta.get("chartPreviousClose") or price,
        "currency": meta.get("currency"),
        "type": meta.get("instrumentType"),
        "name": meta.get("longName") or meta.get("shortName") or ticker,
        "day_high": meta.get("regularMarketDayHigh"),
        "day_low": meta.get("regularMarketDayLow"),
        "year_high": meta.get("fiftyTwoWeekHigh"),
        "year_low": meta.get("fiftyTwoWeekLow"),
        "volume": meta.get("regularMarketVolume"),
        "stale": False,
    }
    _quotes.set(ticker, result)
    return result


def get_sector(ticker, type_):
    if type_ != "EQUITY":
        return SECTOR_BY_TYPE.get(type_, "Other")

    cached = _sectors.get(ticker)
    if cached:
        return cached

    try:
        data = _get_json("/v1/finance/search", {"q": ticker, "quotesCount": 5, "newsCount": 0})
    except (MarketDataUnavailable, TickerNotFound):
        # a missing sector isnt worth breaking the page over
        return _sectors.get(ticker, allow_expired=True) or "Unknown"

    for match in data.get("quotes", []):
        if match.get("symbol") == ticker and match.get("sector"):
            _sectors.set(ticker, match["sector"])
            return match["sector"]
    return "Unknown"


def search(query):
    """Ticker suggestions, limited to stuff the app will actually let you buy."""
    key = query.lower()
    cached = _searches.get(key)
    if cached is not None:
        return cached

    data = _get_json("/v1/finance/search", {"q": query, "quotesCount": 12, "newsCount": 0})
    results = []
    for match in data.get("quotes", []):
        symbol = match.get("symbol", "")
        type_ = match.get("quoteType")
        if type_ not in TRADABLE_TYPES or "." in symbol:  # a dot means a non US exchange, like SHOP.TO
            continue
        if type_ == "CRYPTOCURRENCY" and not symbol.endswith("-USD"):
            continue
        results.append({"ticker": symbol, "name": match.get("longname") or match.get("shortname") or symbol})
    results = results[:6]
    _searches.set(key, results)
    return results


def _describe(ticker):
    try:
        quote = get_quote(ticker, allow_stale=True)
    except (MarketDataUnavailable, TickerNotFound):
        return None
    return {**quote, "sector": get_sector(ticker, quote["type"])}


def get_quotes(tickers):
    """Price and sector for a bunch of tickers at once. None for any that couldnt be loaded."""
    tickers = list(dict.fromkeys(tickers))
    return dict(zip(tickers, _pool.map(_describe, tickers)))


def _get_closes(ticker, range_key):
    """Closing prices for one ticker as {label: price}, labels sort in time order."""
    cached = _histories.get((ticker, range_key))
    if cached:
        return cached

    params = RANGE_MAP[range_key]
    chart = _get_chart(ticker, params["range"], params["interval"])
    offset = timedelta(seconds=chart["meta"].get("gmtoffset") or 0)
    intraday = params["interval"].endswith("m")
    closes = chart["indicators"]["quote"][0].get("close") or []

    series = {}
    for stamp, close in zip(chart.get("timestamp") or [], closes):
        if close is None:
            continue
        moment = datetime.fromtimestamp(stamp, timezone.utc)
        if intraday:
            label = moment.strftime("%Y-%m-%dT%H:%M:00Z")
        else:
            label = (moment + offset).strftime("%Y-%m-%d")  # the date where the exchange is
        series[label] = close

    if series:
        _histories.set((ticker, range_key), series)
    return series


def _try_closes(ticker, range_key):
    try:
        return _get_closes(ticker, range_key)
    except (MarketDataUnavailable, TickerNotFound):
        return _histories.get((ticker, range_key), allow_expired=True)


def _thin_out(values, limit):
    """Fewer evenly spaced values, always keeping the first and last."""
    if len(values) <= limit:
        return values
    step = (len(values) - 1) / (limit - 1)
    return [values[round(i * step)] for i in range(limit)]


def get_value_history(shares_by_ticker, range_key):
    """What this set of holdings was worth over time, next to the same money in the S&P 500.

    points      [{date, value, benchmark}], benchmark is None if the index doesnt go back that far
    sparklines  {ticker: [prices]} for the little charts in the holdings list
    missing     tickers that had to be left out
    """
    tickers = list(shares_by_ticker)
    *loaded, benchmark = _pool.map(lambda t: _try_closes(t, range_key), [*tickers, BENCHMARK])
    series = dict(zip(tickers, loaded))
    missing = [t for t in tickers if not series[t]]
    series = {t: s for t, s in series.items() if s}
    if not series:
        return {"points": [], "sparklines": {}, "missing": missing}

    # start where every ticker has a price, otherwise a newer stock looks like a sudden jump in value.
    # after that a gap just carries the last price forward, otherwise it looks like a crash
    start = max(min(s) for s in series.values())
    benchmark = benchmark or {}
    labels = sorted(set().union(*series.values()))
    benchmark_labels = sorted(benchmark)
    benchmark_at = 0
    last = {}
    last_benchmark = None
    growth = None  # turns index points into dollars, so both lines start at the same value
    points = []
    prices = {t: [] for t in series}
    for label in labels:
        for ticker, closes in series.items():
            if label in closes:
                last[ticker] = closes[label]
        while benchmark_at < len(benchmark_labels) and benchmark_labels[benchmark_at] <= label:
            last_benchmark = benchmark[benchmark_labels[benchmark_at]]
            benchmark_at += 1
        if label < start:
            continue

        value = sum(last[t] * shares_by_ticker[t] for t in series)
        if not points and last_benchmark:
            growth = value / last_benchmark
        points.append({
            "date": label,
            "value": round(value, 2),
            "benchmark": round(last_benchmark * growth, 2) if growth else None,
        })
        for ticker in series:
            prices[ticker].append(last[ticker])

    sparklines = {t: _thin_out(p, SPARKLINE_POINTS) for t, p in prices.items()}
    return {"points": points, "sparklines": sparklines, "missing": missing}


def clear_caches():
    for cache in (_quotes, _histories, _sectors, _searches):
        cache.clear()
