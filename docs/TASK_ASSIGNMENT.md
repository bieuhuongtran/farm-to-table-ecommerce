# Phân công và kế hoạch triển khai

## 1. Nguyên tắc phối hợp

- Các thành viên cùng thống nhất yêu cầu, luồng nghiệp vụ, dữ liệu dùng chung và lựa chọn công nghệ trước khi bắt đầu triển khai ứng dụng.
- Phân công dưới đây xác định đầu mối phụ trách; các hạng mục giao nhau cần trao đổi và rà soát chéo.
- Thay đổi ảnh hưởng đến phạm vi, cấu trúc dữ liệu hoặc luồng demo cần được thông báo cho cả nhóm và cập nhật tài liệu.
- Chỉ dùng dữ liệu có nguồn và được phép sử dụng. Không tự sinh sản phẩm, lô, nhật ký, đơn, event hay sự cố để lấp chỗ trống; nếu nguồn chưa có thì để trống và nêu rõ.

## 2. Phân công theo thành viên

| Thành viên | Hạng mục phụ trách |
|---|---|
| **Hương** | Frontend; giao diện responsive; blog SEO; landing page; Flash Sale; social sharing; UTM và event tracking. Phối hợp thống nhất nội dung, trạng thái giao diện và sự kiện cần theo dõi với các thành viên liên quan. |
| **Kiệt** | Backend; cơ sở dữ liệu; xác thực và phân quyền; sản phẩm; tồn kho; giỏ hàng; đơn hàng; voucher; Google Maps API; thanh toán Sandbox; bảo mật. Phối hợp thống nhất hợp đồng dữ liệu và luồng tích hợp với giao diện, truy xuất và dashboard. |
| **Khoa** | Quản lý lô hàng; nhật ký canh tác; truy xuất QR Code; dữ liệu từ nguồn được cấp quyền; phân tích dữ liệu có nguồn; dashboard tương tác. Phối hợp thống nhất cấu trúc dữ liệu lô hàng, sản phẩm và giao dịch để QR và dashboard sử dụng nhất quán. |

### 2.1. Nhiệm vụ tiếp theo sau khi rà soát mã

[Báo cáo sau tích hợp](TEAM_HANDOFF.md) ghi các phần đã chạy, kết quả kiểm thử và dữ liệu còn thiếu.

Phạm vi rà soát gồm `main@0fee1e6` và `feature/huong-frontend@c8da1d6`. Các ô dưới đây theo dõi lần tích hợp tiếp theo. Đánh dấu khi có kết quả và liên kết minh chứng trong PR.

**Ưu tiên trước khi nghiệm thu** — Kiệt xử lý trạng thái thanh toán và cùng Khoa chốt MySQL, ID sản phẩm, nguồn sự kiện. Hương có thể kiểm tra giao diện ngay. Để kiểm tra trọn luồng, nhóm cần ít nhất một sản phẩm có giá, tồn kho và lô đã xác minh.

#### Hương — Frontend, kiểm thử và trải nghiệm mua hàng

Nhánh frontend đã có báo cáo tại `huong/docs/TEST_REPORT.md` với 39 ca đạt và một ca bị chặn do danh mục bán hàng trống. Đây là kết quả đã ghi nhận trên nhánh riêng.

- [x] Cài hoặc xác nhận Node.js và npm trên máy tích hợp. Dùng bản có sẵn `WebSocket` cho kiểm thử Chrome (Hương đã dùng Node.js 26). Trong `huong/`, chạy `npm run build`, `npm test`, `npm run dev` và chạy `npm run test:browser` ở cửa sổ khác.
- [x] Kiểm tra giao diện trên điện thoại và máy tính, lưu ảnh responsive và báo cáo Lighthouse sau tích hợp. So sánh thời gian tải và khả năng truy cập với báo cáo trước.
- [ ] Hoàn thiện luồng chọn sản phẩm, giỏ hàng, voucher, phí giao hàng và thanh toán. Hiển thị tổng tiền từ API, xử lý hết hàng, lỗi mạng và thử lại mà không tạo đơn trùng.
- [ ] Gửi `utm_medium` khi tạo đơn trong `huong/src/app.mjs` cùng source và campaign. Kiểm tra API phiên đăng nhập, CSRF, đặt hàng, Sandbox và mở đúng hồ sơ QR từ sản phẩm đã đối chiếu.

