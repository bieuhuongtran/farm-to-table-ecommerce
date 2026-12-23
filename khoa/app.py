"""Khoa's traceability and analytics MVP, backed by MySQL by default."""
from __future__ import annotations

import os
import secrets
import csv
import re
from urllib.parse import urlsplit
from decimal import Decimal
from flask.json.provider import DefaultJSONProvider
if __package__:
    from .commerce import commerce_dashboard
else:
    from commerce import commerce_dashboard
from datetime import date, datetime, timedelta, timezone
from functools import wraps
from pathlib import Path

import qrcode
from dotenv import load_dotenv
from flask import Flask, abort, g, jsonify, render_template, request, send_file
from qrcode.image.svg import SvgPathImage
from io import BytesIO
from sqlalchemy import URL, create_engine

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")
DB_ENGINE = os.getenv("DB_ENGINE", "mysql").lower()
DATABASE_URL = os.getenv("DATABASE_URL", "")
DB_PATH = Path(os.getenv("DATABASE_PATH", ROOT / "data" / "farm_traceability.sqlite3"))
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
ADMIN_TOKEN = os.getenv("KHOA_ADMIN_TOKEN", "")
KIET = DB_ENGINE == "mysql" and os.getenv("DASHBOARD_SOURCE", "local") == "kiet"
base = urlsplit(PUBLIC_BASE_URL)
if not base.hostname or base.username or base.password or base.query or base.fragment or (
    base.scheme != "https" and not (base.scheme == "http" and base.hostname in {"127.0.0.1", "localhost"})
):
    raise ValueError("PUBLIC_BASE_URL cần HTTPS hoặc localhost.")


class ApiJSON(DefaultJSONProvider):
    @staticmethod
    def default(value):
        if isinstance(value, date):
            return value.isoformat()
        if isinstance(value, Decimal):
            return int(value) if value == value.to_integral_value() else float(value)
        return DefaultJSONProvider.default(value)


app = Flask(__name__)
app.json = ApiJSON(app)
app.config["JSON_SORT_KEYS"] = False
DB_READY = False


def make_engine():
    if DB_ENGINE == "sqlite":
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        return create_engine(URL.create("sqlite", database=str(DB_PATH)), pool_pre_ping=True)
    if DB_ENGINE != "mysql":
        raise RuntimeError("DB_ENGINE chỉ hỗ trợ mysql hoặc sqlite.")
    if DATABASE_URL:
        url = DATABASE_URL
    else:
        required = ("DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD")
        missing = [key for key in required if not os.getenv(key)]
        if missing:
            return None
        url = URL.create("mysql+pymysql", username=os.environ["DB_USER"], password=os.environ["DB_PASSWORD"],
                         host=os.environ["DB_HOST"], port=int(os.getenv("DB_PORT", "3306")),
                         database=os.environ["DB_NAME"], query={"charset": "utf8mb4"})
    return create_engine(url, pool_pre_ping=True, pool_recycle=1800)


ENGINE = make_engine()


class HybridRow(dict):
    """Mapping row with tuple-style integer indexing for the existing query code."""
    def __init__(self, mapping):
        super().__init__(mapping)
        self._values = list(mapping.values())

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


class DatabaseResult:
    def __init__(self, result):
        self.result = result
        self.rowcount = result.rowcount
        self.lastrowid = result.lastrowid

    @staticmethod
    def wrap(row):
        return HybridRow(row) if row is not None else None

    def fetchone(self):
        row = self.result.mappings().fetchone()
        return self.wrap(row)

    def fetchall(self):
        return [self.wrap(row) for row in self.result.mappings().fetchall()]


