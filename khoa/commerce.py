"""Read-only analytics for Kiệt's MySQL views. All dates are UTC."""
import os

from flask import jsonify, request


def commerce_dashboard(con, filters, detail=False):
    start, end, category, channel = filters
    args = [start, end]
    conditions = ["DATE(ordered_at) BETWEEN ? AND ?"]
    if os.getenv("REPORT_DEMO") == "1":
        conditions.append("NOT EXISTS (SELECT 1 FROM kiet_demo_order_cases c WHERE c.order_id=o.order_id AND c.archived_at IS NOT NULL)")
    if channel != "all":
        conditions.append("COALESCE(NULLIF(channel,''),utm_source)=?")
        args.append(channel)
    if category != "all":
        conditions.append("EXISTS (SELECT 1 FROM sale_items l WHERE l.order_id=o.order_id AND l.category=?)")
        args.append(category)
    prefix = """
        WITH sale_items AS (
          SELECT i.*,p.product_name,p.category
          FROM kiet_dashboard_order_items_v i
          JOIN kiet_dashboard_products_v p ON p.product_id=i.product_id
        ), sales AS (
          SELECT o.*, (status='completed' AND payment_status='paid') AS done
          FROM kiet_dashboard_orders_v o WHERE """ + " AND ".join(conditions) + ") "

    def rows(sql, extra=()):
        return con.execute(prefix + sql, args + list(extra)).fetchall()

    if detail:
        where, extra = ["1=1"], []
        for key in ("region", "article_id", "status"):
            if key in request.args:
                where.append(f"{key}=?")
                extra.append(request.args[key])
        if request.args.get("completed") == "1":
            where.append("s.done=1")
        if "product_id" in request.args:
            where.append("EXISTS (SELECT 1 FROM sale_items l WHERE l.order_id=s.order_id AND l.product_id=?)")
            extra.append(request.args["product_id"])
        return jsonify(items=rows("""SELECT order_id AS id,ordered_at,region,channel,article_id,total,status
            FROM sales s WHERE """ + " AND ".join(where) + " ORDER BY ordered_at DESC LIMIT 100", extra))

    totals = rows("""SELECT COUNT(*) orders, COALESCE(SUM(IF(done,total,0)),0) revenue,
        COALESCE(SUM(done),0) completed, COALESCE(SUM(status='cancelled'),0) cancelled FROM sales""")[0]
    totals["average_order_value"] = round(totals["revenue"] / (totals["completed"] or 1))
    line_filter = " AND l.category=?" if category != "all" else ""
    line_args = [category] if line_filter else []
    event_args = [start, end]
    event_filter = ""
    if os.getenv("REPORT_DEMO") == "1":
        event_filter += " AND NOT EXISTS (SELECT 1 FROM kiet_demo_order_cases c WHERE c.order_id=e.order_id AND c.archived_at IS NOT NULL)"
    if channel != "all":
        event_filter += " AND e.utm_source=?"
        event_args.append(channel)
    if category != "all":
        event_filter += """ AND (EXISTS (SELECT 1 FROM kiet_dashboard_products_v p
            WHERE p.product_id=e.product_id AND p.category=?) OR EXISTS
            (SELECT 1 FROM kiet_dashboard_order_items_v i JOIN kiet_dashboard_products_v p
            ON p.product_id=i.product_id WHERE i.order_id=e.order_id AND p.category=?))"""
        event_args.extend([category, category])
    events = con.execute("""SELECT e.event_name,
        IF(e.event_name='purchase',COUNT(DISTINCT e.order_id),COUNT(*)) AS n
        FROM kiet_dashboard_events_v e LEFT JOIN kiet_dashboard_orders_v o ON e.order_id=o.order_id
        WHERE DATE(e.happened_at) BETWEEN ? AND ?
        AND (e.event_name<>'purchase' OR o.payment_status='paid')""" + event_filter +
        " GROUP BY e.event_name", event_args).fetchall()
    expiry = con.execute("""SELECT status,COUNT(*) AS n FROM khoa_batches
        WHERE expires_at BETWEEN UTC_DATE() AND DATE_ADD(UTC_DATE(),INTERVAL 30 DAY)
        GROUP BY status""").fetchall()
    return jsonify(
        data_source="kiet_dashboard", totals=totals,
        filters={"from": start, "to": end, "category": category, "channel": channel},
        categories=[r[0] for r in con.execute("SELECT DISTINCT category FROM kiet_dashboard_products_v WHERE category IS NOT NULL").fetchall()],
        revenue_by_month=rows("""SELECT LEFT(ordered_at,7) AS month,SUM(IF(done,total,0)) revenue,
            COUNT(*) orders,SUM(done) completed FROM sales GROUP BY LEFT(ordered_at,7) ORDER BY month"""),
        region_map=rows("""SELECT region,COUNT(*) orders,SUM(IF(done,total,0)) revenue,
            AVG(latitude) latitude,AVG(longitude) longitude FROM sales GROUP BY region"""),
        category_performance=rows("""SELECT l.category,COUNT(DISTINCT s.order_id) orders,
            SUM(l.quantity*l.unit_price) revenue FROM sales s JOIN sale_items l USING(order_id)
            WHERE s.done""" + line_filter + " GROUP BY l.category ORDER BY revenue DESC", line_args),
        top_products=rows("""SELECT l.product_id,l.product_name AS name,SUM(l.quantity) units,
            SUM(l.quantity*l.unit_price) revenue FROM sales s JOIN sale_items l USING(order_id)
            WHERE s.done""" + line_filter + " GROUP BY l.product_id,l.product_name ORDER BY units DESC LIMIT 8", line_args),
        article_performance=rows("""SELECT article_id,SUM(done) order_count,SUM(IF(done,total,0)) revenue
            FROM sales WHERE article_id IS NOT NULL GROUP BY article_id ORDER BY revenue DESC"""),
        operations=rows("SELECT status,COUNT(*) count FROM sales GROUP BY status"),
        risks=con.execute("""SELECT event_type,COUNT(*) count FROM khoa_risk_events
            WHERE is_simulated=0 AND DATE(happened_at) BETWEEN ? AND ? GROUP BY event_type""", (start,end)).fetchall(),
        expiry={"within_30_days": sum(r["n"] for r in expiry), "batches": expiry,
                "total": con.execute("SELECT COUNT(*) FROM khoa_batches").fetchone()[0]},
        funnel={row["event_name"]: row["n"] for row in events})
