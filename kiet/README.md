# Module Backend của Kiệt

Module Python/Flask phục vụ nghiệp vụ thương mại điện tử trong phạm vi được phân công: backend, cơ sở dữ liệu, xác thực/phân quyền, sản phẩm, tồn kho, giỏ hàng, đơn hàng, voucher, Google Maps API, thanh toán Sandbox và bảo mật.

## 1. Phạm vi và nguyên tắc dữ liệu

- Module sở hữu các bảng có tiền tố `kiet_`; không sửa hoặc ghi vào các bảng `khoa_` của module Khoa.
- Các view `kiet_dashboard_*_v` chỉ đọc được tạo để bàn giao dữ liệu sản phẩm, đơn, chi tiết đơn và event cho dashboard.
- Không có dữ liệu sản phẩm, đơn hàng, batch, nhật ký hay event kinh doanh được seed sẵn. Sản phẩm phải được nhập từ nguồn được phép; giao dịch phát sinh từ thao tác thật của người dùng.
- `batch_id` để `NULL` cho đến khi có mã lô thật từ nhà cung cấp/Khoa; không tự sinh mã lô.
- Event `purchase` không nhận từ trình duyệt. Backend chỉ ghi sau khi xác nhận thành công ở luồng Sandbox nội bộ; đây chưa phải xác nhận thanh toán tiền thật.
- Google Maps cần API key được nhóm cấp. Sandbox hiện có adapter mô phỏng nội bộ, không kết nối cổng thanh toán bên ngoài và không thu tiền thật.

## 2. Công nghệ

Python 3.10+; Flask; Flask-SQLAlchemy/SQLAlchemy; MySQL 8 với PyMySQL khi tích hợp chung. SQLite chỉ dùng để phát triển và kiểm thử cục bộ.

## 3. Cài đặt trên Windows PowerShell

```powershell
cd kiet
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Giữ `DB_ENGINE=sqlite` để chạy thử riêng. Muốn dùng MySQL chung, đổi `DB_ENGINE=mysql`, điền `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` trong file `.env` được giữ local; database phải do chủ database tạo/cấp quyền. Không commit `.env`.

Đặt `SECRET_KEY` và `PAYMENT_WEBHOOK_SECRET` thành chuỗi ngẫu nhiên dài trước khi chạy ở môi trường chia sẻ. Khi chạy HTTPS, đặt `COOKIE_SECURE=1`.

```powershell
python app.py
```

Mặc định API chạy tại `http://127.0.0.1:5001`. Lần chạy đầu tạo các bảng `kiet_*` và view đọc `kiet_dashboard_*_v`; không xóa bảng hoặc dữ liệu hiện có.

## 4. Tạo tài khoản quản trị

Không có tài khoản/mật khẩu mẫu được seed. Sau khi cấu hình database:

```powershell
flask --app app create-admin
```

Nhập email, họ tên và mật khẩu qua terminal. Người dùng tự đăng ký qua API luôn có vai trò `customer`; không thể tự nâng quyền.

## 5. API chính

Tất cả request JSON dùng `Content-Type: application/json`.