#### Kiệt — Backend và nghiệp vụ

- [ ] **Ưu tiên cao** — Khi hủy đơn, `kiet/app.py` hoàn kho nhưng hai API Sandbox vẫn cho phép tạo hoặc xác nhận phiên với đơn đã hủy chưa trả tiền. Kiểm tra chế độ Sandbox và trạng thái đơn ở cả hai API. Khóa đơn khi xác nhận, từ chối phiên cũ sau khi hủy và bảo đảm hai yêu cầu đồng thời chỉ ghi một `purchase`.
- [ ] Kiểm thử Sandbox thành công, thất bại, thử lại, hủy và xác nhận lặp. Đối chiếu trạng thái đơn, tồn kho, lượt dùng voucher và sự kiện. Ghi rõ kết quả mô phỏng nội bộ và kết quả từ cổng ngoài nếu có.
- [x] Thêm `utm_medium` vào API, model, migration MySQL, đơn, sự kiện và view dashboard. Kiểm tra giá trị được giữ đến `purchase`.
- [x] Xây dựng API Flash Sale và ảnh sản phẩm. Bổ sung API danh sách voucher khả dụng bên cạnh hai API tạo và xác thực đã có. Thống nhất với Hương dữ liệu giá, thời hạn, điều kiện và ảnh có nguồn.
- [ ] Tính phí giao hàng theo quy tắc nhóm thống nhất. Lưu phí vào đơn và đối chiếu tổng thanh toán bằng tiền hàng trừ giảm giá cộng phí giao hàng.
- [ ] Cấu hình MySQL chung với Khoa, cấp quyền đọc các view đơn, chi tiết đơn và sự kiện. Bàn giao cấu hình mẫu, giữ mật khẩu ngoài Git. Cung cấp ID số và SKU để đối chiếu danh mục.

#### Khoa — Database, QR và Dashboard

Xem [kết quả kiểm thử MySQL và đầu vào còn thiếu](../khoa/README.md).

- [x] Đã nhập 87 sản phẩm OCOP Sơn La từ 11 trang công khai. Mục tiêu ban đầu từ 5 lên **50–100 sản phẩm** có nguồn. Lưu URL, mã gốc, ngày lấy và kiểm tra trùng. Chỉ đưa vào danh mục bán khi có giá và tồn kho xác thực.
- [ ] Cùng Kiệt lập bảng đối chiếu ID số, SKU và ID chuỗi của Khoa. Báo cáo các mã thiếu hoặc trùng, chỉ gắn QR khi đã xác nhận quan hệ sản phẩm và lô.
- [ ] Cấu hình `PUBLIC_BASE_URL` bằng tên miền HTTPS triển khai. Quét QR bằng điện thoại ngoài mạng nội bộ, kiểm tra `/trace/{batch_id}` mở đúng lô và mã lạ trả 404.
- [ ] Nhập lô và nhật ký canh tác từ hồ sơ nhà cung cấp được phép sử dụng. Đối chiếu cơ sở, mốc thời gian, hạn dùng và nguồn từng nhật ký theo mục 5.1.
- [ ] Kết nối dashboard với các view của Kiệt. Website gửi `/api/events` tới Kiệt nhưng `khoa/app.py` hiện đếm `khoa_events`. Đối chiếu từng bước từ `product_view` đến `purchase` theo cùng khoảng thời gian. Chỉ tính giao dịch do backend xác nhận, tránh đếm lại khi đồng bộ.
- [ ] Trong 7 biểu đồ đã khai báo ở `khoa/static/dashboard.js`, nghiệm thu tối thiểu 5 biểu đồ tương tác gồm doanh thu, danh mục, bài viết, sản phẩm và trạng thái đơn. Thử lọc theo ngày, kênh, danh mục, mở chi tiết doanh thu và đối chiếu với MySQL. Lưu ảnh và số liệu đối soát.

