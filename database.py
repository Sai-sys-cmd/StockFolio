import os
import sqlite3
from contextlib import contextmanager

# lives next to this file unless told otherwise, so it doesnt matter what folder i start the server from
DB_PATH = os.environ.get("DATABASE_PATH") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "portfolio.db")


@contextmanager
def transaction():
    """Opens the db, saves everything at the end, or undoes all of it if something goes wrong."""
    # isolation_level=None means i control the transaction myself instead of python guessing
    conn = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row  # so i can grab columns by name instead of just numbers
    try:
        # locks right away, so two buys at the same time cant both spend the same cash
        conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.execute("COMMIT")
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def init_db():
    # sets up my tables if they dont exist yet, runs every time i start the server
    with transaction() as conn:
        # session_id on everything, this is how each browser gets its own separate data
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

        # one row per session
        conn.execute("""
            CREATE TABLE IF NOT EXISTS account (
                session_id TEXT PRIMARY KEY,
                cash_balance REAL NOT NULL,
                initialized INTEGER NOT NULL DEFAULT 0
            )
        """)

        # buys and deposits. sells already have their own table above, the two get merged for the activity list
        conn.execute("""
            CREATE TABLE IF NOT EXISTS activity (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                type TEXT NOT NULL,
                ticker TEXT,
                shares REAL,
                price REAL,
                amount REAL NOT NULL,
                date TEXT NOT NULL
            )
        """)

        # stocks someone is keeping an eye on without owning them
        conn.execute("""
            CREATE TABLE IF NOT EXISTS watchlist (
                session_id TEXT NOT NULL,
                ticker TEXT NOT NULL,
                PRIMARY KEY (session_id, ticker)
            )
        """)

        conn.execute("CREATE INDEX IF NOT EXISTS activity_session ON activity (session_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS holdings_session ON holdings (session_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS realized_gains_session ON realized_gains (session_id)")
