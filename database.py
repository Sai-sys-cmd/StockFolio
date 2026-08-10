import sqlite3

DB_NAME = "portfolio.db"

def get_connection():
    # opens the db file, i call this basically everywhere
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row  # so i can grab columns by name instead of just numbers
    return conn

def init_db():
    # sets up my tables if they dont exist yet
    # this runs every time i start the server, its fine if the tables are already there
    conn = get_connection()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS holdings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticker TEXT NOT NULL,
            shares REAL NOT NULL,
            buy_price REAL NOT NULL,
            date_added TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            total_value REAL NOT NULL,
            timestamp TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS realized_gains (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticker TEXT NOT NULL,
            shares REAL NOT NULL,
            buy_price REAL NOT NULL,
            sell_price REAL NOT NULL,
            gain_loss REAL NOT NULL,
            date TEXT NOT NULL
        )
    """)

    # just one row here. tracks my cash and whether ive picked a starting balance yet
    conn.execute("""
        CREATE TABLE IF NOT EXISTS account (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            cash_balance REAL NOT NULL,
            initialized INTEGER NOT NULL DEFAULT 0
        )
    """)

    # only add this row once, dont want to wipe my balance every restart
    existing = conn.execute("SELECT * FROM account WHERE id = 1").fetchone()
    if existing is None:
        conn.execute("INSERT INTO account (id, cash_balance, initialized) VALUES (1, 0, 0)")

    conn.commit()
    conn.close()