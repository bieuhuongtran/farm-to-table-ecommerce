"""Exercise the full report app in a disposable local schema, blocking external providers."""
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def scan_evidence():
    from PIL import Image
    try:
        import zxingcpp
    except ImportError:
        import cv2
        detector = cv2.QRCodeDetector()
        def decode(path):
            import numpy as np
            with Image.open(path) as image:
                return detector.detectAndDecode(np.asarray(image.convert("L")))[0]
    else:
        def decode(path):
            with Image.open(path) as image:
                result = zxingcpp.read_barcode(image)
                return result.text if result else None

    for name, expected in (
        ("catalog", "https://ngdangkhoa0605-web.github.io/farm-trace/"),
        ("website", "https://mua-lanh-khoa.onrender.com/"),
    ):
        path = ROOT / "khoa" / "evidence" / f"{name}-qr.png"
        if decode(path) != expected:
            raise ValueError(f"Unexpected QR destination in {path.name}")
        print(path.name, expected)


def check_qr(encoded, expected):
    if "--scan-payments" not in sys.argv:
        return
    import base64
    import re
    import zxingcpp
    from PIL import Image, ImageDraw

    # Rasterize the square modules emitted by qrcode's SvgPathImage.
    svg = base64.b64decode(encoded, validate=True).decode()
    size = round(float(re.search(r'width="([.0-9]+)mm', svg)[1]) * 10)
    image = Image.new("L", (size, size), 255)
    draw = ImageDraw.Draw(image)
    for rect in re.findall(r"M([.0-9]+),([.0-9]+)H([.0-9]+)V([.0-9]+)", svg):
        x, y, right, bottom = [round(float(v) * 10) for v in rect]
        draw.rectangle((x, y, right - 1, bottom - 1), fill=0)
    result = zxingcpp.read_barcode(image)
    assert result and result.text == expected, "Unexpected payment QR contents"


