# Mùa Lành — Kế hoạch tối ưu và kiểm thử bàn giao

**Phạm vi đã duyệt, chờ nhóm triển khai.** Bản tham chiếu `90e8b86` trên nhánh `khoa`. Xem [tài khoản, đường dẫn và quy tắc thanh toán](HUONG-DAN-HE-THONG.md). Các ô trống là việc cần triển khai hoặc kiểm chứng lại, kể cả khi đã có chức năng.

## Bắt đầu từ đâu?

1. Hương đo trước khi sửa. Kiệt chuẩn bị API và MySQL thử nghiệm riêng. Khoa chốt danh sách SKU và số liệu dashboard cùng thời điểm.
2. Làm nhóm P0 trước, sau đó P1 và P2. Người phụ trách cập nhật ô việc, gắn PR và bằng chứng đã ẩn dữ liệu cá nhân. Nhờ một thành viên khác kiểm tra lại.
3. Chỉ dùng dữ liệu thử ở môi trường riêng. 87 SKU trên Render đã bật payOS thật. Kiểm thử trên MySQL cục bộ với payOS và GHN giả lập. Không chuyển tiền, tạo vận đơn, chạy kiểm thử tải trên Render hoặc dùng dịch vụ tính phí.

### Điểm xuất phát

[Báo cáo Lighthouse cũ](../huong/evidence/lighthouse/home-final.report.json) đo trang chủ **localhost trên mobile** đạt 78 hiệu năng, 100 khả năng tiếp cận, 96 thực hành tốt và 100 SEO. Cần đo lại trên cùng môi trường để so sánh. Không dùng các điểm này làm kết quả của Render.

Giao diện đã có yêu thích lưu trên trình duyệt, tìm kiếm không dấu và một số ảnh tải chậm theo vị trí. Kiểm tra hành vi hiện tại trước khi bổ sung. Bắt đầu ở `huong/src/app.mjs`, `core.mjs`, `market.mjs` và `styles.css`. Đối chiếu API với [hợp đồng tích hợp](INTEGRATION_CONTRACT.md).

## P0 — Luồng mua hàng, tốc độ và an toàn

|---|---|---|
- [ ] **01 · Hương** Đo trang chủ, danh mục, chi tiết, giỏ và thanh toán trên mobile và desktop. Lưu Lighthouse, thời gian API và lỗi console. Tìm tài nguyên chặn hiển thị, yêu cầu API trùng và mã tải thừa.
- [ ] **02 · Hương** Nén ảnh có nguồn, cân nhắc WebP và `srcset`. Khai báo kích thước, ưu tiên ảnh chính, chỉ trì hoãn ảnh ngoài màn hình. Thử ảnh lỗi và mạng chậm. Không vỡ khung hoặc hiển thị sai sản phẩm.
- [ ] **03 · Hương** Thử màn hình 360, 390, 768 và 1366 px, thêm một điện thoại thật. Kiểm tra menu, bộ lọc, bàn phím, quay lại, nút mua và QR. Không cuộn ngang ngoài ý muốn, không che tổng tiền hay nút xác nhận.
- [ ] **04 · Kiệt + Khoa** Thử thanh toán giả lập thành công, thất bại, hết hạn, mất kết nối và callback lặp. Đối chiếu trạng thái khách, quản lý và doanh thu. Không cộng trùng, không tính đơn mẫu vào tiền thực nhận.
- [ ] **05 · Kiệt + Hương** Thử tăng giảm, xóa, tải lại, giá thay đổi, hết hàng, bấm đặt hai lần và hai khách mua món cuối. Giỏ giữ đúng số lượng theo phiên, không lẫn tài khoản, không âm kho, mỗi lần mua chỉ tạo một đơn.
- [ ] **06 · Kiệt** Chạy kiểm thử phân quyền trên môi trường riêng cho khách, người bán và quản lý. Kiểm tra cách ly đơn, quyền sửa kho, trạng thái giao hàng, CSRF, hết phiên và đăng xuất. Xử lý mục bảo mật còn mở trong hướng dẫn hệ thống.
- [ ] **12 · Khoa** Rà `Dockerfile`, `render.yaml` và `web.py`. Đo lần mở đầu sau thời gian nghỉ riêng với các lần máy chủ đã chạy. Kiểm tra `/healthz`, chỉ lưu đệm tài nguyên công khai phù hợp. Không lưu đệm phiên, đơn, QR thanh toán hoặc dashboard dùng chung.

