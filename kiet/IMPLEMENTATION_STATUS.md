> Báo cáo trước khi tích hợp. Xem [kết quả hiện tại](../docs/TEAM_HANDOFF.md).

# Trạng thái bàn giao phần Kiệt

| Hạng mục được phân công | Phần đã chuẩn bị | Điều kiện/giới hạn còn lại |
|---|---|---|
| Backend | Flask JSON API | Cần cài requirements và cấu hình database để chạy |
| Cơ sở dữ liệu | Model và schema MySQL, SQLite local, các view đọc cho Khoa | MySQL dùng chung chưa được cấp host/tài khoản để kiểm thử |
| Xác thực và phân quyền | Register/login/logout, password hash, session, CSRF, role customer/staff/admin | Admin được tạo qua CLI; cần tạo tài khoản trên môi trường nhóm |
| Sản phẩm | List/search/filter/detail/create/update/deactivate | Chưa nhập danh mục thật vì ZIP không cung cấp dữ liệu thương mại được xác nhận |
| Tồn kho | Điều chỉnh tồn, kiểm tra tồn khi thêm giỏ/đặt hàng, lịch sử biến động | Số tồn ban đầu do người có quyền nhập từ nguồn được nhóm xác nhận |
| Giỏ hàng | Thêm/sửa/xóa, tạm tính | Cần frontend Hương gọi API |
| Đơn hàng | Tạo đơn, lưu chi tiết, trạng thái, quyền xem đơn | Chưa có dữ liệu giao dịch lịch sử; đơn chỉ phát sinh từ thao tác thật trong demo |
| Voucher | Tạo và kiểm tra voucher fixed/percent, điều kiện đơn tối thiểu, giới hạn lượt và thời gian | Nhóm cần cung cấp chính sách/mã voucher demo đã thống nhất |
| Google Maps API | Config endpoint và geocoding endpoint | Chưa có API key; không thể xác minh dịch vụ Google thật |
| Thanh toán Sandbox | Luồng mô phỏng phiên và kết quả Sandbox nội bộ | Chưa có nhà cung cấp/tài khoản Sandbox; không thu tiền thật và không gọi cổng ngoài |
| Bảo mật | Password hash, role checks, CSRF, session cookie flags, parameterized ORM, security headers, không commit secrets | Cần HTTPS, secret mạnh, giới hạn API key, rà soát cấu hình khi triển khai |
| Phối hợp Khoa | View read-only cho products/orders/items/events, hợp đồng event | Cần thống nhất mapping product_id và batch_id thật trước khi JOIN/đối soát |
| Phối hợp Hương | Endpoint/payload/session/CSRF được mô tả | Chưa có frontend Hương trong ZIP để tích hợp xuyên suốt |

## Kiểm tra thực hiện trong môi trường bàn giao

- `python -m py_compile kiet/app.py`: đạt.
- `python -m py_compile` cho các file Python hiện có trong ZIP: đạt.
- Cài requirements và chạy Flask test client: chưa thực hiện được trong môi trường tạo gói vì không có kết nối package index; cần chạy sau khi cài dependencies trên máy người dùng.
- MySQL thật, Google Maps thật, cổng thanh toán Sandbox bên ngoài và tích hợp frontend: chưa xác minh do thiếu tài khoản/API key/đầu vào tích hợp.
