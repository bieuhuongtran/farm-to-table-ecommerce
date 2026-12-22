# Triển khai Mùa Lành trên Render và Filess

Ứng dụng dùng một địa chỉ HTTPS. Gunicorn chạy frontend đã build ở `/`, API thương mại ở `/api` và dịch vụ truy xuất ở `/khoa`. Đăng nhập tài khoản nhân viên hoặc quản trị trên cửa hàng trước khi mở `/khoa/`. Không đưa khóa quản trị vào mã frontend.

## Cơ sở dữ liệu

Dùng một database MySQL 8 trống trên [Filess Free](https://filess.io/free-mysql-hosting/). Kiểm tra giới hạn dung lượng, quyền tạo bảng, khóa ngoại, index, view và chứng chỉ TLS trước khi nạp dữ liệu. Không chạy migration của schema cũ trên database mới. Ứng dụng khởi tạo schema và nạp 87 dòng OCOP công khai, không sao chép tài khoản hay giao dịch từ máy cá nhân.

## Dịch vụ web

[Render Blueprint](../render.yaml) trỏ đến nhánh `khoa`, gói Free tại Singapore. Có thể dùng Web Service Docker từ URL repo công khai và chọn đúng nhánh nếu tài khoản GitHub không quản lý repo. Dùng đường dẫn kiểm tra `/healthz` và tắt tự triển khai khi chưa rà soát thay đổi.

- Nhập `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` bằng biến môi trường riêng tư trên Render. Host là tên miền trong chứng chỉ của máy chủ MySQL. Không đặt `DATABASE_URL`.
- Blueprint tạo ngẫu nhiên `SECRET_KEY` và `KHOA_ADMIN_TOKEN`. Nếu tạo Web Service thủ công, dùng chức năng Generate cho cả hai, tối thiểu 32 ký tự mỗi khóa. Nếu nhà cung cấp sử dụng CA riêng, lưu chứng chỉ CA vào Secret Files và cấu hình đường dẫn `DB_CA_FILE`.
- Render tự cấp `RENDER_EXTERNAL_URL` để tạo liên kết QR. Ứng dụng dùng cookie Secure, tối đa hai kết nối MySQL mỗi tiến trình và thanh toán Sandbox nội bộ. Chỉ đặt `SHIPPING_RATES_JSON` khi có biểu phí được duyệt.
- Kiểm tra `/api/health`, `/khoa/api/products`, `/khoa/api/batches`, đăng nhập và mở trang trên điện thoại. Khách chưa đăng nhập phải nhận 403 ở `/khoa/api/dashboard`.

[Render Free](https://render.com/docs/free) có thể ngủ sau 15 phút không có truy cập. Filess Free giới hạn 10 MB mỗi database. Theo dõi dung lượng bảng sự kiện trước khi dùng lâu dài. Trang GitHub Pages tiếp tục phục vụ các mã QR danh mục đã in.

## Kiểm thử thanh toán ngày 23/12/2026

Tại `/san-pham`, mở **Thử mua mận sấy gừng**. Giá [Tripmart](https://tripmart.vn/product/man-tam-hoa-moc-chau-say-deo-vi-gung-cay) 50.000 đồng/gói 200 g dùng để tính thử. [GHN](https://ghn.vn/pages/dich-vu-giao-hang) công bố cước nội tỉnh Sơn La tới 3 kg là 15.500 đồng nội thành và 29.000 đồng ngoại thành, chưa tính phụ phí. Xem [eGap 2190](https://ninhbinh.egap.vn/cong-viec/2190) cho lịch sử sản xuất. Chưa có bằng chứng liên kết lô cụ thể với gói trên Tripmart.

API GET `/api/payments/sandbox/preview?quantity=1&region=urban` không ghi đơn hay doanh thu. Chọn `outer` để thử ngoại thành, thêm `&outcome=failed` hoặc `&outcome=success` để xem kết quả.

Chạy `python kiet/check_checkout_mysql.py` với DB_PORT, DB_USER và DB_PASSWORD của MySQL cục bộ có quyền tạo và xóa database thử. Script chỉ kết nối 127.0.0.1, tạo schema riêng rồi xóa sau kiểm thử. Dữ liệu biên kiểm thử không được nhập vào Filess. Trước khi mở bán cần xác nhận SKU, tồn kho, giá, biểu phí và hồ sơ lô với nhà cung cấp. Sandbox nội bộ không xác minh giao dịch ngân hàng.
