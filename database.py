import sqlite3

DB_NAME = "portfolio.db"

def get_connection():
    # opens the db file, i call this basically everywhere
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row  # so i can grab columns by name instead of just numbers
    return conn

def init_db():
    # sets up my tables if they dont exist yet, runs every time i start the server
    conn = get_connection()

    # session_id on everything now, this is how each browser gets its own separate data
    conn.execute("""
        CREATE TABLE IF NOT EXISTS holdings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            ticker TEXT NOT NULL,
            shares REAL NOT NULL,
            buy_price REAL NOT NULL,
            date_added TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            total_value REAL NOT NULL,
            timestamp TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS realized_gains (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            ticker TEXT NOT NULL,
            shares REAL NOT NULL,
            buy_price REAL NOT NULL,
            sell_price REAL NOT NULL,
            gain_loss REAL NOT NULL,
            date TEXT NOT NULL
        )
    """)

    # account is now one row per session instead of one row total
    conn.execute("""
        CREATE TABLE IF NOT EXISTS account (
            session_id TEXT PRIMARY KEY,
            cash_balance REAL NOT NULL,
            initialized INTEGER NOT NULL DEFAULT 0
        )
    """)

    conn.commit()
    conn.close()