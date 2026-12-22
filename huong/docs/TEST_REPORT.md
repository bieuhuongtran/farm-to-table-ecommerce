> Báo cáo trước khi tích hợp. Xem [kết quả hiện tại](../../docs/TEAM_HANDOFF.md).

# Frontend and integration test report

Date: 2026-12-21

Branch: `feature/huong-frontend`

Frontend: `http://127.0.0.1:4173`

Browser: Google Chrome 159.0.8154.108, headless via Chrome DevTools Protocol
Node.js: 26.15.1; npm: 11.21.3 (portable runtime under ignored `huong/.tools/`)

## Result summary

- Unit tests: **4 PASS, 0 FAIL**.
- Real-browser smoke tests: **20 PASS, 0 FAIL**.
- Live API/session/CSRF checks: **15 PASS, 0 FAIL**.
- Overall: **39 PASS, 0 FAIL, 1 BLOCKED**. The blocked case is a successful order/payment end-to-end run: Kiet currently returns zero commerce products, so no real cart/order can be made without inventing business data.
- `npm run build`: **PASS**. `npm test`: **PASS**. `npm run test:browser`: **PASS**.

The repository has no `package-lock.json` and declares no npm dependencies. No dependency install was needed. Node/npm are not available from the system PATH; commands in this verification used the project-local portable runtime.

## Unit tests

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Browser event allow list | Only browser-approved events are accepted; browser purchase and begin-checkout payloads are rejected | Allow list passed; both restricted payloads returned `null` | PASS |
| UTM context | Update provided source/medium/campaign and retain omitted values | Source, medium and campaign behavior passed | PASS |
| Catalog filtering | Case-insensitive query, category, stock and sort work | All assertions passed on local fixtures | PASS |
| Display helpers | Vietnamese formatting, status labels and HTML escaping work | All assertions passed | PASS |

## Browser checks

Each home viewport test captured a real Chrome screenshot and checked the rendered heading, live empty state, image load and no horizontal overflow.

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Home 375x812 | Responsive layout, no horizontal overflow, live catalog state | Rendered; local hero image loaded; no horizontal overflow | PASS |
| Home 390x844 | Responsive layout, no horizontal overflow, live catalog state | Rendered; local hero image loaded; no horizontal overflow | PASS |
| Home 768x1024 | Responsive layout, no horizontal overflow, live catalog state | Rendered; local hero image loaded; no horizontal overflow | PASS |
| Home 1366x768 | Responsive layout, no horizontal overflow, live catalog state | Rendered; local hero image loaded; no horizontal overflow | PASS |
| Home 1920x1080 | Responsive layout, no horizontal overflow, live catalog state | Rendered; local hero image loaded; no horizontal overflow | PASS |
| Canonical, robots and sitemap | Local canonical and sitemap routes use appropriate response types | Canonical points to localhost; `robots.txt` HTTP 200 `text/plain`; `sitemap.xml` HTTP 200 `application/xml` | PASS |
| Local image headers | WebP asset is served with correct content type and cache policy | HTTP 200, `image/webp`, `public, max-age=3600` | PASS |
| Mobile navigation | Menu button opens navigation | Navigation became visible | PASS |
| Catalog search | Search updates route query and shows API result | `?q=rau+xanh`; empty state matches live Kiet response | PASS |
| Guest cart | Guest sees authentication guard | Sign-in prompt shown | PASS |
| Guest checkout | Guest cannot create an order | Checkout guard shown; no order request was made | PASS |
| Login form | Email/password fields and required validation | Fields present; empty form invalid | PASS |
| Registration form | Name/email/password fields and password minimum | Three inputs present; password minimum is 8 | PASS |
| Blog listing | Three editorial cards render | 3 cards rendered | PASS |
| Blog images | Accessible alt text, lazy loading and local asset decode | All three local responsive WebP candidates decoded and use `loading=lazy` | PASS |
| SEO article | Article body, metadata and share control render | Article has 5 paragraphs, description, canonical and share button | PASS |
| Promotion landing | No unconfigured prices, voucher or fake countdown | Empty campaign state shown | PASS |
| Unknown QR trace | Unknown batch is visibly unverified; QR API remains authoritative | Frontend empty state; Khoa QR endpoint HTTP 404 | PASS |
| Loading state | Held product request leaves loading UI visible | Loading UI visible while request was paused | PASS |
| API error state | Blocked product request shows retry action | Retryable error state shown after intentionally blocking API request | PASS |

Screenshots: [`../evidence/screenshots/`](../evidence/screenshots/). Machine-readable results: [`../evidence/screenshots/browser-smoke.json`](../evidence/screenshots/browser-smoke.json).

