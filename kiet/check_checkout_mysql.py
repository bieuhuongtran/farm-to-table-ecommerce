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
    details = dict(recipient_name="TEST", phone="0000000000", address="TEST", region="urban")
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
    exercise_cancellations(client, post, product_id, details, order["id"])
    exercise_bank(client, post, product_id, details)


def exercise_cancellations(client, post, pid, details, paid_id):
    from datetime import timedelta
    from types import SimpleNamespace
    from app import app, db, Product, Order, User, Voucher, utcnow

    def cancel(oid, expected):
        response = client.patch(f"/api/orders/{oid}/status", json={"status": "cancelled"})
        assert response.status_code == expected, (response.status_code, response.json)

    with app.app_context():
        User.query.filter_by(email="checkout@example.invalid").one().role = "staff"
        db.session.commit()
    cancel(paid_id, 409)
    with app.app_context():
        assert db.session.get(Order, paid_id).status == "processing"
        product = db.session.get(Product, pid)
        assert product.stock_quantity == 0
        product.stock_quantity = 1
        db.session.add(Voucher(code="ONCE", discount_type="fixed", discount_value=500, usage_limit=1))
        db.session.commit()

    for case in ("manual", "no_link", "EXPIRED", "CANCELLED"):
        mode = "sandbox" if case == "manual" else "payos"
        with patch("app.PAYMENT_MODE", mode), patch("app.bank_client") as bank, \
                patch.dict(os.environ, PUBLIC_BASE_URL="https://example.invalid"):
            post("cart/items", 201, product_id=pid, quantity=1)
            oid = post("orders", 201, voucher_code="ONCE", expected_total=65000, **details)["order"]["id"]
            with app.app_context():
                assert Voucher.query.filter_by(code="ONCE").one().used_count == 1
                assert db.session.get(Product, pid).stock_quantity == 0
            if case == "manual":
                ref = post("payments/sandbox/session", 200, order_id=oid)["reference"]
                cancel(oid, 200)
                cancel(oid, 409)
                post("payments/sandbox/confirm", 404, reference=ref, outcome="success")
            else:
                if case == "no_link":
                    with app.app_context():
                        db.session.get(Order, oid).ordered_at = utcnow() - timedelta(minutes=11)
                        db.session.commit()
                else:
                    api = bank.return_value.payment_requests
                    code = int(oid[3:], 16)
                    api.create.return_value = SimpleNamespace(amount=65000, order_code=code, currency="VND",
                        payment_link_id=oid, qr_code="TEST", checkout_url="https://pay.payos.vn/test")
                    post("payments/payos/session", 200, order_id=oid)
                    cancel(oid, 409)
                    api.get.return_value = SimpleNamespace(id=oid, order_code=code, amount=65000,
                        status=case, amount_paid=0, transactions=[])
                assert post("payments/payos/check", 200, order_id=oid)["status"] in ("EXPIRED", "CANCELLED")
                post("payments/payos/check", 409, order_id=oid)
            with app.app_context():
                order = db.session.get(Order, oid)
                assert order.status == "cancelled" and order.payment_reference is None
                assert db.session.get(Product, pid).stock_quantity == 1
                assert Voucher.query.filter_by(code="ONCE").one().used_count == 0

    with app.app_context():
        User.query.filter_by(email="checkout@example.invalid").one().role = "customer"
        db.session.commit()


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
        exercise_managed(client, post, oid, product_id)
    sdk.close()


def exercise_managed(client, post, oid, pid):
    from app import app, db, User, destinations

    def role(name):
        with app.app_context():
            User.query.filter_by(email="checkout@example.invalid").one().role = name
            db.session.commit()

    feedback = dict(order_id=oid, product_id=pid, rating=5)
    post("reviews", 403, **feedback)
    post("seller", 403)
    role("seller")
    item = dict(name="TEST", sku="TEST", price=50000, unit="TEST", producer_name="TEST",
                source_as_of="2025-02-14", source_url="https://example.invalid/source",
                image_url="https://example.invalid/photo", image_source="https://example.invalid/source",
                category="TEST", region="TEST", grams=200, length=12, width=10, height=3, stock_quantity=3)
    submitted = post("seller", 201, **item)["product"]
    assert not submitted["is_active"]
    product_url = "/api/products/" + str(submitted["id"])
    assert client.get(product_url).status_code == 404
    assert client.patch(product_url,json={"is_active":True}).status_code == 403
    role("admin")
    assert client.patch(product_url,json={"is_active":True}).status_code == 200
    assert client.get(product_url).json["product"]["shop"]
    assert any(i["id"]==submitted["id"] and i["shop"] for i in client.get("/api/products").json["items"])
    for step in ("shipping", "completed"):
        assert client.patch("/api/orders/"+oid+"/status",json={"status":step}).status_code == 200
    role("customer")
    post("reviews", 201, **feedback)
    post("reviews", 409, **feedback)
    assert client.get("/api/products/"+str(pid)).json["product"]["reviews"] == 1
    post("cart/items", 201, product_id=submitted["id"], quantity=2)
    with patch("app.ghn_ready", return_value=True), patch("app.ghn_request") as ghn:
        destinations.cache_clear()
        ghn.side_effect = [[{"_id":2,"name":"TEST WARD"}],[{"_id":1,"name":"TEST PROVINCE"}],{"total":15500}]
        place = dict(province=1,ward=2,address="TEST")
        assert post("shipping/quote", 200, **place)["fee"] == 15500
        assert ghn.call_args.args[1]["weight"] == 400
        assert ghn.call_args.args[1]["height"] == 6
        post("shipping/quote", 400, province=1,ward=3,address="TEST")
        ghn.side_effect = [{"total":16000}]
        post("orders", 409, recipient_name="TEST", phone="0000000000", expected_total=115500, **place)
        destinations.cache_clear()
    with app.app_context():
        db.engine.dispose()



if __name__ == "__main__":
    name = "checkout_test_" + secrets.token_hex(8)
    host = "127.0.0.1"
    port = int(os.environ.get("DB_PORT", "3306"))
    with pymysql.connect(host=host, port=port, user=os.environ["DB_USER"],
                         password=os.environ["DB_PASSWORD"]) as conn, conn.cursor() as cursor:
        cursor.execute(f"CREATE DATABASE {name} CHARACTER SET utf8mb4")
        try:
            with patch.dict(os.environ, DB_HOST=host, DB_NAME=name, DB_ENGINE="mysql",
                            RENDER_EXTERNAL_URL="", GHN_TOKEN="", GHN_SHOP_ID="", PAYMENT_MODE="sandbox", DB_TLS="0", DATABASE_URL="",
                            SHIPPING_RATES_JSON=json.dumps({"urban": 15500})):
                exercise()
            print("MySQL checkout and sandbox + mocked payOS passed")
        finally:
            cursor.execute(f"DROP DATABASE {name}")
