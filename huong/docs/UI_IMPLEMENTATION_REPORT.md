# UI implementation report

## Completed

- Reworked the visual system around local Vietnamese-capable Lora and Be Vietnam Pro fonts, reusable color/spacing tokens, responsive layout rules, and line-icon fallback artwork.
- Added catalog minimum/maximum price filters, active filter summary, clear-filter action, URL retention, and coverage for range filtering.
- Added a read-only `/tai-khoan` profile view, account navigation, order search/status filters, order detail facts and lines, backend-driven status timeline, and a trace link only when an order item has a returned batch ID.
- Grouped seller listing fields and added image preview. Added Kiet admin forms for voucher creation, Flash Sale setup/disable, product image/source URL updates, and confirmed cancellation.
- Added product QR display/download and an opt-in camera QR scanner with manual lookup, same-origin destination checks, and camera stream cleanup on exit.
- Added tracking for a source OCOP route only when its record carries a valid numeric Kiet product mapping. It does not send duplicate route views on rerender.
- Improved screen-specific typography, spacing, form sizes, mobile layouts and admin table overflow handling.

## Endpoint integrations used by the new UI

- Kiet: `GET /api/auth/me`; `GET /api/orders?mine=1`; `GET /api/orders/{id}`; `PATCH /api/orders/{id}/status`; `GET/POST /api/vouchers`; `GET /api/flash-sales`; `PUT /api/products/{id}/flash-sale`; `PUT /api/products/{id}/image`; `GET/POST /api/seller`.
- Khoa public read: `GET /khoa/api/products`; `GET /khoa/api/batches`; product and batch QR SVG routes.
- Existing commerce routes for cart, shipping, checkout, payment, review and event reporting remain connected through `api.mjs`.

## Files changed

- `index.html`, `server.mjs`, `src/app.mjs`, `src/api.mjs`, `src/core.mjs`, `src/management.mjs`, `src/styles.css`.
- `test/core.test.mjs`, `test/browser-smoke.mjs`.
- `assets/fonts/` WOFF2 files and their OFL licenses.
- `docs/UI_BACKEND_AUDIT.md`, `docs/UI_DESIGN_SYSTEM.md`, `docs/UI_IMPLEMENTATION_REPORT.md`, `docs/UI_TEST_REPORT.md`.
- Browser screenshots and JSON smoke results in `evidence/ui-final/`.

No Kiet/Khoa source, backend schema, or backend business logic was modified.

## Screenshot handoff

Captured real accessible screens: 01–10, 15, 17–19, 29 and 30. The checkout images show the actual guest guard because no customer account was available.

Blocked screenshots: 11–14 (authenticated payment and order states), 16 (no batch exists in the isolated Khoa database), 20 (profile requires a signed-in customer), and 21–28 (seller/admin/analytics routes require authorized roles or Khoa server-side admin access). No replacement images or fake records were created. Exact evidence status and filenames are in `UI_TEST_REPORT.md`.

## Follow-up needed from Kiet and Khoa

- Kiet: provide an authorized disposable customer and admin/staff test setup for authenticated order/payment and voucher/Flash Sale/image/cancellation browser checks. Confirm any remaining profile/password endpoints if those flows are expected.
- Khoa: provide a server-authorized browser integration for batch management and an approved test batch dataset if batch timeline screenshots are required. Do not pass `KHOA_ADMIN_TOKEN` to the Huong browser.
- Product listing pagination and producer filters need backend query support before Huong can offer authoritative versions of those filters.

No production deployment, live payOS transaction, GHN shipment, or merge was performed.
