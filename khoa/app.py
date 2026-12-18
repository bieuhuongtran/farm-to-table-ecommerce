"""Khoa's traceability and analytics MVP, backed by SQLite."""
from __future__ import annotations

import os
import secrets
import sqlite3
from datetime import date, datetime, timedelta, timezone
from functools import wraps
from pathlib import Path

import qrcode
from dotenv import load_dotenv
from flask import Flask, abort, g, jsonify, render_template, request, send_file
from qrcode.image.svg import SvgPathImage
from io import BytesIO

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")
DB_PATH = Path(os.getenv("DATABASE_PATH", ROOT / "data" / "farm_traceability.sqlite3"))
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
ADMIN_TOKEN = os.getenv("KHOA_ADMIN_TOKEN", "")
app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False


def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def db():
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_error=None):
    connection = g.pop("db", None)
    if connection:
        connection.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS products(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL,
 unit TEXT NOT NULL, region TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL);
CREATE TABLE IF NOT EXISTS batches(
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), farm_name TEXT NOT NULL,
 region TEXT NOT NULL, planted_at TEXT NOT NULL, harvested_at TEXT, packed_at TEXT,
 expires_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','recalled','expired')),
 reference_note TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS batch_logs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, batch_id TEXT NOT NULL REFERENCES batches(id),
 happened_at TEXT NOT NULL, stage TEXT NOT NULL, activity TEXT NOT NULL, location TEXT NOT NULL,
 note TEXT NOT NULL, is_simulated INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS orders(
 id TEXT PRIMARY KEY, ordered_at TEXT NOT NULL, region TEXT NOT NULL, category TEXT NOT NULL,
 channel TEXT NOT NULL, article_id TEXT NOT NULL, device_type TEXT NOT NULL,
 total INTEGER NOT NULL, status TEXT NOT NULL, is_simulated INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS order_items(
 order_id TEXT NOT NULL REFERENCES orders(id), product_id TEXT NOT NULL REFERENCES products(id),
 batch_id TEXT NOT NULL REFERENCES batches(id), quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL,
 PRIMARY KEY(order_id, product_id));
CREATE TABLE IF NOT EXISTS events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, event_name TEXT NOT NULL, happened_at TEXT NOT NULL,
 product_id TEXT, batch_id TEXT, order_id TEXT, article_id TEXT, utm_source TEXT, utm_campaign TEXT,
 device_type TEXT NOT NULL, region TEXT, is_simulated INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS risk_events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL CHECK(event_type IN ('payment_failure','suspicious_login','cancelled_order','suspicious_click')),
 happened_at TEXT NOT NULL, region TEXT, related_order_id TEXT, is_simulated INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(ordered_at);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(happened_at);
CREATE INDEX IF NOT EXISTS idx_batch_expiry ON batches(expires_at);
"""

PRODUCTS = [
    ("Rau củ", ["Rau muống", "Cải ngọt", "Cà chua", "Dưa leo", "Cà rốt", "Bí đỏ", "Bông cải", "Rau dền", "Khoai lang", "Ớt chuông", "Cải thìa", "Su hào", "Củ cải trắng", "Đậu que", "Mướp hương"]),
    ("Trái cây", ["Xoài cát", "Chuối sứ", "Cam sành", "Bưởi da xanh", "Thanh long", "Dâu tây", "Ổi nữ hoàng", "Bơ sáp", "Đu đủ", "Nhãn lồng", "Mãng cầu", "Chôm chôm", "Mận hậu", "Dưa hấu", "Quýt đường"]),
    ("Gạo & ngũ cốc", ["Gạo lứt", "Gạo thơm", "Yến mạch", "Đậu xanh", "Đậu đỏ", "Mè đen", "Bắp nếp", "Hạt sen", "Đậu nành", "Nếp than", "Gạo ST", "Đậu đen", "Kê vàng", "Hạt điều", "Đậu phộng"]),
    ("Thực phẩm tươi", ["Trứng gà", "Gà thả vườn", "Cá basa", "Tôm bạc", "Mật ong", "Nấm bào ngư", "Đậu hũ", "Sữa bò", "Thịt heo", "Cá lóc", "Nấm hương", "Cá rô phi", "Trứng vịt", "Tôm sú", "Nấm rơm"]),
    ("Thảo mộc", ["Húng quế", "Ngò rí", "Sả cây", "Gừng tươi", "Nghệ tươi", "Tía tô", "Rau má", "Lá chanh", "Hành lá", "Diếp cá", "Bạc hà", "Ngải cứu", "Kinh giới", "Hương thảo", "Hành tím"]),
]
REGIONS = [("TP. Hồ Chí Minh", 10.8231, 106.6297), ("Hà Nội", 21.0278, 105.8342), ("Đà Nẵng", 16.0544, 108.2022), ("Cần Thơ", 10.0452, 105.7469), ("Đà Lạt", 11.9404, 108.4583), ("Huế", 16.4637, 107.5909), ("Hải Phòng", 20.8449, 106.6881), ("Nha Trang", 12.2388, 109.1967)]
FARMS = ["Nông trại An Lành", "HTX Vườn Xanh", "Trang trại Sông Hậu", "Nông trại Cao Nguyên", "HTX Đồng Quê"]
CHANNELS = ["organic_search", "facebook", "email", "direct", "tiktok"]
ARTICLES = ["bua-com-mua-he", "mon-ngon-tu-rau-xanh", "meo-bao-quan-nong-san", "trai-cay-theo-mua", "hat-ngu-coc-dinh-duong"]


def seed():
    with connect() as con:
        con.executescript(SCHEMA)
        if con.execute("SELECT COUNT(*) FROM products").fetchone()[0]:
            return
        # Fixed seed makes demo records repeatable. Names and transactions are synthetic.
        import random
        rng = random.Random(430984)
        now = date.today()
        products = []
        for ci, (category, names) in enumerate(PRODUCTS):
            for ni, name in enumerate(names):
                ridx = (ci * 3 + ni) % len(REGIONS)
                region, lat, lon = REGIONS[ridx]
                pid = f"P{ci * len(names) + ni + 1:03d}"
                price = rng.randrange(18, 180) * 1000
                products.append((pid, f"{name} {['loại 1', 'tươi', 'thu hoạch mới'][ni % 3]}", category, price, "kg", region, lat, lon))
        con.executemany("INSERT INTO products VALUES(?,?,?,?,?,?,?,?)", products)
        batches = []
        for i, p in enumerate(products):
            pid, _name, _cat, _price, _unit, region, _lat, _lon = p
            planted = now - timedelta(days=80 + (i * 7) % 100)
            harvested = planted + timedelta(days=20 + i % 35)
            packed = harvested + timedelta(days=1)
            expiry = now + timedelta(days=((i * 13) % 100) - 25)
            status = "recalled" if i in (18, 57) else ("expired" if expiry < now else "active")
            bid = f"LOT-{now.year}-{i + 1:04d}"
            batches.append((bid, pid, FARMS[i % len(FARMS)], region, planted.isoformat(), harvested.isoformat(), packed.isoformat(), expiry.isoformat(), status, "Thông tin mô phỏng phục vụ trình diễn; không phải chứng nhận.", datetime.now(timezone.utc).isoformat()))
        con.executemany("INSERT INTO batches VALUES(?,?,?,?,?,?,?,?,?,?,?)", batches)
        logs = []
        for i, b in enumerate(batches):
            for offset, stage, activity in [(0, "Gieo trồng", "Ghi nhận xuống giống"), (19, "Chăm sóc", "Tưới nước và theo dõi sinh trưởng"), (43, "Thu hoạch", "Thu hoạch và phân loại"), (45, "Đóng gói", "Đóng gói, dán mã lô")]:
                happened = date.fromisoformat(b[4]) + timedelta(days=offset)
                logs.append((b[0], happened.isoformat(), stage, activity, b[3], "Bản ghi demo do hệ thống tạo.", 1))
        con.executemany("INSERT INTO batch_logs(batch_id,happened_at,stage,activity,location,note,is_simulated) VALUES(?,?,?,?,?,?,?)", logs)
        orders, items, events, risks = [], [], [], []
        start = now - timedelta(days=179)
        for i in range(320):
            ordered = start + timedelta(days=rng.randrange(180), hours=rng.randrange(24))
            region, *_ = REGIONS[rng.randrange(len(REGIONS))]
            p = products[rng.randrange(len(products))]
            batch = batches[int(p[0][1:]) - 1]
            qty = rng.randrange(1, 5)
            total = p[3] * qty
            status = rng.choices(["completed", "processing", "cancelled", "refunded"], [0.77, 0.12, 0.08, 0.03])[0]
            channel, article, device = rng.choice(CHANNELS), rng.choice(ARTICLES), rng.choice(["mobile", "desktop", "tablet"])
            oid = f"DEMO-{now.year}-{i + 1:04d}"
            orders.append((oid, ordered.isoformat(), region, p[2], channel, article, device, total, status, 1))
            items.append((oid, p[0], batch[0], qty, p[3]))
            if status == "cancelled": risks.append(("cancelled_order", ordered.isoformat(), region, oid, 1))
            if i % 19 == 0: risks.append(("payment_failure", ordered.isoformat(), region, oid, 1))
            if i % 31 == 0: risks.append(("suspicious_login", ordered.isoformat(), region, None, 1))
            if i % 23 == 0: risks.append(("suspicious_click", ordered.isoformat(), region, None, 1))
            for event_name, delta in [("page_view", 3), ("product_view", 2), ("add_to_cart", 1), ("begin_checkout", 0)]:
                events.append((event_name, (ordered - timedelta(hours=delta)).isoformat(), p[0], None, None, article, channel, f"campaign_{channel}", device, region, 1))
            if status == "completed":
                events.append(("purchase", ordered.isoformat(), p[0], batch[0], oid, article, channel, f"campaign_{channel}", device, region, 1))
        con.executemany("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,?)", orders)
        con.executemany("INSERT INTO order_items VALUES(?,?,?,?,?)", items)
        con.executemany("INSERT INTO events(event_name,happened_at,product_id,batch_id,order_id,article_id,utm_source,utm_campaign,device_type,region,is_simulated) VALUES(?,?,?,?,?,?,?,?,?,?,?)", events)
        con.executemany("INSERT INTO risk_events(event_type,happened_at,region,related_order_id,is_simulated) VALUES(?,?,?,?,?)", risks)


def admin_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if not ADMIN_TOKEN:
            return jsonify(error="Admin chưa cấu hình KHOA_ADMIN_TOKEN."), 503
        token = request.headers.get("X-Admin-Token", "")
        if not secrets.compare_digest(token, ADMIN_TOKEN):
            return jsonify(error="Cần quyền quản lý lô hàng."), 403
        return fn(*args, **kwargs)
    return wrapped


@app.after_request
def harden(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.get("/")
def home():
    return render_template("index.html", demo=True)


@app.get("/trace/<batch_id>")
def trace(batch_id):
    batch = db().execute("""SELECT b.*,p.name product_name,p.category,p.unit FROM batches b
        JOIN products p ON p.id=b.product_id WHERE b.id=?""", (batch_id,)).fetchone()
    if not batch:
        abort(404)
    logs = db().execute("SELECT happened_at,stage,activity,location,note,is_simulated FROM batch_logs WHERE batch_id=? ORDER BY happened_at", (batch_id,)).fetchall()
    return render_template("trace.html", batch=dict(batch), logs=[dict(x) for x in logs])


@app.get("/api/batches/<batch_id>/qr.svg")
def qr(batch_id):
    if not db().execute("SELECT 1 FROM batches WHERE id=?", (batch_id,)).fetchone():
        abort(404)
    image = qrcode.make(f"{PUBLIC_BASE_URL}/trace/{batch_id}", image_factory=SvgPathImage)
    stream = BytesIO()
    image.save(stream)
    stream.seek(0)
    return send_file(stream, mimetype="image/svg+xml", download_name=f"{batch_id}.svg")


@app.get("/api/products")
def products():
    rows = db().execute("SELECT id,name,category,price,unit,region FROM products ORDER BY category,name").fetchall()
    return jsonify(items=[dict(x) for x in rows], count=len(rows), is_simulated=True)


@app.get("/api/batches")
def batches():
    rows = db().execute("""SELECT b.id,b.product_id,p.name product_name,p.category,b.farm_name,b.region,b.planted_at,b.harvested_at,b.packed_at,b.expires_at,b.status,b.updated_at
      FROM batches b JOIN products p ON p.id=b.product_id ORDER BY b.expires_at""").fetchall()
    return jsonify(items=[dict(x) for x in rows])


@app.post("/api/batches")
@admin_required
def create_batch():
    data = request.get_json(silent=True) or {}
    required = ["id", "product_id", "farm_name", "region", "planted_at", "expires_at"]
    if any(not isinstance(data.get(k), str) or not data[k].strip() for k in required):
        return jsonify(error="Thiếu trường bắt buộc: " + ", ".join(required)), 400
    if not db().execute("SELECT 1 FROM products WHERE id=?", (data["product_id"],)).fetchone():
        return jsonify(error="product_id không tồn tại."), 400
    try:
        date.fromisoformat(data["planted_at"]); date.fromisoformat(data["expires_at"])
        harvested = data.get("harvested_at") or None
        packed = data.get("packed_at") or None
        if harvested: date.fromisoformat(harvested)
        if packed: date.fromisoformat(packed)
    except ValueError:
        return jsonify(error="Ngày phải theo định dạng YYYY-MM-DD."), 400
    if db().execute("SELECT 1 FROM batches WHERE id=?", (data["id"],)).fetchone():
        return jsonify(error="Mã lô đã tồn tại."), 409
    con = db()
    con.execute("INSERT INTO batches VALUES(?,?,?,?,?,?,?,?,?,?,?)", (data["id"],data["product_id"],data["farm_name"],data["region"],data["planted_at"],harvested,packed,data["expires_at"],"active",data.get("reference_note", "Thông tin do đơn vị cung cấp."),datetime.now(timezone.utc).isoformat()))
    for entry in data.get("logs", []):
        if not all(isinstance(entry.get(k), str) and entry[k].strip() for k in ("happened_at", "stage", "activity", "location")):
            return jsonify(error="Mỗi nhật ký cần happened_at, stage, activity, location."), 400
        date.fromisoformat(entry["happened_at"])
        con.execute("INSERT INTO batch_logs(batch_id,happened_at,stage,activity,location,note,is_simulated) VALUES(?,?,?,?,?,?,0)", (data["id"],entry["happened_at"],entry["stage"],entry["activity"],entry["location"],entry.get("note", "")))
    con.commit()
    return jsonify(id=data["id"], trace_url=f"{PUBLIC_BASE_URL}/trace/{data['id']}", qr_url=f"/api/batches/{data['id']}/qr.png"), 201


@app.post("/api/batches/<batch_id>/logs")
@admin_required
def add_batch_log(batch_id):
    data = request.get_json(silent=True) or {}
    needed = ("happened_at", "stage", "activity", "location")
    if not all(isinstance(data.get(k), str) and data[k].strip() for k in needed):
        return jsonify(error="Cần happened_at, stage, activity và location."), 400
    try: date.fromisoformat(data["happened_at"])
    except ValueError: return jsonify(error="Ngày phải theo định dạng YYYY-MM-DD."), 400
    con = db()
    if not con.execute("SELECT 1 FROM batches WHERE id=?", (batch_id,)).fetchone(): abort(404)
    cur = con.execute("INSERT INTO batch_logs(batch_id,happened_at,stage,activity,location,note,is_simulated) VALUES(?,?,?,?,?,?,0)", (batch_id,data["happened_at"],data["stage"],data["activity"],data["location"],data.get("note", "")))
    con.execute("UPDATE batches SET updated_at=? WHERE id=?", (datetime.now(timezone.utc).isoformat(),batch_id))
    con.commit()
    return jsonify(id=cur.lastrowid, is_simulated=False), 201


@app.patch("/api/batches/<batch_id>/status")
@admin_required
def update_batch_status(batch_id):
    data = request.get_json(silent=True) or {}
    if data.get("status") not in ("active", "recalled", "expired"):
        return jsonify(error="status chỉ nhận active, recalled hoặc expired."), 400
    con = db()
    cur = con.execute("UPDATE batches SET status=?,updated_at=? WHERE id=?", (data["status"],datetime.now(timezone.utc).isoformat(),batch_id))
    if not cur.rowcount: abort(404)
    con.commit()
    return jsonify(id=batch_id, status=data["status"])


@app.post("/api/operations")
@admin_required
def log_operation():
    data = request.get_json(silent=True) or {}
    allowed = ("payment_failure", "suspicious_login", "cancelled_order", "suspicious_click")
    if data.get("event_type") not in allowed:
        return jsonify(error="event_type không hợp lệ.", allowed=allowed), 400
    order_id = data.get("related_order_id")
    if order_id and not db().execute("SELECT 1 FROM orders WHERE id=?", (order_id,)).fetchone():
        return jsonify(error="related_order_id không tồn tại."), 400
    cur = db().execute("INSERT INTO risk_events(event_type,happened_at,region,related_order_id,is_simulated) VALUES(?,?,?,?,0)", (data["event_type"],datetime.now(timezone.utc).isoformat(),data.get("region"),order_id))
    db().commit()
    return jsonify(id=cur.lastrowid,is_simulated=False),201


def filters():
    today = date.today()
    start = request.args.get("from", (today - timedelta(days=179)).isoformat())
    end = request.args.get("to", today.isoformat())
    try:
        date.fromisoformat(start); date.fromisoformat(end)
    except ValueError: abort(400, "from/to phải theo định dạng YYYY-MM-DD")
    if start > end: abort(400, "from không thể sau to")
    return start, end, request.args.get("category", "all"), request.args.get("channel", "all")


@app.get("/api/dashboard")
def dashboard():
    start, end, category, channel = filters()
    con = db()
    today = date.today()
    cond = "date(o.ordered_at) BETWEEN ? AND ?"
    args = [start, end]
    if category != "all": cond += " AND o.category=?"; args.append(category)
    if channel != "all": cond += " AND o.channel=?"; args.append(channel)
    revenue = con.execute(f"SELECT substr(o.ordered_at,1,7) month, SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue, COUNT(*) orders, SUM(o.status='completed') completed FROM orders o WHERE {cond} GROUP BY month ORDER BY month", args).fetchall()
    regions = con.execute(f"SELECT o.region,COUNT(*) orders,SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue, AVG(p.latitude) latitude,AVG(p.longitude) longitude FROM orders o JOIN order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id WHERE {cond} GROUP BY o.region ORDER BY orders DESC", args).fetchall()
    category_rows = con.execute(f"SELECT o.category,COUNT(*) orders,SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue FROM orders o WHERE {cond} GROUP BY o.category ORDER BY revenue DESC", args).fetchall()
    article_rows = con.execute(f"SELECT o.article_id,SUM(o.status='completed') order_count,SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue FROM orders o WHERE {cond} GROUP BY o.article_id ORDER BY revenue DESC", args).fetchall()
    ops = con.execute(f"SELECT status,COUNT(*) count FROM orders o WHERE {cond} GROUP BY status", args).fetchall()
    risks = con.execute("SELECT event_type,is_simulated,COUNT(*) count FROM risk_events WHERE date(happened_at) BETWEEN ? AND ? GROUP BY event_type,is_simulated", (start,end)).fetchall()
    top_products = con.execute(f"SELECT p.name,SUM(i.quantity) units,SUM(CASE WHEN o.status='completed' THEN i.quantity*i.unit_price ELSE 0 END) revenue FROM order_items i JOIN orders o ON o.id=i.order_id JOIN products p ON p.id=i.product_id WHERE {cond} GROUP BY p.id ORDER BY units DESC LIMIT 8", args).fetchall()
    expiry = con.execute("SELECT status, COUNT(*) count FROM batches WHERE expires_at BETWEEN ? AND ? GROUP BY status", (today.isoformat(),(today+timedelta(days=30)).isoformat())).fetchall()
    totals = con.execute(f"SELECT COUNT(*) orders, SUM(CASE WHEN status='completed' THEN total ELSE 0 END) revenue, SUM(status='completed') completed, SUM(status='cancelled') cancelled FROM orders o WHERE {cond}", args).fetchone()
    event_sql = "SELECT e.event_name,e.is_simulated,COUNT(*) count FROM events e WHERE date(e.happened_at) BETWEEN ? AND ?"
    event_args = [start,end]
    if channel != "all": event_sql += " AND e.utm_source=?"; event_args.append(channel)
    if category != "all": event_sql += " AND e.product_id IN (SELECT id FROM products WHERE category=?)"; event_args.append(category)
    event_sql += " GROUP BY e.event_name,e.is_simulated"
    event_counts = con.execute(event_sql, event_args).fetchall()
    return jsonify(
        filters={"from":start,"to":end,"category":category,"channel":channel},
        totals={"orders":totals["orders"] or 0,"revenue":totals["revenue"] or 0,"completed":totals["completed"] or 0,"cancelled":totals["cancelled"] or 0,"average_order_value":round((totals["revenue"] or 0)/(totals["completed"] or 1))},
        revenue_by_month=[dict(x) for x in revenue], region_map=[dict(x) for x in regions], category_performance=[dict(x) for x in category_rows],
        article_performance=[dict(x) for x in article_rows], operations=[dict(x) for x in ops], risks={"simulated":[dict(x) for x in risks if x["is_simulated"]],"live":[dict(x) for x in risks if not x["is_simulated"]]}, top_products=[dict(x) for x in top_products],
        expiry={"within_30_days":sum(x["count"] for x in expiry),"total":con.execute("SELECT COUNT(*) FROM batches").fetchone()[0],"batches":[dict(x) for x in expiry]},
        funnel={"simulated":{x["event_name"]:x["count"] for x in event_counts if x["is_simulated"]},"live":{x["event_name"]:x["count"] for x in event_counts if not x["is_simulated"]}}, simulated=True,
    )


@app.get("/api/dashboard/orders")
def dashboard_orders():
    start, end, category, channel = filters()
    sql = "SELECT id,ordered_at,region,category,channel,article_id,total,status,is_simulated FROM orders WHERE date(ordered_at) BETWEEN ? AND ?"
    params = [start,end]
    if category != "all": sql += " AND category=?"; params.append(category)
    if channel != "all": sql += " AND channel=?"; params.append(channel)
    sql += " ORDER BY ordered_at DESC LIMIT 100"
    return jsonify(items=[dict(x) for x in db().execute(sql,params)])


@app.post("/api/events")
def track_event():
    data = request.get_json(silent=True) or {}
    allowed = {"page_view", "product_view", "add_to_cart", "begin_checkout", "purchase", "click_share"}
    name = data.get("event_name")
    if name not in allowed: return jsonify(error="event_name không hợp lệ."), 400
    device = data.get("device_type", "desktop")
    if device not in ("mobile", "desktop", "tablet"): return jsonify(error="device_type không hợp lệ."), 400
    con = db()
    pid = data.get("product_id")
    if pid and not con.execute("SELECT 1 FROM products WHERE id=?", (pid,)).fetchone(): return jsonify(error="product_id không tồn tại."), 400
    cur = con.execute("INSERT INTO events(event_name,happened_at,product_id,batch_id,order_id,article_id,utm_source,utm_campaign,device_type,region,is_simulated) VALUES(?,?,?,?,?,?,?,?,?,?,0)", (name,datetime.now(timezone.utc).isoformat(),pid,data.get("batch_id"),data.get("order_id"),data.get("article_id"),data.get("utm_source"),data.get("utm_campaign"),device,data.get("region")))
    con.commit()
    return jsonify(id=cur.lastrowid, is_simulated=False), 201


@app.get("/api/health")
def health():
    return jsonify(status="ok", database="sqlite", data_label="SIMULATED", product_count=db().execute("SELECT COUNT(*) FROM products").fetchone()[0], order_count=db().execute("SELECT COUNT(*) FROM orders").fetchone()[0])


if __name__ == "__main__":
    seed()
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5000")), debug=os.getenv("FLASK_DEBUG") == "1")