## 3. Kế hoạch triển khai

Thời lượng từng giai đoạn do nhóm xác định theo lịch môn học. Các giai đoạn và đầu ra dự kiến:

| Giai đoạn | Công việc chính | Đầu ra / điểm rà soát |
|---|---|---|
| 1. Thống nhất yêu cầu | Chốt MVP, vai trò, luồng nghiệp vụ, dữ liệu, lựa chọn công nghệ và cách demo; ghi nhận phụ thuộc tích hợp. | Phạm vi và luồng được cả nhóm thống nhất; danh sách quyết định và câu hỏi còn mở. |
| 2. Thiết kế và chuẩn bị dữ liệu | Thống nhất cấu trúc sản phẩm, lô hàng, nhật ký, đơn và sự kiện; lập kế hoạch thu nhận dữ liệu thật, quyền truy cập và dashboard. | Mô hình dữ liệu/đặc tả giao tiếp được rà soát; quy ước mã và dữ liệu dùng chung. |
| 3. Xây dựng các hạng mục | Phát triển các phần theo phân công; tích hợp dần giao diện, nghiệp vụ, QR và dữ liệu. | Từng luồng chính có thể trình diễn; lỗi và phụ thuộc được ghi nhận, phân công xử lý. |
| 4. Tích hợp và rà soát | Kiểm tra luồng xuyên suốt, quyền truy cập, dữ liệu hiển thị, responsive, QR, dashboard và tích hợp Sandbox nếu khả dụng. | Đối chiếu tiêu chí hoàn thành; chuẩn bị dữ liệu và tài khoản demo; thống nhất phương án dự phòng cho dịch vụ ngoài. |
| 5. Hoàn thiện demo và báo cáo | Chạy thử kịch bản, rà soát nội dung thuyết trình và giới hạn MVP; cập nhật tài liệu. | Demo có thể thực hiện nhất quán; tài liệu và kết quả phản ánh đúng trạng thái triển khai. |

## 4. Trách nhiệm phối hợp

- **Thống nhất dữ liệu:** Kiệt điều phối trao đổi về cấu trúc dữ liệu nghiệp vụ; Khoa rà soát phần lô hàng, nhật ký và dữ liệu phân tích; Hương rà soát dữ liệu cần thể hiện trên giao diện. Cả nhóm xác nhận trước khi dùng chung.
- **Tích hợp giao diện và nghiệp vụ:** Hương và Kiệt thống nhất các màn hình, trạng thái, dữ liệu trao đổi và thông báo lỗi/thành công.
- **Tích hợp truy xuất và dashboard:** Khoa thống nhất định danh lô hàng và nguồn dữ liệu với Kiệt; phối hợp với Hương về điểm truy cập QR và cách trình bày thông tin.
- **Theo dõi tiến độ:** Mỗi thành viên cập nhật trạng thái, đầu ra và vướng mắc tại điểm rà soát chung; các phụ thuộc cần hỗ trợ được nêu sớm.
- **Rà soát chéo:** Cả nhóm cùng rà soát các luồng demo, nội dung tiếng Việt, tính nhất quán dữ liệu và cách diễn giải số liệu.
- **Quản lý thay đổi:** Thay đổi ảnh hưởng đến chức năng, dữ liệu hoặc demo cần được thống nhất tập thể trước khi cập nhật phạm vi.

## 5. Dữ liệu và dashboard

- Mục tiêu **50–100 sản phẩm có nguồn và quyền sử dụng**. Hiện module có 5 bản ghi thực phẩm lấy từ trang công khai OCOP Sơn La; API đầy đủ yêu cầu tài khoản.
- Đơn hàng 3–6 tháng chỉ nạp từ database doanh nghiệp được ủy quyền; không tự sinh giao dịch, khách hàng, event hay sự cố.
- Khoa nhập dữ liệu batch/log từ đơn vị chịu trách nhiệm; Kiệt cấp kết nối database và schema; Hương phối hợp cách hiển thị nguồn và trường còn thiếu.
- Dashboard có thể trình bày tối thiểu 5 biểu đồ khi database có đủ dữ liệu. Khi chưa có, hiển thị trạng thái rỗng/0 và không tạo số liệu thay thế.
- Lưu nguồn, ngày trích xuất, phạm vi, giấy phép/quyền truy cập và thống kê bản ghi cho mỗi lần nhập.