## Live API checks

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Kiet health | Running API responds | HTTP 200, SQLite, `status=ok` | PASS |
| Kiet integration contract | Backend exposes current purchase/event policy | HTTP 200; purchase is server-side after confirmation | PASS |
| Kiet catalog | Read API returns current catalog | HTTP 200, 0 products | PASS |
| Guest session endpoint | No session returns unauthorized | `/api/auth/me` HTTP 401 | PASS |
| Guest cart endpoint | No session returns unauthorized | `/api/cart` HTTP 401 | PASS |
| Khoa health | Running API reports data counts | HTTP 200, 5 products, 0 batches, 0 events | PASS |
| Khoa public products | Public source data is returned | HTTP 200, 5 products from the Son La OCOP open-data snapshot | PASS |
| Khoa batch list | Existing trace records are returned | HTTP 200, 0 batches | PASS |
| Unknown QR | QR is only returned for an existing batch | HTTP 404; no QR generated | PASS |
| Registration/session/CSRF token | Registration creates a usable session and `/me` returns token | HTTP 201; `/me` HTTP 200 with session and CSRF token | PASS |
| Missing CSRF | Authenticated write without token is rejected | HTTP 403 | PASS |
| Valid CSRF | Request passes CSRF and reaches product validation | HTTP 404 for intentionally absent product ID; no cart row created | PASS |
| Browser purchase guard | Browser cannot emit purchase | HTTP 400; backend rejects request | PASS |
| Logout | Valid CSRF allows logout and clears session | Logout HTTP 200; following `/me` HTTP 401 | PASS |
| Login/session restore | Login establishes session and token | HTTP 200; `/me` HTTP 200 with token | PASS |

The temporary test identities were removed from the local SQLite database after these checks. No product, voucher, cart item, order, payment, QR, certificate, or farming log was created.

Detailed machine-readable API results: [`../evidence/api-smoke.json`](../evidence/api-smoke.json). Contract and outstanding integration dependencies: [`API_INTEGRATION_STATUS.md`](API_INTEGRATION_STATUS.md).

## Lighthouse

The first run was captured before the Lighthouse-driven font, contrast, caching and responsive-image fixes. The final run uses the same localhost origin, Chrome, Lighthouse categories and mobile form factor. Raw JSON and HTML are saved under [`../evidence/lighthouse/`](../evidence/lighthouse/).

| Run | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT |
|---|---:|---:|---:|---:|---:|---:|---:|
| Initial pre-fix mobile run | 77 | 96 | 96 | 100 | 1.9 s | 4.5 s | 290 ms |
| Final mobile run | 78 | 100 | 96 | 100 | 1.1 s | 2.9 s | 610 ms |

The first run reported small-text contrast issues, a remote Google Fonts render-blocking request, non-responsive image delivery and no static asset cache lifetime. These were addressed before the final run. The final LCP is 1.6 s faster and FCP is 0.8 s faster, while TBT increased by 320 ms. Lighthouse warned that the test CPU was slower than its calibration expects. Runs across the performance changes scored 73, 80 and 78 for Performance, so the score and TBT are variable on this machine; the latest raw report is the 78-point run. Accessibility rose to 100 after contrast and accessible-name fixes. Best Practices remains 96 because Lighthouse records the expected guest `/api/auth/me` HTTP 401 in the browser console; the live session guard is tested above.

Raw HTML/JSON: [`home-final.report.html`](../evidence/lighthouse/home-final.report.html), [`home-final.report.json`](../evidence/lighthouse/home-final.report.json). Other mobile runs are retained as [`home-intermediate`](../evidence/lighthouse/home-intermediate.report.json) and [`home-after`](../evidence/lighthouse/home-after.report.json) to show score variability. The first pre-fix output was not retained as a raw file before later Lighthouse runs replaced it; its scores and metric values above were recorded from the completed run.

## Blocked / not applicable

| Test case | Expected result | Actual result | Status |
|---|---|---|---|
| Signed-in add-to-cart with real product | Cart stores a real product and quantity | Kiet has 0 products; only the CSRF and not-found path could be tested | BLOCKED |
| Checkout, order, sandbox confirmation and purchase | Successful backend confirmation is followed by server-side purchase event | No real cart or order exists; no order/payment was created | BLOCKED |
| Product-to-batch trace detail | Product links only to an authoritative Khoa batch | Khoa has 0 batches and no shared product ID mapping | BLOCKED |

There are three blocked substeps within the single end-to-end commerce/trace workflow blocker counted in the summary; none is reported as a passing transaction.
