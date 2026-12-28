"""Kiệt's commerce backend for the Farm-to-Table E-commerce MVP.

The module owns only kiet_* tables and read-only kiet_dashboard_* views.
It never writes to Khoa's khoa_* tables.
"""
from __future__ import annotations

import base64
from functools import lru_cache
import hashlib
import hmac
import json
import os
import re
import secrets
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from functools import wraps
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, g, jsonify, request, session
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import inspect, or_, text
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "local-development-only-change-me")
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = os.getenv("COOKIE_SECURE", "0") == "1"
app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"pool_pre_ping": True}

DB_ENGINE = os.getenv("DB_ENGINE", "sqlite").lower()
if DB_ENGINE == "sqlite":
    db_path = Path(os.getenv("DATABASE_PATH", ROOT / "data" / "kiet_local.sqlite3"))
    db_path.parent.mkdir(parents=True, exist_ok=True)
    app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{db_path.resolve().as_posix()}"
elif DB_ENGINE == "mysql":
    required = ("DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD")
    missing = [name for name in required if not os.getenv(name)]
    if missing:
        raise RuntimeError("Thiếu cấu hình MySQL: " + ", ".join(missing))
    import ssl
    from sqlalchemy.engine import URL
    app.config["SQLALCHEMY_ENGINE_OPTIONS"].update(
        pool_size=2, max_overflow=0, pool_timeout=10, pool_recycle=240)
    if os.getenv("DB_TLS") == "1":
        context = ssl.create_default_context(cafile=os.getenv("DB_CA_FILE") or None)
        app.config["SQLALCHEMY_ENGINE_OPTIONS"]["connect_args"] = {
            "ssl": context, "connect_timeout": 12, "read_timeout": 25}

    app.config["SQLALCHEMY_DATABASE_URI"] = URL.create(
        "mysql+pymysql", username=os.environ["DB_USER"], password=os.environ["DB_PASSWORD"],
        host=os.environ["DB_HOST"], port=int(os.getenv("DB_PORT", "3306")),
        database=os.environ["DB_NAME"], query={"charset": "utf8mb4"}
    )
else:
    raise RuntimeError("DB_ENGINE chỉ hỗ trợ sqlite hoặc mysql.")

db = SQLAlchemy(app)
REPORT_DEMO = os.getenv("REPORT_DEMO") == "1"
TABLE_PREFIX = "kiet_demo_" if REPORT_DEMO else "kiet_"
if REPORT_DEMO:
    app.config["SESSION_COOKIE_NAME"] = "mualanh_report"
    os.environ["SHIPPING_RATES_JSON"] = json.dumps({
        "GHN · Nội tỉnh": 15500, "GHN · Liên tỉnh": 29000,
        "GHN · Giao nhanh": 42000})
PAYMENT_MODE = "sandbox" if REPORT_DEMO else os.getenv("PAYMENT_MODE", "sandbox").lower()
if PAYMENT_MODE not in {"sandbox", "payos"}:
    raise RuntimeError("Invalid PAYMENT_MODE")
if PAYMENT_MODE == "payos" and (
    not all(os.getenv("PAYOS_" + key) for key in ("CLIENT_ID", "API_KEY", "CHECKSUM_KEY"))
    or not os.getenv("PUBLIC_BASE_URL", "").startswith("https://")
    or len(app.config["SECRET_KEY"]) < 32 or DB_ENGINE != "mysql"
):
    raise RuntimeError("Missing payOS credentials, MySQL, session key or HTTPS origin")


class BankPayment(db.Model):
    __tablename__ = TABLE_PREFIX + "bank_payments"
    order_id = db.Column(db.String(64), primary_key=True)
    link_id = db.Column(db.String(128), unique=True, nullable=False)
    qr = db.Column(db.Text, nullable=False)
    checkout_url = db.Column(db.String(1024), nullable=False)
    bank_reference = db.Column(db.String(191), unique=True)
    verified_at = db.Column(db.DateTime)



def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def money(value) -> int:
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise ValueError("Giá trị tiền không hợp lệ.")
    if not amount.is_finite() or amount > 9223372036854775807 or amount < 0 or amount != amount.quantize(Decimal("1")):
        raise ValueError("Giá trị tiền phải là số nguyên không âm.")
    return int(amount)


def json_error(message: str, status: int = 400):
    return jsonify(error=message), status


class User(db.Model):
    __tablename__ = TABLE_PREFIX + "users"
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(191), unique=True, nullable=False, index=True)
    full_name = db.Column(db.String(160), nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="customer")
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Product(db.Model):
    approval = db.relationship("SaleApproval", uselist=False, lazy="selectin", viewonly=True)
    __tablename__ = TABLE_PREFIX + "products"
    id = db.Column(db.Integer, primary_key=True)
    sku = db.Column(db.String(80), unique=True, nullable=False, index=True)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text)
    category = db.Column(db.String(128))
    price = db.Column(db.BigInteger, nullable=False)
    unit = db.Column(db.String(64))
    image_url = db.Column(db.String(1024))
    image_source = db.Column(db.String(1024))
    sale_price = db.Column(db.BigInteger)
    sale_starts_at = db.Column(db.DateTime)
    sale_ends_at = db.Column(db.DateTime)
    stock_quantity = db.Column(db.Integer, nullable=False, default=0)
    producer_name = db.Column(db.String(255))
    region = db.Column(db.String(512))
    source_url = db.Column(db.String(1024))
    source_as_of = db.Column(db.Date)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)


class InventoryMovement(db.Model):
    __tablename__ = TABLE_PREFIX + "inventory_movements"
    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "products.id"), nullable=False, index=True)
    change_quantity = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(255), nullable=False)
    reference = db.Column(db.String(191))
    actor_user_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "users.id"))
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class CartItem(db.Model):
    __tablename__ = TABLE_PREFIX + "cart_items"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "users.id"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "products.id"), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)
    __table_args__ = (db.UniqueConstraint("user_id", "product_id", name="uq_kiet_cart_user_product"),)


class Voucher(db.Model):
    __tablename__ = TABLE_PREFIX + "vouchers"
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(64), unique=True, nullable=False, index=True)
    discount_type = db.Column(db.String(16), nullable=False)  # percent | fixed
    discount_value = db.Column(db.Integer, nullable=False)
    minimum_order = db.Column(db.BigInteger, nullable=False, default=0)
    max_discount = db.Column(db.BigInteger)
    usage_limit = db.Column(db.Integer)
    used_count = db.Column(db.Integer, nullable=False, default=0)
    starts_at = db.Column(db.DateTime)
    ends_at = db.Column(db.DateTime)
    is_active = db.Column(db.Boolean, nullable=False, default=True)


class OrderCase(db.Model):
    __tablename__ = TABLE_PREFIX + "order_cases"
    order_id = db.Column(db.String(40), db.ForeignKey(TABLE_PREFIX+"orders.id"), primary_key=True)
    archived_at = db.Column(db.DateTime, index=True)
    archived_by = db.Column(db.Integer)
    kind = db.Column(db.String(16))
    reason = db.Column(db.String(500))
    state = db.Column(db.String(24))
    requested_at = db.Column(db.DateTime)
    decided_by = db.Column(db.Integer)
    decided_at = db.Column(db.DateTime)


class Order(db.Model):
    case = db.relationship("OrderCase", uselist=False, lazy="selectin", viewonly=True)
    __tablename__ = TABLE_PREFIX + "orders"
    id = db.Column(db.String(40), primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "users.id"), nullable=False, index=True)
    ordered_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)
    recipient_name = db.Column(db.String(160), nullable=False)
    phone = db.Column(db.String(32), nullable=False)
    address = db.Column(db.String(512), nullable=False)
    region = db.Column(db.String(255))
    latitude = db.Column(db.Numeric(10, 7))
    longitude = db.Column(db.Numeric(10, 7))
    subtotal = db.Column(db.BigInteger, nullable=False)
    discount = db.Column(db.BigInteger, nullable=False, default=0)
    shipping_fee = db.Column(db.BigInteger, nullable=False, default=0)
    total = db.Column(db.BigInteger, nullable=False)
    voucher_code = db.Column(db.String(64))
    status = db.Column(db.String(32), nullable=False, default="pending_payment", index=True)
    payment_status = db.Column(db.String(32), nullable=False, default="unpaid")
    payment_provider = db.Column(db.String(64), nullable=False, default="sandbox")
    payment_reference = db.Column(db.String(191))
    channel = db.Column(db.String(128))
    article_id = db.Column(db.String(191))
    device_type = db.Column(db.String(32))
    utm_source = db.Column(db.String(191))
    utm_medium = db.Column(db.String(191))
    utm_campaign = db.Column(db.String(191))


class OrderItem(db.Model):
    __tablename__ = TABLE_PREFIX + "order_items"
    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.String(40), db.ForeignKey(TABLE_PREFIX + "orders.id"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "products.id"), nullable=False)
    # Set only when a real supplier batch identifier has been provided.
    batch_id = db.Column(db.String(100))
    product_sku = db.Column(db.String(80), nullable=False)
    product_name = db.Column(db.String(255), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    unit_price = db.Column(db.BigInteger, nullable=False)


class CommerceEvent(db.Model):
    __tablename__ = TABLE_PREFIX + "events"
    id = db.Column(db.Integer, primary_key=True)
    event_name = db.Column(db.String(64), nullable=False, index=True)
    happened_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "users.id"))
    product_id = db.Column(db.Integer)
    order_id = db.Column(db.String(40))
    article_id = db.Column(db.String(191))
    utm_source = db.Column(db.String(191))
    utm_medium = db.Column(db.String(191))
    utm_campaign = db.Column(db.String(191))
    device_type = db.Column(db.String(32))
    region = db.Column(db.String(255))
    metadata_json = db.Column(db.Text)


# -------------------------- Authentication / authorization -----------------
def current_user():
    user_id = session.get("user_id")
    return db.session.get(User, user_id) if user_id else None


def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        user = current_user()
        if not user or not user.is_active:
            return json_error("Vui lòng đăng nhập để tiếp tục.", 401)
        g.current_user = user
        return fn(*args, **kwargs)
    return wrapped


def roles_required(*roles):
    def decorator(fn):
        @wraps(fn)
        @login_required
        def wrapped(*args, **kwargs):
            if g.current_user.role not in roles:
                return json_error("Bạn không có quyền thực hiện thao tác này.", 403)
            return fn(*args, **kwargs)
        return wrapped
    return decorator


def record_event(name: str, **fields):
    allowed = {"page_view", "product_view", "add_to_cart", "begin_checkout", "click_share", "purchase"}
    if name not in allowed:
        return
    # purchase is emitted only by the trusted server after payment confirmation.
    db.session.add(CommerceEvent(event_name=name, user_id=fields.get("user_id"),
        product_id=fields.get("product_id"), order_id=fields.get("order_id"),
        article_id=fields.get("article_id"), utm_source=fields.get("utm_source"),
        utm_medium=fields.get("utm_medium"), utm_campaign=fields.get("utm_campaign"), device_type=fields.get("device_type"),
        region=fields.get("region"), metadata_json=json.dumps(fields.get("metadata", {}), ensure_ascii=False)))


