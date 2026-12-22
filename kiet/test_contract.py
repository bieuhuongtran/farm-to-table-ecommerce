"""Check payment transitions and API boundaries without creating business records."""
import unittest
from unittest.mock import patch
import os
from app import app, can_pay, sandbox_result, shipping_fee


class ContractTests(unittest.TestCase):
    def test_payment_states(self):
        self.assertTrue(can_pay("pending_payment", "unpaid"))
        for status in ("cancelled", "completed", "processing", "shipping"):
            self.assertFalse(can_pay(status, "unpaid"))
        self.assertFalse(can_pay("pending_payment", "paid"))

    def test_sandbox_outcomes(self):
        paid, status = sandbox_result("success")
        self.assertEqual((paid, status), ("paid", "processing"))
        self.assertFalse(can_pay(status, paid))
        failed, status = sandbox_result("failed")
        self.assertEqual((failed, status), ("failed", "payment_failed"))
        self.assertTrue(can_pay(status, failed))
        with self.assertRaises(ValueError):
            sandbox_result(None)

    def test_read_apis(self):
        client = app.test_client()
        for endpoint in ("shipping", "vouchers", "flash-sales", "products"):
            response = client.get("/api/" + endpoint)
            self.assertEqual(response.status_code, 200)
            self.assertIsInstance(response.json["items"], list)

    def test_write_access(self):
        client = app.test_client()
        for endpoint in ("session", "confirm"):
            self.assertEqual(client.post("/api/payments/sandbox/" + endpoint).status_code, 401)
        for endpoint in ("image", "flash-sale"):
            self.assertEqual(client.put("/api/products/0/" + endpoint).status_code, 401)
        self.assertEqual(client.post("/api/events", json={"event_name":"purchase"}).status_code, 400)

    @patch.dict(os.environ, {"SHIPPING_RATES_JSON": "{}"})
    def test_missing_rates(self):
        with self.assertRaises(ValueError):
            shipping_fee(None)
        self.assertEqual(app.test_client().get("/api/shipping").json["items"], [])


if __name__ == "__main__":
    unittest.main()
