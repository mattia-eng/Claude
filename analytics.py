import os
from datetime import datetime, timedelta
from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import (
    DateRange,
    Dimension,
    FilterExpression,
    Filter,
    Metric,
    RunReportRequest,
    OrderBy,
)


def _make_client():
    return BetaAnalyticsDataClient()


def _country_filter(country):
    if not country or country == "all":
        return None
    return FilterExpression(
        filter=Filter(
            field_name="country",
            string_filter=Filter.StringFilter(value=country),
        )
    )


def _date_range(start_date, end_date):
    return DateRange(start_date=start_date, end_date=end_date)


def _row_value(row, index):
    try:
        return row.dimension_values[index].value
    except (IndexError, AttributeError):
        return ""


def _metric_value(row, index):
    try:
        return row.metric_values[index].value
    except (IndexError, AttributeError):
        return "0"


def get_overview(property_id, start_date, end_date, country=None):
    client = _make_client()
    request = RunReportRequest(
        property=f"properties/{property_id}",
        date_ranges=[_date_range(start_date, end_date)],
        metrics=[
            Metric(name="totalUsers"),
            Metric(name="newUsers"),
            Metric(name="sessions"),
            Metric(name="screenPageViews"),
            Metric(name="averageSessionDuration"),
            Metric(name="bounceRate"),
            Metric(name="sessionsPerUser"),
            Metric(name="screenPageViewsPerSession"),
            Metric(name="purchaseRevenue"),
            Metric(name="transactions"),
            Metric(name="ecommercePurchases"),
            Metric(name="sessionConversionRate"),
        ],
        dimension_filter=_country_filter(country),
    )
    response = client.run_report(request)

    result = {
        "totalUsers": 0,
        "newUsers": 0,
        "returningUsers": 0,
        "sessions": 0,
        "pageviews": 0,
        "avgSessionDuration": 0,
        "bounceRate": 0,
        "sessionsPerUser": 0,
        "pagesPerSession": 0,
        "revenue": 0,
        "transactions": 0,
        "aov": 0,
        "conversionRate": 0,
    }

    if response.rows:
        row = response.rows[0]
        total_users = int(_metric_value(row, 0))
        new_users = int(_metric_value(row, 1))
        sessions = int(_metric_value(row, 2))
        pageviews = int(_metric_value(row, 3))
        avg_duration = float(_metric_value(row, 4))
        bounce_rate = float(_metric_value(row, 5))
        sessions_per_user = float(_metric_value(row, 6))
        pages_per_session = float(_metric_value(row, 7))
        revenue = float(_metric_value(row, 8))
        transactions = int(_metric_value(row, 9))
        conversion_rate = float(_metric_value(row, 11))

        result = {
            "totalUsers": total_users,
            "newUsers": new_users,
            "returningUsers": max(0, total_users - new_users),
            "sessions": sessions,
            "pageviews": pageviews,
            "avgSessionDuration": round(avg_duration, 1),
            "bounceRate": round(bounce_rate * 100, 2),
            "sessionsPerUser": round(sessions_per_user, 2),
            "pagesPerSession": round(pages_per_session, 2),
            "revenue": round(revenue, 2),
            "transactions": transactions,
            "aov": round(revenue / transactions, 2) if transactions > 0 else 0,
            "conversionRate": round(conversion_rate * 100, 2),
        }

    return result


def get_channels(property_id, start_date, end_date, country=None):
    client = _make_client()
    request = RunReportRequest(
        property=f"properties/{property_id}",
        date_ranges=[_date_range(start_date, end_date)],
        dimensions=[Dimension(name="sessionDefaultChannelGrouping")],
        metrics=[
            Metric(name="totalUsers"),
            Metric(name="sessions"),
            Metric(name="bounceRate"),
            Metric(name="sessionConversionRate"),
            Metric(name="purchaseRevenue"),
        ],
        order_bys=[OrderBy(metric=OrderBy.MetricOrderBy(metric_name="sessions"), desc=True)],
        dimension_filter=_country_filter(country),
    )
    response = client.run_report(request)

    rows = []
    for row in response.rows:
        rows.append({
            "channel": _row_value(row, 0),
            "users": int(_metric_value(row, 0)),
            "sessions": int(_metric_value(row, 1)),
            "bounceRate": round(float(_metric_value(row, 2)) * 100, 2),
            "conversionRate": round(float(_metric_value(row, 3)) * 100, 2),
            "revenue": round(float(_metric_value(row, 4)), 2),
        })
    return rows


