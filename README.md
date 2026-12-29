# StockFolio

[![CI](https://github.com/Sai-sys-cmd/StockFolio/actions/workflows/ci.yml/badge.svg)](https://github.com/Sai-sys-cmd/StockFolio/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Flask](https://img.shields.io/badge/Flask-000000?style=flat&logo=flask&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-07405E?style=flat&logo=sqlite&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=flat&logo=render&logoColor=white)

Real prices, pretend money. Start with some fake cash, buy and sell stocks, funds and crypto at what they cost right now, and find out how you would have done.

**Live demo:** [stockfolio-tracker.vercel.app](https://stockfolio-tracker.vercel.app/) *(The first load can take about a minute, the free backend goes to sleep when nobody is using it. Hit "Look around with a sample portfolio" if you just want to see it working.)*

![The dashboard: account value and its chart against the S&P 500, holdings, the order form and a command line](screenshots/dashboard.png)

## What it does

**A command line**

Press `/` anywhere and type. It tells you what Enter is about to do before you press it.

| Type | What happens |
|---|---|
| `aapl` or `coca cola` | Look up a stock, by ticker or name |
| `buy 5 aapl` | Buy shares at the current price |
| `buy $500 nvda` | Buy however many shares that gets you |
| `sell 2 aapl`, `sell all aapl` | Sell some, or everything |
| `watch tsla`, `unwatch tsla` | Change your watchlist |
| `add 1000` | Add money |
| `1d` `1w` `1m` `3m` `1y` `all` | Change the chart |
| `export` | Download your activity as a CSV |
| `reset` | Start over, it asks first |
| `help` | See all of this in the app |

Everything has a button too, so you never have to use it.

**Trading**
- Buy and sell US stocks, ETFs, mutual funds and crypto at current prices
- Order in shares or in dollars
- Search by name, you don't need to know Apple is AAPL
- Already own something? Put in the price you paid and track it from there

**Seeing how you're doing**
- Your holdings charted from one day to all time, with the S&P 500 drawn on top so you know if you'd have been better off in an index fund
- Unrealized and realized gains kept separate
- Where your money is, split by sector, with cash included
- A log of everything you've bought, sold and added

**Looking around**
- A page for any stock with its chart, day range, 52 week range and volume, whether you own it or not
- A watchlist for the ones you're not ready to buy
- A sample portfolio, so you can poke around without setting anything up

**The rest**
- Prices refresh every minute while there's something trading
- Works on phones, and the charts work from the keyboard
- No login, each browser gets its own portfolio

## Screenshots

**Any stock, up close**
![Apple's price, its year against the S&P 500, day and 52 week ranges, and buy, sell and watch buttons](screenshots/stock.png)

**Every command**
![The list of commands](screenshots/commands.png)

**Starting out**
![The start screen, with three amounts of starting cash to pick from](screenshots/start.png)

**On a phone**

<img src="screenshots/phone.png" width="300" alt="The dashboard on a phone">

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
cd frontend && npm test       # commands, gains and market hours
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
  portfolio.js       turns holdings into positions, totals and gains
  marketHours.js     when the market is open, holidays included
  commands.js        turns what you type into something to run
  plot.js            the maths behind the charts
  components/        everything you see
```

**Sessions.** Each browser gets a random ID on first load, saved in local storage. That ID goes with every request, and the backend only touches data tied to it. No accounts, but everyone's portfolio stays separate.

**Prices.** These come from Yahoo Finance's chart endpoint and get cached for a minute, so ten people holding Apple is one request instead of ten. If Yahoo doesn't answer, the dashboard keeps working with the last known price and says so. Trades never do that: no live price means no trade.

**Backups.** The free hosting tier wipes the database every time the server sleeps or redeploys. So the browser keeps a copy of your portfolio, and quietly restores it when the server comes back empty.

**Commands.** `commands.js` only reads what you typed and says what it means, it never touches your account. Anything it can't read comes back as "unclear" and nothing happens. A command it can read runs as soon as you press Enter, so check what it says it's about to do. If you type a company name where it needs a ticker, it suggests one instead of guessing.

**Charts.** No chart library, it's one SVG drawn by `Plot.jsx`. The dots under the line are like the lights on an old exchange ticker board, same as the logo. Colour always means something here: green is up, red is down, blue is the S&P 500.

**Gains.** Unrealized is stuff you still hold, it changes with the market. Realized is stuff you've sold, locked in at the price you sold at. Same way a real brokerage statement splits it.

## What's simplified

Nothing here is real, no real money or trades. Some things are left out on purpose:

- No fees, no bid-ask spread, and orders go through instantly, even when the market is closed
- USD listings only, mixing currencies would make the totals wrong
- The big chart shows what the shares you hold *now* were worth back then, not your actual account history. Same for the S&P 500 line, it starts at the same value and follows the index from there
- Selling part of a position sells the oldest shares first, and the gain is worked out from what those cost
- Dividends and stock splits aren't applied to your holdings
- Yahoo's endpoints are unofficial, so they can change or be delayed

## API

Everything except the quote and search routes needs an `X-Session-Id` header. Errors always look like `{"error": "message"}`.

| Method | Route | What it does |
|---|---|---|
| GET | `/api/portfolio` | Everything the dashboard shows: cash, holdings with live prices, activity and the watchlist |
| GET | `/api/portfolio/history` | Value over time next to the S&P 500. `range` is `1D`, `1W`, `1M`, `3M`, `1Y` or `ALL` |
| GET | `/api/quote/<ticker>` | Price, day and 52 week range, volume and sector for one ticker |
| GET | `/api/quote/<ticker>/history` | One ticker's price over time, takes the same `range` |
| GET | `/api/search?q=` | Ticker suggestions |
| GET | `/api/holdings` | Holdings without prices |
| POST | `/api/holdings` | Buy. Takes `ticker`, `shares` and an optional `buy_price` |
| POST | `/api/sell` | Sell `shares` of `ticker` at the current price, logs a realized gain |
| GET | `/api/realized-gains` | Everything you've sold |
| PUT | `/api/watchlist/<ticker>` | Watch a ticker, up to 30 |
| DELETE | `/api/watchlist/<ticker>` | Stop watching it |
| GET | `/api/account` | Cash balance and whether the account is set up |
| POST | `/api/account/init` | Set up an account with a `starting_balance` |
| POST | `/api/account/deposit` | Add `amount` to the cash balance |
| POST | `/api/account/restore` | Load a backup, only works if the account is empty |
| DELETE | `/api/reset` | Delete everything for this session |

## Deploying it

**Backend (Render):** build with `pip install -r requirements.txt`, start with `gunicorn app:app`. Set `DATABASE_PATH` if you have a persistent disk and want the database on it.

**Frontend (Vercel):** set the root directory to `frontend` and `VITE_API_BASE` to the backend's URL.

## Built with

React, Vite, Flask, SQLite and curl_cffi, set in Martian Mono. Hosted on Vercel and Render.

Built with help from [Claude Code](https://claude.com/claude-code).
