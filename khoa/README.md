# Khoa: Traceability, QR & Analytics MVP

This self-contained Flask/SQLite module delivers the batch traceability, QR, demo data, event capture, and interactive dashboard assigned to Khoa. It is a project MVP with simulated history, not a production certification or a verified supply-chain record. The module is isolated until the team agrees on a shared application stack and API contract.

## Run locally

From this directory, use Python 3.10+:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
$env:KHOA_ADMIN_TOKEN = "replace-with-a-long-random-local-token"
python app.py
```

Open `http://127.0.0.1:5000`. On first run, SQLite schema and deterministic synthetic records are created at `data/farm_traceability.sqlite3`. The seed contains 75 products, 75 batches (4 timeline entries each), and 320 simulated orders over 180 days. Delete the ignored database file to reseed. Before making product labels for a real deployment, set `PUBLIC_BASE_URL` to a stable, externally reachable HTTPS origin; never print the localhost development URL.

## Features and data model

- Public `/trace/<batch_id>` record with product, farm, region, planting/harvest/packing/expiry dates, status, and chronological grower activity log. Unknown IDs return 404; recalled and expired status is explicit. No private data is encoded in QR.
- Scannable traceability QR SVG at `/api/batches/<batch_id>/qr.svg` (pure Python; the code contains only a public trace URL). This is deliberately distinct from VietQR, which is a payment QR and belongs in the checkout/payment flow, not on the traceability label.
- Token-protected batch creation, activity updates, and status changes. Send `X-Admin-Token: <KHOA_ADMIN_TOKEN>`. Batch inputs validate required fields, dates, and product references.
- SQLite entities: `products`, `batches`, `batch_logs`, `orders`, `order_items`, and `events`. Foreign keys connect products, lots, orders, and purchased items. All generated records carry `is_simulated=1`; events captured by `/api/events` carry `is_simulated=0`.
- Dashboard at `/` with date/category/channel filters; revenue and order KPIs; revenue by month; category, article, and product views; order status; safety signals; an expiry gauge; regional Leaflet map; and content funnel. Click a revenue month or map marker for order drill-down. Dashboard APIs query SQLite.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Readiness and seed counts |
| GET | `/api/products` | Product list for UI integration |
| GET | `/api/batches` | Batch list and QR link metadata |
| GET | `/api/batches/<id>/qr.svg` | Unique QR image for public trace URL |
| POST | `/api/batches` | Create a batch; admin token required |
| POST | `/api/batches/<id>/logs` | Append a real batch log; admin token required |
| PATCH | `/api/batches/<id>/status` | Set `active`, `recalled`, or `expired`; admin token required |
| POST | `/api/events` | Record an allowlisted web event as real activity |
| POST | `/api/operations` | Record payment/login/cancel/click incident; admin token required |
| GET | `/api/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD&category=all&channel=all` | Dashboard aggregates |
| GET | `/api/dashboard/orders?...` | Up to 100 matching orders for drill-down |

Events accepted: `page_view`, `product_view`, `add_to_cart`, `begin_checkout`, `purchase`, `click_share`. Optional context includes `product_id`, `batch_id`, `order_id`, `article_id`, `utm_source`, `utm_campaign`, `device_type`, and `region`.

## Metric definitions and limitations

- Revenue and average order value include `completed` orders only. Total orders includes every status. Category/article values are grouped from synthetic order records; the article mapping is illustrative attribution, not causal evidence.
- Safety signals are stored in `risk_events`; seeded incidents are simulated and records submitted through `/api/operations` are real. The dashboard keeps these series distinct.
- The map locates orders by region using representative product coordinates, not customer addresses. Expiry KPI counts all batches expiring within the next 30 days.
- Funnel history is generated from simulated events; new browser events are stored separately and shown separately. Seeded data are clearly marked and must not be presented as real sales or organic certification.
- This demo token guard is a bridge until it is connected to the team's account/role system. Use HTTPS and a strong secret outside localhost. Do not expose the development server publicly.

## Integration notes

Ask Kiệt to map `products`/`batches` to the shared catalog and inventory IDs and replace the standalone admin-token gate with the agreed role middleware. The dashboard reads the module's SQLite database directly; replace the repository layer with the shared database connection after schema agreement. Frontend event payload names follow the assignment. Keep migrations and event field names versioned when merging into the group app.
