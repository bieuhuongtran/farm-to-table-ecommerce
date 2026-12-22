# Frontend progress — Hương

Updated: 2026-12-21. Branch: `feature/huong-frontend`.

## Completed in this phase

- Built the frontend with Node.js 26.15.1 and npm 11.21.3. This portable Node runtime is under ignored `huong/.tools/`; system PATH still has no `node` or `npm`. The project declares no npm dependencies and has no lockfile, so there was nothing to install with `npm ci`.
- Ran the Node test suite: 4/4 PASS. Ran a real Chrome headless browser smoke suite at 375x812, 390x844, 768x1024, 1366x768, and 1920x1080: 20/20 PASS.
- Added original locally served WebP illustrations and responsive `srcset` variants. The images are explicitly illustrative and do not identify suppliers, farms, products, batches, certificates, or customer reviews.
- Added canonical metadata, Open Graph basics, `robots.txt`, a build-time sitemap, and three static SEO article pages. A production HTTPS origin must be supplied through `PUBLIC_SITE_URL` when building for deployment.
- Added a retryable API error state and verified loading, empty, and error views in the browser. The current Kiet catalog is empty, so product cards and a real purchase cannot be exercised with backend data.
- Added a one-hour cache lifetime for static assets served by the local Node server. HTML remains uncached.

## Current page coverage

| Route | Frontend coverage | Live data state |
|---|---|---|
| `/` | Hero, API-backed catalog state, trace link, editorial cards | Kiet returns 0 products; empty state shown |
| `/san-pham` | Search, category and sort controls, loading/error/empty views | Query tested against empty Kiet catalog |
| `/san-pham/:id` | Product detail adapter | No Kiet product ID is available for a positive detail test |
| `/trace/:batchId`, `/truy-xuat/:batchId` | Exact batch lookup and unverified/empty state | Khoa has 0 batches; unknown QR response is HTTP 404 |
| `/gio-hang`, `/thanh-toan` | Guest guard and authenticated API adapters | Guest guard tested; checkout cannot run without a real product and cart |
| `/dang-nhap`, `/dang-ky` | Responsive forms and backend session adapters | Registration, login, session restore, CSRF and logout tested with a temporary local test identity; identity removed afterward |
| `/don-hang` | Account order tracking adapter | No test order was created |
| `/blog`, `/blog/:slug` | Three static SEO articles, local responsive images, metadata, share control | Browser tested |
| `/uu-dai` | Flash Sale and voucher adapter with empty state | No public campaign/voucher data is available; no fake offer is shown |

## Remaining work

- Kiet: provide verified product rows and images, public voucher/campaign data if wanted, and a shared staging database/domain before product detail, cart, order, and successful payment can be tested end to end.
- Khoa: provide a real linked batch and trace log, plus an agreed Kiet-product-to-Khoa-product mapping. Current Khoa products cannot be assumed to map to Kiet commerce IDs.
- Deployment owner: set the public HTTPS `PUBLIC_SITE_URL`, backend origins, and production proxy/session configuration. Local HTTP testing does not prove production cookie, HTTPS, payment, or deployment behavior.
- Kiet: persist `utm_medium` if campaign reporting needs it. The frontend retains it in its own attribution context; current Kiet event/order API stores `utm_source` and `utm_campaign` only.

## Evidence

- Browser results and viewport captures: [`../evidence/screenshots/`](../evidence/screenshots/)
- Live HTTP/session/CSRF results: [`../evidence/api-smoke.json`](../evidence/api-smoke.json)
- Lighthouse HTML/JSON reports: [`../evidence/lighthouse/`](../evidence/lighthouse/)
- Generated image notes: [`ASSET_SOURCES.md`](ASSET_SOURCES.md)
