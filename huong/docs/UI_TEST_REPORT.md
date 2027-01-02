# UI test report

Run date: 2027-01-02. Browser evidence was generated against local services backed by disposable SQLite databases.

## Results

- `npm test`: PASS, 6 tests. Includes price-range filtering, Vietnamese/diacritic-insensitive OCOP search, event restrictions and image/source credits.
- `npm run build`: PASS with `PUBLIC_SITE_URL=http://127.0.0.1:4173`; generated canonical URLs and sitemap for the local smoke origin.
- `npm run test:browser`: PASS, 30 assertions, 0 failures. Covered nine required viewport sizes, local font loading, canonical/sitemap, assets, mobile navigation, catalog search and filters, OCOP detail/QR, guest guards, auth forms, account guard, blog, promotion empty state, unknown QR, camera opt-in, and loading/API error states. Full result data is in `evidence/ui-final/browser-smoke.json`.
- Local source services: Kiet health responded successfully with an empty commerce catalog; Khoa health responded with 87 source-backed OCOP products and zero batches. The screenshot product/QR check used the real API record `OCOP-SL-0035`.
- Syntax and whitespace checks: `node --check` passed for `src/app.mjs`, `src/api.mjs`, `src/core.mjs`, `src/management.mjs` and `test/browser-smoke.mjs`; `git diff --check` passed.

## Screenshots

`evidence/ui-final/` contains real captures:

| File(s) | Screen |
|---|---|
| `01-home-desktop.png`, `02-home-mobile.png` | Home at desktop and mobile |
| `03-catalog.png`, `06-search-filter.png` | Catalog and query/filter result |
| `04-product-detail.png`, `05-product-qr.png` | Source-backed OCOP detail and product QR |
| `07-login.png`, `08-register.png` | Auth forms |
| `09-cart.png`, `10-checkout.png`, `30-responsive-checkout.png` | Guest cart/checkout guards at desktop and mobile |
| `15-traceability.png` | OCOP trace view; page states that no batch was verified |
| `17-blog.png`, `18-blog-detail.png` | Editorial listing and article |
| `19-flash-sale.png` | Public promotion page with backend empty state |
| `29-mobile-menu.png` | Open mobile navigation |
| `trace-unknown-batch-1366x768.png` | Unknown batch response |
| `loading-api-1366x768.png`, `error-api-blocked-1366x768.png` | Loading and retryable API failure states |

The JSON result file records every browser assertion. The 9 home viewport checks covered 320×568, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900 and 1920×1080; all asserted no horizontal page overflow.

## Blocked or not measured

- Screens 11–14, 20–28: no authorized customer/admin/seller session was available. Payment, order-detail data, voucher creation, Flash Sale mutation, image mutation and order cancellation were not submitted.
- Screen 16: the disposable Khoa service contained zero batches. No batch or timeline was fabricated.
- Camera hardware scan: the browser test confirmed no camera is opened on page load and the manual input exists. Physical device permission and decode were not available in headless Chrome.
- Lighthouse: no Lighthouse package or executable is installed in the local project environment, so performance, accessibility, best-practices and SEO scores were not measured. No target score is claimed.
- Live payOS, GHN shipment creation, MySQL deployment and production behavior were not exercised.
