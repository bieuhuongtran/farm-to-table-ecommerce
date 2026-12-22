"""Run directly with local MySQL credentials. Never import the shop before isolation."""
import json
import os
import secrets
from unittest.mock import patch

import pymysql


def exercise():
    from app import app, db, Product, CommerceEvent, PLUM_PRICE, PLUM_SOURCE

    client = app.test_client()
    url = "/api/payments/sandbox/preview?region=urban&quantity="
    assert client.get(url + "11").status_code == 400
    assert client.get(url + "2&outcome=success").json["total"] == 115500
    assert client.get(url + "1&outcome=failed").json["payment_status"] == "failed"
    with app.app_context():
        assert CommerceEvent.query.count() == 0
        # Test-only inventory boundary, never exported as supplier stock.
        item = Product(sku="OCOP-SL-0061", name="Mận sấy gừng", price=PLUM_PRICE,
                       source_url=PLUM_SOURCE, stock_quantity=1)
        db.session.add(item)
        db.session.commit()
        product_id = item.id

    def post(path, expected, **payload):
        res = client.post("/api/" + path, json=payload)
        assert res.status_code == expected, (path, res.status_code, res.json)
        return res.json

    post("auth/register", 201, email="checkout@example.invalid", full_name="TEST",
         password=secrets.token_urlsafe(24))
    client.environ_base["HTTP_X_CSRF_TOKEN"] = client.get("/api/auth/me").json["csrf_token"]
    post("cart/items", 409, product_id=product_id, quantity=2)
    post("cart/items", 201, product_id=product_id, quantity=1)
    details = dict(recipient_name="TEST", phone="TEST", address="TEST", region="urban")
    post("orders", 409, expected_total=50000, **details)
    order = post("orders", 201, expected_total=65500, **details)["order"]
    assert order["total"] == 65500 and not client.get("/api/cart").json["items"]
    path = "payments/sandbox/"
    for outcome in ("failed", "success"):
        pay = post(path + "session", 200, order_id=order["id"])
        assert pay["amount"] == order["total"]
        result = post(path + "confirm", 200, reference=pay["reference"], outcome=outcome)
        assert result["order"]["payment_status"] == ("paid" if outcome == "success" else "failed")
    post(path + "confirm", 409, reference=pay["reference"], outcome="success")
    with app.app_context():
        assert db.session.get(Product, product_id).stock_quantity == 0
        assert CommerceEvent.query.filter_by(event_name="purchase").count() == 1
        db.session.remove()
        db.engine.dispose()
    exercise_bank(client, post, product_id, details)


def exercise_bank(client, post, product_id, details):
    from types import SimpleNamespace
    from payos import PayOS
    from app import app, db, Product, CommerceEvent, BankPayment

    key = secrets.token_hex(32)
    sdk = PayOS(client_id="test", api_key="test", checksum_key=key)
    with app.app_context():
        db.session.get(Product, product_id).stock_quantity = 1
        db.session.commit()
    with patch("app.PAYMENT_MODE", "payos"), patch("app.bank_client", return_value=sdk), \
            patch.dict(os.environ, PUBLIC_BASE_URL="https://example.invalid"), \
            patch.object(sdk.payment_requests, "create") as create, \
            patch.object(sdk.payment_requests, "get") as lookup:
        post("cart/items", 201, product_id=product_id)
        order = post("orders", 201, expected_total=65500, **details)["order"]
        oid = order["id"]
        code = int(oid[3:], 16)
        post("payments/sandbox/session", 409, order_id=oid)
        create.return_value = SimpleNamespace(amount=65500, order_code=code, currency="VND",
            payment_link_id="test-link", qr_code="TEST", checkout_url="https://pay.payos.vn/test")
        path = "payments/payos/"
        for _ in range(2):
            assert post(path+"session", 200, order_id=oid)["qr"]
        create.assert_called_once()
        info = SimpleNamespace(id="test-link", order_code=code, amount=65500, status="PENDING",
            amount_paid=65500, amount_remaining=0, transactions=[SimpleNamespace(reference="TEST", amount=65500)])
        lookup.return_value = info
        assert post(path+"check", 200, order_id=oid)["status"] == "PENDING"
        info.status = "PAID"
        info.amount_paid = 1
        post(path+"check", 409, order_id=oid)
        info.amount_paid = 65500
        payload = dict(orderCode=code, amount=65500, description="TEST", accountNumber="TEST",
                       reference="TEST", transactionDateTime="TEST", currency="VND",
                       paymentLinkId="test-link", code="00", desc="test")
        hook = dict(code="00", desc="test", success=True, data=payload, signature="bad")
        post(path+"webhook", 400, **hook)
        hook["signature"] = sdk.crypto.create_signature_from_object(payload, key)
        for _ in range(2):
            assert post(path+"webhook", 200, **hook)["status"] == "paid"
        assert post(path+"check", 200, order_id=oid)["status"] == "paid"
        with app.app_context():
            assert db.session.get(BankPayment, oid).bank_reference == "TEST"
            assert CommerceEvent.query.filter_by(order_id=oid, event_name="purchase").count() == 1
            db.session.remove()
            db.engine.dispose()
    sdk.close()


if __name__ == "__main__":
    name = "checkout_test_" + secrets.token_hex(8)
    host = "127.0.0.1"
    port = int(os.environ.get("DB_PORT", "3306"))
    with pymysql.connect(host=host, port=port, user=os.environ["DB_USER"],
                         password=os.environ["DB_PASSWORD"]) as conn, conn.cursor() as cursor:
        cursor.execute(f"CREATE DATABASE {name} CHARACTER SET utf8mb4")
        try:
            with patch.dict(os.environ, DB_HOST=host, DB_NAME=name, DB_ENGINE="mysql",
                            PAYMENT_MODE="sandbox", DB_TLS="0", DATABASE_URL="",
                            SHIPPING_RATES_JSON=json.dumps({"urban": 15500})):
                exercise()
            print("MySQL checkout and sandbox + mocked payOS passed")
        finally:
            cursor.execute(f"DROP DATABASE {name}")