| Method | Endpoint | Quyền | Chức năng |
|---|---|---|---|
| GET | `/api/health` | Công khai | Kiểm tra backend/database |
| POST | `/api/auth/register` | Công khai | Đăng ký khách hàng |
| POST | `/api/auth/login` | Công khai | Đăng nhập bằng session cookie |
| POST | `/api/auth/logout` | Đăng nhập | Đăng xuất |
| GET | `/api/auth/me` | Đăng nhập | Thông tin tài khoản và `csrf_token` |
| GET | `/api/products` | Công khai | Danh sách, tìm kiếm `?q=`, lọc `?category=` |
| GET | `/api/products/{id}` | Công khai | Chi tiết sản phẩm |
| POST/PATCH | `/api/products` | Admin/Staff | Tạo/cập nhật sản phẩm |
| POST | `/api/inventory/adjust` | Admin/Staff | Điều chỉnh tồn và lưu lịch sử |
| GET | `/api/inventory/{id}/movements` | Admin/Staff | Lịch sử biến động tồn kho |
| GET | `/api/cart` | Đăng nhập | Xem giỏ và tạm tính |
| POST | `/api/cart/items` | Đăng nhập | Thêm sản phẩm |
| PATCH/DELETE | `/api/cart/items/{product_id}` | Đăng nhập | Sửa/xóa sản phẩm |
| POST | `/api/vouchers/validate` | Đăng nhập | Kiểm tra voucher trên giỏ hiện tại |
| POST | `/api/vouchers` | Admin/Staff | Tạo voucher |
| POST | `/api/orders` | Đăng nhập | Tạo đơn từ giỏ, giữ tồn kho |
| GET | `/api/orders` | Đăng nhập | Danh sách đơn của mình; Admin/Staff xem toàn bộ |
| GET | `/api/orders/{id}` | Chủ đơn/Admin/Staff | Chi tiết đơn |
| PATCH | `/api/orders/{id}/status` | Admin/Staff | Cập nhật trạng thái xử lý |
| POST | `/api/payments/sandbox/session` | Chủ đơn/Admin/Staff | Tạo phiên thanh toán mô phỏng |
| POST | `/api/payments/sandbox/confirm` | Chủ đơn/Admin/Staff | Mô phỏng kết quả Sandbox |
| GET | `/api/integrations/google-maps/config` | Công khai | Trạng thái và browser key đã giới hạn |
| POST | `/api/integrations/google-maps/geocode` | Đăng nhập | Địa chỉ thành tọa độ qua Google Maps |
| GET | `/api/integrations/khoa/contract` | Công khai | Hợp đồng tích hợp với Khoa |
| POST | `/api/events` | Công khai | Nhận event trình duyệt cho phép; không nhận purchase |

### Session và CSRF

Sau login/register, gọi `GET /api/auth/me`, lưu `csrf_token`, gửi lại trong header `X-CSRF-Token` cho các request POST/PATCH/PUT/DELETE có xác thực. Giữ cookie session khi gọi API (`credentials: include` từ frontend cùng origin). Không bật CORS wildcard khi triển khai.

### Luồng đặt hàng và thanh toán

1. Đăng nhập; thêm sản phẩm vào giỏ.
2. Tùy chọn kiểm tra voucher.
3. `POST /api/orders` với `recipient_name`, `phone`, `address`; có thể gửi `region`, `latitude`, `longitude`, `device_type`, `utm_source`, `utm_campaign`, `article_id`, `channel`.
4. Gọi `/api/payments/sandbox/session` với `order_id`.
5. Trong demo nội bộ, gọi `/api/payments/sandbox/confirm` với `reference` trả về và `outcome=success|failed`.

Đơn chưa thanh toán khi hủy hoặc hết hạn sẽ vô hiệu hóa phiên, hoàn kho và trả lượt voucher. Đơn đã thanh toán không thể hủy bằng API trạng thái thông thường; phải xử lý hoàn tiền qua quy trình riêng trước khi điều chỉnh kho/trạng thái. `purchase` chỉ được ghi một lần khi xác nhận thanh toán thành công.

Sandbox nội bộ chỉ minh họa trạng thái. Khi nhóm chốt nhà cung cấp thanh toán, cần thay adapter mô phỏng bằng endpoint và chữ ký callback chính thức; không được coi mô phỏng này là thanh toán thật.

## 6. Tích hợp Google Maps

- `GOOGLE_MAPS_BROWSER_KEY`: chỉ dùng cho frontend, bắt buộc giới hạn HTTP referrer và API.
- `GOOGLE_MAPS_SERVER_KEY`: chỉ ở backend, giới hạn API/IP; dùng cho geocoding.
- Không có key trong gói bàn giao nên tính năng Google Maps chưa thể gọi dịch vụ thật. Backend trả thông báo cấu hình thiếu thay vì giả lập tọa độ.

## 7. Bàn giao dữ liệu cho Khoa

Các view read-only:

