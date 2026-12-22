# Khoa — Danh mục, truy xuất và dashboard

## Kết quả bàn giao

- MySQL Community Server 8.4.11 trên máy phát triển, database `farm_to_table`, cổng 33306 chỉ nghe trên loopback. Đã khởi tạo bảng Khoa và bốn view Kiệt. Chưa triển khai lên máy chủ chung của nhóm.
- [Danh mục](data/ocop_sonla_public.csv) có 87 sản phẩm thực phẩm từ [bảng OCOP Sơn La](https://data.sonla.gov.vn/iframe/detail_data/du-lieu-cac-san-pham-ocop?page=1), trang 1–11. Nguồn cập nhật 14/02/2025, đối chiếu ngày 22/12/2026 theo đồng hồ máy nhập. Phần số trong `OCOP-SL-xxxx` lấy từ cột TT, không dùng số thứ tự hiển thị của hàng. Đã đối chiếu tên, chủ thể, địa chỉ, URL từng trang và loại cặp tên–chủ thể trùng. `imported_at` lưu giờ nạp UTC.
- Nguồn không xác nhận giá, tồn kho, chứng nhận hữu cơ, lô hay nhật ký. Không dùng bản ghi OCOP để tự tạo hàng bán. Tại lần kiểm tra có 0 sản phẩm Kiệt, 87 mã chờ đối chiếu, 0 lô, 0 đơn, 0 sự kiện trên database bàn giao.
- HTTPS cục bộ dùng chứng chỉ tự ký. Cần tên miền HTTPS ổn định và hồ sơ lô đã xác nhận trước khi in tem. QR dẫn tới trang truy xuất. VietQR thanh toán thuộc luồng checkout.

## Cài đặt và kiểm thử

Tạo database MySQL 8 dùng utf8mb4. Khởi tạo backend theo [hướng dẫn của Kiệt](../kiet/README.md) để có bốn view `kiet_dashboard_*_v`. Cấp tài khoản Khoa quyền SELECT trên view và CREATE, REFERENCES, SELECT, INSERT, UPDATE cần thiết cho bảng `khoa_*`. Từ thư mục `khoa/` trên Windows chạy

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Chỉ sao chép mẫu khi chưa có `.env`. Điền thông tin MySQL, token quản trị và `PUBLIC_BASE_URL`. Dùng `DASHBOARD_SOURCE=kiet` cho tích hợp. Với MySQL caching_sha2_password có thể cần `python -m pip install "PyMySQL[rsa]"` trên CPython hoặc kết nối TLS. Khi chạy HTTPS trực tiếp đặt `TLS_CERT`, `TLS_KEY` và `PORT`. Giữ khóa và thông tin đăng nhập ngoài Git.

```powershell
python app.py
# Trong terminal khác dùng cùng môi trường
python test_mysql.py -v
python -m py_compile app.py commerce.py test_mysql.py
node --check static/dashboard.js
```

Lần truy cập đầu tạo bảng còn thiếu, bổ sung ID mới và cập nhật URL gốc của 5 dòng cũ. Không thay thế dữ liệu đơn hàng. `GET /api/health` cho biết nguồn dashboard và số dòng từng bảng hoặc view.

## Đối chiếu sản phẩm và truy xuất

Các yêu cầu quản trị dùng header `X-Admin-Token`. Chỉ ghi thông tin được phép công khai vào hồ sơ lô.

1. Dùng `GET /api/product-mappings` để xem SKU chưa khớp, đã khớp hoặc đã thay đổi. Kiệt và Khoa xác nhận cùng sản phẩm trước khi gửi `POST /api/product-mappings` với `product_id`, `kiet_id`, `sku`, `reference_note` ghi căn cứ. Mỗi ID và SKU chỉ ghép một lần. Kiểm tra lại bằng `GET /api/products` và `GET /api/batches`.
2. Gửi `POST /api/batches` với `id`, `product_id`, `farm_name`, `region`, `planted_at`, `expires_at`, `status`, `reference_note` ghi mã hồ sơ hoặc URL nguồn. Thêm `harvested_at`, `packed_at` nếu có. Dùng ngày YYYY-MM-DD và trạng thái active, recalled hoặc expired theo nguồn.
3. Gửi mảng `logs` cùng lô hoặc `POST /api/batches/{id}/logs` với `happened_at`, `stage`, `activity`, `location`, `note` ghi nguồn. API kiểm tra trường bắt buộc và ngày. Người nhập chịu trách nhiệm xác minh chứng từ.
4. Kiểm tra `/trace/{id}` và `/api/batches/{id}/qr.svg`. Chưa có hồ sơ nhà cung cấp để nghiệm thu QR hợp lệ trên điện thoại hoặc nhật ký thực tế.

## Đối soát và giới hạn

Dashboard đọc trực tiếp view Kiệt. Bộ lọc theo ngày UTC, danh mục và kênh. Tổng tiền tính trên toàn bộ đơn đã thanh toán và hoàn tất có chứa danh mục chọn. Biểu đồ danh mục tính tiền dòng hàng trước giảm giá. Trạng thái tính mọi đơn. Phễu đếm sự kiện website theo UTM source, riêng purchase đếm ID đơn phân biệt được backend xác nhận đã trả tiền. Dữ liệu vận hành và hạn dùng lấy từ bảng Khoa. Không cộng sự kiện cục bộ vào phễu website.

Bốn kiểm thử MySQL đạt, gồm danh mục, quyền mapping, từ chối lô thiếu nguồn và QR sai mã, bộ lọc và đối soát tổng với view. Chrome chạy frontend `c8da1d6` trên database riêng `farm_khoa_check`. Mỗi lần mở trang gửi page_view qua Kiệt, nhận HTTP 201 và dashboard tăng đúng một. Đã kiểm tra tìm kiếm, lọc kênh và trình xử lý nhấp trên năm biểu đồ. [Ảnh dashboard kiểm thử](evidence/dashboard.png).

Chưa có giao dịch để đối soát giá trị khác 0, nhấp cột có dữ liệu, kiểm tra toàn bộ phễu tới purchase hay bản đồ. Sandbox của Kiệt mô phỏng thanh toán nội bộ. Tách dữ liệu Sandbox khỏi báo cáo kinh doanh khi triển khai.