def exercise():
    from werkzeug.test import Client
    from werkzeug.wrappers import Response
    from web import application, commerce
    client = Client(application, Response)
    origin = "https://localhost"
    with client.get("/src/app.mjs", base_url=origin) as module:
        assert module.status_code == 200 and module.mimetype == "text/javascript"
    headers = {}

    def call(path, body=None, expected=200, method=None):
        response = client.open(path, base_url=origin, headers=headers,
                               method=method or ("GET" if body is None else "POST"), json=body)
        assert response.status_code == expected, (path, response.status_code, response.json)
        return response.json

    catalog = call("/api/products")
    assert catalog["report_demo"] and catalog["payment_mode"] == "sandbox"
    assert catalog["count"] == 87 and call("/khoa/api/health")["database"] == "mysql"
    call("/khoa/api/dashboard", expected=403)
    dashboard = "/api/management/dashboard"
    call(dashboard, expected=401)
    product = catalog["items"][0]
    stock_path = "/api/catalog/stock/"+product["sku"]
    assert call(stock_path)["quantity"] == product["stock_quantity"]
    assert {row["sku"] for row in catalog["items"]} == {row["id"] for row in call("/khoa/api/products")["items"]}
    call("/api/catalog/stock/unknown", expected=404)
    qr = client.get("/khoa/api/products/"+product["sku"]+"/qr.svg", base_url=origin)
    assert qr.status_code == 200 and qr.mimetype == "image/svg+xml"
    qr.close()
    call("/api/demo/guest", {})
    call("/api/cart/items", {"product_id": product["id"], "quantity": 1}, 403)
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
    update = "/api/orders/"+oid+"/status"
    call(advance, {"status":"shipping"}, 403)
    call(update, {"status":"shipping"}, 403, "PATCH")
    call(dashboard, expected=403)
    call("/khoa/api/dashboard", expected=403)
    call("/api/inventory/adjust", {"product_id":product["id"], "change_quantity":1, "reason":"test"}, 403)
    for outcome in ["failed","success"]:
        payment = call("/api/payments/sandbox/session", {"order_id":oid})
        assert payment["demo_qr"] and payment["amount"] == order["total"]
        check_qr(payment["demo_qr"], f"MUA LANH DEMO | {oid} | {order['total']} VND | KHONG CHUYEN TIEN")
        data = dict(reference=payment["reference"], outcome=outcome)
        result = call("/api/payments/sandbox/confirm", data)["order"]
        assert result["payment_status"] == ("paid" if outcome=="success" else "failed")
    call("/api/payments/sandbox/confirm", data, 409)
    call(advance, {"status":"shipping"}, 403)
    call(update, {"status":"shipping"}, 403, "PATCH")
    customer, customer_headers = client, headers
    client, headers = Client(application, Response), {}
    call("/api/auth/login", dict(email="quanly@mualanh.example", password=staff_password))
    staff = call("/api/auth/me")
    assert staff["user"]["role"] == "staff"
    headers["X-CSRF-Token"] = staff["csrf_token"]
    assert call("/api/orders?mine=1")["items"] == []
    call("/khoa/api/dashboard")
    report = call(dashboard)
    assert len(report["products"]) == 87 and report["summary"]["processing"] == 1
    assert report["summary"]["received"] == 0 and report["orders"][0]["can_ship"]
    call("/api/payments/sandbox/session", {"order_id":oid}, 403)
    call(advance, {"status":"completed"}, 409)
    for status in ["shipping","completed"]:
        result = call(update, {"status":status}, method="PATCH")["order"]
        assert result["tracking"] == "GHN-THU-"+oid and result["status"] == status
    call(advance, {"status":"completed"}, 409)
    operator, operator_headers = client, headers
    client, headers = customer, customer_headers
    assert call("/api/orders/"+oid)["order"]["status"]=="completed"
    call("/api/reviews", dict(order_id=oid, product_id=product["id"], rating=5), 201)
    with commerce.app.app_context():
        assert commerce.CommerceEvent.query.filter_by(event_name="purchase").count() == 1
        assert commerce.db.session.get(commerce.Product, product["id"]).stock_quantity == product["stock_quantity"]-2
        commerce.db.session.remove()
    call("/api/orders", {"test_payos":True}, 403)
    with patch.dict(os.environ, PAYOS_CLIENT_ID="blocked", PAYOS_API_KEY="blocked", PAYOS_CHECKSUM_KEY="blocked"), \
            patch.object(commerce, "destinations", return_value={"1":"Test"}), \
            patch.object(commerce, "ghn_request", return_value={"total":23000}) as quote, \
            patch.object(commerce, "bank_client") as bank:
        sample = "/api/management/products/"+str(product["id"])+"/approval"
        call(sample, {"enabled":True},403)
        webhook="/api/management/payos/confirm-webhook"
        call(webhook,{},403)
        call("/api/payments/payos/session", {"order_id":oid},404)
        call("/api/cart/items", {"product_id":product["id"]},201)
        call("/api/orders", {"accept_payos":True},409)
        client, headers = operator, operator_headers
        call(sample, {"enabled":True},409)
        item = dict(name="TEST", sku="TEST", price=50000, unit="TEST", producer_name="TEST",
                    source_as_of="2025-02-14", source_url="https://example.invalid/source",
                    image_url="https://example.invalid/photo", image_source="https://example.invalid/source",
                    category="TEST", region="TEST", grams=200, length=12, width=10, height=3, stock_quantity=3)
        call("/api/seller", dict(item,sku="OCOP-SL-9999"),409)
        pid = call("/api/seller",item,201)["product"]["id"]
        path = "/api/products/"+str(pid)
        approval = "/api/management/products/"+str(pid)+"/approval"
        call(path,expected=404)
        call(path,dict(is_active=True),method="PATCH")
        assert not call(path)["product"]["payos"]
        confirm=dict(enabled=True,price=50000,stock=3,sku="TEST")
        call(approval,dict(confirm,price=1),409)
        assert call(approval,confirm)["product"]["payos"]
        adjust="/api/inventory/adjust"
        call(adjust,dict(product_id=pid,change_quantity=-4,reason="check"),409)
        call(adjust,dict(product_id=pid,change_quantity=1,reason="check"))
        assert not call(path)["product"]["payos"]
        assert len(call("/api/inventory/"+str(pid)+"/movements")["items"])==2
        call(path,dict(price=51000),method="PATCH")
        call(approval,confirm,409)
        confirm.update(price=51000,stock=4)
        call(approval,confirm)
        call(approval,dict(enabled=False))
        call(path,expected=404)
        call(approval,confirm)
        client, headers = customer, customer_headers
        call(approval,confirm,403)
        call("/api/cart/items", {"product_id":pid},409)
        call("/api/cart/items/"+str(product["id"]),method="DELETE")
        call("/api/cart/items", {"product_id":pid},201)
        call("/api/vouchers/validate",dict(code="MUALANH10"),422)
        body=dict(province="1",ward="1",expected_total=74000,recipient_name="Test",phone="0000000000",address="Test")
        call("/api/orders",body,409)
        body["accept_payos"]=True
        call("/api/orders",dict(body,expected_total=100),409)
        assert call("/api/shipping/quote",body)["fee"]==23000
        assert quote.call_args.args[1]["weight"]==200
        test=call("/api/orders",body,201)["order"]
        assert test["total"] == body["expected_total"]
        assert test["id"].startswith("FT-") and not test["demo"] and test["payment_provider"]=="payos"
        assert all(c.args[0]=="v2/shipping-order/fee" for c in quote.call_args_list)
        assert not bank.called
        client,headers=operator,operator_headers
        target="https://localhost/api/payments/payos/webhook"
        bank.return_value.webhooks.confirm.return_value.webhook_url=target
        assert call(webhook,{"url":"https://example.invalid/"})["confirmed"]
        bank.return_value.webhooks.confirm.assert_called_once_with(target)
        client,headers=customer,customer_headers
        link=bank.return_value.payment_requests.create.return_value
        link.amount,link.currency=test["total"],"VND"
        link.order_code=int(test["id"][3:],16)
        link.checkout_url="https://pay.payos.vn/mock"
        link.qr_code, link.payment_link_id="SCAN ONLY | NO PAYMENT | " + "0123456789" * 12, "test"
        req={"order_id":test["id"]}
        call("/api/payments/sandbox/session",req,409)
        for _ in range(2):
            qr = call("/api/payments/payos/session",req)["qr"]
            assert qr
            check_qr(qr, link.qr_code)
        bank.return_value.payment_requests.create.assert_called_once()
        assert bank.return_value.payment_requests.create.call_args.args[0].expired_at
        client,headers=operator,operator_headers
        report=call(dashboard+"?stage=live")
        assert report["count"]==1 and not report["orders"][0]["can_ship"]
        assert report["summary"]["received"]==0 and report["summary"]["pending"]==1
        status="/api/orders/"+test["id"]+"/status"
        call(status,{"status":"shipping"},409,"PATCH")
        call("/api/payments/payos/session",req,404)
        info=bank.return_value.payment_requests.get.return_value
        info.id,info.amount,info.order_code,info.status="test",74000,link.order_code,"PENDING"
        assert call("/api/payments/payos/check",req)["status"]=="PENDING"
        from types import SimpleNamespace
        call("/api/management/orders/"+test["id"]+"/action", {"action":"archive"})
        info.status,info.amount_paid,info.amount_remaining="PAID",74000,0
        info.transactions=[SimpleNamespace(reference="TEST",amount=74000)]
        for _ in range(2):
            assert call("/api/payments/payos/check",req)["status"]=="paid"
        call(status, {"status":"cancelled"}, 409, "PATCH")
        assert call(dashboard)["summary"]["received"]==74000
        for step in ("shipping","completed"):
            call(status,dict(status=step),method="PATCH")
        client,headers=customer,customer_headers
        call("/api/cart/items",dict(product_id=pid),201)
        expired=call("/api/orders",body,201)["order"]
        req=dict(order_id=expired["id"])
        link.order_code=info.order_code=int(expired["id"][3:],16)
        link.payment_link_id=info.id="expired"
        call("/api/payments/payos/session",req)
        info.status,info.transactions,info.amount_paid="EXPIRED",[],0
        call("/api/payments/payos/check",req)
        call("/api/payments/payos/check",req,409)
        assert call(path)["product"]["stock_quantity"]==3
        call("/api/cart/items",dict(product_id=pid),201)
        interrupted=call("/api/orders",body,201)["order"]
        req=dict(order_id=interrupted["id"])
        bank.return_value.payment_requests.create.side_effect=TimeoutError
        call("/api/payments/payos/session",req,503)
        call("/api/payments/payos/session",req,409)
        info.order_code=int(interrupted["id"][3:],16)
        info.id="timeout"
        call("/api/payments/payos/check",req)
        bank.return_value.payment_requests.get.assert_called_with(info.order_code)
        assert call(path)["product"]["stock_quantity"]==3
        client,headers=operator,operator_headers
        bulk = "/api/management/catalog/approval"
        rows = sorted([dict(id=p["id"], sku=p["sku"], name=p["name"], price=p["price"],
                            stock=p["stock"], unit=p["unit"])
                       for p in call(dashboard)["products"] if p["sample"]], key=lambda r:r["sku"])
        assert len(rows) == 87
        approval_data = dict(enabled=True, products=rows)
        client, headers = customer, customer_headers
        call(bulk, approval_data, 403)
        client, headers = operator, operator_headers
        call(bulk, dict(enabled=True, products=rows[:-1]), 409)
        call(bulk, dict(enabled=True, products=[dict(rows[0],price=1), *rows[1:]]), 409)
        assert call(bulk, approval_data)["approved"] == 87
        call(bulk, approval_data, 409)
        assert not call(stock_path)["sample"]
        catalog = [p for p in call("/api/products")["items"] if p["catalog"]]
        assert len(catalog) == 87 and all(p["payos"] and not p["demo"] for p in catalog)
        client, headers = customer, customer_headers
        quote.reset_mock()
        call("/api/cart/items", {"product_id": product["id"], "quantity": 1}, 201)
        call("/api/cart/items", {"product_id": pid}, 409)
        regional = dict(accept_payos=True, recipient_name="Test Buyer", phone="+84 900 000 000",
                        address="Test road", commune="Test ward", city="Test city",
                        region=rates[0]["region"], expected_total=product["price"]+15500)
        for rate in rates:
            assert call("/api/shipping/quote",dict(regional,region=rate["region"]))["fee"] == rate["fee"]
        call("/api/orders", dict(regional, phone="123"), 400)
        call("/api/orders", dict(regional, city=" "), 400)
        call("/api/orders", dict(regional, expected_total=1), 409)
        call("/api/orders", dict(regional, accept_payos=False), 409)
        order = call("/api/orders",regional,201)["order"]
        assert order["payment_provider"]=="payos" and order["total"]==regional["expected_total"]
        assert order["phone"]=="0900000000" and order["address"]=="Test road, Test ward, Test city"
        quote.assert_not_called()
        req = dict(order_id=order["id"])
        call("/api/payments/sandbox/session", req, 409)
        bank.return_value.payment_requests.create.side_effect = None
        link.order_code = int(order["id"][3:],16)
        link.amount = order["total"]
        link.payment_link_id = "catalog-test"
        payment = call("/api/payments/payos/session", req)
        assert payment["amount"] == order["total"]
        check_qr(payment["qr"], link.qr_code)
        client, headers = operator, operator_headers
        refund = "/api/orders/"+test["id"]+"/request"
        cancel = "/api/orders/"+order["id"]+"/request"
        manage = lambda code: "/api/management/orders/"+code+"/action"
        backup = "/api/management/orders/sample-backup"
        call(refund, dict(kind="refund",reason="test"),404)
        client, headers = customer, customer_headers
        call(manage(order["id"]), {"action":"archive"},403)
        call(backup,dict(ids=[oid],action="backup"),403)
        call(refund, dict(kind="cancel",reason="test"),409)
        call(refund, dict(kind="refund",reason="test"),201)
        call(refund, dict(kind="refund",reason="test"),409)
        call(cancel, dict(kind="cancel",reason="test"),201)
        call("/api/payments/payos/session", req,409)
        client, headers = operator, operator_headers
        assert call(dashboard+"?stage=requests")["count"]==2
        call(manage(order["id"]),{"action":"approve"},409)
        call(manage(order["id"]),{"action":"reject"})
        call(manage(test["id"]),{"action":"reject"})
        call(manage(test["id"]),{"action":"archive"})
        assert call(dashboard)["summary"]["received"]==0
        assert call(dashboard+"?stage=archived")["count"]==1
        call(manage(test["id"]),{"action":"restore"})
        assert call(dashboard)["summary"]["received"]==74000
        call(backup,dict(ids=[test["id"]],action="backup"),400)
        snapshot=call(backup,dict(ids=[oid],action="backup"))
        assert snapshot["kiet_demo_reviews"] and snapshot["kiet_demo_order_items"]
        import hashlib, json
        digest=hashlib.sha256(json.dumps(snapshot,ensure_ascii=False,sort_keys=True).encode()).hexdigest()
        call(backup,dict(ids=[oid],action="purge",backup_sha256="bad"),409)
        assert call(backup,dict(ids=[oid],action="purge",backup_sha256=digest))["deleted"]==1
        for row in call(dashboard)["orders"]:
            call(manage(row["id"]),{"action":"archive"})
        assert not any(call(dashboard)["summary"].values())
        assert call("/khoa/api/dashboard")["totals"]["orders"]==0
        client, headers = customer, customer_headers
        call(refund,dict(kind="refund",reason="returned"),201)
        client, headers = operator, operator_headers
        call(manage(test["id"]),{"action":"approve"})
        reviewed=call("/api/orders/"+test["id"])["order"]
        assert reviewed["service"]["state"]=="refund_due" and reviewed["payment_status"]=="paid"
        call(sample, {"enabled":False})
        assert not call("/api/products/"+str(product["id"]), expected=404).get("product")
    call("/api/auth/logout", {})
    call(dashboard, expected=401)
    with commerce.app.app_context():
        commerce.db.engine.dispose()


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--scan", action="store_true", help="Check two saved QR images offline and exit")
    modes.add_argument("--scan-payments", action="store_true", help="Decode mocked checkout QR during MySQL tests")
    if parser.parse_args().scan:
        scan_evidence()
        sys.exit(0)

    import pymysql
    from werkzeug.security import generate_password_hash
    staff_password = secrets.token_urlsafe(24)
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
                            REPORT_MANAGER_PASSWORD_HASH=generate_password_hash(staff_password),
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
