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

## VietQR và đối soát payOS

Mặc định `PAYMENT_MODE=sandbox`. Tạo kênh nhận tiền, xác minh chủ tài khoản tại [payOS](https://my.payos.vn/) và lưu `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` trong Render Environment. Không nhập khóa vào Git hoặc chat. Trước khi mở bán, kiểm tra dữ liệu SKU, biểu phí và tài khoản thụ hưởng. Chỉ đặt `PAYMENT_MODE=payos` khi đã chuẩn bị đủ. Triển khai sẽ tạo bảng `kiet_bank_payments` trên MySQL.

Đăng ký webhook `https://mua-lanh-khoa.onrender.com/api/payments/payos/webhook` tại payOS sau khi bật chế độ thật. Kiểm tra xác thực webhook và thực hiện một đơn thật được chủ tài khoản duyệt. Đối chiếu số tiền và mã giao dịch trên sao kê. Nếu Render ngủ hoặc thông báo bị chậm, mở đơn và chọn **Kiểm tra giao dịch**. Chỉ một giao dịch khớp đủ số tiền được tự động ghi nhận. Giao dịch thiếu, thừa, chia nhỏ hoặc hủy sau khi tạo liên kết cần kiểm tra thủ công. Không tự chuyển lại khi chưa xác minh. Chuyển về Sandbox sẽ ngừng xử lý webhook, cần rà soát các liên kết đang chờ trước khi chuyển.

`python kiet/check_checkout_mysql.py` dùng SDK payOS thật để kiểm tra chữ ký nội bộ và mô phỏng phản hồi tạo liên kết, truy vấn giao dịch. Không gọi ngân hàng. Xem [SDK Python](https://payos.vn/docs/sdks/back-end/python/) và [API](https://payos.vn/docs/api/).

## Vận hành gian hàng và giao nhận

- Từ thư mục kiet với MySQL đã cấu hình, quản trị viên có thể chạy `flask --app app approve-seller` để cấp quyền cho tài khoản đã đối chiếu danh tính. Không cấp quyền chỉ dựa vào email tự khai. Người bán vào `/nguoi-ban`, nhập SKU, giá, tồn kho, ảnh có quyền sử dụng, nguồn, ngày xác nhận và kích thước đóng gói. Nhân viên duyệt mở bán hoặc điều chỉnh tồn kèm lý do. Trang gian hàng lọc theo tài khoản bán.
- Hai bảng mới `kiet_listings` và `kiet_reviews` được tạo khi khởi động. Không dùng dữ liệu OCOP hay trạng thái kho Tripmart để tự mở bán. Ảnh minh họa Wikimedia Commons trong `huong/assets/commons` được đối chiếu qua `huong/src/photos.mjs`, gồm tác giả, giấy phép và trang tệp gốc. Không dùng ảnh minh họa làm bằng chứng xuất xứ.
- Đặt `GHN_TOKEN` và `GHN_SHOP_ID` trong Render Environment để báo cước theo [API GHN](https://developer.ghn.vn/en/docs/order/calculate-fee). Mọi đơn cùng xuất phát từ kho của ShopId. Khách chọn tỉnh và phường/xã, đồng ý gửi địa chỉ khi bấm tính phí. Giá được kiểm tra lại trước khi đặt. Chỉ hỗ trợ một kiện dưới 20 kg, xếp chồng theo chiều cao. Đối chiếu kích thước thực tế trước khi giao. Nếu chưa có GHN, chỉ dùng giá đã duyệt trong `SHIPPING_RATES_JSON`.
- Đặt vận đơn trên GHN thủ công. Nhân viên xác nhận bàn giao rồi xác nhận đã giao trong trang đơn hàng. Chỉ đơn payOS đã thanh toán và hoàn tất mới được đánh giá một lần cho mỗi sản phẩm. Chưa tự động phân bổ tiền cho nhà bán, hoàn tiền hay đồng bộ trạng thái vận đơn.
- Render ở chế độ Sandbox chỉ cho phép tính thử. Trước khi bật nhận đơn cần xác minh thông tin kho, thông tin pháp lý của người bán, quyền sử dụng ảnh, phí, chính sách đổi trả, dữ liệu cá nhân và đối soát cổng thanh toán. Không ghi khóa vào Git.

## Bản báo cáo công khai

`web.py` luôn chọn REPORT_DEMO và Sandbox. Trên bản này, các hướng dẫn kích hoạt thu tiền thật phía trên không có hiệu lực. Không cần khóa ngân hàng hoặc GHN. Dữ liệu thương mại ghi vào bảng `kiet_demo_*`, cookie riêng, 87 mã OCOP Sơn La với giá, đơn vị và tồn kho mẫu và mã giảm 10% `MUALANH10`. Không cộng doanh số demo vào dữ liệu bán thật. Các hồ sơ OCOP vẫn dùng nguồn gốc ban đầu.

1. Mở `/san-pham` và chọn số lượng từ trang sản phẩm hoặc trang truy xuất. Hệ thống cấp phiên khách khi thêm hàng lần đầu.
2. Áp dụng MUALANH10 và chọn thanh toán. Chọn mức phí GHN mô phỏng rồi tạo đơn. Thông tin người nhận là dữ liệu mẫu cố định.
3. QR chỉ chứa văn bản. Chọn Xác nhận đặt thử.
4. Theo dõi đơn, mô phỏng bàn giao và nhận hàng, sau đó đánh giá. Không có tiền hay vận đơn thật.

Kiểm tra độc lập bằng `python kiet/check_report_mysql.py` với MySQL cục bộ như hướng dẫn trên. Bài thử chặn kết nối payOS/GHN và xác nhận không có yêu cầu gửi đi.

### Kiểm thử giới hạn trên Render

QR sản phẩm tại `/khoa/api/products/OCOP-SL-0035/qr.svg` mở trực tiếp `/san-pham/OCOP-SL-0035`. Chạy `python khoa/export_public.py <thư-mục-xuất>` để xuất lại mã in và các trang chuyển hướng GitHub Pages. Mã lô và mã thanh toán dùng riêng.

Chỉ quản trị viên triển khai được cấu hình `CHECKOUT_TEST_OWNER_ORDER` bằng mã đơn thử đã hoàn tất của người kiểm thử. Máy chủ đối chiếu chủ đơn với phiên đăng nhập. Nếu không đặt biến này, toàn bộ bản báo cáo vẫn chạy Sandbox.

- Lưu `GHN_TOKEN` và `GHN_SHOP_ID` trong Render Environment để người kiểm thử tra địa chỉ và phí cho kiện mẫu 500 g mỗi sản phẩm. Không gửi lệnh tạo vận đơn.
- Khi có thêm `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, tải lại trang. Chỉ tài khoản được chọn có thể tạo một đơn payOS. Yêu cầu có thời hạn 10 phút, không tự gửi lại khi mất phản hồi. Dừng ở mã thanh toán, không chuyển tiền. Nếu đã gửi yêu cầu nhưng không thấy mã, kiểm tra kênh trước khi xử lý.
- Gỡ biến chọn chủ đơn sau kiểm thử. Không dùng chế độ này để thu tiền, đối soát hoặc giao hàng. Đơn thử giữ số lượng trong kho mẫu.

### Phân quyền cửa hàng

- Tài khoản tự đăng ký luôn là khách hàng. Khách xem đơn của mình ở `/don-hang`, đặt thử và đánh giá sau khi giao xong.
- Nhân viên và quản trị viên vào `/quan-ly` để tra cứu đơn, lọc thanh toán, kiểm kê, điều chỉnh tồn kho có lý do và chuyển đơn đã xác nhận từ đóng gói sang đang giao rồi hoàn tất. Hai API chuyển trạng thái dùng cùng quy tắc phân quyền. Các biểu đồ nằm ở `/khoa/#analytics`.
- Giá trị đơn thử đã xác nhận không phải tiền thực thu. Mã payOS kiểm thử chưa đối soát không được giao và không tính doanh thu.
- Để tạo nhân viên mẫu một lần trong bản báo cáo, lưu giá trị do Werkzeug `generate_password_hash` với scrypt tạo từ mật khẩu ngẫu nhiên vào `REPORT_MANAGER_PASSWORD_HASH` trên Render. Khởi động ứng dụng rồi gỡ biến sau khi kiểm tra đăng nhập. Không ghi mật khẩu hay giá trị băm vào Git. Ứng dụng không nâng quyền hay thay mật khẩu của tài khoản sẵn có.
- Chạy `python kiet/check_report_mysql.py` để kiểm tra quyền tài khoản, dashboard, các trạng thái đơn và giới hạn thanh toán trong schema MySQL tạm.
