# Khoa: Traceability and Analytics

This module uses MySQL 8/InnoDB by default with `utf8mb4`, SQLAlchemy, and PyMySQL. It creates **tables inside a pre-created MySQL database**; it does not create a database or connect to an existing remote database unless its connection settings are supplied. Tables are namespaced with `khoa_` to avoid colliding with Kiệt's product/order tables. Local SQLite is available only as an explicit development option.

## Source data and provenance

- Source: [Son La Open Data Portal — OCOP product dataset](https://data.sonla.gov.vn/iframe/detail_data/du-lieu-cac-san-pham-ocop). The page names the Department of Agriculture and Environment as provider and shows 14 February 2025 as its last update.
- `data/ocop_sonla_public.csv` contains five food product records visible in the public table: honey, coffee powder, coffee husk tea, chẩm chéo, and smoked buffalo. Producer/address, source URL, and source date are preserved. The source provides no price, retail category, lot, or cultivation log, so those fields remain empty.
- The portal lists 216 records and documents a Basic-authenticated API. An unauthenticated request returned 401, so the remaining records are not imported. Obtain an authorized export or API account to expand the catalogue.
- No sales, batches, farm logs, web history, or security incidents are generated. Their tables start empty. Dashboard metrics remain zero until the authorized MySQL database receives actual records/events.
- An OCOP listing does not establish organic certification or current product status; verify these with the producer before commercial claims.

## Configure MySQL

The target MySQL database must already exist. Put its connection details in an untracked `.env` or a secret manager; create a least-privilege account with `CREATE`, `SELECT`, `INSERT`, and `UPDATE` on that database. Never commit credentials.

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Set actual DB_HOST, DB_NAME, DB_USER, DB_PASSWORD and KHOA_ADMIN_TOKEN in .env
python app.py
```

On the first request, the app creates only the `khoa_*` tables and imports the five source-backed product rows if `khoa_products` is empty. It does not drop or migrate tables. Review `schema.mysql.sql` before granting `CREATE` on a managed database. If local-only work is needed, set `DB_ENGINE=sqlite` and `DATABASE_PATH=data/local.sqlite3`; do not confuse that file with your managed database.

To connect to your MySQL instance, this workspace still needs the host/port, database name, and an account configured via the protected environment. No MySQL service/client or target connection was available here, so table creation against your server has not yet been run.

## Khoa scope status

| Requirement | Current state |
|---|---|
| Supplier/product schema and source attribution | Implemented for the five public OCOP records; the portal API's other 211 records require authorized access. |
| Batch and cultivation logs | MySQL schema, create-batch, batch field update, append-log, and status APIs exist; **actual batch data, log correction/history, and actor audit are missing**. |
| QR trace page | Implemented; codes point to public HTTPS trace URLs when `PUBLIC_BASE_URL` is configured. No real batch means no QR is issued. |
| 50–100 products; 200–500 orders over 3–6 months | **Not met**: only five source rows are accessible; no authorized transaction source is connected. No rows are fabricated. |
| Event/UTM capture | API and page/product view capture exist. Hương's frontend and Kiệt's transaction/payment events are not integrated. Browser events are requests, not verified unique humans. |
| Dashboard | Nine interactive views and filters are implemented. With no actual orders, batches, or incidents, the charts show no business data; not ready for an evidence-based demo. |
| MySQL deployment | MySQL default, schema, UTF-8, namespaced tables and connection settings are implemented. **Not verified against a running MySQL server**; the managed server connection is still required. |
| Metric reconciliation/insights | **Pending**: document source-to-dashboard reconciliation and provide evidence-based insights after authorized orders/batches are connected. |

## Tables and API

Namespaced tables are defined in [`schema.mysql.sql`](schema.mysql.sql): `khoa_products`, `khoa_batches`, `khoa_batch_logs`, `khoa_orders`, `khoa_order_items`, `khoa_events`, and `khoa_risk_events`. Foreign keys link batches to products and order items to order/product/batch records. Dashboard metrics use completed-order revenue, completed order count/AOV, date/category/channel filters, and batch expiry dates. The order map requires actual order latitude/longitude; it does not infer customer location from producer coordinates. API routes include `GET /api/health`, `GET /api/products`, `GET /api/batches`, `GET /api/dashboard`, `POST /api/events`, and token-protected batch/operation writes. `purchase` is not accepted from anonymous browser events; payment-confirmed events must come from the trusted transaction service.

QR here is for traceability, not payment. VietQR belongs in checkout. Real printed codes need a stable public HTTPS `PUBLIC_BASE_URL` and a batch record whose details were provided by the responsible producer.

## Integration dependencies

The module currently has its own namespaced catalog/order tables. To analyze real orders, Kiệt must provide the MySQL schema/view or a read-only mapping from the commerce order/order-item tables; copying orders into a duplicate table without a defined sync would be unsafe. The national traceability system and the Son La API both require authorized access for detailed records. Supply authorized exports/credentials through a secure channel; do not send secrets in Git or chat.

## Handoff audit

The module is an implemented MVP, not a completed production handoff. Local SQLite smoke checks cover page/API availability and empty-data behavior; the QR endpoint returns 404 for an unknown batch. The MySQL DDL and connection path are present, but were not exercised because no authorized server settings or MySQL service were available in this workspace. No database has been created on the owner's server.

Still required for acceptance: connect to the owner's MySQL database; agree with Kiệt on commerce order/event schemas; import authorized product and transaction data; enter producer-sourced batches/logs; reconcile dashboard totals against source rows; capture responsive/Lighthouse and demo evidence; and run integration/security checks. The current five catalog rows and zero transaction/batch rows cannot satisfy the planned 50–100 product and historical dashboard demonstration. That is an access/data dependency, not a reason to fabricate records.
