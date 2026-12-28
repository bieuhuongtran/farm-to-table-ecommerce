# Mùa Lành — Hướng dẫn truy cập và vận hành

**[Mở cửa hàng](https://mua-lanh-khoa.onrender.com/) · [Quản lý](https://mua-lanh-khoa.onrender.com/quan-ly) · [Phân tích](https://mua-lanh-khoa.onrender.com/khoa/#analytics)**

Bản ứng dụng [a743361](https://github.com/bieuhuongtran/farm-to-table-ecommerce/commit/a743361) trên nhánh `khoa` đã được kiểm tra trên Render ngày 29/12/2026. **87 SKU OCOP đã bật thanh toán thật qua payOS.** Không dùng website công khai để tạo đơn giả lập. Giá và tồn kho ban đầu do nhóm thiết lập, sau đó được chủ dự án duyệt. Nguồn OCOP chỉ cung cấp hồ sơ sản phẩm và cơ sở sản xuất.

## Đăng nhập theo vai trò

| Người dùng | Tài khoản và đường dẫn | Thao tác |
|---|---|---|
| Khách vãng lai | Mở [sản phẩm](https://mua-lanh-khoa.onrender.com/san-pham/OCOP-SL-0035) không cần tài khoản | Xem nguồn, tồn kho, chọn số lượng và mua hàng. Giữ nguyên trình duyệt để xem lại phiên khách. |
| Khách hàng | [Đăng ký](https://mua-lanh-khoa.onrender.com/dang-ky) bằng email cá nhân rồi [đăng nhập](https://mua-lanh-khoa.onrender.com/dang-nhap) | Xem [giỏ hàng](https://mua-lanh-khoa.onrender.com/gio-hang) và [đơn của mình](https://mua-lanh-khoa.onrender.com/don-hang). Không tự chuyển đơn sang đang giao. |
| Quản lý | [Đăng nhập quản lý](https://mua-lanh-khoa.onrender.com/dang-nhap?next=/quan-ly) bằng `quanly@mualanh.example`, vai trò `staff` | Quản lý sản phẩm, giá, tồn kho, đơn hàng, thanh toán và [dashboard phân tích](https://mua-lanh-khoa.onrender.com/khoa/#analytics). |
| Người bán | [Kênh người bán](https://mua-lanh-khoa.onrender.com/nguoi-ban) dùng tài khoản được cấp quyền `seller` hoặc quản lý | Dùng tài khoản quản lý để xem kênh. Chưa xác nhận tài khoản `seller` hoặc `admin` riêng. |

Mật khẩu quản lý được lưu riêng ngoài Git. Dùng cửa sổ riêng tư khác để thử vai trò khách, tránh nhầm phiên.

### Dịch vụ vận hành

Tài khoản website không cấp quyền vào các dịch vụ dưới đây. Dùng tài khoản chủ dịch vụ hoặc thành viên được mời.

- [GitHub](https://github.com/bieuhuongtran/farm-to-table-ecommerce/tree/khoa) dùng nhánh `khoa`. Tài khoản `ngdangkhoa0605-web` quản lý [trang tra cứu tĩnh](https://github.com/ngdangkhoa0605-web/farm-trace).
- [Render](https://dashboard.render.com/web/srv-dclbabt9fdbs73cl7ih0) quản lý dịch vụ `mua-lanh-khoa`. [Filess](https://panel.filess.io/) quản lý MySQL.
- [payOS](https://my.payos.vn/) dùng kênh `Mua Lanh Website`. [GHN](https://khachhang.ghn.vn/) dùng cửa hàng Mùa lành. Chưa xác nhận email đăng nhập của từng dịch vụ.

## Mua hàng và thanh toán

1. Mở [danh mục](https://mua-lanh-khoa.onrender.com/san-pham) hoặc quét tem QR. Tem mở trang sản phẩm. Kiểm tra SKU, giá, đơn vị và số lượng còn trong kho.
2. Khi giỏ trống, chọn số lượng rồi bấm **Mua ngay với VietQR**. Nếu đã có hàng, mở [Giỏ hàng](https://mua-lanh-khoa.onrender.com/gio-hang), kiểm tra số lượng và chọn **Tiếp tục đặt hàng**.
3. Tại [Thanh toán](https://mua-lanh-khoa.onrender.com/thanh-toan), nhập tên người nhận, số điện thoại, địa chỉ, phường/xã và tỉnh/thành phố. Với 87 SKU Sơn La, chọn nội tỉnh 15.500đ, liên tỉnh 29.000đ hoặc giao nhanh 42.000đ. Hàng người bán dùng báo giá GHN phải đặt riêng.
4. Kiểm tra tổng tiền rồi bấm **Đặt hàng và tạo mã VietQR**. Mã payOS gắn với một đơn và có hạn 10 phút tính từ lúc tạo đơn. Quét bằng ứng dụng ngân hàng hoặc chọn **Mở payOS** trên điện thoại. Đối chiếu người nhận, số tiền và nội dung trước khi xác nhận.
5. Vào **Đơn hàng → Xem chi tiết → Kiểm tra giao dịch** nếu đã chuyển tiền nhưng trạng thái chưa cập nhật. Không chuyển lần hai. Khi cần hỗ trợ, cung cấp mã đơn cho quản lý.

## Khách yêu cầu hủy hoặc hoàn tiền

Trong [Đơn hàng](https://mua-lanh-khoa.onrender.com/don-hang), dùng đúng tài khoản hoặc phiên trình duyệt đã mua. Chọn **Yêu cầu hủy đơn** khi chưa trả tiền hoặc **Yêu cầu hoàn tiền** khi đã trả. Nhập lý do từ 3 đến 500 ký tự rồi bấm **Gửi yêu cầu**. Không nhập OTP, mật khẩu hay thông tin ngân hàng. Theo dõi kết quả trên cùng màn hình.

Khi chờ hủy, dừng chuyển tiền. Nếu hệ thống nhận tiền trong thời gian chờ, yêu cầu hủy chuyển thành yêu cầu hoàn. **Đã duyệt hoàn tiền** nghĩa là quản lý còn phải thực hiện chuyển hoàn thủ công.

## Quản lý cửa hàng

| Công việc | Cách thực hiện |
|---|---|
| Giá và kho | Tìm SKU, sửa giá hoặc điều chỉnh tồn kèm lý do. Sau khi thay đổi thủ công, kiểm tra và chọn **Duyệt bán thật → Mở thanh toán thật** để bán tiếp. |
| Thanh toán | Tìm mã đơn. Nếu webhook chậm, chọn **Đối soát payOS**. Chỉ ghi nhận tiền khi máy chủ xác minh giao dịch. Đối soát liên kết hết hạn hoặc đã hủy và chưa nhận tiền sẽ giải phóng lượng hàng giữ chỗ. |
| Giao hàng | Xem **Người nhận** và đối chiếu đơn đã trả. Chọn **Chuyển sang đang giao** rồi **Hoàn tất giao hàng** theo thực tế. Website không tự tạo vận đơn GHN. |
| Hủy hoặc hoàn | Lọc **Yêu cầu hủy / hoàn tiền**, đọc lý do rồi duyệt hoặc từ chối. Với QR chưa hết hạn, chờ hết hạn hoặc hủy liên kết trên payOS rồi đối soát. Khi duyệt hoàn, xử lý riêng và lưu chứng từ. |
| Xóa và khôi phục | Bấm **Xóa đơn** rồi xác nhận. Để đưa đơn trở lại báo cáo, chọn **Đã xóa → Khôi phục**. Đơn đang giao hoặc đang chờ xử lý yêu cầu bị chặn xóa. |

### Đọc số liệu sau khi xóa

- **Quản lý → Đã thu qua payOS** cộng các đơn thật đã xác minh, chưa trừ các khoản hoàn thủ công. **Phân tích → Doanh thu** tính đơn đã thanh toán và hoàn tất theo bộ lọc ngày, danh mục và kênh. Hai số có thể khác nhau.
- Xóa khỏi báo cáo vẫn giữ lịch sử người mua và giao dịch gốc. Nếu đơn đang lưu trữ nhận tiền muộn, hệ thống đưa đơn trở lại báo cáo. Xóa vĩnh viễn chỉ áp dụng riêng cho đơn mẫu có bản sao đã xác minh. Không đưa bản sao vào Git.
- Tại lần kiểm tra 29/12, 14 đơn cũ nằm trong **Đã xóa**, gồm 10 đơn mẫu và 4 đơn payOS. Có một đơn mới đã hoàn tất, độc lập với 14 đơn cũ. Đây là mốc kiểm tra, số liệu thực tế xem trực tiếp trên dashboard.

## Thay đổi và triển khai

- [b80c908](https://github.com/bieuhuongtran/farm-to-table-ecommerce/commit/b80c908) bổ sung duyệt danh mục, thông tin người nhận và phí theo khu vực.
- [fe10230](https://github.com/bieuhuongtran/farm-to-table-ecommerce/commit/fe10230) gỡ chức năng tạo đơn thử 2.000đ.
- [a743361](https://github.com/bieuhuongtran/farm-to-table-ecommerce/commit/a743361) thêm yêu cầu hủy/hoàn, xóa và khôi phục đơn, lọc báo cáo. Ứng dụng tự tạo bảng MySQL `kiet_demo_order_cases`. Tiền tố `kiet_demo_` vẫn dùng cho dữ liệu thật.
- Khi thay đổi mã chạy trên web, xem [hướng dẫn triển khai](DEPLOY.md). Trên Render chọn **Manual Deploy → Deploy latest commit** của nhánh `khoa`, đợi **Live** rồi kiểm tra [sức khỏe dịch vụ](https://mua-lanh-khoa.onrender.com/healthz), danh mục và quyền truy cập. Sửa Markdown không cần deploy.

## Việc tiếp theo cho backend và MySQL (Kiệt)

- [ ] Rà soát quyền sở hữu đơn, tính giá, voucher, trừ và hoàn tồn khi hủy hoặc hết hạn. Thử hai đơn mua đồng thời sản phẩm cuối cùng trên môi trường riêng.
- [ ] Kiểm tra khóa ngoại, chỉ mục, lịch sử biến động kho, đối soát thu và hoàn tiền. Thử phục hồi bản sao lưu trước khi thay đổi schema.
- [ ] Đánh giá tách quyền quản lý khách hàng, sản phẩm và dòng tiền. Có thể bắt đầu bằng [vai trò MySQL](https://dev.mysql.com/doc/refman/8.4/en/roles.html) và view giới hạn cột nếu gói Filess cho phép. Phân biệt quyền nhân viên trên web với quyền truy cập SQL.
- [ ] Chỉ tách thành nhiều database sau khi có phương án giữ nhất quán đơn hàng, tồn kho và thanh toán khi một hệ thống gặp lỗi.

## Docker — đã có cấu hình

- [x] `Dockerfile` dùng Node 24 để build giao diện và Python 3.12 chạy Gunicorn bằng người dùng không phải root. `render.yaml` dùng Docker, kiểm tra `/healthz` và tắt tự động deploy. MySQL chạy riêng trên Filess. Không cần thêm Docker để vận hành bản hiện tại.
- [ ] Chạy `docker build -t mua-lanh .` trên máy có Docker hoặc CI. Máy kiểm tra chưa có Docker CLI. Cân nhắc [Docker Compose](https://docs.docker.com/compose/intro/compose-application-model/) nếu nhóm cần khởi động web và MySQL thử nghiệm cùng nhau.

## Bảo mật và kiểm thử

- [x] Đăng nhập quản lý, đọc dashboard và đăng xuất trên Render. Sau đăng xuất, API quản lý trả 401.
- [x] Trên môi trường cục bộ, khách bị từ chối khi sửa kho, chuyển trạng thái giao hàng, đọc dashboard hoặc sửa giỏ thiếu mã CSRF. Cả 5 bài `test_contract` đều đạt. Đây là kiểm thử chức năng có giới hạn.
- [ ] **Ưu tiên cao** thu hồi token GHN từng bị lộ, thay khóa trên Render, xác nhận khóa cũ hết hiệu lực. Đổi mật khẩu mẫu, cấp tài khoản riêng cho từng quản lý, bật MFA nơi hỗ trợ và dùng [kho bí mật](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- [ ] Trên staging, kiểm thử cách ly dữ liệu hai khách, giới hạn đăng nhập sai, hết hạn phiên và từ chối webhook sai chữ ký. Kiểm tra nhật ký không chứa mật khẩu, token hoặc dữ liệu ngân hàng.

## Kiểm thử cục bộ

Từ thư mục gốc, dùng môi trường Python đã cài phụ thuộc của `kiet` và `khoa`. Cấu hình `DB_USER`, `DB_PASSWORD`, `DB_PORT` cho MySQL tại `127.0.0.1` có quyền tạo và xóa schema thử nghiệm. Không dùng tài khoản Filess.

```powershell
python -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
# Hai ảnh QR tĩnh, không cần MySQL
python -X utf8 kiet/check_report_mysql.py --scan
# Build trước khi chạy các bài tích hợp MySQL
npm.cmd --prefix huong run build
npm.cmd --prefix huong test
python -X utf8 kiet/check_checkout_mysql.py
python -X utf8 kiet/check_report_mysql.py --scan-payments
```
