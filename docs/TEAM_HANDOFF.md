# Bàn giao tích hợp nhóm

Xem [hướng dẫn truy cập và vận hành](HUONG-DAN-HE-THONG.md) cho bản Render hiện hành. Các lệnh chạy riêng từng module bên dưới dành cho phát triển cục bộ.

## Tra cứu bằng điện thoại

[Trang tra cứu](https://ngdangkhoa0605-web.github.io/farm-trace/) chạy trên GitHub Pages từ [repo công khai](https://github.com/ngdangkhoa0605-web/farm-trace). Quét [QR danh mục](../khoa/evidence/catalog-qr.png) hoặc mở từng sản phẩm và chọn tải QR. Đã kiểm tra HTTP và giải mã bằng phần mềm cho trang chính và 87 trang sản phẩm. Cần giữ nguyên tài khoản, tên repo, đường dẫn và cấu hình Pages để tem cũ tiếp tục hoạt động.

Trang công khai chỉ có dữ liệu tham khảo từ [Sơn La](https://data.sonla.gov.vn/iframe/detail_data/du-lieu-cac-san-pham-ocop). Không dùng URL này làm `PUBLIC_BASE_URL` của Flask vì Pages không phục vụ `/trace/{batch_id}`. Muốn cập nhật danh mục, chạy `python khoa/export_public.py ../farm-trace` tại thư mục gốc, kiểm tra thay đổi và đẩy repo trang tĩnh. Rà soát các mã đã in trước khi thay dữ liệu. Không xuất hồ sơ nội bộ.

## MySQL và chạy ứng dụng

Đã áp dụng [migration](../kiet/upgrade.mysql.sql) trên MySQL 8.4.11 cục bộ cho `farm_to_table` và `farm_khoa_check`. Với database cũ chưa nâng cấp, sao lưu và chạy migration đúng một lần trước khi chạy backend mới. Database mới dùng [schema mới](../kiet/schema.mysql.sql) hoặc cho SQLAlchemy tạo bảng từ đầu.

Cấu hình hai tệp .env theo mẫu của từng module. Dùng cùng database, `DB_ENGINE=mysql`, `DASHBOARD_SOURCE=kiet` cho Khoa. Cài requirements của cả hai thư mục. Chạy mỗi dịch vụ trong cửa sổ riêng từ gốc dự án.

- Kiệt chạy `python kiet/app.py` trên cổng 5001.
- Khoa chạy `python khoa/app.py` trên cổng 5000 mặc định. Khi dùng HTTPS cục bộ, đặt `KHOA_API_ORIGIN` và `NODE_EXTRA_CA_CERTS` cho Node theo địa chỉ và chứng chỉ đã cấu hình.
- Hương dùng Node 24. Đặt `$env:PUBLIC_SITE_URL='http://127.0.0.1:4173'` khi build kiểm thử, chạy `npm --prefix huong run build`, sau đó `npm --prefix huong start`.

## Thay đổi và đầu vào kinh doanh

- Kiệt nhận `utm_medium` trong sự kiện, đơn, view và giao dịch. Dùng `PUT /api/products/{id}/image` với image_url và image_source HTTPS. Dùng `PUT /api/products/{id}/flash-sale` với price, starts_at, ends_at có múi giờ. Mỗi sản phẩm có một khoảng ưu đãi. Cả hai thao tác cần quyền quản trị hoặc nhân viên và CSRF.
- Hương đọc danh sách voucher, Flash Sale, ảnh và phí. `SHIPPING_RATES_JSON` là đối tượng ánh xạ khu vực sang phí nguyên VND theo biểu phí được duyệt. Khi chạy qua `web.py`, danh mục OCOP áp dụng ba mức phí theo khu vực và tốc độ giao. Backend khóa giỏ, tính lại tổng gồm phí, từ chối sai lệch và lưu đơn giá đã giảm.
- Sandbox nội bộ khóa đơn khi mở và xác nhận phiên, vô hiệu hóa phiên hủy hoặc thất bại, cho phép mở lại sau thất bại và từ chối xác nhận đơn đã trả tiền. Cần cấu hình riêng để tích hợp cổng ngoài.
- 87 SKU OCOP trên Render đã được chủ dự án duyệt cho payOS. Hồ sơ lô, nhật ký canh tác và quyền sử dụng hình ảnh cần xác nhận riêng. Phân biệt tem mở trang sản phẩm với VietQR theo đơn.
- Khách gửi yêu cầu hủy hoặc hoàn ở `/don-hang`. Quản lý xử lý ở `/quan-ly`. Phê duyệt hoàn tiền không chuyển tiền. Xóa đơn trên giao diện là lưu trữ có thể khôi phục.

## Kiểm thử

- `npm --prefix huong test` đạt 4 ca. `npm --prefix huong run test:browser` đạt [20 ca Chrome](../huong/evidence/integration/browser-smoke.json) ở 5 kích thước, gồm [điện thoại](../huong/evidence/integration/home-390x844.png) và [máy tính](../huong/evidence/integration/home-1366x768.png).
- [Lighthouse mobile](../huong/evidence/integration/lighthouse.json) trên localhost đạt hiệu năng 96, khả năng tiếp cận 100, thực hành tốt 96 và SEO 100. Kết quả phụ thuộc máy và dữ liệu.
- `python kiet/test_contract.py -v` đạt 5 ca API, phân quyền, quy tắc Sandbox và phí. `python khoa/test_mysql.py -v` đạt 4 ca. Kiểm thử trạng thái không tạo đơn. Các lần mở trang tự động sử dụng database kiểm thử riêng.
