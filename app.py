from flask import Flask

app = Flask(__name__)

@app.route("/")
def home():
    return "Portfolio Tracker backend is running!"

if __name__ == "__main__":
    app.run(debug=True, port=5001)