class DatabaseConnection:
    def __init__(self, connection):
        self.connection = connection

    def execute(self, statement, parameters=()):
        if os.getenv("REPORT_DEMO") == "1":
            statement = statement.replace("kiet_dashboard_", "kiet_demo_dashboard_")
        if DB_ENGINE == "mysql":
            statement = statement.replace("?", "%s")
        if isinstance(parameters, list):
            parameters = tuple(parameters)
        result = self.connection.exec_driver_sql(statement, parameters)
        return DatabaseResult(result)

    def executemany(self, statement, parameters):
        if DB_ENGINE == "mysql":
            statement = statement.replace("?", "%s")
        return DatabaseResult(self.connection.exec_driver_sql(statement, list(parameters)))

    def commit(self):
        self.connection.commit()

    def rollback(self):
        self.connection.rollback()

    def close(self):
        self.connection.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        try:
            self.rollback() if exc_type else self.commit()
        finally:
            self.close()


def current_db_time():
    return datetime.now(timezone.utc).replace(tzinfo=None).isoformat(sep=" ")


def connect():
    if ENGINE is None:
        raise RuntimeError("MySQL chưa được cấu hình. Cần DB_HOST, DB_NAME, DB_USER và DB_PASSWORD trong môi trường bí mật.")
    return DatabaseConnection(ENGINE.connect())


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
CREATE TABLE IF NOT EXISTS khoa_products(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, price INTEGER,
 unit TEXT, region TEXT, latitude REAL, longitude REAL, producer_name TEXT, source_url TEXT, source_as_of TEXT, imported_at TEXT);
