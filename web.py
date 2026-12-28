"""Single HTTPS origin for the shop, commerce API and traceability service."""
import os
from pathlib import Path

from flask import Flask, abort, jsonify, send_from_directory
from werkzeug.middleware.dispatcher import DispatcherMiddleware
from werkzeug.wrappers import Response

origin = (os.getenv("RENDER_EXTERNAL_URL") or os.environ["PUBLIC_BASE_URL"]).rstrip("/")
if not origin.startswith("https://") or len(os.environ["SECRET_KEY"]) < 32:
    raise RuntimeError("Set the HTTPS origin and a random session key.")
if os.getenv("DATABASE_URL"):
    raise RuntimeError("Configure a single MySQL database with DB_* settings.")
# Keep legacy OCOP samples in sandbox. Only explicitly approved listings use payOS.
os.environ.update(REPORT_DEMO="1", PAYMENT_MODE="sandbox", DB_ENGINE="mysql", DASHBOARD_SOURCE="kiet", PUBLIC_BASE_URL=origin,
                  COOKIE_SECURE="1", FLASK_DEBUG="0")
if os.environ["DB_HOST"] not in {"127.0.0.1", "localhost"}:
    os.environ["DB_TLS"] = "1"

from kiet import app as commerce
from khoa import app as trace

# Both Flask applications run in one process. Reuse a single small pool.
with commerce.app.app_context():
    trace.ENGINE = commerce.db.engine
    trace.initialize_database()
    trace.DB_READY = True
    with trace.connect() as conn:
        for name in ("products", "orders", "order_items", "events"):
            conn.execute(f"SELECT 1 FROM kiet_dashboard_{name}_v LIMIT 1")
        if os.getenv("DB_TLS") == "1" and not conn.execute("SHOW STATUS LIKE 'Ssl_cipher'").fetchone()[1]:
            raise RuntimeError("Expected encrypted MySQL transport.")

dist = Path(__file__).parent / "huong" / "dist"
if not (dist / "index.html").is_file():
    raise RuntimeError("Build the frontend first.")
site = Flask("storefront", static_folder=None)
for service in (site, commerce.app, trace.app):
    service.config["MAX_CONTENT_LENGTH"] = 1024 * 1024


@site.get("/healthz")
def health():
    return jsonify(status="ok")


@site.get("/", defaults={"path": ""})
@site.get("/<path:path>")
def storefront(path):
    if path.startswith(".") or ".." in path.split("/"):
        abort(404)
    if (dist / path / "index.html").is_file():
        path = (path + "/index.html").lstrip("/")
    elif not (dist / path).is_file():
        if path.startswith(("src/", "assets/")):
            abort(404)
        path = "index.html"
    # Windows may register .mjs as text/plain, which browsers reject for modules.
    if path.endswith(".mjs"):
        return send_from_directory(dist, path, mimetype="text/javascript")
    return send_from_directory(dist, path)


def shop(environ, start_response):
    path = environ.get("PATH_INFO", "")
    service = commerce.app if path.startswith("/api/") else site
    return service(environ, start_response)


def trace_service(environ, start_response):
    path = environ.get("PATH_INFO", "").lstrip("/")
    if not path or path.startswith("api/dashboard"):
        with commerce.app.request_context(environ.copy()):
            user = commerce.current_user()
            if not user or not user.is_active or user.role not in ("admin", "staff"):
                return Response("Đăng nhập bằng tài khoản quản lý để xem báo cáo.",
                                status=403, content_type="text/plain; charset=utf-8")(environ, start_response)
    return trace.app(environ, start_response)


application = DispatcherMiddleware(shop, {"/khoa": trace_service})
