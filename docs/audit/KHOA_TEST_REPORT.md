# BÃ¡o cÃ¡o kiá»ƒm thá»­ pháº§n Khoa

**NgÃ y:** 23/12/2026
**Branch/code under test:** `audit/khoa-integration`, láº¥y tá»« `origin/khoa@29b400d`
**NguyÃªn táº¯c:** chá»‰ dÃ¹ng SQLite file táº¡m; khÃ´ng káº¿t ná»‘i hoáº·c sá»­a database quáº£n lÃ½; khÃ´ng táº¡o order, payment, batch, log hay event nghiá»‡p vá»¥ giáº£.

## Káº¿t quáº£ cháº¡y láº¡i trong audit

| Kiá»ƒm tra | Lá»‡nh / pháº¡m vi | Káº¿t quáº£ | Ghi chÃº |
|---|---|---|---|
| Python compile | `python -m py_compile app.py commerce.py test_mysql.py` táº¡i `khoa/` | **PASS** | Python 3.12.10; khÃ´ng bÃ¡o syntax error. |
| Dashboard JavaScript syntax | `huong/.tools/node-v26.15.1-win-x64/node.exe --check khoa/static/dashboard.js` | **PASS** | `node` khÃ´ng cÃ³ trong PATH; dÃ¹ng Node Ä‘Ã³ng gÃ³i trong workspace. |
| HÆ°Æ¡ng event/UTM core tests | `huong/.tools/node-v26.15.1-win-x64/node.exe --test huong/test/core.test.mjs` | **PASS â€” 6/6** | Unit test khÃ´ng káº¿t ná»‘i DB; kiá»ƒm tra allow-list event browser, UTM, catalog helpers, OCOP filtering vÃ  nguá»“n áº£nh. |
| Khoa SQLite smoke | Flask test client vá»›i `DB_ENGINE=sqlite`, `DATABASE_PATH` trong `TemporaryDirectory`, `DASHBOARD_SOURCE=local` | **PASS** | `/api/health` 200; `/api/products` 200, 87 rows; `/api/batches` 200; `/api/dashboard` 200 vá»›i totals 0; `/` 200. File SQLite táº¡m Ä‘Æ°á»£c Ä‘Ã³ng vÃ  dá»n sau test. |
| Khoa standalone startup + HTTP smoke | Cháº¡y `python app.py` trÃªn loopback port táº¡m vá»›i SQLite file táº¡m, gá»i routes báº±ng HTTP rá»“i dá»«ng process | **PASS** | Health/catalog/batches/dashboard/home tráº£ 200; catalog 87 rows; trace vÃ  QR batch khÃ´ng tá»“n táº¡i tráº£ 404; process vÃ  DB táº¡m Ä‘Æ°á»£c dá»n. |
| Invalid trace / QR | `GET /trace/UNKNOWN-AUDIT-BATCH`; `GET /api/batches/UNKNOWN-AUDIT-BATCH/qr.svg` trong SQLite smoke | **PASS** | Cáº£ hai tráº£ 404; khÃ´ng táº¡o batch hoáº·c QR cho mÃ£ láº¡. |
| Product QR generation | `GET /api/products/OCOP-SL-0004/qr.svg` trong SQLite smoke | **PASS** | HTTP 200, `image/svg+xml`. ÄÃ¢y lÃ  kiá»ƒm tra SVG endpoint vá»›i URL base localhost táº¡m, khÃ´ng pháº£i quÃ©t Ä‘iá»‡n thoáº¡i hoáº·c kiá»ƒm tra production. |
| Existing MySQL suite | `python test_mysql.py -v` | **BLOCKED** | `khoa/.env` khÃ´ng tá»“n táº¡i; khÃ´ng cÃ³ MySQL config Ä‘Æ°á»£c cung cáº¥p cho audit. Suite yÃªu cáº§u MySQL, `DASHBOARD_SOURCE=kiet`, admin token; khÃ´ng cháº¡y Ä‘á»ƒ trÃ¡nh nháº¯m nháº§m database. |
| MySQL/InnoDB schema and shared views | Schema source review | **BLOCKED** | DDL Ä‘Æ°á»£c Ä‘á»c, nhÆ°ng audit khÃ´ng cÃ³ MySQL Ä‘Æ°á»£c cáº¥p quyá»n Ä‘á»ƒ táº¡o/upgrade schema hoáº·c xÃ¡c nháº­n views/query trÃªn server. |
| Browser dashboard | Cháº¡y trong browser hiá»‡n cÃ³ | **BLOCKED** | KhÃ´ng tÃ¬m tháº¥y `chrome`, `chromium` hoáº·c `msedge` trong PATH vÃ  khÃ´ng cÃ³ Playwright táº¡i Ä‘Æ°á»ng dáº«n workspace Ä‘Ã£ kiá»ƒm tra. Dashboard API/HTML Ä‘Æ°á»£c smoke test, nhÆ°ng khÃ´ng tuyÃªn bá»‘ visual/browser PASS. |
| Batch QR end-to-end / Ä‘iá»‡n thoáº¡i | QR batch â†’ public HTTPS â†’ trace page | **BLOCKED** | SQLite sáº¡ch khÃ´ng cÃ³ batch; khÃ´ng cÃ³ `PUBLIC_BASE_URL` cÃ´ng khai hoáº·c thiáº¿t bá»‹ Ä‘á»ƒ quÃ©t. Product QR local khÃ´ng chá»©ng minh batch QR end-to-end. |
| Dashboard non-empty/reconciliation | Filter/category/campaign/drill-down/map vá»›i MySQL data Ä‘Æ°á»£c phÃ©p | **BLOCKED** | KhÃ´ng cÃ³ dá»¯ liá»‡u giao dá»‹ch/batch Ä‘Æ°á»£c cáº¥p quyá»n trong mÃ´i trÆ°á»ng hiá»‡n táº¡i. KhÃ´ng táº¡o transaction fixture Ä‘á»ƒ láº¥p dá»¯ liá»‡u dashboard. |
| Style check | `git diff --cached --check` | **PASS** | Cháº¡y trÃªn bá»‘n tÃ i liá»‡u audit Ä‘Ã£ stage; khÃ´ng phÃ¡t hiá»‡n whitespace error. |

