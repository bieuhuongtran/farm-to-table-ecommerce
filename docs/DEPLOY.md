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
