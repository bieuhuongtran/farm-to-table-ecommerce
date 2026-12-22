> Báo cáo trước khi tích hợp. Xem [kết quả hiện tại](../../docs/TEAM_HANDOFF.md).

# API integration status — Hương

Updated: 2026-12-21. Observed on localhost with the Kiet and Khoa Flask modules running on SQLite. This is direct local verification, not production or shared-staging verification.

## Kiet commerce API

Base path in the browser: `/api` through the same-origin frontend proxy to `127.0.0.1:5001`.

| Method and route | Frontend use | Live result |
|---|---|---|
| `GET /api/health` | Service check | HTTP 200, SQLite, status `ok` |
| `GET /api/integrations/khoa/contract` | Event and trace contract discovery | HTTP 200; backend advertises all six event names and server-side purchase policy |
| `GET /api/products?q=&category=` | Catalog/search | HTTP 200, `{items: [], count: 0}` |
| `GET /api/products/{id}` | Product detail | Adapter present; no real Kiet product ID available to validate a success response |
| `POST /api/auth/register` | Registration | HTTP 201 and session cookie; temporary test identity removed after verification |
| `POST /api/auth/login` | Login | HTTP 200 and session cookie |
| `GET /api/auth/me` | Session restore and CSRF token | HTTP 200 with authenticated session; HTTP 401 without a session |
| `POST /api/auth/logout` | Session logout | HTTP 200 with valid `X-CSRF-Token`; subsequent `/auth/me` HTTP 401 |
| `GET /api/cart` | Account cart | HTTP 401 without a session |
| `POST /api/cart/items` | Add to cart | Missing CSRF returns HTTP 403. Valid CSRF reached product validation and returned HTTP 404 for a deliberately nonexistent product; no cart row was added. |
| `PATCH/DELETE /api/cart/items/{product_id}` | Quantity and removal | Adapter present; no positive cart item exists to test |
| `POST /api/vouchers/validate` | Voucher validation | Adapter present; no public voucher list or confirmed code is available |
| `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}` | Order creation and tracking | Adapters present; no order created; end-to-end checkout blocked by empty Kiet catalog |
| `POST /api/payments/sandbox/session`, `POST /api/payments/sandbox/confirm` | Internal sandbox payment flow | Adapters present; not executed because no real cart/order was available |
| `POST /api/events` | Browser funnel event adapter | Browser `purchase` was rejected with HTTP 400. Backend contract says only the server writes purchase after successful sandbox confirmation or trusted payment confirmation. |

## Khoa traceability API

Base path in the browser: `/khoa` through the same-origin frontend proxy to `127.0.0.1:5000`.

| Method and route | Frontend use | Live result |
|---|---|---|
| `GET /khoa/api/health` | Service/data check | HTTP 200; SQLite, 5 source-backed products, 0 batches, 0 events |
| `GET /khoa/api/products` | Public source product records | HTTP 200; 5 rows, source says Son La OCOP open-data portal snapshot |
| `GET /khoa/api/batches` | Exact batch lookup | HTTP 200; 0 rows |
| `GET /khoa/api/batches/{batch_id}/qr.svg` | QR for existing batch | Unknown test ID returned HTTP 404; no QR was fabricated |
| `GET /khoa/trace/{batch_id}` | Khoa-rendered trace detail | Adapter link present; a valid batch is unavailable for a positive live test |

## Request, session, and attribution rules

- Frontend API calls use same-origin `credentials: include`. Kiet session cookies therefore pass through the local proxy.
- Authenticated writes send `X-CSRF-Token` from `/api/auth/me`; live checks confirmed 403 without the token and successful CSRF validation with it.
- Browser-allowed events are `page_view`, `product_view`, and `click_share`. Kiet records `add_to_cart` in its cart transaction. Kiet records `begin_checkout` on successful order creation. The browser endpoint rejects both `begin_checkout` and `purchase`; purchase is recorded by Kiet after confirmed payment only.
- `utm_source` and `utm_campaign` are sent when supported. `utm_medium` is retained in frontend session attribution and share URLs, but Kiet has no corresponding persisted field in the current event/order contract.
- Product IDs differ between Kiet (numeric) and Khoa (string). The frontend does not join them by name or invent a mapping.

## Coordination needed

1. **Kiệt:** supply verified Kiet product data and image fields, and confirm whether Khoa source products should be linked through a maintained ID mapping.
2. **Kiệt:** add a supported `utm_medium` field if it must be reported with orders/events.
3. **Kiệt:** provide a real staging catalog and payment callback/test policy to validate add-to-cart, voucher, order, payment, purchase, and tracking end to end.
4. **Khoa:** provide a real batch with trace logs and confirm QR `PUBLIC_BASE_URL` points to the deployed frontend route.
5. **Both:** provide shared HTTPS staging URLs and deployment cookie/CORS/CSRF configuration. The current local test uses isolated SQLite databases and development proxy ports.
