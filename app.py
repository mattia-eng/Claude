import os
from datetime import datetime, timedelta
from flask import Flask, jsonify, render_template, request
from dotenv import load_dotenv
import analytics

load_dotenv()

app = Flask(__name__)

PROPERTY_ID = os.environ.get("GA4_PROPERTY_ID", "")


def _get_date_params():
    preset = request.args.get("preset", "30")
    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")
    country = request.args.get("country", "all")

    if not start_date or not end_date:
        if preset == "7":
            start_date = "7daysAgo"
        elif preset == "90":
            start_date = "90daysAgo"
        else:
            start_date = "30daysAgo"
        end_date = "today"

    return start_date, end_date, country


@app.route("/")
def index():
    return render_template("dashboard.html")


@app.route("/api/overview")
def api_overview():
    start_date, end_date, country = _get_date_params()
    try:
        data = analytics.get_overview(PROPERTY_ID, start_date, end_date, country)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/channels")
def api_channels():
    start_date, end_date, country = _get_date_params()
    try:
        data = analytics.get_channels(PROPERTY_ID, start_date, end_date, country)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/pages")
def api_pages():
    start_date, end_date, country = _get_date_params()
    try:
        data = analytics.get_top_pages(PROPERTY_ID, start_date, end_date, country)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/timeseries")
def api_timeseries():
    start_date, end_date, country = _get_date_params()
    try:
        data = analytics.get_time_series(PROPERTY_ID, start_date, end_date, country)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/countries")
def api_countries():
    start_date, end_date, country = _get_date_params()
    try:
        data = analytics.get_countries(PROPERTY_ID, start_date, end_date, country)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/country-list")
def api_country_list():
    try:
        data = analytics.get_country_list(PROPERTY_ID)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    if not PROPERTY_ID:
        print("WARNING: GA4_PROPERTY_ID not set in .env")
    app.run(debug=True, port=5000)