def get_top_pages(property_id, start_date, end_date, country=None, limit=25):
    client = _make_client()
    request = RunReportRequest(
        property=f"properties/{property_id}",
        date_ranges=[_date_range(start_date, end_date)],
        dimensions=[
            Dimension(name="pagePath"),
            Dimension(name="pageTitle"),
        ],
        metrics=[
            Metric(name="screenPageViews"),
            Metric(name="totalUsers"),
            Metric(name="averageSessionDuration"),
            Metric(name="entrances"),
        ],
        order_bys=[OrderBy(metric=OrderBy.MetricOrderBy(metric_name="screenPageViews"), desc=True)],
        dimension_filter=_country_filter(country),
        limit=limit,
    )
    response = client.run_report(request)

    rows = []
    for row in response.rows:
        rows.append({
            "path": _row_value(row, 0),
            "title": _row_value(row, 1),
            "pageviews": int(_metric_value(row, 0)),
            "users": int(_metric_value(row, 1)),
            "avgDuration": round(float(_metric_value(row, 2)), 1),
            "entrances": int(_metric_value(row, 3)),
        })
    return rows


def get_time_series(property_id, start_date, end_date, country=None):
    client = _make_client()
    request = RunReportRequest(
        property=f"properties/{property_id}",
        date_ranges=[_date_range(start_date, end_date)],
        dimensions=[Dimension(name="date")],
        metrics=[
            Metric(name="totalUsers"),
            Metric(name="newUsers"),
            Metric(name="sessions"),
            Metric(name="screenPageViews"),
            Metric(name="purchaseRevenue"),
        ],
        order_bys=[OrderBy(dimension=OrderBy.DimensionOrderBy(dimension_name="date"))],
        dimension_filter=_country_filter(country),
    )
    response = client.run_report(request)

    rows = []
    for row in response.rows:
        raw_date = _row_value(row, 0)
        formatted = f"{raw_date[:4]}-{raw_date[4:6]}-{raw_date[6:]}"
        rows.append({
            "date": formatted,
            "users": int(_metric_value(row, 0)),
            "newUsers": int(_metric_value(row, 1)),
            "sessions": int(_metric_value(row, 2)),
            "pageviews": int(_metric_value(row, 3)),
            "revenue": round(float(_metric_value(row, 4)), 2),
        })
    return rows


def get_countries(property_id, start_date, end_date, country=None):
    client = _make_client()
    request = RunReportRequest(
        property=f"properties/{property_id}",
        date_ranges=[_date_range(start_date, end_date)],
        dimensions=[Dimension(name="country")],
        metrics=[
            Metric(name="totalUsers"),
            Metric(name="sessions"),
            Metric(name="screenPageViews"),
            Metric(name="purchaseRevenue"),
        ],
        order_bys=[OrderBy(metric=OrderBy.MetricOrderBy(metric_name="totalUsers"), desc=True)],
        dimension_filter=_country_filter(country),
        limit=50,
    )
    response = client.run_report(request)

    rows = []
    for row in response.rows:
        rows.append({
            "country": _row_value(row, 0),
            "users": int(_metric_value(row, 0)),
            "sessions": int(_metric_value(row, 1)),
            "pageviews": int(_metric_value(row, 2)),
            "revenue": round(float(_metric_value(row, 3)), 2),
        })
    return rows


def get_country_list(property_id, start_date="30daysAgo", end_date="today"):
    client = _make_client()
    request = RunReportRequest(
        property=f"properties/{property_id}",
        date_ranges=[_date_range(start_date, end_date)],
        dimensions=[Dimension(name="country")],
        metrics=[Metric(name="totalUsers")],
        order_bys=[OrderBy(dimension=OrderBy.DimensionOrderBy(dimension_name="country"))],
        limit=200,
    )
    response = client.run_report(request)
    return [_row_value(row, 0) for row in response.rows]
