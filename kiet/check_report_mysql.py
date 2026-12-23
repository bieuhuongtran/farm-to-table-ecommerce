"""Exercise the full report app in a disposable local schema, blocking external providers."""
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import patch

import pymysql
from werkzeug.test import Client
from werkzeug.wrappers import Response

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def exercise():
    from web import application, commerce
    client = Client(application, Response)
    origin = "https://localhost"
    headers = {}

    def call(path, body=None, expected=200):
        response = client.open(path, base_url=origin, headers=headers,
                               method="GET" if body is None else "POST", json=body)
        assert response.status_code == expected, (path, response.status_code, response.json)
        return response.json

    catalog = call("/api/products")
    assert catalog["report_demo"] and catalog["payment_mode"] == "sandbox"
    assert catalog["count"] == 87 and call("/khoa/api/health")["database"] == "mysql"
    call("/khoa/api/dashboard", expected=403)
    product = catalog["items"][0]
    stock_path = "/api/catalog/stock/"+product["sku"]
    assert call(stock_path)["quantity"] == product["stock_quantity"]
    assert {row["sku"] for row in catalog["items"]} == {row["id"] for row in call("/khoa/api/products")["items"]}
    call("/api/catalog/stock/unknown", expected=404)
    call("/api/demo/guest", {})
    headers["X-CSRF-Token"] = call("/api/auth/me")["csrf_token"]
    call("/api/payments/payos/session", {}, 503)
    call("/api/payments/payos/webhook", {}, 503)
    call("/api/shipping/locations", expected=503)
    call("/api/cart/items", {"product_id":product["id"],"quantity":product["stock_quantity"]+1}, 409)
    call("/api/cart/items", {"product_id":product["id"],"quantity":2}, 201)
    voucher = call("/api/vouchers/validate", {"code":"MUALANH10"})
    assert voucher["total"] == product["price"] * 2 * 9 // 10
    rates = call("/api/shipping")["items"]
    assert [r["fee"] for r in rates] == [15500,29000,42000]
    payload = dict(region=rates[0]["region"], voucher_code="MUALANH10", expected_total=1)
    call("/api/orders", payload, 409)
    payload.update(expected_total=voucher["total"] + rates[0]["fee"])
    order = call("/api/orders", payload, 201)["order"]
    assert order["demo"] and order["total"] == payload["expected_total"]
    assert call(stock_path)["quantity"] == product["stock_quantity"]-2
    oid = order["id"]
    advance = "/api/demo/orders/" + oid + "/advance"
    call(advance, {"status":"shipping"}, 404)
    for outcome in ["failed","success"]:
        payment = call("/api/payments/sandbox/session", {"order_id":oid})
        assert payment["demo_qr"] and payment["amount"] == order["total"]
        data = dict(reference=payment["reference"], outcome=outcome)
        result = call("/api/payments/sandbox/confirm", data)["order"]
        assert result["payment_status"] == ("paid" if outcome=="success" else "failed")
    call("/api/payments/sandbox/confirm", data, 409)
    call(advance, {"status":"completed"}, 409)
    for status in ["shipping","completed"]:
        result = call(advance, {"status":status})["order"]
        assert result["tracking"] == "GHN-THU-"+oid and result["status"] == status
    call(advance, {"status":"completed"}, 409)
    call("/api/reviews", dict(order_id=oid, product_id=product["id"], rating=5), 201)
    with commerce.app.app_context():
        assert commerce.CommerceEvent.query.filter_by(event_name="purchase").count() == 1
        assert commerce.db.session.get(commerce.Product, product["id"]).stock_quantity == product["stock_quantity"]-2
        commerce.db.session.remove()
        commerce.db.engine.dispose()


if __name__ == "__main__":
    name = "report_test_" + secrets.token_hex(8)
    host = "127.0.0.1"
    port = int(os.environ.get("DB_PORT", "3306"))
    with pymysql.connect(host=host, port=port, user=os.environ["DB_USER"],
                         password=os.environ["DB_PASSWORD"]) as conn, conn.cursor() as cursor:
        cursor.execute(f"CREATE DATABASE {name} CHARACTER SET utf8mb4")
        try:
            with patch.dict(os.environ, DB_HOST=host, DB_NAME=name, DATABASE_URL="", DB_TLS="0",
                            SECRET_KEY=secrets.token_hex(32), KHOA_ADMIN_TOKEN=secrets.token_hex(32),
                            RENDER_EXTERNAL_URL="https://localhost", PAYMENT_MODE="payos",
                            GHN_TOKEN="blocked", GHN_SHOP_ID="blocked"), \
                    patch("httpx.request", side_effect=AssertionError) as carrier, \
                    patch("payos.PayOS", side_effect=AssertionError) as bank:
                exercise()
                bank.assert_not_called()
                carrier.assert_not_called()
                cursor.execute(f"SHOW TABLES FROM {name} LIKE 'kiet_orders'")
                assert not cursor.fetchall()
            print("Report MySQL flow passed, no payOS or GHN requests")
        finally:
            cursor.execute(f"DROP DATABASE {name}")
