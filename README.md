# StockFolio

[![CI](https://github.com/Sai-sys-cmd/StockFolio/actions/workflows/ci.yml/badge.svg)](https://github.com/Sai-sys-cmd/StockFolio/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Flask](https://img.shields.io/badge/Flask-000000?style=flat&logo=flask&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-07405E?style=flat&logo=sqlite&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=flat&logo=render&logoColor=white)

A simulated stock portfolio tracker that runs on real market data. Start with some fake cash, buy and sell at actual current prices, and watch your gains and losses move with the real market.

**Live demo:** [stockfolio-tracker.vercel.app](https://stockfolio-tracker.vercel.app/) *(The first load can take about a minute, the free backend goes to sleep when nobody is using it.)*

![Dashboard overview](screenshots/dashboard.png)

## What it does

- Buy and sell US stocks, ETFs, mutual funds and crypto at current prices, fractional shares included
- Leave the buy price blank to use the live price, or type your own to track something you bought earlier
- Ticker suggestions as you type, so you can search "apple" instead of knowing it's AAPL
- Set a starting cash balance, buying is capped at what you can afford
- Realized and unrealized gains tracked separately, with a history of everything you've sold
- Sector breakdown and portfolio allocation charts
- Value over time chart from one day to all time, for the whole portfolio or one ticker
- Prices refresh every minute while the market is open, and a banner tells you when it's closed
- No login, each browser gets its own portfolio automatically

## Screenshots

**Sector breakdown and portfolio allocation**
![Sector breakdown and portfolio allocation](screenshots/charts.png)

**Value over time**
![Value over time chart](screenshots/value-over-time.png)

**Holdings, with live prices and gain/loss for each one**
![Holdings table](screenshots/holdings-table.png)

**Sold trades**
![Sold trades table](screenshots/sold-trades.png)

## Running it locally

You need Python 3.10+ and Node 22.13+. No API keys. Use two terminals.

**Backend**, from the main folder:

```bash
python3 -m venv venv
source venv/bin/activate      # on Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 app.py
```

Runs on `http://localhost:5001`

**Frontend**:

```bash
cd frontend
npm install
npm run dev
```

Runs on `http://localhost:5173`, open that one in your browser.

**Tests**:

```bash
pip install -r requirements-dev.txt
python -m pytest              # backend, from the main folder
cd frontend && npm test       # market hours
```

The tests use fake prices, so they work offline. They also run on GitHub for every pull request.

## How it works

```
app.py               API routes and the buy/sell rules
market.py            prices, history and search from Yahoo Finance, plus caching
database.py          SQLite tables and transactions
gunicorn.conf.py     server settings for production
tests/               backend tests
frontend/src/
  App.jsx            loads the portfolio and ties everything together
  api.js             every request to the backend, plus the local backup
  marketHours.js     when the market is open, holidays included
  components/        the forms, tables and charts
```

**Sessions.** Each browser gets a random ID on first load, saved in local storage. That ID goes with every request, and the backend only touches data tied to it. No accounts, but everyone's portfolio stays separate.

**Prices.** These come from Yahoo Finance's chart endpoint and get cached for a minute, so ten people holding Apple is one request instead of ten. If Yahoo doesn't answer, the dashboard keeps working with the last known price and says so. Trades never do that: no live price means no trade.

**Backups.** The free hosting tier wipes the database every time the server sleeps or redeploys. So the browser keeps a copy of your portfolio, and quietly restores it when the server comes back empty.

**Gains.** Unrealized is stuff you still hold, it changes with the market. Realized is stuff you've sold, locked in at the price you sold at. Same way a real brokerage statement splits it.

## What's simplified

Nothing here is real, no real money or trades. Some things are left out on purpose:

- No fees, no bid-ask spread, and orders go through instantly, even when the market is closed
- USD listings only, mixing currencies would make the totals wrong
- The value over time chart shows what the shares you hold *now* were worth back then, not your actual account history
- Dividends and stock splits aren't applied to your holdings
- Yahoo's endpoints are unofficial, so they can change or be delayed

## API

Everything except price and search needs an `X-Session-Id` header. Errors always look like `{"error": "message"}`.

| Method | Route | What it does |
|---|---|---|
| GET | `/api/portfolio` | Everything the dashboard shows: cash, holdings with live prices, and sold trades |
| GET | `/api/portfolio/history` | Value over time. `range` is `1D`, `1W`, `1M`, `3M`, `1Y` or `ALL`, `ticker` is optional |
| GET | `/api/holdings` | Holdings without prices |
| POST | `/api/holdings` | Buy. Takes `ticker`, `shares` and an optional `buy_price` |
| POST | `/api/holdings/<id>/sell` | Sell `shares` at the current price, logs a realized gain |
| GET | `/api/realized-gains` | Everything you've sold |
| GET | `/api/account` | Cash balance and whether the account is set up |
| POST | `/api/account/init` | Set up an account with a `starting_balance` |
| POST | `/api/account/deposit` | Add `amount` to the cash balance |
| POST | `/api/account/restore` | Load a backup, only works if the account is empty |
| DELETE | `/api/reset` | Delete everything for this session |
| GET | `/api/price/<ticker>` | Current price of one ticker |
| GET | `/api/search?q=` | Ticker suggestions |

## Deploying it

**Backend (Render):** build with `pip install -r requirements.txt`, start with `gunicorn app:app`. Set `DATABASE_PATH` if you have a persistent disk and want the database on it.

**Frontend (Vercel):** set the root directory to `frontend` and `VITE_API_BASE` to the backend's URL.

## Built with

React, Vite, Recharts, Flask, SQLite and curl_cffi. Hosted on Vercel and Render.
