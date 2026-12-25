# Trạng thái bàn giao phần Kiệt

Cập nhật rà soát mã nguồn từ gói ZIP được cung cấp ngày 25/12/2026. Trạng thái này không thay thế nghiệm thu trên Render, Filess, payOS hoặc GHN.

## Kết quả rà soát và thay đổi

| Hạng mục | Kết quả hiện tại | Bằng chứng / giới hạn |
|---|---|---|
| Backend và API | Đã rà soát route xác thực, sản phẩm, tồn kho, giỏ hàng, đơn, voucher, thanh toán, shipping và view dashboard. | `kiet/app.py`; đã chạy `py_compile`. Chưa chạy Flask test client vì môi trường kiểm tra không có Flask và không truy cập được package index. |
| Hủy đơn chưa thanh toán | Đã sửa: khóa đơn, vô hiệu hóa `payment_reference`, hoàn tồn và trả lại lượt voucher. Xác nhận lại phiên cũ bị từ chối. | Bổ sung regression test vào `kiet/check_checkout_mysql.py`; cần chạy trên MySQL test được cấp quyền. |
| Hủy đơn đã thanh toán | Đã sửa: từ chối hủy để tránh hoàn kho nhưng vẫn giữ trạng thái đã thu tiền. Cần quy trình hoàn tiền riêng trước khi thay đổi trạng thái. | Bổ sung regression test vào `kiet/check_checkout_mysql.py`; chưa chạy được do thiếu MySQL/Flask dependencies. |
| Đơn payOS hết hạn | Đã sửa hai nhánh hết hạn: hoàn tồn, trả lượt voucher, xóa tham chiếu phiên và kết thúc đơn. | Cần chạy `check_checkout_mysql.py` với MySQL local để xác minh transaction và khóa dòng. |
| Phí giao hàng | Backend tính lại phí theo vùng/cước GHN, lưu `shipping_fee` và kiểm tra `expected_total = subtotal - discount + shipping_fee`. | Đã rà soát logic; chưa gọi GHN thật. Chỉ dùng biểu phí đã được duyệt hoặc quote GHN. |
| Voucher | API danh sách/validate/tạo đã có; hủy và hết hạn hiện trả lượt sử dụng. | Chưa có chính sách voucher kinh doanh đã xác nhận để nghiệm thu production. |
| UTM và dashboard views | `utm_medium` đã có trong model, schema/migration, đơn, event và view. | Đã rà soát model/schema/view. Cần kết nối MySQL dùng chung để đối soát dữ liệu thật. |
| QR ảnh tĩnh | Đã bổ sung `--scan` cho `check_report_mysql.py`. Đã giải mã thành công QR danh mục và QR website bằng OpenCV fallback trong môi trường này. | Kết quả lần chạy: catalog QR → `https://ngdangkhoa0605-web.github.io/farm-trace/`; website QR → `https://mua-lanh-khoa.onrender.com/`. Muốn chạy ZXing-C++ đúng yêu cầu, cài `zxing-cpp==3.2.2`; script tự ưu tiên ZXing khi có. |
| Docker | Dockerfile dùng Node 24 build frontend và Python 3.12/Gunicorn non-root; `render.yaml` khai báo Docker và health check. | Máy kiểm tra không có Docker CLI/Podman nên chưa build image. Không được đánh dấu Docker build là đạt. |
| Bảo mật | Không tìm thấy token GHN/payOS thực trong các file cấu hình được cung cấp; `.env` được ignore. | Không thể xác nhận token GHN từng lộ đã bị thu hồi. Chủ dịch vụ phải rotate token, cập nhật Render và thử token cũ bị từ chối. |
| MySQL chung | Schema và migration có sẵn; các view đọc cho Khoa đã có. | Chưa có quyền truy cập MySQL/Filess trong gói ZIP. Không chạy test có thao tác CREATE/DROP trên database production. |
| payOS/GHN thật | Chưa nghiệm thu. | Chưa có thông tin tài khoản/ủy quyền để tạo liên kết test 2.000đ hoặc gọi GHN. Không tạo giao dịch hoặc vận đơn thật. |

## Lệnh kiểm thử

Từ thư mục gốc dự án:

```powershell
python -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
python -X utf8 kiet/check_report_mysql.py --scan
```

Lệnh `--scan` chỉ giải mã hai ảnh QR minh chứng, không kết nối MySQL, payOS hoặc GHN.

Để chạy kiểm thử checkout đầy đủ, dùng môi trường Python đã cài `kiet/requirements.txt`, cấu hình `DB_USER`, `DB_PASSWORD` và `DB_PORT` cho MySQL tại `127.0.0.1`. Tài khoản phải được phép tạo và xóa database test. Script tạo schema tên ngẫu nhiên và xóa schema đó sau khi hoàn tất; tuyệt đối không trỏ `DB_HOST` sang Filess/production.

```powershell
python -X utf8 kiet/check_checkout_mysql.py
python -X utf8 kiet/check_report_mysql.py
```

## Các điều kiện còn thiếu để nghiệm thu toàn hệ thống

1. Thu hồi token GHN từng bị lộ, thay token mới trên Render và xác minh token cũ không còn hiệu lực.
2. Cấp quyền MySQL local/test để chạy hai script integration; sau đó mới xác nhận các test transaction, tồn kho, voucher và payment state.
3. Chạy Docker build trên máy có Docker/CI và lưu build log.
4. Chạy browser smoke test trên máy có Chrome được phép truy cập localhost; môi trường rà soát hiện tại chặn localhost theo chính sách quản trị.
5. Chủ tài khoản payOS phê duyệt giao dịch kiểm thử riêng 2.000đ; chỉ quét và kiểm tra người nhận/số tiền/nội dung, dừng trước xác nhận, hủy liên kết và đối chiếu trạng thái.
6. Chủ tài khoản xác nhận giá, tồn kho, SKU, ảnh, biểu phí, chính sách voucher và dữ liệu lô thật trước khi mở bán.
7. Kết nối MySQL dùng chung, đối chiếu ID số/SKU/ID chuỗi với Khoa, cấp view read-only và kiểm tra dashboard với nguồn thật.

Không ghi nhận thanh toán thật, doanh thu thật hoặc nghiệm thu mở bán trong lần rà soát này.
