# Integration contract — Hương, Kiệt và Khoa

Tài liệu này phản ánh route và payload có trong mã nguồn hiện tại (`kiet/app.py`, `khoa/app.py`, `huong/src/api.mjs`). Frontend proxy cùng origin để cookie và CSRF của Kiệt hoạt động: `/api/*` → Kiệt (mặc định `127.0.0.1:5001`), `/khoa/*` → Khoa (mặc định `127.0.0.1:5000`, bỏ prefix `/khoa`). Đây là proxy phát triển của Hương, không phải reverse proxy đã triển khai production.

## Hợp đồng Kiệt (commerce)

Base path qua frontend: `/api`.

| Method + route | Dùng ở frontend | Payload/response cốt yếu |
|---|---|---|
| `GET /api/health` | Kiểm tra dịch vụ thủ công | `status`, `database`, `module`, `data_policy` |
| `GET /api/auth/me` | Khôi phục session | `user`, `csrf_token`; 401 khi chưa đăng nhập |
| `POST /api/auth/register` | Đăng ký | `{ full_name, email, password }`; trả `user` |
| `POST /api/auth/login` | Đăng nhập | `{ email, password }`; xác thực bằng session cookie |
| `POST /api/auth/logout` | Có thể gọi khi thêm luồng đăng xuất | POST đã đăng nhập cần `X-CSRF-Token` |
| `GET /api/products?q=&category=` | Danh mục | `{ items, count }`; item có `id`, `sku`, `name`, `description`, `category`, `price`, `unit`, `stock_quantity`, `in_stock`, `producer_name`, `region`, `source_url`, `source_as_of`, `is_active` |
| `GET /api/products/{id}` | Chi tiết | `{ product }` cùng các trường danh mục |
| `GET /api/cart` | Giỏ của tài khoản | `{ items: [{ product, quantity, line_total }], subtotal }` |
| `POST /api/cart/items` | Thêm giỏ | `{ product_id, quantity }`; backend kiểm tra tồn kho và ghi add_to_cart khi thành công |
| `PATCH /api/cart/items/{product_id}` | Sửa số lượng | `{ quantity }`; `quantity <= 0` xóa item |
| `DELETE /api/cart/items/{product_id}` | Xóa item | Trả lại cart |
| `POST /api/vouchers/validate` | Kiểm tra voucher | `{ code }`; trả `{ code, subtotal, discount, total }` hoặc lỗi điều kiện |
| `POST /api/orders` | Tạo đơn | Bắt buộc `recipient_name`, `phone`, `address`; hỗ trợ `region`, `latitude`, `longitude`, `device_type`, `utm_source`, `utm_campaign`, `article_id`, `channel`, `voucher_code` |
| `GET /api/orders` | Theo dõi đơn | `{ items }` của tài khoản; chi tiết cần `GET /api/orders/{id}` |
| `POST /api/payments/sandbox/session` | Bắt đầu Sandbox | `{ order_id }`; trả `reference`, `amount`, `currency` |
| `POST /api/payments/sandbox/confirm` | Nhận kết quả Sandbox nội bộ | `{ reference, outcome: "success" | "failed" }`; trả `{ order, sandbox, note }` |
| `POST /api/events` | Browser events cho phép | `event_name` chỉ nhận `page_view`, `product_view`, `add_to_cart`, `click_share`; hỗ trợ `product_id`, `article_id`, `utm_source`, `utm_campaign`, `device_type`, `region` |
| `GET /api/integrations/khoa/contract` | Khám phá contract backend | Danh sách view/event, quy tắc purchase và batch ID |

POST/PATCH/DELETE khi session đã xác thực phải gửi `X-CSRF-Token` từ `/api/auth/me`. Gửi cookie cùng origin. Login/register được backend miễn CSRF token.

## Purchase và funnel events

| Sự kiện | Nơi ghi nhận hiện tại |
|---|---|
| `page_view` | Frontend gửi `/api/events` sau lần tải/đổi route |
| `product_view` | Frontend gửi sau khi API trả chi tiết sản phẩm |
| `add_to_cart` | Kiệt ghi trong transaction khi thêm giỏ thành công; frontend không gửi event trùng |
| `begin_checkout` | Kiệt ghi trong transaction khi tạo đơn thành công; browser endpoint từ chối event này |
| `purchase` | Kiệt chỉ ghi sau khi `/api/payments/sandbox/confirm` trả kết quả thành công; browser endpoint từ chối |
| `click_share` | Frontend gửi sau thao tác chia sẻ |

Sandbox hiện chỉ là xác nhận mô phỏng nội bộ. Purchase ở đây phản ánh xác nhận sandbox theo mã backend, không phải tiền thật. Khi đổi sang cổng thanh toán, Kiệt cần xác minh chữ ký callback trước khi ghi purchase.

## Hợp đồng Khoa (traceability)

Base path qua frontend: `/khoa`.

| Method + route | Dùng ở frontend | Hợp đồng |
|---|---|---|
| `GET /api/health` | Kiểm tra trạng thái thủ công | `status`, `database`, `data_policy`, counts bảng |
| `GET /api/products` | Catalog nguồn công khai Khoa | `{ items, count, data_source }`; `id` chuỗi và giá/các trường nguồn có thể trống |
| `GET /api/batches` | Tìm chính xác mã QR/batch | `{ items }` gồm `id`, `product_id`, `product_name`, `category`, `farm_name`, `region`, `planted_at`, `harvested_at`, `packed_at`, `expires_at`, `status`, `updated_at` |
| `GET /api/batches/{batch_id}/qr.svg` | QR của batch đã tồn tại | SVG; batch không có thì 404 |
| `GET /trace/{batch_id}` | Nhật ký và hồ sơ batch | HTML do Khoa render; batch không có thì 404 |