## 5.1. Đầu vào cần bàn giao để hoàn thành mục C — Khoa

Các đầu vào dưới đây là phụ thuộc của nhóm và chủ sở hữu dữ liệu; không thay bằng dữ liệu tự tạo. Cấu hình bí mật phải được cung cấp qua `.env`/secret manager, không gửi trong chat hoặc commit lên Git.

| Đầu vào cần có | Người/đơn vị bàn giao | Điều kiện hoàn thành |
|---|---|---|
| MySQL host/port, tên database đã tạo, user và quyền trên schema; xác nhận được phép tạo các bảng `khoa_*` | Chủ database/Kiệt | Kết nối được bằng cấu hình bí mật; rà soát schema và kiểm tra khởi tạo trên MySQL thật. Không tự tạo database trên máy chủ quản lý. |
| Schema hoặc view đọc được cho sản phẩm, đơn hàng, chi tiết đơn, trạng thái thanh toán, khu vực/tọa độ, bài viết và nguồn UTM | Kiệt | Chốt khóa nối `product_id`/`batch_id`/`order_id`, trạng thái được tính là hoàn tất, cách xử lý hủy/hoàn tiền và nguồn doanh thu; dùng view chỉ đọc nếu dữ liệu thuộc hệ thống khác. |
| Hợp đồng event chung và nơi phát event | Kiệt + Hương | Chốt tên/payload cho `page_view`, `product_view`, `add_to_cart`, `begin_checkout`, `purchase`, `click_share` và UTM/device/article; `purchase` chỉ ghi từ backend sau khi xác nhận giao dịch, không tin event trình duyệt. |
| Danh mục sản phẩm có quyền sử dụng và hồ sơ lô/nhật ký do nhà cung cấp xác nhận | Chủ dữ liệu/nhà cung cấp; Kiệt hỗ trợ nguồn sản phẩm | Có nguồn, ngày lấy, đơn vị cung cấp, mã lô, mốc thời gian, địa điểm/hoạt động và tài liệu tham chiếu nếu có. Trường thiếu để trống; không suy ra chứng nhận hữu cơ. Cổng Sơn La cần tài khoản/API được ủy quyền hoặc file export hợp lệ. |
| Quyền dùng dữ liệu đơn hàng lịch sử và dữ liệu sự cố | Chủ database/Kiệt | Có phạm vi thời gian và quyền truy cập rõ; loại bỏ/che thông tin cá nhân không cần cho dashboard. Không tạo đơn, event hay sự cố để đạt số lượng mục tiêu. |
| URL HTTPS công khai và cách tích hợp trang truy xuất vào website | Kiệt + Hương | QR trỏ tới đúng trang batch công khai, không chứa dữ liệu nhạy cảm; giao diện thể hiện nguồn và trạng thái thiếu/thu hồi/hết hạn. QR truy xuất không thay cho VietQR thanh toán. |
| Kịch bản và bằng chứng nghiệm thu | Khoa + cả nhóm | Kiểm tra tối thiểu 5 biểu đồ/bộ lọc, drill-down, geo-map khi có tọa độ, hạn dùng, funnel và cảnh báo; đối soát tổng đơn/doanh thu với nguồn; lưu kết quả test, ảnh demo và giới hạn dữ liệu. |

Khoa cập nhật trạng thái từng đầu vào và kết quả đối soát trong `khoa/README.md`. Chỉ xác nhận mục C hoàn tất sau khi các tích hợp được kiểm thử với nguồn MySQL được cấp quyền; khi chưa có dữ liệu, dashboard phải thể hiện rỗng/0 và ghi rõ lý do.

## 6. Tiêu chí hoàn thành

### Tài liệu và phạm vi