# ------------------------------- Serialization -----------------------------
def selling_price(product, now=None):
    now = now or utcnow()
    if (product.sale_price is not None and product.sale_starts_at and product.sale_ends_at
            and product.sale_starts_at <= now < product.sale_ends_at and product.sale_price < product.price):
        return product.sale_price
    return product.price


class Listing(db.Model):
    __tablename__ = TABLE_PREFIX + "listings"
    product_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "products.id"), primary_key=True)
    owner_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "users.id"), nullable=False)
    grams = db.Column(db.Integer, nullable=False)
    length = db.Column(db.Integer, nullable=False)
    width = db.Column(db.Integer, nullable=False)
    height = db.Column(db.Integer, nullable=False)


class Review(db.Model):
    __tablename__ = TABLE_PREFIX + "reviews"
    order_id = db.Column(db.String(40), db.ForeignKey(TABLE_PREFIX + "orders.id"), primary_key=True)
    product_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX + "products.id"), primary_key=True)
    rating = db.Column(db.Integer, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


@app.post("/api/reviews")
@login_required
def review_purchase():
    data = request.get_json(silent=True) or {}
    rating, pid = data.get("rating"), data.get("product_id")
    if type(rating) is not int or not 1 <= rating <= 5 or type(pid) is not int:
        return json_error("Chọn từ 1 đến 5 sao.")
    order = Order.query.filter_by(id=str(data.get("order_id")), user_id=g.current_user.id,
        payment_status="paid", status="completed").filter(Order.payment_provider.in_(["sandbox-local","payos"] if REPORT_DEMO else ["payos"])).first()
    if not order or not OrderItem.query.filter_by(order_id=order.id, product_id=pid).first():
        return json_error("Chỉ được đánh giá sản phẩm đã mua và nhận.", 403)
    db.session.add(Review(order_id=order.id, product_id=pid, rating=rating))
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return json_error("Đã đánh giá sản phẩm trong đơn này.", 409)
    return jsonify(saved=True), 201


@app.get("/api/seller")
@roles_required("seller", "admin", "staff")
def seller_items():
    rows = db.select(Product, Listing).join(Listing, Product.id == Listing.product_id)
    if g.current_user.role == "seller":
        rows = rows.where(Listing.owner_id == g.current_user.id)
    return jsonify(items=[dict(product_json(p), grams=l.grams, dimensions=[l.length,l.width,l.height])
                          for p,l in db.session.execute(rows)])


@app.post("/api/seller")
@roles_required("seller", "admin", "staff")
def submit_listing():
    from datetime import date
    data = request.get_json(silent=True) or {}
    try:
        fields = {}
        for key, limit in dict(sku=80, name=255, producer_name=255, category=128, unit=64,
                               region=255, source_url=1024, image_url=1024, image_source=1024).items():
            value = data[key].strip()
            if not value or len(value) > limit:
                raise ValueError
            if key in ("image_url","image_source","source_url"):
                url = urllib.parse.urlsplit(value)
                if url.scheme != "https" or not url.hostname or url.username or url.password:
                    raise ValueError
            fields[key] = value
        fields["source_as_of"] = date.fromisoformat(data["source_as_of"])
        if fields["source_as_of"] > date.today():
            raise ValueError
        for k in ("grams","length","width","height","stock_quantity","price"):
            if type(data[k]) is not int or not 0 < data[k] <= 2147483647:
                raise ValueError
    except (KeyError, TypeError, ValueError, AttributeError):
        return json_error("Kiểm tra thông tin nguồn, ảnh HTTPS, ngày và các số nguyên dương.")
    if REPORT_DEMO and fields["sku"].upper().startswith("OCOP-SL-"):
        return json_error("Mã OCOP-SL dành riêng cho hàng mẫu.", 409)
    p = Product(**fields, price=data["price"], stock_quantity=data["stock_quantity"], is_active=False)
    db.session.add(p)
    try:
        db.session.flush()
        db.session.add(Listing(product_id=p.id, owner_id=g.current_user.id,
                               **{k:data[k] for k in ("grams","length","width","height")}))
        db.session.add(InventoryMovement(product_id=p.id, change_quantity=p.stock_quantity,
                                        reason="seller_opening_stock", actor_user_id=g.current_user.id))
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return json_error("SKU đã được sử dụng.", 409)
    return jsonify(product=product_json(p)), 201


class SaleApproval(db.Model):
    __tablename__ = TABLE_PREFIX + "sale_approvals"
    product_id = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX+"products.id"), primary_key=True)
    approved_by = db.Column(db.Integer, db.ForeignKey(TABLE_PREFIX+"users.id"), nullable=False)
    price = db.Column(db.BigInteger, nullable=False)
    stock = db.Column(db.Integer, nullable=False)
    approved_at = db.Column(db.DateTime, nullable=False, default=utcnow)


def bank_enabled():
    return PAYMENT_MODE == "payos" or (REPORT_DEMO and DB_ENGINE == "mysql"
        and bool(os.getenv("PUBLIC_BASE_URL", "").startswith("https://"))
        and all(os.getenv("PAYOS_"+key) for key in ("CLIENT_ID", "API_KEY", "CHECKSUM_KEY")))


def ghn_ready():
    return bool(os.getenv("GHN_TOKEN") and os.getenv("GHN_SHOP_ID"))


@lru_cache(maxsize=1)
def catalog_skus():
    import csv
    with (ROOT.parent / "khoa/data/ocop_sonla_public.csv").open(encoding="utf-8-sig") as source:
        return frozenset(row["id"] for row in csv.DictReader(source))


def catalog_item(p):
    return REPORT_DEMO and p.sku in catalog_skus()


def sample_product(p):
    return catalog_item(p) and p.approval is None


def shipping_group(p):
    if catalog_item(p):
        return "trial" if sample_product(p) else "regional"
    return "carrier"


def approved(p, lock=False):
    if not REPORT_DEMO:
        return PAYMENT_MODE == "payos"
    if not p.is_active:
        return False
    query = SaleApproval.query.filter_by(product_id=p.id)
    approval = query.populate_existing().with_for_update().first() if lock else p.approval
    return bool(approval and approval.price == selling_price(p) and p.stock_quantity <= approval.stock)


def revoke(p):
    if REPORT_DEMO:
        if catalog_item(p) and p.approval:
            # A previously live SKU must never fall back to simulated checkout.
            p.is_active = False
        else:
            SaleApproval.query.filter_by(product_id=p.id).delete(synchronize_session=False)


def approve_price(p):
    db.session.merge(SaleApproval(product_id=p.id, approved_by=g.current_user.id,
                     price=selling_price(p), stock=p.stock_quantity, approved_at=utcnow()))
    if catalog_item(p) and p.description == "Giá, đơn vị bán và tồn kho là dữ liệu mẫu phục vụ báo cáo.":
        p.description = None
    p.is_active = True


@app.post("/api/management/catalog/approval")
@roles_required("admin", "staff")
def approve_catalog():
    data = request.get_json(silent=True) or {}
    if not REPORT_DEMO or not bank_enabled():
        return json_error("Chưa cấu hình payOS.", 503)
    if not isinstance(data, dict) or data.get("enabled") is not True or not isinstance(data.get("products"), list):
        return json_error("Cần xác nhận danh mục và giá bán.", 400)
    products = Product.query.filter(Product.sku.in_(catalog_skus())).order_by(Product.id).with_for_update().all()
    snapshot = [dict(id=p.id, sku=p.sku, name=p.name, unit=p.unit, price=selling_price(p), stock=p.stock_quantity)
                for p in sorted(products, key=lambda p: p.sku)]
    if (not products or len(products) != len(catalog_skus()) or data["products"] != snapshot
            or any(p.approval or not p.is_active or not p.unit or not p.source_url
                   or p.stock_quantity <= 0 or selling_price(p) <= 0 for p in products)):
        return json_error("Danh mục đã thay đổi hoặc đã duyệt. Kiểm tra lại từng SKU.", 409)
    for p in products:
        approve_price(p)
    db.session.commit()
    return jsonify(approved=len(products))


@app.post("/api/management/products/<int:pid>/approval")
@roles_required("admin", "staff")
def confirm_sale(pid):
    p = Product.query.filter_by(id=pid).with_for_update().first()
    if not p or not REPORT_DEMO:
        return json_error("Không tìm thấy sản phẩm.", 404)
    data = request.get_json(silent=True) or {}
    if data.get("enabled") is False:
        revoke(p)
        p.is_active = False
    else:
        if not catalog_item(p) and not db.session.get(Listing, pid):
            return json_error("Cần khai báo nguồn và quy cách sản phẩm.", 409)
        if not bank_enabled() or (not catalog_item(p) and not ghn_ready()):
            return json_error("Chưa cấu hình đủ payOS và GHN.", 503)
        if (data.get("enabled") is not True or data.get("sku") != p.sku or
                data.get("price") != selling_price(p) or data.get("stock") != p.stock_quantity
                or selling_price(p) <= 0 or p.stock_quantity <= 0):
            return json_error("Kiểm tra và xác nhận lại mã hàng, giá và tồn kho.", 409)
        approve_price(p)
    db.session.commit()
    return jsonify(product=product_json(p))


def live_order(order):
    return order.id.startswith("FT-") and order.payment_provider == "payos"


def real_cart(rows):
    if not REPORT_DEMO:
        return PAYMENT_MODE == "payos"
    products = [db.session.get(Product, row.product_id) for row in rows]
    if len({shipping_group(p) for p in products}) > 1:
        raise ValueError("Vui lòng tách đơn theo phương thức giao hàng.")
    if not products or all(sample_product(p) for p in products):
        return False
    if not all(approved(p) for p in products):
        raise ValueError("Tách hàng mẫu khỏi đơn thật và bỏ sản phẩm chưa được duyệt.")
    return True


def ghn_request(path, body=None):
    import httpx
    if not ghn_ready():
        raise ValueError("Chưa kết nối GHN.")
    try:
        result = httpx.request("POST" if body else "GET",
            "https://online-gateway.ghn.vn/shiip/public-api/" + path,
            headers={"Token": os.environ["GHN_TOKEN"], "ShopId": os.environ["GHN_SHOP_ID"]},
            json=body, timeout=6).raise_for_status().json()
        if result["code"] != 200 or not result.get("data"):
            raise ValueError
        return result["data"]
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        raise ValueError("Không nhận được phản hồi hợp lệ từ GHN.") from None


@lru_cache(maxsize=64)
def destinations(province, hour):
    endpoint = ("ward/all-by-province-id?province_id=" + str(province) + "&" if province else "province/all?")
    rows = ghn_request("v3/master-data/" + endpoint + "offset=0&limit=200")
    return {str(r["_id"]):r["name"] for r in rows if r.get("status",1)==1}


@app.get("/api/shipping/locations")
@login_required
def shipping_locations():
    if not ghn_ready() or (REPORT_DEMO and not bank_enabled()):
        return json_error("Chưa kết nối GHN.", 503)
    try:
        return jsonify(items=destinations(request.args.get("province", type=int), utcnow().strftime("%Y%m%d%H")))
    except ValueError as exc:
        return json_error(str(exc), 503)


