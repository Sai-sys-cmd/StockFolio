# StockFolio

A simulated stock portfolio tracker that runs on real, live market data. Add mock holdings, buy and sell at actual current prices, track your gains and losses over time.

**Live demo:** [stockfolio-tracker.vercel.app](https://stockfolio-tracker.vercel.app/)

## What it does

- Buy and sell mock holdings at live prices
- Set a starting cash balance, buying is capped at what you can afford
- Realized and unrealized gains tracked separately
- Sector breakdown and portfolio allocation charts
- Value over time chart, adjustable range, whole portfolio or one ticker
- Shows a banner when the market's closed instead of faking live prices
- No login, each browser gets its own portfolio automatically

## Tech stack

- **Frontend:** React (Vite), Recharts
- **Backend:** Flask (Python), yfinance
- **Database:** SQLite
- **Deployed on:** Render (backend), Vercel (frontend)

## Screenshots

![Dashboard overview](screenshots/dashboard.png)
Main dashboard with header stats and the add holding form.

![Sector breakdown and portfolio allocation](screenshots/charts.png)
Sector breakdown and portfolio allocation side by side.

![Value over time chart](screenshots/value-over-time.png)
Portfolio value over a selected range.

![Holdings table](screenshots/holdings-table.png)
Holdings with live prices and gain/loss per stock.

## Running it locally

**Backend**

```
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 app.py
```

Runs on `http://localhost:5001`

**Frontend**

```
cd frontend
npm install
npm run dev
```

Runs on `http://localhost:5173`

## How it works

Each browser gets a random ID on first load, saved in local storage. That ID goes with every request, and the backend only touches data tied to that ID. No accounts, but everyone's portfolio stays separate.

Prices come from yfinance. Every buy and sell checks the ID first, so one browser can never see or touch another's data.

Nothing here is real, no real money or trades. Some things are simplified on purpose: no fees, no bid-ask spread, orders go through instantly, and market hours use a hardcoded holiday list for 2026-2027 instead of a live calendar. The database also resets on every backend redeploy since the free hosting tier doesn't keep files.