## Báº±ng chá»©ng cÃ³ sáºµn trong repository, chÆ°a Ä‘Æ°á»£c audit cháº¡y láº¡i

`khoa/test_mysql.py` cÃ³ cÃ¡c test catalog, mapping auth, batch/QR vÃ  dashboard reconciliation. `khoa/README.md` ghi bá»‘n test MySQL vÃ  thao tÃ¡c Chrome trÃªn `farm_khoa_check`, Ä‘á»“ng thá»i ghi chÆ°a cÃ³ giao dá»‹ch Ä‘á»ƒ kiá»ƒm tra tá»•ng khÃ¡c 0. ÄÃ¢y lÃ  báº±ng chá»©ng bÃ n giao trong repo, khÃ´ng pháº£i káº¿t quáº£ kiá»ƒm tra láº¡i trong audit ngÃ y nÃ y. Cáº§n cáº­p nháº­t khi cÃ³ log má»›i tá»« database Ä‘Æ°á»£c cáº¥p quyá»n.

`docs/TEAM_HANDOFF.md` vÃ  `huong/docs/TEST_REPORT.md` ghi cÃ¡c test API/browser Ä‘Ã£ cháº¡y trÆ°á»›c Ä‘Ã³ vá»›i SQLite cá»¥c bá»™ vÃ  khÃ´ng táº¡o Ä‘Æ¡n/payment tháº­t. Báº±ng chá»©ng Ä‘Ã³ há»¯u Ã­ch cho cÃ¡c luá»“ng Ä‘Ã£ test nhÆ°ng khÃ´ng xÃ¡c nháº­n MySQL shared, batch tháº­t hoáº·c dashboard vá»›i giao dá»‹ch tháº­t.

## Giá»›i háº¡n vÃ  bÆ°á»›c tiáº¿p theo Ä‘á»ƒ Ä‘Ã³ng BLOCKED

1. Kiá»‡t/chá»§ database cáº¥p MySQL test instance, schema version vÃ  quyá»n tá»‘i thiá»ƒu; Khoa cháº¡y suite vá»›i `DASHBOARD_SOURCE=kiet` trÃªn DB test Ä‘Æ°á»£c xÃ¡c nháº­n.
2. Kiá»‡t + Khoa cung cáº¥p product mapping Ä‘Ã£ duyá»‡t vÃ  tá»‘i thiá»ƒu má»™t batch/log do nhÃ  cung cáº¥p xÃ¡c nháº­n; khÃ´ng thay báº±ng data tá»± táº¡o.
3. HÆ°Æ¡ng/Kiá»‡t/Khoa thá»‘ng nháº¥t test event payload vÃ  thá»i Ä‘iá»ƒm; dÃ¹ng event test cÃ³ cá»/DB riÃªng, khÃ´ng trá»™n dashboard kinh doanh.
4. HÆ°Æ¡ng cung cáº¥p staging HTTPS vÃ  browser/device; quÃ©t product QR vÃ  batch QR, lÆ°u káº¿t quáº£ URL/status/áº£nh, khÃ´ng gá»­i token hoáº·c dá»¯ liá»‡u cÃ¡ nhÃ¢n.
5. Äá»‘i soÃ¡t doanh thu, Ä‘Æ¡n tráº¡ng thÃ¡i, UTM vÃ  expiry vá»›i nguá»“n báº±ng query read-only vÃ  lÆ°u expected/actual. Náº¿u nguá»“n khÃ´ng cÃ³ dá»¯ liá»‡u, giá»¯ dashboard rá»—ng vÃ  ghi `BLOCKED`.