CREATE TABLE IF NOT EXISTS khoa_batches(
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES khoa_products(id), farm_name TEXT NOT NULL,
 region TEXT NOT NULL, planted_at TEXT NOT NULL, harvested_at TEXT, packed_at TEXT,
 expires_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','recalled','expired')),
 reference_note TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS khoa_batch_logs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, batch_id TEXT NOT NULL REFERENCES khoa_batches(id),
 happened_at TEXT NOT NULL, stage TEXT NOT NULL, activity TEXT NOT NULL, location TEXT NOT NULL,
 note TEXT NOT NULL, is_simulated INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS khoa_orders(
 id TEXT PRIMARY KEY, ordered_at TEXT NOT NULL, region TEXT, category TEXT,
 channel TEXT, article_id TEXT, device_type TEXT, latitude REAL, longitude REAL,
 total INTEGER NOT NULL, status TEXT NOT NULL, is_simulated INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS khoa_order_items(
 order_id TEXT NOT NULL REFERENCES khoa_orders(id), product_id TEXT NOT NULL REFERENCES khoa_products(id),
 batch_id TEXT NOT NULL REFERENCES khoa_batches(id), quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL,
 PRIMARY KEY(order_id, product_id));
CREATE TABLE IF NOT EXISTS khoa_events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, event_name TEXT NOT NULL, happened_at TEXT NOT NULL,
 product_id TEXT, batch_id TEXT, order_id TEXT, article_id TEXT, utm_source TEXT, utm_campaign TEXT,
 device_type TEXT NOT NULL, region TEXT, is_simulated INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS khoa_risk_events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL CHECK(event_type IN ('payment_failure','suspicious_login','cancelled_order','suspicious_click')),
 happened_at TEXT NOT NULL, region TEXT, related_order_id TEXT, is_simulated INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_orders_date ON khoa_orders(ordered_at);
CREATE INDEX IF NOT EXISTS idx_events_date ON khoa_events(happened_at);
CREATE INDEX IF NOT EXISTS idx_batch_expiry ON khoa_batches(expires_at);
"""

MYSQL_SCHEMA = (ROOT / "schema.mysql.sql").read_text(encoding="utf-8").strip()

SOURCE_OCOP = "https://data.sonla.gov.vn/iframe/detail_data/du-lieu-cac-san-pham-ocop"


def initialize_database():
    with connect() as con:
        if DB_ENGINE == "mysql":
            existing = con.execute("SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='khoa_products'").fetchone()
        else:
            existing = con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='khoa_products'").fetchone()
        if existing:
            if DB_ENGINE == "mysql":
                columns = {row["Field"] for row in con.execute("SHOW COLUMNS FROM khoa_products").fetchall()}
            else:
                columns = {row[1] for row in con.execute("PRAGMA table_info(khoa_products)").fetchall()}
            if "producer_name" not in columns:
                raise RuntimeError("Legacy database schema detected. Back it up and set DATABASE_PATH to a new empty database; old demo rows were not changed.")
        schema = MYSQL_SCHEMA if DB_ENGINE == "mysql" else SCHEMA
        for statement in schema.split(";"):
            if statement.strip():
                con.execute(statement)
        with (ROOT / "data/ocop_sonla_public.csv").open(encoding="utf-8-sig", newline="") as handle:
            records = list(csv.DictReader(handle))
        existing_ids = {r[0] for r in con.execute("SELECT id FROM khoa_products").fetchall()}
        additions = [(r["id"], r["name"], r["address"], r["producer"], r["source_url"],
                      r["source_as_of"], current_db_time()) for r in records if r["id"] not in existing_ids]
        if additions:
            con.executemany("""INSERT INTO khoa_products
                (id,name,region,producer_name,source_url,source_as_of,imported_at)
                VALUES(?,?,?,?,?,?,?)""", additions)
        legacy_ids = {r[0] for r in con.execute("SELECT id FROM khoa_products WHERE source_url=?", (SOURCE_OCOP,)).fetchall()}
        for r in records:
            if r["id"] in legacy_ids:
                con.execute("UPDATE khoa_products SET source_url=? WHERE id=? AND source_url=?",
                            (r["source_url"], r["id"], SOURCE_OCOP))


@app.before_request
def ensure_database():
    global DB_READY
    if DB_READY:
        return None
    try:
        initialize_database()
        DB_READY = True
    except Exception as exc:
        app.logger.exception("Database initialization failed")
        return jsonify(error="Database chưa sẵn sàng. Kiểm tra cấu hình MySQL, quyền CREATE và kết nối mạng.", detail=str(exc) if app.debug else None), 503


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
    batch = db().execute("""SELECT b.*,p.name product_name,p.category,p.unit,p.source_url FROM khoa_batches b
        JOIN khoa_products p ON p.id=b.product_id WHERE b.id=?""", (batch_id,)).fetchone()
    if not batch:
        abort(404)
    logs = db().execute("SELECT happened_at,stage,activity,location,note,is_simulated FROM khoa_batch_logs WHERE batch_id=? ORDER BY happened_at", (batch_id,)).fetchall()
    return render_template("trace.html", batch=dict(batch), logs=[dict(x) for x in logs])


@app.get("/api/products/<sku>/qr.svg")
def product_qr(sku):
    if not re.fullmatch(r"OCOP-SL-[0-9]{4}", sku) or not db().execute(
        "SELECT 1 FROM khoa_products WHERE id=?", (sku,)
    ).fetchone():
        abort(404)
    # Print a permanent storefront URL, never an order, session or payment URL.
    image = qrcode.make(f"{PUBLIC_BASE_URL}/san-pham/{sku}", image_factory=SvgPathImage, box_size=12)
    stream = BytesIO()
    image.save(stream)
    stream.seek(0)
    return send_file(stream, mimetype="image/svg+xml", download_name=f"{sku}.svg", max_age=3600)


@app.get("/api/batches/<batch_id>/qr.svg")
def qr(batch_id):
    if not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}", batch_id):
        abort(404)
    if not db().execute("SELECT 1 FROM khoa_batches WHERE id=? AND TRIM(reference_note)<>''", (batch_id,)).fetchone():
        abort(404)
    image = qrcode.make(f"{PUBLIC_BASE_URL}/trace/{batch_id}", image_factory=SvgPathImage)
    stream = BytesIO()
    image.save(stream)
    stream.seek(0)
    return send_file(stream, mimetype="image/svg+xml", download_name=f"{batch_id}.svg")


@app.post("/api/product-mappings")
@admin_required
def map_product():
    if not KIET:
        abort(503)
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict) or type(data.get("kiet_id")) is not int or not all(
        isinstance(data.get(k), str) and data[k].strip() for k in ("product_id","sku","reference_note")
    ):
        return jsonify(error="Cần ID hai hệ thống, SKU và nguồn đối chiếu."), 400
    con = db()
    pair = con.execute("""SELECT p.id,k.sku FROM khoa_products p CROSS JOIN kiet_dashboard_products_v k
        WHERE p.id=? AND k.product_id=?""", (data["product_id"],data["kiet_id"])).fetchone()
    if not pair or pair["sku"] != data["sku"] or pair["id"] != data["product_id"]:
        return jsonify(error="Mã hoặc SKU không khớp dữ liệu nguồn."), 422
    from sqlalchemy.exc import IntegrityError
    try:
        con.execute("""INSERT INTO khoa_product_mapping(product_id,kiet_id,sku,reference_note,mapped_at)
            VALUES(?,?,?,?,?)""", (pair["id"],data["kiet_id"],pair["sku"],data["reference_note"],current_db_time()))
        con.commit()
    except IntegrityError:
        con.rollback()
        return jsonify(error="Mapping trùng, cần đối chiếu thủ công."), 409
    return jsonify(product_id=pair["id"], kiet_id=data["kiet_id"]), 201


@app.get("/api/product-mappings")
@admin_required
def mapping_report():
    if not KIET:
        abort(503)
    return jsonify(items=db().execute("""SELECT k.product_id kiet_id,k.sku,m.product_id,
        CASE WHEN m.product_id IS NULL THEN 'missing' WHEN BINARY m.sku=BINARY k.sku
        THEN 'matched' ELSE 'stale' END AS state FROM kiet_dashboard_products_v k
        LEFT JOIN khoa_product_mapping m ON k.product_id=m.kiet_id""").fetchall(),
        unmapped=[r[0] for r in db().execute("""SELECT p.id FROM khoa_products p LEFT JOIN
            khoa_product_mapping m ON p.id=m.product_id WHERE m.product_id IS NULL""").fetchall()])


@app.get("/api/products")
def products():
    rows = db().execute("SELECT id,name,category,price,unit,region,producer_name,source_url,source_as_of FROM khoa_products ORDER BY name").fetchall()
    if KIET:
        links = {r["product_id"]: r for r in db().execute("""SELECT m.product_id,m.kiet_id,m.sku
            FROM khoa_product_mapping m JOIN kiet_dashboard_products_v k
            ON m.kiet_id=k.product_id AND BINARY k.sku=BINARY m.sku""").fetchall()}
        for row in rows:
            if row["id"] in links:
                row.update(links[row["id"]])
    return jsonify(items=[dict(x) for x in rows], count=len(rows), data_source="Son La OCOP open-data portal snapshot")


@app.get("/api/batches")
def batches():
    rows = db().execute("""SELECT b.id,b.product_id,p.name product_name,p.category,b.farm_name,b.region,b.planted_at,b.harvested_at,b.packed_at,b.expires_at,b.status,b.updated_at
      FROM khoa_batches b JOIN khoa_products p ON p.id=b.product_id ORDER BY b.expires_at""").fetchall()
    if KIET:
        links = {r["product_id"]: r["kiet_id"] for r in db().execute("""SELECT m.product_id,m.kiet_id
            FROM khoa_product_mapping m JOIN kiet_dashboard_products_v k
            ON m.kiet_id=k.product_id AND BINARY k.sku=BINARY m.sku""").fetchall()}
        for row in rows:
            row["kiet_id"] = links.get(row["product_id"])
    return jsonify(items=[dict(x) for x in rows])


@app.post("/api/batches")
@admin_required
def create_batch():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        abort(400)
    required = ["reference_note", "id", "product_id", "farm_name", "region", "planted_at", "expires_at", "status"]
    if any(not isinstance(data.get(k), str) or not data[k].strip() for k in required):
        return jsonify(error="Thiếu trường bắt buộc: " + ", ".join(required)), 400
    if not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}", data["id"]):
        return jsonify(error="Mã lô không hợp lệ."), 400
    if data["status"] not in ("active", "recalled", "expired"):
        return jsonify(error="status phải được cung cấp từ nguồn và là active, recalled hoặc expired."), 400
    if not db().execute("SELECT 1 FROM khoa_products WHERE id=?", (data["product_id"],)).fetchone():
        return jsonify(error="product_id không tồn tại."), 400
    try:
        planted = date.fromisoformat(data["planted_at"]); expiry = date.fromisoformat(data["expires_at"])
        harvested = data.get("harvested_at") or None
        packed = data.get("packed_at") or None
        harvested_date = date.fromisoformat(harvested) if harvested else None
        packed_date = date.fromisoformat(packed) if packed else None
    except (ValueError, TypeError):
        return jsonify(error="Ngày phải theo định dạng YYYY-MM-DD."), 400
    if not isinstance(data.get("logs", []), list) or len(data.get("logs", [])) > 100:
        return jsonify(error="logs phải là danh sách tối đa 100 bản ghi có nguồn."), 400
    chronology = [x for x in (planted, harvested_date, packed_date, expiry) if x]
    if chronology != sorted(chronology):
        return jsonify(error="Các mốc lô phải theo thứ tự gieo trồng, thu hoạch, đóng gói, hết hạn."), 400
    if db().execute("SELECT 1 FROM khoa_batches WHERE id=?", (data["id"],)).fetchone():
        return jsonify(error="Mã lô đã tồn tại."), 409
    con = db()
    con.execute("INSERT INTO khoa_batches VALUES(?,?,?,?,?,?,?,?,?,?,?)", (data["id"],data["product_id"],data["farm_name"],data["region"],data["planted_at"],harvested,packed,data["expires_at"],data["status"],data.get("reference_note", ""),current_db_time()))
    for entry in data.get("logs", []):
        if not isinstance(entry, dict) or not all(isinstance(entry.get(k), str) and entry[k].strip() for k in ("happened_at", "stage", "activity", "location", "note")):
            return jsonify(error="Mỗi nhật ký cần happened_at, stage, activity, location và note ghi nguồn."), 400
        try:
            if not planted <= date.fromisoformat(entry["happened_at"]) <= expiry:
                raise ValueError
        except ValueError:
            return jsonify(error="Ngày nhật ký không hợp lệ hoặc ngoài thời gian lô."), 400
        con.execute("INSERT INTO khoa_batch_logs(batch_id,happened_at,stage,activity,location,note,is_simulated) VALUES(?,?,?,?,?,?,0)", (data["id"],entry["happened_at"],entry["stage"],entry["activity"],entry["location"],entry.get("note", "")))
    con.commit()
    return jsonify(id=data["id"], trace_url=f"{PUBLIC_BASE_URL}/trace/{data['id']}", qr_url=f"/api/batches/{data['id']}/qr.svg"), 201


@app.patch("/api/batches/<batch_id>")
@admin_required
def update_batch(batch_id):
    data = request.get_json(silent=True) or {}
    allowed = {"product_id", "farm_name", "region", "planted_at", "harvested_at", "packed_at", "expires_at", "reference_note"}
    changes = {key: value for key, value in data.items() if key in allowed}
    if not changes:
        return jsonify(error="Không có trường lô hàng hợp lệ để cập nhật."), 400
    con = db()
    current = con.execute("SELECT * FROM khoa_batches WHERE id=?", (batch_id,)).fetchone()
    if not current:
        abort(404)
    merged = dict(current)
    merged.update(changes)
    for key, value in changes.items():
        if key in ("harvested_at", "packed_at") and value is None:
            continue
        if not isinstance(value, str) or not value.strip():
            return jsonify(error=f"{key} phải là chuỗi không rỗng hoặc null cho mốc tùy chọn."), 400
        if key in ("planted_at", "harvested_at", "packed_at", "expires_at"):
            try: date.fromisoformat(value)
            except ValueError: return jsonify(error=f"{key} phải theo định dạng YYYY-MM-DD."), 400
    if "product_id" in changes and not db().execute("SELECT 1 FROM khoa_products WHERE id=?", (changes["product_id"],)).fetchone():
        return jsonify(error="product_id không tồn tại."), 400
    try:
        chronology = [date.fromisoformat(str(merged[key])) for key in ("planted_at", "harvested_at", "packed_at", "expires_at") if merged.get(key)]
    except ValueError:
        return jsonify(error="Mốc ngày hiện tại không hợp lệ; bản ghi cần được rà soát thủ công."), 409
    if chronology != sorted(chronology):
        return jsonify(error="Các mốc lô phải theo thứ tự gieo trồng, thu hoạch, đóng gói, hết hạn."), 400
    if con.execute("""SELECT 1 FROM khoa_batch_logs WHERE batch_id=?
            AND happened_at NOT BETWEEN ? AND ?""", (batch_id,merged["planted_at"],merged["expires_at"])).fetchone():
        return jsonify(error="Mốc mới không bao gồm nhật ký đã ghi."), 409
    fields = list(changes)
    assignments = ",".join(f"{field}=?" for field in fields)
    values = [changes[field] for field in fields] + [current_db_time(),batch_id]
    cur = con.execute(f"UPDATE khoa_batches SET {assignments},updated_at=? WHERE id=?", values)
    if not cur.rowcount: abort(404)
    con.commit()
    return jsonify(id=batch_id, updated_fields=fields)


@app.post("/api/batches/<batch_id>/logs")
@admin_required
def add_batch_log(batch_id):
    data = request.get_json(silent=True) or {}
    needed = ("happened_at", "stage", "activity", "location", "note")
    if not all(isinstance(data.get(k), str) and data[k].strip() for k in needed):
        return jsonify(error="Cần happened_at, stage, activity, location và note ghi nguồn."), 400
    try: date.fromisoformat(data["happened_at"])
    except ValueError: return jsonify(error="Ngày phải theo định dạng YYYY-MM-DD."), 400
    con = db()
    batch = con.execute("SELECT planted_at,expires_at FROM khoa_batches WHERE id=?", (batch_id,)).fetchone()
    if not batch:
        abort(404)
    if not str(batch["planted_at"]) <= data["happened_at"] <= str(batch["expires_at"]):
        return jsonify(error="Ngày nhật ký ngoài thời gian lô."), 400
    cur = con.execute("INSERT INTO khoa_batch_logs(batch_id,happened_at,stage,activity,location,note,is_simulated) VALUES(?,?,?,?,?,?,0)", (batch_id,data["happened_at"],data["stage"],data["activity"],data["location"],data.get("note", "")))
    con.execute("UPDATE khoa_batches SET updated_at=? WHERE id=?", (current_db_time(),batch_id))
    con.commit()
    return jsonify(id=cur.lastrowid, is_simulated=False), 201


@app.patch("/api/batches/<batch_id>/status")
@admin_required
def update_batch_status(batch_id):
    data = request.get_json(silent=True) or {}
    if data.get("status") not in ("active", "recalled", "expired"):
        return jsonify(error="status chỉ nhận active, recalled hoặc expired."), 400
    con = db()
    cur = con.execute("UPDATE khoa_batches SET status=?,updated_at=? WHERE id=?", (data["status"],current_db_time(),batch_id))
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
    if order_id and not db().execute("SELECT 1 FROM khoa_orders WHERE id=?", (order_id,)).fetchone():
        return jsonify(error="related_order_id không tồn tại."), 400
    cur = db().execute("INSERT INTO khoa_risk_events(event_type,happened_at,region,related_order_id,is_simulated) VALUES(?,?,?,?,0)", (data["event_type"],current_db_time(),data.get("region"),order_id))
    db().commit()
    return jsonify(id=cur.lastrowid,is_simulated=False),201


def filters():
    today = datetime.now(timezone.utc).date()
    start = request.args.get("from", (today - timedelta(days=179)).isoformat())
    end = request.args.get("to", today.isoformat())
    try:
        date.fromisoformat(start); date.fromisoformat(end)
    except ValueError: abort(400, "from/to phải theo định dạng YYYY-MM-DD")
    if start > end: abort(400, "from không thể sau to")
    return start, end, request.args.get("category", "all"), request.args.get("channel", "all")


@app.get("/api/dashboard")
def dashboard():
    if KIET:
        return commerce_dashboard(db(), filters())
    start, end, category, channel = filters()
    con = db()
    today = datetime.now(timezone.utc).date()
    cond = "date(o.ordered_at) BETWEEN ? AND ?"
    args = [start, end]
    if category != "all": cond += " AND o.category=?"; args.append(category)
    if channel != "all": cond += " AND o.channel=?"; args.append(channel)
    revenue = con.execute(f"SELECT substr(o.ordered_at,1,7) month, SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue, COUNT(*) orders, SUM(o.status='completed') completed FROM khoa_orders o WHERE {cond} GROUP BY month ORDER BY month", args).fetchall()
    regions = con.execute(f"SELECT o.region,COUNT(*) orders,SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue, AVG(o.latitude) latitude,AVG(o.longitude) longitude FROM khoa_orders o WHERE {cond} GROUP BY o.region ORDER BY orders DESC", args).fetchall()
    category_rows = con.execute(f"SELECT o.category,COUNT(*) orders,SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue FROM khoa_orders o WHERE {cond} GROUP BY o.category ORDER BY revenue DESC", args).fetchall()
    article_rows = con.execute(f"SELECT o.article_id,SUM(o.status='completed') order_count,SUM(CASE WHEN o.status='completed' THEN o.total ELSE 0 END) revenue FROM khoa_orders o WHERE {cond} GROUP BY o.article_id ORDER BY revenue DESC", args).fetchall()
    ops = con.execute(f"SELECT status,COUNT(*) count FROM khoa_orders o WHERE {cond} GROUP BY status", args).fetchall()
    risks = con.execute("SELECT event_type,is_simulated,COUNT(*) count FROM khoa_risk_events WHERE date(happened_at) BETWEEN ? AND ? GROUP BY event_type,is_simulated", (start,end)).fetchall()
    top_products = con.execute(f"SELECT p.name,SUM(i.quantity) units,SUM(CASE WHEN o.status='completed' THEN i.quantity*i.unit_price ELSE 0 END) revenue FROM khoa_order_items i JOIN khoa_orders o ON o.id=i.order_id JOIN khoa_products p ON p.id=i.product_id WHERE {cond} GROUP BY p.id ORDER BY units DESC LIMIT 8", args).fetchall()
    expiry = con.execute("SELECT status, COUNT(*) count FROM khoa_batches WHERE expires_at BETWEEN ? AND ? GROUP BY status", (today.isoformat(),(today+timedelta(days=30)).isoformat())).fetchall()
    totals = con.execute(f"SELECT COUNT(*) orders, SUM(CASE WHEN status='completed' THEN total ELSE 0 END) revenue, SUM(status='completed') completed, SUM(status='cancelled') cancelled FROM khoa_orders o WHERE {cond}", args).fetchone()
    event_sql = "SELECT e.event_name,e.is_simulated,COUNT(*) count FROM khoa_events e WHERE date(e.happened_at) BETWEEN ? AND ?"
    event_args = [start,end]
    if channel != "all": event_sql += " AND e.utm_source=?"; event_args.append(channel)
    if category != "all": event_sql += " AND e.product_id IN (SELECT id FROM khoa_products WHERE category=?)"; event_args.append(category)
    event_sql += " GROUP BY e.event_name,e.is_simulated"
    event_counts = con.execute(event_sql, event_args).fetchall()
    return jsonify(
        filters={"from":start,"to":end,"category":category,"channel":channel},
        totals={"orders":totals["orders"] or 0,"revenue":totals["revenue"] or 0,"completed":totals["completed"] or 0,"cancelled":totals["cancelled"] or 0,"average_order_value":round((totals["revenue"] or 0)/(totals["completed"] or 1))},
        revenue_by_month=[dict(x) for x in revenue], region_map=[dict(x) for x in regions], category_performance=[dict(x) for x in category_rows],
        article_performance=[dict(x) for x in article_rows], operations=[dict(x) for x in ops], risks=[dict(x) for x in risks if not x["is_simulated"]], top_products=[dict(x) for x in top_products],
        expiry={"within_30_days":sum(x["count"] for x in expiry),"total":con.execute("SELECT COUNT(*) FROM khoa_batches").fetchone()[0],"batches":[dict(x) for x in expiry]},
        funnel={x["event_name"]:x["count"] for x in event_counts if not x["is_simulated"]}, data_source="database records only",
    )


@app.get("/api/dashboard/orders")
def dashboard_orders():
    if KIET:
        return commerce_dashboard(db(), filters(), detail=True)
    start, end, category, channel = filters()
    sql = "SELECT id,ordered_at,region,category,channel,article_id,total,status,is_simulated FROM khoa_orders WHERE date(ordered_at) BETWEEN ? AND ?"
    params = [start,end]
    if category != "all": sql += " AND category=?"; params.append(category)
    if channel != "all": sql += " AND channel=?"; params.append(channel)
    sql += " ORDER BY ordered_at DESC LIMIT 100"
    return jsonify(items=[dict(x) for x in db().execute(sql,params)])


@app.post("/api/events")
def track_event():
    data = request.get_json(silent=True) or {}
    allowed = {"page_view", "product_view", "add_to_cart", "begin_checkout", "click_share"}
    name = data.get("event_name")
    if name not in allowed: return jsonify(error="event_name không hợp lệ."), 400
    device = data.get("device_type")
    if device not in ("mobile", "desktop", "tablet"): return jsonify(error="device_type không hợp lệ."), 400
    con = db()
    pid = data.get("product_id")
    if pid and not con.execute("SELECT 1 FROM khoa_products WHERE id=?", (pid,)).fetchone(): return jsonify(error="product_id không tồn tại."), 400
    cur = con.execute("INSERT INTO khoa_events(event_name,happened_at,product_id,batch_id,order_id,article_id,utm_source,utm_campaign,device_type,region,is_simulated) VALUES(?,?,?,?,?,?,?,?,?,?,0)", (name,current_db_time(),pid,data.get("batch_id"),data.get("order_id"),data.get("article_id"),data.get("utm_source"),data.get("utm_campaign"),device,data.get("region")))
    con.commit()
    return jsonify(id=cur.lastrowid, is_simulated=False), 201


@app.get("/api/health")
def health():
    con = db()
    counts = {table: con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in ("khoa_products", "khoa_batches", "khoa_orders", "khoa_events", "khoa_risk_events")}
    if KIET:
        for table in ("kiet_dashboard_orders_v", "kiet_dashboard_events_v", "kiet_dashboard_products_v"):
            counts[table] = con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    return jsonify(status="ok", dashboard_source="kiet" if KIET else "local", database=DB_ENGINE, data_policy="source-derived and live records only", counts=counts)


if __name__ == "__main__":
    cert, key = os.getenv("TLS_CERT"), os.getenv("TLS_KEY")
    if bool(cert) != bool(key):
        raise RuntimeError("Cần cả TLS_CERT và TLS_KEY.")
    app.run(ssl_context=(cert,key) if cert else None, host="127.0.0.1", port=int(os.getenv("PORT", "5000")), debug=os.getenv("FLASK_DEBUG") == "1")
