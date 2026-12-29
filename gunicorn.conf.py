# gunicorn picks this file up by itself, no flags needed in the start command.
# threads because most of the time is spent waiting on yahoo, one slow request shouldnt block everyone
workers = 1
threads = 8
timeout = 60