**Kiểm tra ngân hàng còn chờ riêng.** QR sản phẩm mở trang bán hàng. QR đặt thử không dùng chuyển tiền. Khi được phép tạo liên kết payOS riêng, mở QR trên màn hình khác, quét bằng ứng dụng ngân hàng, so người nhận, số tiền và nội dung. Dừng trước xác nhận, hủy liên kết và kiểm tra trạng thái. Đọc được QR chưa chứng minh tiền đã về. Ghi riêng kết quả đối soát khi chủ tài khoản cho phép giao dịch.

**Kiệt phụ trách backend và MySQL** theo [mục 2 của hướng dẫn](HUONG-DAN-HE-THONG.md). Việc tách database cần quyết định riêng sau khi rà soát.

## P1 — Trải nghiệm, quản lý và vận hành

- [ ] **07 · Hương** Thêm trạng thái đang tải, rỗng, lỗi và thử lại. Giữ dữ liệu biểu mẫu khi mất mạng. Chuyển trang không giật, tôn trọng tùy chọn giảm chuyển động.
- [ ] **08 · Khoa** Đo thời gian tải `khoa/static/dashboard.js` và `huong/src/management.mjs`. Đổi liên tục bộ lọc, kiểm tra ít nhất 5 biểu đồ, khoảng ngày trống và đối chiếu tổng với đơn nguồn. Kết quả cũ không ghi đè bộ lọc mới.
- [ ] **09 · Hương** So kết quả có dấu và không dấu, gồm đ/d. Bổ sung gợi ý dùng được bằng bàn phím, kết hợp bộ lọc và xóa tìm kiếm. Thử gõ nhanh và không có kết quả.
- [ ] **10 · Khoa** Giải mã toàn bộ 87 QR sản phẩm, so URL HTTPS, SKU, trang đích và tồn kho với danh mục. Lưu danh sách mã lỗi. Quét đại diện bằng điện thoại và thử SKU không tồn tại.
- [ ] **13 · Kiệt** Trên máy cục bộ, thử lần lượt 1, 5 và 10 phiên đồng thời, mỗi mức 2 phút. Ghi p95, số lỗi, đơn trùng, chênh tồn. Tách lỗi nghiệp vụ dự kiến khỏi lỗi máy chủ. Dừng nếu có yêu cầu đi ra dịch vụ thật.
- [ ] **14 · Khoa + Kiệt** Theo dõi lỗi 5xx, API chậm và sức khỏe dịch vụ. Thử cảnh báo bằng lỗi giả lập cục bộ. Ghi người tiếp nhận và cách xử lý. Nhật ký không chứa khóa, thông tin ngân hàng hoặc dữ liệu khách.

## P2 — Khả năng tìm thấy website và tính năng bổ sung

- [ ] **11 · Hương** Kiểm tra tiêu đề, mô tả, canonical, ảnh chia sẻ, sitemap và robots.txt. Mở trực tiếp từng URL sản phẩm. Loại trang riêng tư khỏi sitemap.