Frontend chỉ hiển thị batch khớp `id` chính xác trong `/api/batches`. API danh sách không trả log; nút hồ sơ mở trang Khoa. Không cấp hoặc suy đoán batch ID. Frontend có alias `/trace/{batch_id}` để nhận URL QR nếu `PUBLIC_BASE_URL` được Khoa cấu hình trỏ tới domain frontend; hiện tại điều này chưa thể kiểm chứng vì chưa có domain công khai.

## Phụ thuộc cần Kiệt/Khoa xác nhận

1. **Khóa sản phẩm:** Kiệt dùng ID số; Khoa dùng ID chuỗi. Chưa có mapping chính thức từ product Kiệt tới record Khoa. Cần cùng thống nhất khóa bền vững hoặc bảng mapping có nguồn trước khi gắn QR vào trang chi tiết sản phẩm.
2. **UTM medium:** Frontend nhận/lưu `utm_source`, `utm_medium`, `utm_campaign` trong session storage và phát lại trên URL chia sẻ. Mã Kiệt hiện chỉ nhận/lưu source và campaign; `utm_medium` không được lưu trong đơn/event. Kiệt cần mở rộng schema, serializer và event API nếu cần báo cáo medium.
3. **Ảnh và ưu đãi:** Commerce product không trả ảnh/offer/sale price; chưa có public voucher list hay flash-sale endpoint. Frontend không gắn ảnh minh họa vào bản ghi cụ thể, không công bố voucher/giá sale chưa xác nhận.
4. **Lô và nhật ký:** Khoa báo chưa có batch/log thật. Cần dữ liệu do nhà cung cấp hoặc người phụ trách cung cấp trước khi QR hiển thị hồ sơ thực.
5. **Môi trường dùng chung:** Cần URL/domain, database và chính sách deployment. Kiệt/Khoa chưa có cấu hình MySQL dùng chung, credentials dịch vụ ngoài hoặc miền HTTPS trong workspace.
6. **Trạng thái thanh toán:** Luồng frontend hiển thị rõ Sandbox nội bộ. Cần thay bằng callback đã xác thực trước khi dùng trong môi trường giao dịch thật.

## Trạng thái xác minh

Contract được đối chiếu từ route decorators, serializer, request handling và schema hiện có trong repository. Frontend build/unit tests xác minh độc lập không thay thế smoke test với MySQL dùng chung, API key, payment provider, dữ liệu sản phẩm thương mại hay batch của nhà cung cấp; các tài nguyên đó chưa được cấu hình ở workspace.

## Kiểm chứng live trong workspace (2026-12-21)

Đã chạy hai Flask module trên localhost qua frontend proxy: Kiet `127.0.0.1:5001`, Khoa `127.0.0.1:5000`; cả hai dùng SQLite cục bộ trong thư mục bị Git ignore `huong/.tools/`. Đây là kiểm thử tích hợp thật với mã hiện có, không phải staging production.

| Kiểm tra | Kết quả thực tế |
|---|---|
| Kiet `GET /api/health` | HTTP 200, `status=ok`, SQLite |
| Kiet `GET /api/integrations/khoa/contract` | HTTP 200; backend trả event contract và purchase policy |
| Kiet `GET /api/products` | HTTP 200, 0 sản phẩm commerce |
| Kiet `GET /api/auth/me` và `GET /api/cart` không có session | Cả hai HTTP 401 |
| Kiet đăng ký/đăng nhập, lấy session và CSRF, đăng xuất | HTTP 201 đăng ký; HTTP 200 session/login/logout; session sau logout HTTP 401 |
| Kiet ghi cart thiếu CSRF / có CSRF | Thiếu token HTTP 403; token hợp lệ đi tới product validation, product ID thử không tồn tại trả HTTP 404 và không thêm cart |
| Kiet browser `purchase` event | HTTP 400; browser không được phép ghi purchase |
| Khoa `GET /api/health` | HTTP 200, 5 sản phẩm nguồn, 0 batch, 0 event |
| Khoa `GET /api/products` / `GET /api/batches` | HTTP 200, lần lượt 5 sản phẩm public source và 0 batch |
| Khoa QR với mã batch không tồn tại | HTTP 404; không tạo QR hoặc batch |

Tài khoản chỉ dùng để thử session đã được xóa khỏi SQLite sau kiểm thử. Không tạo product, voucher, cart item, order, payment, QR, chứng nhận hay nhật ký canh tác giả. Vì Kiet có 0 product và Khoa có 0 batch, checkout/payment thành công và trace detail với batch thật vẫn chưa thể kiểm thử end to end.

Minh chứng chi tiết nằm ở [`../huong/evidence/api-smoke.json`](../huong/evidence/api-smoke.json), cùng [`../huong/docs/API_INTEGRATION_STATUS.md`](../huong/docs/API_INTEGRATION_STATUS.md). Danh sách test case giao diện và kết quả nằm ở [`../huong/docs/TEST_REPORT.md`](../huong/docs/TEST_REPORT.md).