def delivery(data, rows):
    if REPORT_DEMO and (not real_cart(rows) or all(catalog_item(db.session.get(Product, r.product_id)) for r in rows)):
        return data.get("region"), shipping_fee(data.get("region"))
    if not ghn_ready() and REPORT_DEMO:
        raise ValueError("GHN chưa sẵn sàng.")
    if not ghn_ready():
        return data.get("region"), shipping_fee(data.get("region"))
    hour = utcnow().strftime("%Y%m%d%H")
    try:
        province, ward = str(int(data["province"])), str(int(data["ward"]))
        region = destinations(int(province), hour)[ward] + ", " + destinations(None, hour)[province]
    except (TypeError, KeyError, ValueError):
        raise ValueError("Chọn tỉnh và phường/xã hợp lệ.")
    address = str(data.get("address") or "").strip()
    if not address or not rows:
        raise ValueError("Thiếu địa chỉ hoặc giỏ hàng.")
    weight = length = width = height = 0
    for row in rows:
        package = db.session.get(Listing, row.product_id)
        if not package:
            raise ValueError("Chưa có kích thước đóng gói cho sản phẩm này.")
        weight += package.grams * row.quantity
        length, width = max(length, package.length), max(width, package.width)
        height += package.height * row.quantity
    if weight >= 20000:
        raise ValueError("Vui lòng chia kiện dưới 20 kg.")
    # GHN defaults the origin to the registered ShopId. Quote one stacked parcel.
    quote = ghn_request("v2/shipping-order/fee", dict(service_type_id=2, weight=weight,
        length=length, width=width, height=height, is_new_to_address=True, to_ward_id_v2=int(ward),
        to_address_v2=address + ", " + region))
    if type(quote.get("total")) is not int or quote["total"] < 0:
        raise ValueError("GHN chưa trả về phí giao hàng.")
    return region, quote["total"]


@app.post("/api/shipping/quote")
@login_required
def delivery_quote():
    try:
        region, fee = delivery(request.get_json(silent=True) or {},
                               CartItem.query.filter_by(user_id=g.current_user.id).all())
        return jsonify(region=region, fee=fee)
    except ValueError as exc:
        return json_error(str(exc))


def shipping_fee(region):
    rates = json.loads(os.getenv("SHIPPING_RATES_JSON", "{}"))
    if not isinstance(rates, dict) or not isinstance(region, str) or not region.strip():
        raise ValueError("Vui lòng chọn khu vực giao hàng.")
    for name, amount in rates.items():
        if name.strip().casefold() == region.strip().casefold() and type(amount) is int and amount >= 0:
            return amount
    raise ValueError("Chưa có biểu phí giao hàng được xác nhận cho khu vực này.")


@app.get("/api/shipping")
def shipping():
    if not REPORT_DEMO and ghn_ready():
        return jsonify(items=[], provider="ghn")
    try:
        regions = json.loads(os.getenv("SHIPPING_RATES_JSON", "{}"))
        if not isinstance(regions, dict):
            raise ValueError
        return jsonify(items=[{"region": name, "fee": shipping_fee(name)} for name in regions])
    except ValueError:
        return json_error("Biểu phí chưa sẵn sàng.", 503)


@app.get("/api/flash-sales")
def flash_sales():
    now = utcnow()
    products = Product.query.filter(Product.is_active.is_(True), Product.sale_starts_at <= now,
        Product.sale_ends_at > now, Product.sale_price < Product.price).all()
    return jsonify(items=[product_json(p) for p in products])


@app.put("/api/products/<int:product_id>/flash-sale")
@roles_required("admin", "staff")
def set_sale(product_id):
    p = Product.query.filter_by(id=product_id).with_for_update().first_or_404()
    data = request.get_json(silent=True) or {}
    revoke(p)
    if data.get("active") is False:
        p.sale_price = p.sale_starts_at = p.sale_ends_at = None
    else:
        try:
            def timestamp(key):
                stamp = datetime.fromisoformat(data[key])
                if stamp.tzinfo is None:
                    raise ValueError
                return stamp.astimezone(timezone.utc).replace(tzinfo=None)
            start, end = timestamp("starts_at"), timestamp("ends_at")
            price = money(data["price"])
            if not 0 < price < p.price or end <= start:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return json_error("Cần giá giảm hợp lệ và thời gian bắt đầu, kết thúc có múi giờ.")
        p.sale_price, p.sale_starts_at, p.sale_ends_at = price, start, end
    db.session.commit()
    return jsonify(product=product_json(p))


@app.put("/api/products/<int:product_id>/image")
@roles_required("admin", "staff")
def set_image(product_id):
    p = db.session.get(Product, product_id)
    if not p:
        return json_error("Không tìm thấy sản phẩm.", 404)
    data = request.get_json(silent=True) or {}
    try:
        for key in ("image_url", "image_source"):
            value = data[key]
            url = urllib.parse.urlsplit(value)
            if len(value) > 1024 or url.scheme != "https" or not url.hostname or url.username or url.password:
                raise ValueError
    except (ValueError, TypeError, KeyError):
        return json_error("Cần đường dẫn HTTPS cho ảnh và nguồn ảnh.")
    p.image_url, p.image_source = data["image_url"], data["image_source"]
    db.session.commit()
    return jsonify(product=product_json(p))


@app.get("/api/vouchers")
def available_vouchers():
    now = utcnow()
    rows = Voucher.query.filter(Voucher.is_active.is_(True),
        or_(Voucher.starts_at.is_(None), Voucher.starts_at <= now),
        or_(Voucher.ends_at.is_(None), Voucher.ends_at > now),
        or_(Voucher.usage_limit.is_(None), Voucher.used_count < Voucher.usage_limit)).all()
    return jsonify(items=[dict(code=v.code, discount_type=v.discount_type, discount_value=v.discount_value,
        minimum_order=v.minimum_order, max_discount=v.max_discount,
        ends_at=v.ends_at.isoformat()+"Z" if v.ends_at else None) for v in rows])



def product_json(p: Product):
    return {"catalog":catalog_item(p), "demo":sample_product(p), "payos":approved(p), "id": p.id, "sku": p.sku, "name": p.name, "description": p.description,
        "category": p.category, "price": selling_price(p), "unit": p.unit,
        "image_url": p.image_url, "image_source": p.image_source, "list_price": p.price,
        "sale_ends_at": p.sale_ends_at.isoformat()+"Z" if selling_price(p) < p.price else None,
        "stock_quantity": p.stock_quantity, "in_stock": p.stock_quantity > 0,
        "producer_name": p.producer_name, "region": p.region, "source_url": p.source_url,
        "source_as_of": p.source_as_of.isoformat() if p.source_as_of else None,
        "is_active": p.is_active}


def case_info(order):
    case = order.case
    if not case or not case.kind:
        return None
    return dict(kind=case.kind, reason=case.reason, state=case.state)


def request_kind(order):
    if not live_order(order) or order.status == "cancelled":
        return None
    if order.payment_status == "paid":
        return "refund"
    if can_pay(order.status, order.payment_status):
        return "cancel"


def order_json(order: Order, include_items=True):
    result = {"demo":REPORT_DEMO and not live_order(order), "tracking":"GHN-THU-"+order.id if REPORT_DEMO and not live_order(order) and order.payment_status=="paid" else None,
              "id": order.id, "ordered_at": order.ordered_at.isoformat() + "Z",
        "recipient_name": order.recipient_name, "phone": order.phone, "address": order.address,
        "region": order.region, "latitude": float(order.latitude) if order.latitude is not None else None,
        "longitude": float(order.longitude) if order.longitude is not None else None,
        "subtotal": order.subtotal, "discount": order.discount, "total": order.total, "shipping_fee": order.shipping_fee,
        "utm_medium": order.utm_medium, "voucher_code": order.voucher_code, "status": order.status,
        "payment_status": order.payment_status, "payment_provider": order.payment_provider,
        "payment_reference": order.payment_reference, "service": case_info(order),
        "archived": bool(order.case and order.case.archived_at),
        "request_kind": request_kind(order)}
    if include_items:
        items = OrderItem.query.filter_by(order_id=order.id).all()
        result["items"] = [{"product_id": i.product_id, "batch_id": i.batch_id,
            "product_sku": i.product_sku, "product_name": i.product_name,
            "quantity": i.quantity, "unit_price": i.unit_price,
            "line_total": i.quantity * i.unit_price} for i in items]
    return result


def calculate_voucher(code: str | None, subtotal: int):
    if not code:
        return None, 0
    voucher = Voucher.query.filter_by(code=code.strip().upper(), is_active=True).with_for_update().first()
    now = utcnow()
    if not voucher:
        raise ValueError("Voucher không tồn tại hoặc đã ngừng hoạt động.")
    if voucher.starts_at and now < voucher.starts_at:
        raise ValueError("Voucher chưa đến thời gian áp dụng.")
    if voucher.ends_at and now >= voucher.ends_at:
        raise ValueError("Voucher đã hết hạn.")
    if voucher.usage_limit is not None and voucher.used_count >= voucher.usage_limit:
        raise ValueError("Voucher đã hết lượt sử dụng.")
    if subtotal < voucher.minimum_order:
        raise ValueError(f"Đơn hàng tối thiểu {voucher.minimum_order} đồng để dùng voucher.")
    if voucher.discount_type == "percent":
        discount = subtotal * voucher.discount_value // 100
        if voucher.max_discount is not None:
            discount = min(discount, voucher.max_discount)
    else:
        discount = voucher.discount_value
    return voucher, min(subtotal, discount)


# ---------------------------------- Health ----------------------------------
@app.get("/api/health")
def health():
    try:
        db.session.execute(text("SELECT 1"))
        return jsonify(status="ok", database=DB_ENGINE, module="kiet-commerce-backend",
            report_demo=REPORT_DEMO, data_policy="Only staff-approved products use payOS" if REPORT_DEMO else "Only source-backed products and actual user transactions are stored.")
    except Exception:
        db.session.rollback()
        return json_error("Không thể kết nối cơ sở dữ liệu.", 503)