- README trình bày bài toán, thực trạng, mục tiêu, mô hình B2C Smart Retail, người dùng, yêu cầu, phạm vi MVP và kết quả dự kiến.
- Tài liệu này có phân công đầy đủ, kế hoạch, phối hợp, quy mô dữ liệu, tiêu chí và kịch bản demo.
- Công nghệ chỉ được đưa vào kế hoạch triển khai sau khi nhóm thống nhất.

### Luồng MVP

- Người dùng có thể xem danh sách và chi tiết sản phẩm, tìm/lọc theo phạm vi đã thống nhất.
- Luồng giỏ hàng, voucher và tạo đơn thể hiện trạng thái rõ ràng; phân quyền phù hợp với vai trò demo.
- Một QR Code mẫu mở đúng trang truy xuất lô hàng và hiển thị các thông tin đã khai báo.
- Quản lý có thể xem hoặc cập nhật dữ liệu sản phẩm/lô hàng theo phạm vi đã thống nhất.
- Giao diện sử dụng được trên kích thước màn hình di động và máy tính.
- Nếu tích hợp Google Maps API hoặc thanh toán Sandbox không khả dụng trong buổi demo, nhóm chuẩn bị luồng thay thế được ghi rõ và không giả lập kết quả như giao dịch thật.

### Dữ liệu và dashboard

- Sản phẩm, batch, event và đơn hàng phải truy nguyên được về nguồn được cấp quyền. Không yêu cầu đạt số lượng bằng dữ liệu tự sinh; thiếu dữ liệu thì ghi nhận thiếu.
- Tối thiểu 5 biểu đồ có tương tác phù hợp (ví dụ chọn khoảng thời gian, danh mục hoặc xem chi tiết); biểu đồ phản ánh đúng dữ liệu nguồn và định nghĩa chỉ số.
- Nguồn và thời điểm nhập được thể hiện; trường không có trong nguồn để trống, không ước lượng thành dữ liệu thật.

## 7. Kịch bản demo đề xuất

1. **Giới thiệu:** nêu bài toán, mô hình B2C Smart Retail, phạm vi MVP và thông báo phạm vi nguồn và bản ghi nào chưa có trong database.
2. **Khám phá sản phẩm:** mở landing page, duyệt hoặc lọc danh mục, xem chi tiết sản phẩm, ưu đãi và nội dung liên quan.
3. **Truy xuất nguồn gốc:** quét hoặc mở QR mẫu; trình bày mã lô, thông tin sản phẩm, nhật ký canh tác và các mốc được khai báo.
4. **Mua hàng:** đăng nhập tài khoản demo nếu cần; thêm hàng vào giỏ, cập nhật số lượng, áp dụng voucher, nhập địa chỉ và tạo đơn.
5. **Thanh toán và đơn hàng:** minh họa trạng thái thanh toán Sandbox nếu tích hợp khả dụng, sau đó xem trạng thái đơn; nếu dịch vụ ngoài không khả dụng, dùng phương án dự phòng đã chuẩn bị và nêu rõ giới hạn.
6. **Quản lý và phân tích:** xem dữ liệu sản phẩm/lô hàng theo vai trò quản lý, mở dashboard, thao tác với ít nhất 5 biểu đồ/bộ lọc và giải thích chỉ số từ giao dịch thật; nếu database chưa có giao dịch thì trình bày trạng thái chưa có dữ liệu.
7. **Kết thúc:** tóm tắt kết quả, giới hạn MVP và các hướng phát triển tiếp theo.

## 8. Danh sách chuẩn bị trước buổi demo

- Tài khoản theo vai trò, dữ liệu sản phẩm, lô hàng, voucher và đơn mẫu đã sẵn sàng.
- QR Code mẫu được kiểm tra và dẫn đến đúng bản ghi lô hàng.
- Dashboard có đủ dữ liệu để hiển thị ít nhất 5 biểu đồ tương tác.
- Có ảnh chụp hoặc phương án trình bày dự phòng cho tích hợp phụ thuộc mạng/dịch vụ ngoài.
- Các thành viên thống nhất thứ tự trình bày, người chuyển màn hình và thông tin nguồn, quyền sử dụng và giới hạn dữ liệu.
