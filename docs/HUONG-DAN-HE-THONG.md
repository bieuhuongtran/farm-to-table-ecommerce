# Mùa Lành — Truy cập hệ thống và danh sách việc cần làm

## Xóa đơn, yêu cầu hủy và hoàn tiền

- **Khách hàng** vào [Đơn hàng](https://mua-lanh-khoa.onrender.com/don-hang) trong đúng tài khoản hoặc phiên khách đã đặt. Chọn yêu cầu hủy cho đơn chưa thanh toán hoặc yêu cầu hoàn tiền cho đơn đã thanh toán. Nhập lý do, không gửi OTP hay thông tin ngân hàng.
- **Quản lý** vào [Quản lý](https://mua-lanh-khoa.onrender.com/quan-ly), lọc **Yêu cầu hủy / hoàn tiền** để duyệt hoặc từ chối. Tạm dừng giao khi chờ duyệt. Với mã đang hoạt động, chờ hết hạn hoặc hủy trên payOS rồi bấm **Đối soát payOS**. Nếu tiền đến trong lúc chờ hủy, kiểm tra yêu cầu hoàn tiền.
- Duyệt hoàn tiền chỉ ghi nhận nghĩa vụ hoàn. Quản lý phải hoàn riêng và lưu chứng từ. Báo cáo tiền đã thu tính theo giao dịch gốc, không tự trừ số tiền yêu cầu.
- **Xóa đơn** chuyển vào **Đã xóa** và loại khỏi báo cáo bán hàng hiện hành. **Khôi phục** đưa đơn trở lại báo cáo. Lịch sử payOS và đơn của người mua vẫn được lưu. Đơn chưa trả nhận tiền sau khi lưu trữ sẽ tự trở lại danh sách.
- Khi triển khai, ứng dụng tạo bảng `kiet_demo_order_cases` nếu chưa có. Không lưu bản sao dữ liệu đơn hàng vào Git.

## Mở thanh toán cho danh mục OCOP

Quản lý đã duyệt chuyển 87 SKU Sơn La sang payOS. Việc triển khai mã nguồn không tự bật thu tiền. Chỉ kích hoạt sau khi đối chiếu tên, SKU, đơn vị, giá và tồn kho trên MySQL. Đối chiếu số lượng hiển thị trong trang Quản lý và trường `payos` trên từng sản phẩm. Giá và tồn kho ban đầu do nhóm tạo, không phải thông tin xác nhận của nguồn OCOP.

- Khách nhập họ tên, số điện thoại, địa chỉ, phường/xã và tỉnh/thành phố. Chọn nội tỉnh 15.500đ, liên tỉnh 29.000đ hoặc giao nhanh 42.000đ theo biểu phí cũ. Không tạo vận đơn GHN. Sản phẩm người bán khai báo riêng vẫn dùng báo giá GHN.
- Mỗi đơn tạo một VietQR theo tổng tiền hàng và phí giao. Không dùng mã ưu đãi thử. Chỉ ghi nhận đã trả sau khi đối soát. Không chuyển lần hai khi chưa thấy trạng thái mới.
- Ở Quản lý → Người nhận, kiểm tra thông tin giao hàng. Thay đổi giá hoặc tồn kho thủ công sẽ tạm dừng bán SKU đó đến khi duyệt lại. Đơn thử cũ không được chuyển thành đơn thu tiền thật.

## Mốc kiểm tra trước khi mở bán

**Kiểm tra ngày 23/12/2026** trên [website Mùa Lành](https://mua-lanh-khoa.onrender.com/) và mã nguồn `85959b4`. **Chưa nghiệm thu thanh toán thật.** Toàn bộ 87 sản phẩm hiện có chỉ cho đặt thử.

## Đăng nhập theo vai trò

| Người dùng | Tài khoản và đường dẫn | Thao tác |
|---|---|---|
| Khách vãng lai | Mở [sản phẩm](https://mua-lanh-khoa.onrender.com/san-pham/OCOP-SL-0035) không cần tài khoản | Xem nguồn, tồn kho, tăng giảm số lượng và đặt thử. Giữ nguyên trình duyệt để xem lại phiên khách. |
| Khách hàng | [Đăng ký](https://mua-lanh-khoa.onrender.com/dang-ky) bằng email cá nhân rồi [đăng nhập](https://mua-lanh-khoa.onrender.com/dang-nhap) | Xem [giỏ hàng](https://mua-lanh-khoa.onrender.com/gio-hang) và [đơn của mình](https://mua-lanh-khoa.onrender.com/don-hang). Không tự chuyển đơn sang đang giao. |
| Quản lý | [Đăng nhập quản lý](https://mua-lanh-khoa.onrender.com/dang-nhap?next=/quan-ly) bằng `quanly@mualanh.example`, vai trò `staff` | Quản lý sản phẩm, giá, tồn kho, đơn hàng, thanh toán và [dashboard phân tích](https://mua-lanh-khoa.onrender.com/khoa/#analytics). |
| Người bán | [Kênh người bán](https://mua-lanh-khoa.onrender.com/nguoi-ban) dùng tài khoản được cấp quyền `seller` hoặc quản lý | Dùng tài khoản quản lý để xem kênh. Chưa xác nhận tài khoản `seller` hoặc `admin` riêng. |

Mật khẩu quản lý được lưu riêng ngoài Git. Dùng cửa sổ riêng tư khác để thử vai trò khách, tránh nhầm phiên.

### Dịch vụ vận hành

Tài khoản website không cấp quyền vào các dịch vụ dưới đây. Dùng tài khoản chủ dịch vụ hoặc thành viên được mời.

- [GitHub](https://github.com/bieuhuongtran/farm-to-table-ecommerce/tree/khoa) dùng nhánh `khoa`. Tài khoản `ngdangkhoa0605-web` quản lý [trang tra cứu tĩnh](https://github.com/ngdangkhoa0605-web/farm-trace).
- [Render](https://dashboard.render.com/web/srv-dclbabt9fdbs73cl7ih0) quản lý dịch vụ `mua-lanh-khoa`. [Filess](https://panel.filess.io/) quản lý MySQL.
- [payOS](https://my.payos.vn/) dùng kênh `Mua Lanh Website`. [GHN](https://khachhang.ghn.vn/) dùng cửa hàng Mùa lành. Chưa xác nhận email đăng nhập của từng dịch vụ.

## 1. Thanh toán khách hàng — ưu tiên trước khi mở bán

Dashboard có 7 đơn, 4 đơn được đánh dấu đã thanh toán, 1 đơn qua payOS và **0 đơn bán thật**. Tổng tiền thực đã đối soát là **0 đồng**. Cờ cấu hình payOS và GHN đã bật. Số đơn được đánh dấu thanh toán có thể gồm đơn giả lập.

- [x] Giải mã QR từ API cục bộ bằng ZXing và so khớp nội dung. QR đặt thử ghi `KHONG CHUYEN TIEN`. QR từ payOS giả lập cũng đọc đúng. QR in trên sản phẩm chỉ mở trang sản phẩm.
- [x] Kiểm tra giả lập trạng thái chờ, thành công, hết hạn và gửi lại yêu cầu. Không gọi payOS hoặc GHN trong bộ test.
- [ ] **Người phụ trách thanh toán** tạo liên kết payOS kiểm thử riêng 2.000đ sau khi được phép. Quét bằng ứng dụng ngân hàng, kiểm tra người nhận, số tiền và nội dung. Dừng trước nút xác nhận, hủy liên kết rồi kiểm tra trạng thái theo [API payOS](https://payos.vn/docs/api/). Không thu tiền từ hàng mẫu.
- [ ] **Quản lý** xác nhận giá và tồn của SKU thật trước khi duyệt. Từ tài khoản khách, mở đơn → Xem chi tiết → Kiểm tra giao dịch. Nếu QR lỗi, đối chiếu nội dung QR với phản hồi payOS và kiểm tra hạn liên kết trước khi tạo lại.
- [ ] Chỉ nghiệm thu nhận tiền sau một giao dịch được cho phép riêng. Kiểm tra mã đơn, số tiền, chữ ký webhook, trạng thái đã trả và doanh thu tăng đúng một lần. Không lấy ảnh chụp chuyển khoản làm xác nhận.

## 2. Backend và MySQL — bàn giao Kiệt, chưa thực hiện

- [ ] Rà soát quyền sở hữu đơn, tính giá, voucher, trừ và hoàn tồn khi hủy hoặc hết hạn. Thử hai đơn mua đồng thời sản phẩm cuối cùng trên môi trường riêng.
- [ ] Kiểm tra khóa ngoại, chỉ mục, lịch sử biến động kho, đối soát thu và hoàn tiền. Thử phục hồi bản sao lưu trước khi thay đổi schema.
- [ ] Đánh giá tách quyền quản lý khách hàng, sản phẩm và dòng tiền. Có thể bắt đầu bằng [vai trò MySQL](https://dev.mysql.com/doc/refman/8.4/en/roles.html) và view giới hạn cột nếu gói Filess cho phép. Phân biệt quyền nhân viên trên web với quyền truy cập SQL.
- [ ] Chỉ tách thành nhiều database sau khi có phương án giữ nhất quán đơn hàng, tồn kho và thanh toán khi một hệ thống gặp lỗi.

## 3. Docker — đã có cấu hình

- [x] `Dockerfile` dùng Node 24 để build giao diện và Python 3.12 chạy Gunicorn bằng người dùng không phải root. `render.yaml` dùng Docker, kiểm tra `/healthz` và tắt tự động deploy. MySQL chạy riêng trên Filess. Không cần thêm Docker để vận hành bản hiện tại.
- [ ] Chạy `docker build -t mua-lanh .` trên máy có Docker hoặc CI. Máy kiểm tra chưa có Docker CLI. Cân nhắc [Docker Compose](https://docs.docker.com/compose/intro/compose-application-model/) nếu nhóm cần khởi động web và MySQL thử nghiệm cùng nhau.

## 4. Bảo mật và kiểm thử

- [x] Đăng nhập quản lý, đọc dashboard và đăng xuất trên Render. Sau đăng xuất, API quản lý trả 401.
- [x] Trên môi trường cục bộ, khách bị từ chối khi sửa kho, chuyển trạng thái giao hàng, đọc dashboard hoặc sửa giỏ thiếu mã CSRF. Cả 5 bài `test_contract` đều đạt. Đây là kiểm thử chức năng có giới hạn.
- [ ] **Ưu tiên cao** thu hồi token GHN từng bị lộ, thay khóa trên Render, xác nhận khóa cũ hết hiệu lực. Đổi mật khẩu mẫu, cấp tài khoản riêng cho từng quản lý, bật MFA nơi hỗ trợ và dùng [kho bí mật](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- [ ] Trên staging, kiểm thử cách ly dữ liệu hai khách, giới hạn đăng nhập sai, hết hạn phiên và từ chối webhook sai chữ ký. Kiểm tra nhật ký không chứa mật khẩu, token hoặc dữ liệu ngân hàng.

### Mua từ mã sản phẩm

Quét tem để mở trang sản phẩm. Khi giỏ trống, chọn số lượng rồi bấm **Mua ngay với VietQR** cho sản phẩm được duyệt hoặc **Đặt thử với QR** cho hàng mẫu. Nếu giỏ đã có hàng, kiểm tra giỏ và tiếp tục đặt hàng. Không trộn hai loại hàng.

Xác nhận địa chỉ, phí vận chuyển và tổng tiền trước khi tạo đơn. Mã VietQR do payOS cấp cho từng đơn, không in cố định trên từng SKU. Nếu đã chuyển, vào Đơn hàng → Kiểm tra giao dịch, tránh chuyển lần nữa. QR đặt thử chỉ chứa thông tin, không thu tiền.

### Chạy lại kiểm thử QR

Từ thư mục gốc, dùng môi trường Python đã cài phụ thuộc của `kiet` và `khoa`. Cấu hình `DB_USER`, `DB_PASSWORD`, `DB_PORT` cho MySQL tại `127.0.0.1` có quyền tạo và xóa schema thử nghiệm. Không dùng tài khoản Filess.

```powershell
python -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
# Hai ảnh QR tĩnh, không cần MySQL
python -X utf8 kiet/check_report_mysql.py --scan
# Build trước khi chạy các bài tích hợp MySQL
npm.cmd --prefix huong run build
python -X utf8 kiet/check_checkout_mysql.py
python -X utf8 kiet/check_report_mysql.py --scan-payments
```