# ------------------------------- Auth endpoints ----------------------------
@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    name = str(data.get("full_name", "")).strip()
    password = data.get("password", "")
    if "@" not in email or len(email) > 191 or email.endswith("@mualanh.example"):
        return json_error("Email không hợp lệ.")
    if not name or len(name) > 160:
        return json_error("Vui lòng nhập họ tên hợp lệ.")
    if not isinstance(password, str) or len(password) < 8:
        return json_error("Mật khẩu phải có ít nhất 8 ký tự.")
    user = User(email=email, full_name=name, password_hash=generate_password_hash(password), role="customer")
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return json_error("Email đã được đăng ký.", 409)
    session.clear()
    session["user_id"] = user.id
    return jsonify(user={"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}), 201


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    user = User.query.filter_by(email=str(data.get("email", "")).strip().lower()).first()
    if not user or not user.is_active or not check_password_hash(user.password_hash, str(data.get("password", ""))):
        return json_error("Email hoặc mật khẩu không chính xác.", 401)
    session.clear()
    session["user_id"] = user.id
    return jsonify(user={"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role})


@app.post("/api/auth/logout")
def logout():
    session.clear()
    return jsonify(message="Đã đăng xuất.")


@app.get("/api/auth/me")
@login_required
def me():
    u = g.current_user
    token = session.get("csrf_token") or secrets.token_urlsafe(32)
    session["csrf_token"] = token
    return jsonify(user={"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role}, csrf_token=token)


# ------------------------------- Product APIs ------------------------------
@app.get("/api/products")
def list_products():
    query = Product.query.filter_by(is_active=True)
    keyword = request.args.get("q", "").strip()
    category = request.args.get("category")
    if keyword:
        like = f"%{keyword}%"
        query = query.filter(or_(Product.name.ilike(like), Product.description.ilike(like), Product.sku.ilike(like)))
    if category:
        query = query.filter_by(category=category)
    rows = query.order_by(Product.name.asc()).all()
    owners = dict(db.session.execute(db.select(Listing.product_id, Listing.owner_id)).all())
    return jsonify(items=[dict(product_json(p), shop=owners.get(p.id)) for p in rows],
                   count=len(rows), payment_mode=PAYMENT_MODE, report_demo=REPORT_DEMO)


@app.get("/api/products/<int:product_id>")
def get_product(product_id):
    p = db.session.get(Product, product_id)
    if not p or not p.is_active:
        return json_error("Không tìm thấy sản phẩm.", 404)
    rating, count = db.session.query(db.func.avg(Review.rating), db.func.count(Review.rating)).filter(
        Review.product_id == product_id).one()
    listing = db.session.get(Listing, product_id)
    return jsonify(product=dict(product_json(p), shop=listing.owner_id if listing else None, rating=round(float(rating),1) if count else None, reviews=count))


@app.post("/api/products")
@roles_required("admin", "staff")
def create_product():
    data = request.get_json(silent=True) or {}
    required = ("sku", "name", "price")
    if any(data.get(k) in (None, "") for k in required):
        return json_error("Cần sku, name và price.")
    try:
        price = money(data["price"])
        stock = int(data.get("stock_quantity", 0))
        if stock < 0: raise ValueError
    except (ValueError, TypeError):
        return json_error("Giá hoặc số lượng tồn kho không hợp lệ.")
    source_as_of = None
    if data.get("source_as_of"):
        try:
            from datetime import date
            source_as_of = date.fromisoformat(str(data["source_as_of"]))
        except ValueError:
            return json_error("source_as_of phải theo định dạng YYYY-MM-DD.")
    if REPORT_DEMO:
        return json_error("Hãy dùng kênh người bán để khai báo nguồn và quy cách.", 409)
    p = Product(sku=str(data["sku"]).strip(), name=str(data["name"]).strip(),
        description=data.get("description"), category=data.get("category"), price=price,
        unit=data.get("unit"), stock_quantity=stock, producer_name=data.get("producer_name"),
        region=data.get("region"), source_url=data.get("source_url"), source_as_of=source_as_of)
    db.session.add(p)
    try:
        db.session.flush()
        if stock:
            db.session.add(InventoryMovement(product_id=p.id, change_quantity=stock,
                reason="opening_stock", actor_user_id=g.current_user.id))
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return json_error("SKU đã tồn tại hoặc dữ liệu không hợp lệ.", 409)
    return jsonify(product=product_json(p)), 201


@app.patch("/api/products/<int:product_id>")
@roles_required("admin", "staff")
def update_product(product_id):
    p = Product.query.filter_by(id=product_id).with_for_update().first()
    if not p: return json_error("Không tìm thấy sản phẩm.", 404)
    data = request.get_json(silent=True) or {}
    allowed = ("name", "description", "category", "unit", "producer_name", "region", "source_url", "is_active")
    for key in allowed:
        if key in data: setattr(p, key, data[key])
    if "price" in data:
        try:
            p.price = money(data["price"])
            if not 0 < p.price <= 2147483647:
                raise ValueError("Giá phải là số nguyên dương trong phạm vi cho phép.")
        except ValueError as exc: return json_error(str(exc))
    if REPORT_DEMO and "sku" in data:
        db.session.rollback()
        return json_error("Không thể thay mã sản phẩm.", 409)
    if "sku" in data: p.sku = str(data["sku"]).strip()
    revoke(p)
    db.session.commit()
    return jsonify(product=product_json(p))


# -------------------------------- Inventory ---------------------------------
@app.get("/api/inventory/<int:product_id>/movements")
@roles_required("admin", "staff")
def inventory_movements(product_id):
    rows = InventoryMovement.query.filter_by(product_id=product_id).order_by(InventoryMovement.created_at.desc()).all()
    return jsonify(items=[{"id": x.id, "change_quantity": x.change_quantity, "reason": x.reason,
        "reference": x.reference, "created_at": x.created_at.isoformat() + "Z"} for x in rows])


@app.post("/api/inventory/adjust")
@roles_required("admin", "staff")
def adjust_inventory():
    data = request.get_json(silent=True) or {}
    try:
        product_id, change = int(data["product_id"]), int(data["change_quantity"])
    except (KeyError, TypeError, ValueError):
        return json_error("Cần product_id và change_quantity dạng số nguyên.")
    reason = str(data.get("reason", "")).strip()
    if not change or not reason or len(reason)>255 or type(data["change_quantity"]) is not int:
        return json_error("change_quantity phải khác 0 và cần lý do điều chỉnh.")
    p = db.session.execute(db.select(Product).where(Product.id == product_id).with_for_update()).scalar_one_or_none()
    if not p: return json_error("Không tìm thấy sản phẩm.", 404)
    if p.stock_quantity + change > 2147483647: return json_error("Tồn kho vượt giới hạn.", 409)
    if p.stock_quantity + change < 0: return json_error("Tồn kho không thể âm.", 409)
    revoke(p)
    p.stock_quantity += change
    db.session.add(InventoryMovement(product_id=p.id, change_quantity=change, reason=reason,
        reference=data.get("reference"), actor_user_id=g.current_user.id))
    db.session.commit()
    return jsonify(product_id=p.id, stock_quantity=p.stock_quantity)


# --------------------------------- Cart -------------------------------------
@app.get("/api/cart")
@login_required
def get_cart():
    rows = CartItem.query.filter_by(user_id=g.current_user.id).all()
    items, subtotal = [], 0
    for row in rows:
        p = db.session.get(Product, row.product_id)
        if not p: continue
        line = selling_price(p) * row.quantity
        subtotal += line
        items.append({"product": product_json(p), "quantity": row.quantity, "line_total": line})
    return jsonify(items=items, subtotal=subtotal)


@app.post("/api/cart/items")
@login_required
def add_cart_item():
    data = request.get_json(silent=True) or {}
    try: product_id, quantity = int(data["product_id"]), int(data.get("quantity", 1))
    except (KeyError, TypeError, ValueError): return json_error("product_id và quantity không hợp lệ.")
    if quantity < 1: return json_error("Số lượng phải từ 1 trở lên.")
    p = db.session.get(Product, product_id)
    if not p or not p.is_active: return json_error("Sản phẩm không tồn tại.", 404)
    if REPORT_DEMO:
        if not sample_product(p) and (not approved(p) or not bank_enabled() or (not catalog_item(p) and not ghn_ready())):
            return json_error("Chưa xác nhận giá và tồn kho.", 409)
        existing = CartItem.query.filter_by(user_id=g.current_user.id).all()
        if any(shipping_group(db.session.get(Product,r.product_id)) != shipping_group(p) for r in existing):
            return json_error("Vui lòng tách đơn theo phương thức giao hàng.", 409)
    item = CartItem.query.filter_by(user_id=g.current_user.id, product_id=product_id).first()
    new_quantity = quantity + (item.quantity if item else 0)
    if new_quantity > p.stock_quantity: return json_error("Số lượng vượt quá tồn kho hiện có.", 409)
    if item: item.quantity = new_quantity
    else: db.session.add(CartItem(user_id=g.current_user.id, product_id=product_id, quantity=quantity))
    record_event("add_to_cart", user_id=g.current_user.id, product_id=p.id,
        utm_source=data.get("utm_source"), utm_medium=data.get("utm_medium"), utm_campaign=data.get("utm_campaign"))
    db.session.commit()
    return get_cart(), 201


@app.patch("/api/cart/items/<int:product_id>")
@login_required
def update_cart_item(product_id):
    data = request.get_json(silent=True) or {}
    try: quantity = int(data["quantity"])
    except (KeyError, TypeError, ValueError): return json_error("quantity không hợp lệ.")
    item = CartItem.query.filter_by(user_id=g.current_user.id, product_id=product_id).first()
    if not item: return json_error("Sản phẩm không có trong giỏ.", 404)
    if quantity <= 0:
        db.session.delete(item)
    else:
        p = db.session.get(Product, product_id)
        if not p or quantity > p.stock_quantity: return json_error("Số lượng vượt quá tồn kho.", 409)
        item.quantity = quantity
    db.session.commit()
    return get_cart()


@app.delete("/api/cart/items/<int:product_id>")
@login_required
def delete_cart_item(product_id):
    item = CartItem.query.filter_by(user_id=g.current_user.id, product_id=product_id).first()
    if item: db.session.delete(item); db.session.commit()
    return get_cart()


# -------------------------------- Vouchers ----------------------------------
@app.post("/api/vouchers/validate")
@login_required
def validate_voucher():
    data = request.get_json(silent=True) or {}
    if not str(data.get("code", "")).strip():
        return json_error("Vui lòng nhập mã voucher.")
    try:
        cart_rows = CartItem.query.filter_by(user_id=g.current_user.id).all()
        subtotal = sum((selling_price(db.session.get(Product, x.product_id)) * x.quantity) for x in cart_rows)
        if REPORT_DEMO and real_cart(cart_rows): raise ValueError("Mã ưu đãi mẫu không áp dụng cho đơn thật.")
        voucher, discount = calculate_voucher(data.get("code"), subtotal)
    except ValueError as exc: return json_error(str(exc), 422)
    return jsonify(code=voucher.code, subtotal=subtotal, discount=discount, total=subtotal-discount)


@app.post("/api/vouchers")
@roles_required("admin", "staff")
def create_voucher():
    data = request.get_json(silent=True) or {}
    try:
        code = str(data["code"]).strip().upper()
        kind = data["discount_type"]
        value = int(data["discount_value"])
        minimum = money(data.get("minimum_order", 0))
        max_discount = money(data["max_discount"]) if data.get("max_discount") is not None else None
        limit = int(data["usage_limit"]) if data.get("usage_limit") is not None else None
        starts_at = datetime.fromisoformat(data["starts_at"]) if data.get("starts_at") else None
        ends_at = datetime.fromisoformat(data["ends_at"]) if data.get("ends_at") else None
        if not code or kind not in ("percent", "fixed") or value <= 0 or (kind == "percent" and value > 100): raise ValueError
        if limit is not None and limit < 1: raise ValueError
        if starts_at and ends_at and starts_at >= ends_at: raise ValueError
    except (KeyError, ValueError, TypeError): return json_error("Thông tin voucher không hợp lệ.")
    v = Voucher(code=code, discount_type=kind, discount_value=value, minimum_order=minimum,
        max_discount=max_discount, usage_limit=limit, starts_at=starts_at, ends_at=ends_at)
    db.session.add(v)
    try: db.session.commit()
    except IntegrityError: db.session.rollback(); return json_error("Mã voucher đã tồn tại.", 409)
    return jsonify(id=v.id, code=v.code, discount_type=v.discount_type, discount_value=v.discount_value), 201


# --------------------------------- Orders -----------------------------------
@app.post("/api/orders")
@login_required
def create_order():
    data = request.get_json(silent=True) or {}
    if data.get("test_payos"):
        return json_error("Đã đóng chế độ thử payOS.", 403)
    rows = CartItem.query.filter_by(user_id=g.current_user.id).order_by(CartItem.product_id).with_for_update().all()
    if not rows: return json_error("Giỏ hàng đang trống.", 409)
    try:
        live = real_cart(rows)
    except ValueError as exc:
        return json_error(str(exc), 409)
    if REPORT_DEMO and live:
        if data.get("accept_payos") is not True or data.get("voucher_code") or not bank_enabled():
            return json_error("Vui lòng xác nhận thanh toán thật qua payOS, không áp dụng mã mẫu.", 409)
    elif REPORT_DEMO:
        if data.get("accept_payos"):
            return json_error("Không thể thu tiền hàng mẫu.", 409)
        data = {**data, "recipient_name":"Khách mua hàng", "phone":"DEMO",
                "address":"Điểm nhận mẫu", "channel":"demo", "latitude":None, "longitude":None}
    if live:
        data = dict(data)
        for field in ("recipient_name", "phone", "address"):
            if not isinstance(data.get(field), str):
                return json_error("Thiếu thông tin người nhận.")
            data[field] = " ".join(data[field].split())
        if REPORT_DEMO and all(catalog_item(db.session.get(Product, r.product_id)) for r in rows):
            data["phone"] = re.sub(r"[ .()-]", "", data["phone"])
            if data["phone"].startswith("+84"):
                data["phone"] = "0" + data["phone"][3:]
            if not re.fullmatch(r"0[0-9]{9,10}", data["phone"]):
                return json_error("Nhập số điện thoại Việt Nam gồm 10–11 chữ số.")
            for key, limit in (("commune", 85), ("city", 100)):
                if not isinstance(data.get(key), str) or not 2 <= len(data[key].strip()) <= limit:
                    return json_error("Nhập đầy đủ phường/xã và tỉnh/thành phố.")
            if len(data["recipient_name"]) < 2 or not 3 <= len(data["address"]) <= 300:
                return json_error("Nhập đầy đủ họ tên và địa chỉ nhận hàng.")
            data["address"] = ", ".join(" ".join(data[k].split()) for k in ("address", "commune", "city"))
    required = ("recipient_name", "phone", "address")
    if any(not str(data.get(k, "")).strip() for k in required): return json_error("Thiếu thông tin người nhận.")
    if not REPORT_DEMO and os.getenv("RENDER_EXTERNAL_URL") and PAYMENT_MODE != "payos":
        return json_error("Chưa mở bán. Hãy dùng phần tính thử, không giữ hàng thật.", 409)
    if live and (not all(isinstance(data.get(k), str) and data[k].strip() for k in required)
            or len(data["address"]) > 512 or len(data["recipient_name"]) > 160
            or not data["phone"].isdigit() or not 9 <= len(data["phone"]) <= 12):
        return json_error("Kiểm tra lại tên, địa chỉ và số điện thoại.")
    try:
        region, fee = delivery(data, rows)
        subtotal = 0
        now = utcnow()
        locked_products = []
        for row in rows:
            p = db.session.execute(db.select(Product).where(Product.id == row.product_id).with_for_update().execution_options(populate_existing=True)).scalar_one_or_none()
            if not p or not p.is_active: raise ValueError("Một sản phẩm trong giỏ không còn kinh doanh.")
            if REPORT_DEMO and not live and SaleApproval.query.filter_by(product_id=p.id).with_for_update().first():
                raise ValueError("Sản phẩm đã chuyển sang thanh toán thật. Hãy tải lại giỏ.")
            if REPORT_DEMO and live and (not approved(p, lock=True) or selling_price(p, now) != selling_price(p)):
                raise ValueError("Giá hoặc tồn kho cần được xác nhận lại.")
            if p.stock_quantity < row.quantity: raise ValueError(f"Sản phẩm {p.name} không đủ tồn kho.")
            unit_price = selling_price(p, now)
            subtotal += unit_price * row.quantity
            locked_products.append((p, row.quantity, unit_price))
        voucher, discount = calculate_voucher(data.get("voucher_code"), subtotal) if data.get("voucher_code") else (None, 0)
        if live and subtotal + fee - discount <= 0:
            raise ValueError("Tổng tiền không hợp lệ.")
        if data.get("expected_total") != subtotal - discount + fee:
            raise ValueError("Tổng tiền đã thay đổi. Hãy tải lại giỏ hàng và xác nhận.")
        order_id = ("ML-" if REPORT_DEMO and not live else "FT-") + secrets.token_hex(6).upper()
        order = Order(id=order_id, user_id=g.current_user.id, recipient_name=str(data["recipient_name"]).strip(),
            phone=str(data["phone"]).strip(), address=str(data["address"]).strip(), region=region,
            latitude=data.get("latitude"), longitude=data.get("longitude"), subtotal=subtotal,
            discount=discount, shipping_fee=fee, total=subtotal-discount+fee, voucher_code=voucher.code if voucher else None,
            status="pending_payment", payment_status="unpaid", payment_provider="payos" if live else PAYMENT_MODE, channel=data.get("channel"),
            article_id=data.get("article_id"), device_type=data.get("device_type"),
            utm_source=data.get("utm_source"), utm_medium=data.get("utm_medium"), utm_campaign=data.get("utm_campaign"))
        db.session.add(order)
        db.session.flush()
        for p, qty, unit_price in locked_products:
            p.stock_quantity -= qty
            db.session.add(InventoryMovement(product_id=p.id, change_quantity=-qty,
                reason="order_reserved", reference=order_id, actor_user_id=g.current_user.id))
            db.session.add(OrderItem(order_id=order_id, product_id=p.id, product_sku=p.sku,
                product_name=p.name, quantity=qty, unit_price=unit_price))
        if voucher: voucher.used_count += 1
        db.session.query(CartItem).filter_by(user_id=g.current_user.id).delete()
        record_event("begin_checkout", user_id=g.current_user.id, order_id=order_id,
            region=order.region, device_type=order.device_type, utm_source=order.utm_source,
            utm_medium=order.utm_medium, utm_campaign=order.utm_campaign, article_id=order.article_id)
        db.session.commit()
        return jsonify(order=order_json(order), payment={"mode": order.payment_provider,
            "status": "not_started", "message": "Tạo đơn thành công."}), 201
    except ValueError as exc:
        db.session.rollback()
        return json_error(str(exc), 409)
    except Exception:
        db.session.rollback()
        app.logger.exception("Order creation failed")
        return json_error("Không thể tạo đơn hàng lúc này.", 500)


@app.post("/api/management/orders/sample-backup")
@roles_required("admin", "staff")
def sample_backup():
    # Only a declared list of sandbox IDs is eligible. Never export bank data.
    data = request.get_json(silent=True) or {}
    ids = data.get("ids") if isinstance(data, dict) else None
    if (not REPORT_DEMO or not isinstance(ids, list) or not 1 <= len(ids) <= 100
            or not all(isinstance(i, str) and i.startswith("ML-") for i in ids)):
        return json_error("Chọn mã đơn mẫu cụ thể.")
    orders = Order.query.filter(Order.id.in_(ids)).order_by(Order.id).with_for_update().all()
    if (len(orders) != len(ids) or any(o.payment_provider not in ("sandbox-local","sandbox") for o in orders)
            or BankPayment.query.filter(BankPayment.order_id.in_(ids)).first()):
        return json_error("Chỉ được xóa vĩnh viễn đơn mẫu không có dữ liệu ngân hàng.", 409)

    def serialize(rows):
        return [{col.name: (value.isoformat() if isinstance(value, datetime) else str(value)
                            if isinstance(value, Decimal) else value)
                 for col in row.__table__.columns for value in [getattr(row,col.name)]} for row in rows]

    snapshot = {Order.__tablename__: serialize(orders)}
    children = (OrderItem, CommerceEvent, Review, OrderCase)
    for model in children:
        rows = model.query.filter(model.order_id.in_(ids)).order_by(*model.__table__.primary_key).with_for_update().all()
        snapshot[model.__tablename__] = serialize(rows)
    blob = json.dumps(snapshot, ensure_ascii=False, sort_keys=True).encode("utf8")
    if data.get("action") == "backup":
        return app.response_class(blob, mimetype="application/json",
                                  headers={"Cache-Control":"private, no-store"})
    if data.get("action") != "purge" or data.get("backup_sha256") != hashlib.sha256(blob).hexdigest():
        return json_error("Bản sao chưa khớp. Hãy sao lưu lại trước khi xóa.",409)
    for model in children:
        model.query.filter(model.order_id.in_(ids)).delete(synchronize_session=False)
    Order.query.filter(Order.id.in_(ids)).delete(synchronize_session=False)
    db.session.commit()
    return jsonify(deleted=len(orders))


@app.get("/api/management/dashboard")
@roles_required("admin", "staff")
def management_dashboard():
    archived = db.select(OrderCase.order_id).where(OrderCase.archived_at.isnot(None))
    active = Order.id.not_in(archived)
    # Aggregate in MySQL. Do not return payment links, references or buyer details.
    groups = db.session.query(Order.payment_provider, Order.payment_status, Order.status,
                              db.func.count(Order.id), db.func.sum(Order.total)).filter(active).group_by(
                                  Order.payment_provider, Order.payment_status, Order.status).all()
    summary = dict(orders=0, pending=0, confirmed=0, received=0, processing=0, shipping=0)
    for provider, payment, status, count, amount in groups:
        summary["orders"] += count
        if status == "cancelled":
            continue
        if payment == "paid":
            summary["confirmed"] += count

        elif payment == "unpaid":
            summary["pending"] += count
        if status in ("processing", "shipping"):
            summary[status] += count

    summary["received"] = int(db.session.query(db.func.sum(Order.total)).join(
        BankPayment, BankPayment.order_id==Order.id).filter(active, Order.id.like("FT-%"),
        Order.payment_provider=="payos", Order.payment_status=="paid", BankPayment.verified_at.isnot(None)).scalar() or 0)
    stage = request.args.get("stage")
    if stage == "requests":
        query = Order.query.join(OrderCase).filter(OrderCase.kind.isnot(None)).order_by(OrderCase.requested_at.desc())
    else:
        query = Order.query.filter(Order.id.in_(archived) if stage == "archived" else active)
    if stage in ("processing", "shipping", "completed", "cancelled"):
        query = query.filter_by(status=stage)
    elif stage in ("paid", "failed", "unpaid"):
        query = query.filter(Order.payment_status == stage, Order.status != "cancelled")
    elif stage == "live":
        query = query.filter(Order.id.like("FT-%"), Order.payment_provider=="payos")
    elif stage == "payos":
        query = query.filter_by(payment_provider="payos")
    code = request.args.get("code", "").strip()[:40]
    if code:
        query = query.filter(Order.id.contains(code, autoescape=True))
    page = max(1, request.args.get("page", 1, type=int))
    count = query.count()
    page = min(page, max(1, (count+14)//15))
    rows = query.order_by(Order.ordered_at.desc(), Order.id.desc()).offset((page-1)*15).limit(15).all()
    lines = {o.id: [] for o in rows}
    if lines:
        for item in OrderItem.query.filter(OrderItem.order_id.in_(list(lines))).all():
            lines[item.order_id].append(dict(name=item.product_name, quantity=item.quantity))
    orders = [dict(id=o.id, date=o.ordered_at.isoformat()+"Z", total=o.total, fee=o.shipping_fee,
                   status=o.status, payment=o.payment_status, provider=o.payment_provider, items=lines[o.id],
                   archived=bool(o.case and o.case.archived_at), service=case_info(o),
                   live=live_order(o), can_ship=not (o.case and (o.case.archived_at or o.case.state in ("pending","refund_due"))) and o.payment_status=="paid" and o.payment_provider==("sandbox-local" if REPORT_DEMO and not live_order(o) else "payos")
                   and o.status in ("processing","shipping")) for o in rows]
    listed = set(db.session.scalars(db.select(Listing.product_id)))
    products = [dict(id=p.id, sku=p.sku, name=p.name, price=selling_price(p), stock=p.stock_quantity,
                     eligible=REPORT_DEMO and (catalog_item(p) or p.id in listed),
                     sample=sample_product(p), payos=approved(p),
                     unit=p.unit, active=p.is_active) for p in Product.query.order_by(Product.name).all()]
    response = jsonify(summary=summary, orders=orders, count=count, page=page, products=products, sample=REPORT_DEMO, bank_ready=bank_enabled() and ghn_ready())
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/api/orders")
@login_required
def list_orders():
    query = Order.query.order_by(Order.ordered_at.desc())
    if request.args.get("mine") == "1" or g.current_user.role not in ("admin", "staff"):
        query = query.filter_by(user_id=g.current_user.id)
    return jsonify(items=[order_json(o, include_items=False) for o in query.limit(100).all()])


@app.get("/api/orders/<order_id>")
@login_required
def get_order(order_id):
    order = db.session.get(Order, order_id)
    if not order: return json_error("Không tìm thấy đơn hàng.", 404)
    if order.user_id != g.current_user.id and g.current_user.role not in ("admin", "staff"):
        return json_error("Bạn không có quyền xem đơn hàng này.", 403)
    return jsonify(order=order_json(order))


@app.post("/api/orders/<order_id>/request")
@login_required
def customer_request(order_id):
    order = Order.query.filter_by(id=order_id, user_id=g.current_user.id).with_for_update().first()
    if not order:
        return json_error("Không tìm thấy đơn hàng.", 404)
    data = request.get_json(silent=True) or {}
    kind = request_kind(order)
    case = order.case or OrderCase(order_id=order.id)
    if not isinstance(data, dict) or not kind or data.get("kind") != kind or case.state in ("pending", "refund_due", "refunded"):
        return json_error("Đơn đã thay đổi hoặc đã có yêu cầu. Hãy tải lại.", 409)
    reason = data.get("reason")
    if not isinstance(reason, str) or not 3 <= len(reason.strip()) <= 500:
        return json_error("Cần lý do từ 3 đến 500 ký tự.")
    case.kind, case.reason, case.state = kind, reason.strip(), "pending"
    case.requested_at, case.decided_at, case.decided_by = utcnow(), None, None
    db.session.add(case)
    db.session.commit()
    return jsonify(state="pending"), 201


@app.post("/api/management/orders/<order_id>/action")
@roles_required("admin", "staff")
def manage_order(order_id):
    order = Order.query.filter_by(id=order_id).with_for_update().first()
    if not order:
        return json_error("Không tìm thấy đơn hàng.", 404)
    action = (request.get_json(silent=True) or {}).get("action")
    case = order.case or OrderCase(order_id=order.id)
    if action in ("archive", "restore"):
        if action == "archive" and (case.state in ("pending", "refund_due") or order.status == "shipping"):
            return json_error("Cần xử lý yêu cầu hoặc giao hàng trước khi xóa.", 409)
        case.archived_at = utcnow() if action == "archive" else None
        case.archived_by = g.current_user.id if case.archived_at else None
    else:
        if case.state != "pending" or action not in ("approve", "reject"):
            return json_error("Không có yêu cầu đang chờ.", 409)
        if action == "reject":
            case.state = "rejected"
        elif case.kind == "refund" and order.payment_status == "paid":
            # Approval is not a transfer. Keep the gross payment ledger intact.
            case.state = "refund_due"
        elif case.kind == "cancel" and can_pay(order.status, order.payment_status):
            if order.payment_reference or db.session.get(BankPayment, order.id):
                return json_error("Chờ mã hết hạn hoặc hủy trong payOS, sau đó bấm Đối soát payOS.", 409)
            release_reservation(order, g.current_user.id)
            order.status, order.payment_status = "cancelled", "failed"
            case.state = "cancelled"
        else:
            return json_error("Trạng thái giao dịch đã thay đổi.", 409)
        case.decided_at, case.decided_by = utcnow(), g.current_user.id
    db.session.add(case)
    db.session.commit()
    return jsonify(ok=True)


def release_reservation(order, actor=None):
    # Caller holds the order lock and has ruled out payment.
    if order.case and order.case.kind == "cancel" and order.case.state == "pending":
        order.case.state = "cancelled"
        order.case.decided_at = utcnow()
    order.payment_reference = None
    for item in OrderItem.query.filter_by(order_id=order.id).order_by(OrderItem.product_id).all():
        p = Product.query.filter_by(id=item.product_id).with_for_update().one()
        p.stock_quantity += item.quantity
        db.session.add(InventoryMovement(product_id=p.id, change_quantity=item.quantity,
            reason="order_cancelled_restore", reference=order.id, actor_user_id=actor))
    if order.voucher_code:
        used_voucher = Voucher.query.filter_by(code=order.voucher_code).with_for_update().first()
        if used_voucher and used_voucher.used_count > 0:
            used_voucher.used_count -= 1


@app.post("/api/demo/orders/<order_id>/advance")
@app.patch("/api/orders/<order_id>/status")
@roles_required("admin", "staff")
def update_order_status(order_id):
    data = request.get_json(silent=True) or {}
    legacy = request.method == "POST"
    if legacy and not REPORT_DEMO:
        return json_error("Không có vận đơn thử.", 404)
    allowed = {"shipping", "completed"} if legacy else {"shipping", "completed", "cancelled"}
    if data.get("status") not in allowed: return json_error("Trạng thái đơn hàng không hợp lệ.")
    order = db.session.execute(db.select(Order).where(Order.id == order_id).with_for_update()).scalar_one_or_none()
    if not order: return json_error("Không tìm thấy đơn hàng.", 404)
    if order.case and (order.case.archived_at or order.case.state in ("pending", "refund_due")):
        return json_error("Hãy khôi phục đơn hoặc xử lý yêu cầu trước.", 409)
    if order.status == "completed" or order.status == "cancelled": return json_error("Đơn đã ở trạng thái kết thúc.", 409)
    if data["status"] != "cancelled" and order.payment_status != "paid": return json_error("Đơn chưa được thanh toán.", 409)
    if legacy and live_order(order):
        return json_error("Không có đơn thử.", 404)
    provider = "sandbox-local" if REPORT_DEMO and not live_order(order) else "payos"
    if data["status"] in ("shipping","completed") and order.payment_provider != provider:
        return json_error("Đơn không đủ điều kiện giao hàng.", 409)
    if data["status"] != "cancelled" and {"processing":"shipping","shipping":"completed"}.get(order.status) != data["status"]:
        return json_error("Chuyển trạng thái không hợp lệ.", 409)
    if data["status"] == "cancelled":
        if order.payment_status == "paid":
            return json_error("Đơn đã thanh toán. Cần xử lý hoàn tiền trước khi hủy.", 409)
        if order.payment_provider == "payos" and order.payment_reference:
            return json_error("Cần xử lý liên kết hoặc hoàn tiền tại payOS trước khi hủy.", 409)
        release_reservation(order, g.current_user.id)
    order.status = data["status"]
    db.session.commit()
    return jsonify(order=order_json(order))


# ---------------------------- Sandbox payment ------------------------------
def can_pay(status, payment_status):
    return status in ("pending_payment", "payment_failed") and payment_status in ("unpaid", "failed")


def sandbox_result(outcome):
    if outcome == "success":
        return "paid", "processing"
    if outcome == "failed":
        return "failed", "payment_failed"
    raise ValueError("Cần kết quả success hoặc failed.")


# Public reference prices only. Never write this quote to orders or analytics.
PLUM_SOURCE = "https://tripmart.vn/product/man-tam-hoa-moc-chau-say-deo-vi-gung-cay"
PLUM_PRICE = 50000
LOCAL_FEES = {"urban": 15500, "outer": 29000}


@app.get("/api/payments/sandbox/preview")
def preview_checkout():
    if PAYMENT_MODE != "sandbox":
        return json_error("Sandbox đã tắt.", 409)
    quantity = request.args.get("quantity", type=int)
    region = request.args.get("region", "")
    if not quantity or not 1 <= quantity <= 10 or region not in LOCAL_FEES:
        return json_error("Chọn từ 1 đến 10 gói và khu vực giao hàng.")
    fee = LOCAL_FEES[region]
    subtotal = PLUM_PRICE * quantity
    quote = dict(sandbox=True, quantity=quantity, subtotal=subtotal, shipping_fee=fee,
                 total=subtotal + fee, source=PLUM_SOURCE, as_of="2026-12-23",
                 carrier="https://ghn.vn/pages/dich-vu-giao-hang")
    if "outcome" in request.args:
        try:
            quote["payment_status"], quote["status"] = sandbox_result(request.args["outcome"])
        except ValueError as exc:
            return json_error(str(exc))
    return jsonify(quote)


@lru_cache(maxsize=1)
def bank_client():
    if REPORT_DEMO and not bank_enabled():
        raise RuntimeError("Bank connections disabled for reports")
    from payos import PayOS
    return PayOS(client_id=os.environ["PAYOS_CLIENT_ID"], api_key=os.environ["PAYOS_API_KEY"],
                 checksum_key=os.environ["PAYOS_CHECKSUM_KEY"], timeout=6, max_retries=0)


def bank_code(order):
    # FT- followed by 12 random hex digits, exactly representable in JSON.
    return int(order.id[3:], 16)


def reconcile(order, payment, notice=None):
    # A timeout after creating a link may leave only the order code. Never
    # create a second request. Recover against payOS's signed lookup instead.
    recovering = not payment and order.payment_reference == "requested-" + order.id
    if not payment and not recovering:
        if (not notice and not order.payment_reference and can_pay(order.status, order.payment_status)
                and (utcnow()-order.ordered_at).total_seconds() >= 600):
            release_reservation(order)
            order.status, order.payment_status = "cancelled", "failed"
            db.session.commit()
            return jsonify(status="EXPIRED")
        return json_error("Chưa có phiên VietQR.", 409)
    if payment and order.payment_reference != payment.link_id:
        return json_error("Phiên VietQR không khớp.", 409)
    if notice and ((payment and notice.payment_link_id != payment.link_id) or notice.amount != order.total
                   or notice.currency != "VND" or notice.code != "00"):
        return json_error("Thông báo không khớp đơn.", 409)
    if payment and payment.bank_reference:
        return jsonify(status="paid")
    if not can_pay(order.status, order.payment_status):
        return json_error("Đơn không còn chờ thanh toán.", 409)
    try:
        info = bank_client().payment_requests.get(bank_code(order) if recovering else payment.link_id)
    except Exception:
        return json_error("Chưa kết nối được payOS. Vui lòng kiểm tra lại.", 503)
    if (not info.id or (payment and info.id != payment.link_id) or (notice and notice.payment_link_id != info.id)
            or info.order_code != bank_code(order) or info.amount != order.total):
        return json_error("Liên kết không khớp đơn.", 409)
    if info.status in ("CANCELLED", "EXPIRED") and not notice and not info.amount_paid and not info.transactions:
        release_reservation(order)
        order.status, order.payment_status = "cancelled", "failed"
        db.session.commit()
        return jsonify(status=info.status)
    if info.status != "PAID":
        if notice:
            return json_error("Chờ payOS cập nhật.", 503)
        return jsonify(status=info.status)
    if (info.amount_paid != order.total or info.amount_remaining != 0 or len(info.transactions) != 1
            or info.transactions[0].amount != order.total or not info.transactions[0].reference.strip()
            or (notice and info.transactions[0].reference != notice.reference)):
        return json_error("Giao dịch cần đối soát thủ công.", 409)
    if recovering:
        payment = BankPayment(order_id=order.id, link_id=info.id, qr="", checkout_url="")
        order.payment_reference = info.id
        db.session.add(payment)
    payment.bank_reference = info.transactions[0].reference
    payment.verified_at = utcnow()
    # Never hide newly received money when an old pending link settles late.
    if order.case and order.case.archived_at:
        order.case.archived_at = order.case.archived_by = None
    if order.case and order.case.kind == "cancel" and order.case.state == "pending":
        order.case.kind = "refund"
    order.payment_status, order.status = "paid", "processing"
    record_event("purchase", user_id=order.user_id, order_id=order.id, region=order.region,
                 device_type=order.device_type, utm_source=order.utm_source, utm_medium=order.utm_medium,
                 utm_campaign=order.utm_campaign, article_id=order.article_id)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return json_error("Giao dịch đã được ghi nhận cho đơn khác.", 409)
    return jsonify(status="paid")


@app.post("/api/management/payos/confirm-webhook")
@roles_required("admin", "staff")
def confirm_webhook():
    # The destination is pinned to the deployment, never taken from request data.
    origin = os.getenv("RENDER_EXTERNAL_URL", "").rstrip("/")
    if not bank_enabled() or not origin.startswith("https://") or origin != os.getenv("PUBLIC_BASE_URL"):
        return json_error("Cần kênh payOS và địa chỉ HTTPS của dịch vụ Render.", 503)
    target = origin + "/api/payments/payos/webhook"
    try:
        result = bank_client().webhooks.confirm(target)
        if result.webhook_url != target:
            raise ValueError
    except Exception:
        return json_error("payOS chưa xác nhận được webhook. Kiểm tra kênh và thử lại.", 503)
    return jsonify(confirmed=True)


@app.post("/api/payments/payos/webhook")
def bank_webhook():
    if not bank_enabled():
        return json_error("VietQR chưa bật.", 503)
    try:
        notice = bank_client().webhooks.verify(request.get_data())
    except Exception:
        return json_error("Chữ ký không hợp lệ.", 400)
    if not 0 <= notice.order_code < 2**48:
        return jsonify(ignored=True)
    order = Order.query.filter_by(id=f"FT-{notice.order_code:012X}", payment_provider="payos").with_for_update().first()
    if not order:
        return jsonify(ignored=True)  # Signed provider setup sample.
    payment = BankPayment.query.filter_by(order_id=order.id).with_for_update().first()
    return reconcile(order, payment, notice)


@app.post("/api/payments/payos/session")
@app.post("/api/payments/payos/check")
@login_required
def bank_session():
    if not bank_enabled():
        return json_error("VietQR chưa bật.", 503)
    data = request.get_json(silent=True) or {}
    query = Order.query.filter_by(id=str(data.get("order_id", "")), payment_provider="payos")
    if not request.path.endswith("/check") or g.current_user.role not in ("staff","admin"):
        query = query.filter_by(user_id=g.current_user.id)
    order = query.with_for_update().first()
    if not order or not live_order(order):
        return json_error("Không tìm thấy đơn VietQR.", 404)
    payment = BankPayment.query.filter_by(order_id=order.id).with_for_update().first()
    if request.path.endswith("/check"):
        return reconcile(order, payment)
    if order.case and (order.case.archived_at or order.case.state == "pending"):
        return json_error("Đơn lưu trữ hoặc đang chờ xử lý. Không chuyển tiền.", 409)
    if not can_pay(order.status, order.payment_status) or order.total <= 0:
        return json_error("Đơn không thể thanh toán.", 409)
    if payment and REPORT_DEMO and (utcnow() - order.ordered_at).total_seconds() >= 600:
        return json_error("Mã có thể đã hết hạn. Hãy kiểm tra giao dịch trong Đơn hàng.",409)
    if not payment:
        from payos.types import CreatePaymentLinkRequest
        url = os.environ["PUBLIC_BASE_URL"].rstrip("/") + "/don-hang"
        options = {}
        if REPORT_DEMO:
            # Persist before the outbound call. Never retry an ambiguous creation.
            if order.payment_reference:
                return json_error("Đã gửi yêu cầu. Kiểm tra kênh payOS trước khi tiếp tục.", 409)
            deadline = int(order.ordered_at.replace(tzinfo=timezone.utc).timestamp()) + 600
            if deadline <= int(datetime.now(timezone.utc).timestamp()):
                return json_error("Đơn đã quá thời gian mở mã thanh toán.",409)
            options["expired_at"] = deadline
            order.payment_reference = "requested-" + order.id
            db.session.commit()
        try:
            link = bank_client().payment_requests.create(CreatePaymentLinkRequest(
                order_code=bank_code(order), amount=order.total, description=order.id[3:],
                return_url=url, cancel_url=url, **options))
        except Exception:
            return json_error("Không tạo được mã VietQR. Kiểm tra payOS trước khi thử lại.", 503)
        if (link.amount != order.total or link.order_code != bank_code(order) or link.currency != "VND"
                or not link.qr_code or not link.checkout_url.startswith("https://pay.payos.vn/")):
            return json_error("Dữ liệu payOS không khớp.", 409)
        if REPORT_DEMO:
            order = Order.query.filter_by(id=order.id).populate_existing().with_for_update().one()
            if not can_pay(order.status, order.payment_status):
                return json_error("Trạng thái đơn đã thay đổi. Hãy xem lại đơn hàng.", 409)
        payment = BankPayment(order_id=order.id, link_id=link.payment_link_id, qr=link.qr_code,
                              checkout_url=link.checkout_url)
        order.payment_reference = payment.link_id
        db.session.add(payment)
        db.session.commit()
    import qrcode
    from qrcode.image.svg import SvgPathImage
    svg = qrcode.make(payment.qr, image_factory=SvgPathImage).to_string()
    response = jsonify(mode="payos", amount=order.total, checkout_url=payment.checkout_url,
                       qr=base64.b64encode(svg).decode("ascii"))
    response.headers["Cache-Control"] = "no-store"
    return response


@app.post("/api/payments/sandbox/session")
@login_required
def create_sandbox_payment():
    if PAYMENT_MODE != "sandbox":
        return json_error("Module hiện chỉ cho phép chế độ Sandbox.", 409)
    data = request.get_json(silent=True) or {}
    order = Order.query.filter_by(id=str(data.get("order_id", ""))).with_for_update().first()
    if not order: return json_error("Không tìm thấy đơn hàng.", 404)
    if order.user_id != g.current_user.id:
        return json_error("Bạn không có quyền thanh toán đơn này.", 403)
    if not can_pay(order.status, order.payment_status):
        return json_error("Đơn không còn chờ thanh toán.", 409)
    if order.payment_provider not in ("sandbox", "sandbox-local"):
        return json_error("Đơn không thuộc Sandbox.", 409)
    # Internal sandbox reference. No real payment request is sent to a provider.
    reference = "SBX-" + secrets.token_hex(8).upper()
    order.payment_reference = reference
    order.payment_provider = "sandbox-local"
    db.session.commit()
    demo_qr = None
    if REPORT_DEMO:
        import qrcode
        from qrcode.image.svg import SvgPathImage
        # Plain text only. No bank details, payment URL, or session reference.
        label = f"MUA LANH DEMO | {order.id} | {order.total} VND | KHONG CHUYEN TIEN"
        svg = qrcode.make(label, image_factory=SvgPathImage).to_string()
        demo_qr = base64.b64encode(svg).decode("ascii")
    return jsonify(mode="sandbox", provider="sandbox-local", reference=reference, demo_qr=demo_qr,
        amount=order.total, currency="VND", callback_path="/api/payments/sandbox/confirm",
        note="Đây là phiên mô phỏng nội bộ, không thu tiền thật và chưa kết nối cổng thanh toán bên ngoài.")


@app.post("/api/payments/sandbox/confirm")
@login_required
def confirm_sandbox_payment():
    if PAYMENT_MODE != "sandbox":
        return json_error("Sandbox đã tắt.", 409)
    data = request.get_json(silent=True) or {}
    reference = str(data.get("reference", ""))
    outcome = data.get("outcome")
    try:
        payment_status, status = sandbox_result(outcome)
    except ValueError as exc:
        return json_error(str(exc))
    if not reference:
        return json_error("Thiếu mã phiên.")
    order = Order.query.filter_by(payment_reference=reference, payment_provider="sandbox-local").with_for_update().first()
    if not order: return json_error("Không tìm thấy phiên Sandbox.", 404)
    if order.user_id != g.current_user.id:
        return json_error("Bạn không có quyền xác nhận phiên này.", 403)
    if not can_pay(order.status, order.payment_status):
        return json_error("Đơn không còn chờ thanh toán.", 409)
    order.payment_status, order.status = payment_status, status
    if outcome == "success":
        record_event("purchase", user_id=order.user_id, order_id=order.id, region=order.region,
            device_type=order.device_type, utm_source=order.utm_source, utm_medium=order.utm_medium, utm_campaign=order.utm_campaign,
            article_id=order.article_id)
    else:
        order.payment_reference = None
    db.session.commit()
    return jsonify(order=order_json(order), sandbox=True,
        note="Trạng thái chỉ có giá trị trong môi trường mô phỏng nội bộ.")


# ------------------------------- Google Maps -------------------------------
@app.get("/api/integrations/google-maps/config")
def maps_config():
    return jsonify(enabled=bool(os.getenv("GOOGLE_MAPS_BROWSER_KEY")),
        browser_api_key=os.getenv("GOOGLE_MAPS_BROWSER_KEY") or None,
        note="Browser key phải giới hạn HTTP referrer và API được phép; không dùng server key ở frontend.")


@app.post("/api/integrations/google-maps/geocode")
@login_required
def maps_geocode():
    key = os.getenv("GOOGLE_MAPS_SERVER_KEY")
    if not key: return json_error("Chưa cấu hình GOOGLE_MAPS_SERVER_KEY.", 503)
    data = request.get_json(silent=True) or {}
    address = str(data.get("address", "")).strip()
    if not address: return json_error("Vui lòng nhập địa chỉ.")
    params = urllib.parse.urlencode({"address": address, "key": key})
    url = "https://maps.googleapis.com/maps/api/geocode/json?" + params
    try:
        with urllib.request.urlopen(url, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
        if payload.get("status") != "OK" or not payload.get("results"):
            return json_error("Google Maps không tìm thấy địa chỉ hoặc API chưa được cấp quyền.", 422)
        result = payload["results"][0]
        loc = result["geometry"]["location"]
        return jsonify(formatted_address=result.get("formatted_address"), latitude=loc["lat"], longitude=loc["lng"])
    except Exception:
        app.logger.exception("Google Maps geocoding failed")
        return json_error("Không thể kết nối Google Maps lúc này.", 502)


# ------------------------------ Khoa integration ---------------------------
@app.get("/api/integrations/khoa/contract")
def khoa_contract():
    """Describe the read-only views and verified server-side event contract."""
    return jsonify(views=["kiet_dashboard_products_v", "kiet_dashboard_orders_v",
        "kiet_dashboard_order_items_v", "kiet_dashboard_events_v"],
        event_names=["page_view", "product_view", "add_to_cart", "begin_checkout", "click_share", "purchase"],
        purchase_policy="Only emitted server-side after successful sandbox confirmation or trusted payment confirmation.",
        batch_id_policy="NULL until a real supplier batch ID is linked; never generate a batch ID here.")


@app.post("/api/events")
def capture_event():
    data = request.get_json(silent=True) or {}
    allowed = {"page_view", "product_view", "add_to_cart", "click_share"}
    name = data.get("event_name")
    if name not in allowed:
        return json_error("Event từ trình duyệt không hợp lệ; purchase và begin_checkout chỉ do backend ghi nhận.")
    device = data.get("device_type")
    if device not in (None, "mobile", "desktop", "tablet"):
        return json_error("device_type không hợp lệ.")
    user = current_user()
    record_event(name, user_id=user.id if user else None, product_id=data.get("product_id"),
        article_id=data.get("article_id"), utm_source=data.get("utm_source"),
        utm_medium=data.get("utm_medium"), utm_campaign=data.get("utm_campaign"), device_type=device, region=data.get("region"))
    db.session.commit()
    return jsonify(message="Event đã được ghi nhận.", trusted=False), 201


# -------------------------------- Security ----------------------------------
@app.before_request
def protect_state_changes():
    if request.endpoint == "bank_webhook":
        return  # Authenticated separately by payOS signature.
    if request.method in {"POST", "PATCH", "PUT", "DELETE"} and session.get("user_id"):
        # Login/register establish the session; all later authenticated writes
        # require the token returned by GET /api/auth/me.
        if request.path not in {"/api/auth/login", "/api/auth/register"}:
            expected = session.get("csrf_token")
            supplied = request.headers.get("X-CSRF-Token", "")
            if not expected or not hmac.compare_digest(expected, supplied):
                return json_error("CSRF token không hợp lệ hoặc đã hết phiên.", 403)


@app.after_request
def security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Cache-Control", "no-store" if request.path.startswith("/api/auth") else "no-cache")
    response.headers.setdefault("Permissions-Policy", "geolocation=(self), camera=(), microphone=()")
    return response


@app.errorhandler(404)
def not_found(_error): return jsonify(error="Không tìm thấy tài nguyên."), 404


@app.errorhandler(405)
def method_not_allowed(_error): return jsonify(error="Phương thức HTTP không được hỗ trợ."), 405


@app.errorhandler(500)
def internal_error(_error):
    db.session.rollback()
    return jsonify(error="Đã xảy ra lỗi máy chủ."), 500


@app.cli.command("approve-seller")
def approve_seller_command():
    """Grant seller access to an existing, independently verified customer."""
    email = input("Verified seller email: ").strip().lower()
    user = User.query.filter_by(email=email, is_active=True, role="customer").first()
    if not user or input("Confirm exact user ID " + str(user.id) + ": ").strip() != str(user.id):
        raise SystemExit("Không thay đổi quyền.")
    user.role = "seller"
    db.session.commit()


@app.cli.command("create-admin")
def create_admin_command():
    """Create the first administrator interactively; never seeds demo credentials."""
    import getpass
    email = input("Admin email: ").strip().lower()
    full_name = input("Admin full name: ").strip()
    password = getpass.getpass("Admin password (minimum 8 chars): ")
    if not email or "@" not in email or not full_name or len(password) < 8:
        raise SystemExit("Thông tin admin không hợp lệ.")
    if User.query.filter_by(email=email).first():
        raise SystemExit("Email đã tồn tại.")
    db.session.add(User(email=email, full_name=full_name,
        password_hash=generate_password_hash(password), role="admin"))
    db.session.commit()
    print("Đã tạo tài khoản admin.")


@app.post("/api/demo/guest")
def demo_guest():
    if not REPORT_DEMO:
        return json_error("Không có phiên demo.", 404)
    if not current_user():
        guest = User(email=secrets.token_hex(16)+"@demo.invalid", full_name="Khách mua hàng",
                     password_hash="disabled", role="customer")
        db.session.add(guest)
        db.session.commit()
        session.clear()
        session["user_id"] = guest.id
    return jsonify(demo=True)


@app.get("/api/catalog/stock/<sku>")
def stock_by_sku(sku):
    # Read-only endpoint used by the static QR pages. Never expose customer data.
    if not REPORT_DEMO or not sku.startswith("OCOP-SL-"):
        return json_error("Không có dữ liệu kho.", 404)
    item = Product.query.filter_by(sku=sku, is_active=True).first()
    if not item:
        return json_error("Không tìm thấy mặt hàng.", 404)
    response = jsonify(sku=item.sku, quantity=item.stock_quantity, price=selling_price(item),
                       unit=item.unit, sample=sample_product(item))
    response.headers["Access-Control-Allow-Origin"] = "https://ngdangkhoa0605-web.github.io"
    response.headers["Cache-Control"] = "no-store"
    return response


def seed_report_manager():
    # Provision only a new staff identity. Never elevate an existing registration.
    password_hash = os.getenv("REPORT_MANAGER_PASSWORD_HASH", "")
    if not password_hash.startswith("scrypt:") or len(password_hash) > 255:
        return
    email = "quanly@mualanh.example"
    if User.query.filter_by(email=email).first() is None:
        db.session.add(User(email=email, full_name="Quản lý Mùa Lành", role="staff",
                            password_hash=password_hash))
        db.session.commit()


def seed_report():
    import csv
    from datetime import date
    # OCOP identifies products and producers only. All prices, units and stock are fictional.
    path = ROOT.parent / "khoa" / "data" / "ocop_sonla_public.csv"
    existing = set(db.session.scalars(db.select(Product.sku)))
    with path.open(encoding="utf8", newline="") as source:
        for row in csv.DictReader(source):
            sku = row["id"]
            if sku in existing:
                continue
            number = int(sku.rsplit("-",1)[1])
            unit, price = "gói", 35000 + (number * 13 % 56) * 1000
            name = row["name"].lower()
            if name.startswith(("mật ong","nước cốt","siro")):
                unit, price = "chai", 125000
            elif name.startswith(("thịt","lạp","cá ")):
                unit, price = "gói", 185000
            elif name.startswith(("cà phê","aratay","trà","chè")):
                unit, price = "túi", 95000
            elif "sấy" not in name and name.startswith(("mận","khoai","cà chua","na ","cam ","gạo")):
                unit, price = "kg", 45000
            if sku == "OCOP-SL-0061":
                price = 50000
            db.session.add(Product(sku=sku,name=row["name"],producer_name=row["producer"],
                region=row["address"],source_url=row["source_url"],source_as_of=date.fromisoformat(row["source_as_of"]),
                category="OCOP Sơn La",unit=unit,price=price,stock_quantity=20+number%40,
                description="Giá, đơn vị bán và tồn kho là dữ liệu mẫu phục vụ báo cáo."))
    if not Voucher.query.filter_by(code="MUALANH10").first():
        db.session.add(Voucher(code="MUALANH10",discount_type="percent",discount_value=10,minimum_order=0))
    db.session.commit()


# --------------------------------- Startup ----------------------------------
with app.app_context():
    db.create_all()
    if REPORT_DEMO:
        seed_report()
        seed_report_manager()
    # Create integration views only when absent; views are read-only for consumers.
    dialect = db.engine.dialect.name
    view_sql = [
        "CREATE VIEW kiet_dashboard_products_v AS SELECT id AS product_id, sku, name AS product_name, category, price, unit, producer_name, region, source_url, source_as_of, is_active FROM kiet_products",
        "CREATE VIEW kiet_dashboard_orders_v AS SELECT id AS order_id, ordered_at, region, total, status, payment_status, channel, article_id, device_type, utm_source, utm_medium, utm_campaign, latitude, longitude FROM kiet_orders",
        "CREATE VIEW kiet_dashboard_order_items_v AS SELECT order_id, product_id, batch_id, quantity, unit_price FROM kiet_order_items",
        "CREATE VIEW kiet_dashboard_events_v AS SELECT id, event_name, happened_at, product_id, order_id, article_id, utm_source, utm_medium, utm_campaign, device_type, region FROM kiet_events",
    ]
    inspector = inspect(db.engine)
    existing_views = set(inspector.get_view_names())
    for statement in view_sql:
        statement = statement.replace("kiet_", TABLE_PREFIX)
        view_name = statement.split(" ")[2]
        if view_name not in existing_views:
            try:
                db.session.execute(text(statement))
                db.session.commit()
            except Exception:
                db.session.rollback()
                app.logger.exception("Could not create integration view %s", view_name)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5001")), debug=os.getenv("FLASK_DEBUG") == "1")