|---|---|---|
- [ ] **Yêu thích · Hương** Thêm, bỏ, lọc và tải lại đúng SKU. Xác định rõ phạm vi lưu theo trình duyệt hoặc tài khoản.
- [ ] **Đã xem gần đây · Hương** Mới nhất lên đầu, không trùng SKU, có cách xóa lịch sử.
- [ ] **Tìm kiếm không dấu · Hương** Đạt mục 09 cả trên điện thoại.
- [ ] **Lưu giỏ hàng · Kiệt + Hương** Đạt mục 05, kiểm tra lại tồn và giá trước khi đặt.
- [ ] **Tiến trình đơn · Hương** Hiển thị đúng trạng thái API, gồm hủy và chờ trả tiền. Khách chỉ xem tiến trình.
- [ ] **Thông báo đơn · Kiệt + Hương** Hiện một lần cho mỗi lần đổi trạng thái đúng chủ đơn.
- [ ] **Cảnh báo tồn thấp · Khoa** Kiểm tra trên, bằng và dưới ngưỡng quản lý chọn. Phân biệt hết hàng và sắp hết.
- [ ] **Xuất Excel · Khoa + Kiệt** Chỉ quản lý được xuất. File .xlsx khớp bộ lọc, tổng tiền, ngày và SKU. Tách đơn thử, loại dữ liệu nhạy cảm.
- [ ] **Về đầu trang · Hương** Nút hoạt động bằng chạm và bàn phím, không che nút mua.
- [ ] **Cài đặt PWA · Hương** Kiểm tra manifest, biểu tượng, mở từ màn hình chính, cập nhật phiên bản. Khi mất mạng, không báo đặt thành công hoặc tự gửi lại thanh toán.

## Chạy kiểm thử và ghi kết quả

Chạy từ gốc kho. Dùng Node 24 để khớp Docker. Khởi động [API Kiệt](../kiet/README.md) và [API Khoa](../khoa/README.md) với dữ liệu thử riêng. Frontend mặc định chuyển tiếp đến cổng 5001 và 5000 tương ứng.

```powershell
npm.cmd --prefix huong run build
npm.cmd --prefix huong test
node --check khoa/static/dashboard.js
npm.cmd --prefix huong run dev
```

Ở cửa sổ thứ hai, chạy `npm.cmd --prefix huong run test:browser` với Chrome và frontend tại `http://127.0.0.1:4173`. Chạy thêm [kiểm thử QR cục bộ](HUONG-DAN-HE-THONG.md). Lưu bằng chứng mới ở thư mục riêng theo commit, tránh ghi đè báo cáo gốc.

### Phiếu so sánh trước và sau

Ghi URL, commit, trình duyệt, thiết bị, cấu hình mạng và thời điểm đo. Mỗi trang dùng cùng cấu hình, lấy trung vị 3 lần Lighthouse. Đo API khi máy chủ đã hoạt động, ghi số mẫu. Đo INP từ tương tác người dùng, không suy ra từ điểm Lighthouse. Nếu thiếu dữ liệu, ghi “chưa đo”.

| Chỉ số | Mục tiêu đã duyệt | Trước | Sau | Bằng chứng |
|---|---:|---|---|---|
| Performance / Accessibility / Best Practices / SEO | Mỗi mục ≥ 90 | — | — | — |
| LCP | ≤ 2,5 giây | — | — | — |
| INP | ≤ 200 ms | — | — | — |
| CLS | ≤ 0,1 | — | — | — |
| API thông thường khi máy chủ đã chạy | ≤ 500 ms, đề xuất đánh giá p95 | — | — | — |
| Lỗi JavaScript khi mua hàng | 0 | — | — | — |
| Lần mở đầu sau khi máy chủ nghỉ | Ghi riêng | — | — | — |

## Phát hành và bàn giao

- [ ] Đính kèm báo cáo trước/sau, ảnh mobile, kết quả test và danh sách lỗi còn mở kèm người phụ trách. Ghi rõ chỉ tiêu chưa đạt.
- [ ] Chạy `git diff --check`, rà dữ liệu nhạy cảm, commit theo hạng mục và đưa thay đổi đã review lên `khoa`.
- [ ] Ghi commit đang chạy để có thể quay lại. [Deploy thủ công](DEPLOY.md) đúng commit trên Render, kiểm tra `/healthz`, trang sản phẩm, QR, giỏ, đăng nhập và dashboard trên điện thoại.
- [ ] Nếu lỗi nghiêm trọng, quay lại bản ổn định và xác minh lại. Ghi URL, commit triển khai, người kiểm tra và thời điểm nghiệm thu.
