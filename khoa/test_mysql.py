"""Read-only checks against the configured MySQL database and Kiệt views."""
import csv
import unittest

from app import ADMIN_TOKEN, ROOT, app, connect, DB_ENGINE, KIET


class Handoff(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if DB_ENGINE != "mysql" or not KIET or not ADMIN_TOKEN:
            raise RuntimeError("Configure MySQL, DASHBOARD_SOURCE=kiet and KHOA_ADMIN_TOKEN")
        cls.client = app.test_client()
        cls.auth = {"X-Admin-Token": ADMIN_TOKEN}

    def test_catalog(self):
        with (ROOT / "data/ocop_sonla_public.csv").open(encoding="utf8", newline="") as f:
            source = list(csv.DictReader(f))
        self.assertTrue(50 <= len(source) <= 100)
        self.assertEqual(len(source), len({r["id"] for r in source}))
        self.assertEqual(len(source), len({(r["name"], r["producer"]) for r in source}))
        items = {r["id"]: r for r in self.client.get("/api/products").json["items"]}
        for r in source:
            item = items[r["id"]]
            self.assertEqual((item["name"], item["producer_name"], item["source_url"]),
                             (r["name"], r["producer"], r["source_url"]))

    def test_mapping(self):
        self.assertEqual(self.client.get("/api/product-mappings").status_code, 403)
        result = self.client.get("/api/product-mappings", headers=self.auth)
        self.assertEqual(result.status_code, 200)
        self.assertIn("unmapped", result.json)

    def test_trace(self):
        self.assertEqual(self.client.post("/api/batches", json={}, headers=self.auth).status_code, 400)
        self.assertEqual(self.client.get("/api/batches/!invalid/qr.svg").status_code, 404)
        for row in self.client.get("/api/batches").json["items"]:
            self.assertEqual(self.client.get("/trace/" + row["id"]).status_code, 200)
            self.assertEqual(self.client.get("/api/batches/" + row["id"] + "/qr.svg").mimetype, "image/svg+xml")

    def test_dashboard(self):
        data = self.client.get("/api/dashboard").json
        dates = (data["filters"]["from"], data["filters"]["to"])
        with connect() as con:
            actual = con.execute("""SELECT COUNT(*),COALESCE(SUM(IF(status='completed'
                AND payment_status='paid',total,0)),0) FROM kiet_dashboard_orders_v
                WHERE DATE(ordered_at) BETWEEN ? AND ?""", dates).fetchone()
            self.assertEqual(actual[0], data["totals"]["orders"])
            self.assertEqual(actual[1], data["totals"]["revenue"])
            views = con.execute("""SELECT COUNT(*) FROM kiet_dashboard_events_v
                WHERE event_name='page_view' AND DATE(happened_at) BETWEEN ? AND ?""", dates).fetchone()[0]
            self.assertEqual(views, data["funnel"].get("page_view", 0))
        for path in ("/api/dashboard", "/api/dashboard/orders"):
            self.assertEqual(self.client.get(path + "?from=invalid").status_code, 400)
            self.assertEqual(self.client.get(path + "?category=unknown&channel=facebook").status_code, 200)
        self.assertEqual(self.client.get("/api/dashboard/orders?completed=1&product_id=0&article_id=&status=completed").status_code, 200)
        self.assertEqual(self.client.post("/api/events", json={"event_name": "purchase"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