- `kiet_dashboard_products_v`: `product_id`, `sku`, `product_name`, `category`, `price`, `unit`, `producer_name`, `region`, `source_url`, `source_as_of`, `is_active`.
- `kiet_dashboard_orders_v`: `order_id`, `ordered_at`, `region`, `total`, `status`, `payment_status`, `channel`, `article_id`, `device_type`, `utm_source`, `utm_campaign`, `latitude`, `longitude`.
- `kiet_dashboard_order_items_v`: `order_id`, `product_id`, `batch_id`, `quantity`, `unit_price`.
- `kiet_dashboard_events_v`: `id`, `event_name`, `happened_at`, `product_id`, `order_id`, `article_id`, `utm_source`, `utm_campaign`, `device_type`, `region`.

Lưu ý tích hợp: `product_id` của module Kiệt hiện là ID số; `khoa_products.id` trong module Khoa hiện là chuỗi. Trước khi JOIN trực tiếp, Kiệt/Hương/Khoa phải thống nhất khóa sản phẩm dùng chung và mapping với dữ liệu nguồn. `batch_id` đang NULL cho đến khi Khoa/nhà cung cấp cung cấp mã batch thật. Các view là hợp đồng đọc, không tự đồng bộ dữ liệu sang `khoa_*`.

`purchase` được tạo ở backend sau bước xác nhận Sandbox nội bộ; khi thay bằng cổng thật, chỉ ghi event sau khi xác minh chữ ký callback từ cổng thanh toán. Không tin event purchase do trình duyệt gửi.

## 8. Kiểm tra nhanh

```powershell
python -m py_compile app.py check_checkout_mysql.py check_report_mysql.py
python -c "from app import app; c=app.test_client(); print(c.get('/api/health').status_code, c.get('/api/products').json)"
```

QR minh chứng có thể giải mã độc lập, không cần MySQL hay gọi cổng ngoài. Từ thư mục gốc dự án:

```powershell
python -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
python -X utf8 kiet/check_report_mysql.py --scan
```

Lệnh trên chỉ quét ảnh QR đã lưu trong `khoa/evidence/`. Nếu ZXing-C++ chưa được cài trong môi trường rà soát hạn chế, script có thể dùng OpenCV fallback khi thư viện đó có sẵn.

Kiểm thử nghiệp vụ cần MySQL cục bộ riêng tại `127.0.0.1` và tài khoản có quyền tạo/xóa database test:

```powershell
npm.cmd --prefix huong run build
python -X utf8 kiet/check_checkout_mysql.py
python -X utf8 kiet/check_report_mysql.py --scan-payments
```

Cờ `--scan-payments` dùng Pillow và ZXing để giải mã QR do API kiểm thử tạo từ dữ liệu giả lập. Bỏ cờ này nếu chỉ kiểm thử nghiệp vụ.

Không chạy hai lệnh MySQL test với host Filess/production. Các script tạo schema kiểm thử riêng rồi xóa sau khi chạy.

Kiểm thử luồng đầy đủ nên chạy trên database SQLite riêng hoặc database test, không dùng database quản lý thật. MySQL chỉ được xem là đã xác minh sau khi kết nối và kiểm tra trên instance MySQL được cấp quyền.

## 9. Giới hạn cần nhóm cung cấp

- MySQL host/database/user và quyền truy cập do chủ database cấp.
- Danh mục sản phẩm, giá, đơn vị, tồn kho và nguồn dữ liệu hợp lệ.
- Google Maps browser/server API keys và quyền sử dụng API.
- Nhà cung cấp thanh toán Sandbox, tài liệu tích hợp, merchant/test credentials và callback URL.
- Quy ước ID sản phẩm dùng chung với module Khoa; mapping batch từ nguồn được xác nhận.
- Frontend của Hương cần thống nhất endpoint, payload, session/CSRF và trạng thái lỗi.

Không có các thông tin này trong ZIP nên không thể tuyên bố đã kết nối MySQL dùng chung, Google Maps thật, cổng thanh toán bên ngoài hoặc frontend hoàn chỉnh.
