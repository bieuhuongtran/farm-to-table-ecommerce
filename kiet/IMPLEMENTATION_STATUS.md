# Trạng thái bàn giao phần Kiệt

## Kết quả kiểm thử cục bộ trên nhánh khoa

- MySQL 8.4.11, schema tạm. Hai bộ kiểm thử checkout và ứng dụng tích hợp đã đạt. Đơn đã trả tiền bị từ chối hủy với HTTP 409. Hủy đơn chưa trả tiền và đối soát đơn hết hạn trả kho, trả lượt voucher và xóa tham chiếu phiên đúng một lần.
- Đối soát có kiểm tra chữ ký, số tiền, callback lặp và yêu cầu gián đoạn. Dữ liệu payOS và GHN đều giả lập. Thời hạn được xử lý khi gọi đối soát, chưa có tác vụ tự quét đơn hết hạn.
- Chrome 390 × 844 trên máy cục bộ đã mở SKU OCOP-SL-0035, đặt thử và hiển thị QR. Đã kiểm tra đích của hai ảnh QR tĩnh và giải mã QR từ API kiểm thử bằng ZXing.
- Xem [hướng dẫn mua hàng](../docs/HUONG-DAN-HE-THONG.md). Chưa nghiệm thu nhận tiền thật hoặc vận chuyển thật.

## Lệnh kiểm thử

Từ thư mục gốc dự án:

```powershell
python -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
python -X utf8 kiet/check_report_mysql.py --scan
```

Lệnh `--scan` chỉ giải mã hai ảnh QR minh chứng, không kết nối MySQL, payOS hoặc GHN.

Để chạy kiểm thử checkout đầy đủ, dùng môi trường Python đã cài `kiet/requirements.txt`, cấu hình `DB_USER`, `DB_PASSWORD` và `DB_PORT` cho MySQL tại `127.0.0.1`. Tài khoản phải được phép tạo và xóa database test. Script tạo schema tên ngẫu nhiên và xóa schema đó sau khi hoàn tất; tuyệt đối không trỏ `DB_HOST` sang Filess/production.

```powershell
npm.cmd --prefix huong run build
python -X utf8 kiet/check_checkout_mysql.py
python -X utf8 kiet/check_report_mysql.py --scan-payments
```

## Các điều kiện còn thiếu để nghiệm thu toàn hệ thống

1. Thu hồi token GHN từng bị lộ, thay token mới trên Render và xác minh token cũ không còn hiệu lực.
2. Chạy Docker build trên máy có Docker/CI và lưu build log.
3. Kiểm tra toàn bộ giao diện trên thiết bị thật sau khi deploy.
4. Chủ tài khoản payOS phê duyệt giao dịch kiểm thử riêng 2.000đ; chỉ quét và kiểm tra người nhận/số tiền/nội dung, dừng trước xác nhận, hủy liên kết và đối chiếu trạng thái.
5. Chủ tài khoản xác nhận giá, tồn kho, SKU, ảnh, biểu phí, chính sách voucher và dữ liệu lô thật trước khi mở bán.
6. Kết nối MySQL dùng chung, đối chiếu ID số/SKU/ID chuỗi với Khoa, cấp view read-only và kiểm tra dashboard với nguồn thật.

Không ghi nhận thanh toán thật, doanh thu thật hoặc nghiệm thu mở bán trong lần rà soát này.
