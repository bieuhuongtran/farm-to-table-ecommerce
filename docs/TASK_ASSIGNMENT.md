# Phân công và kế hoạch triển khai

## 1. Nguyên tắc phối hợp

- Các thành viên cùng thống nhất yêu cầu, luồng nghiệp vụ, dữ liệu dùng chung và lựa chọn công nghệ trước khi bắt đầu triển khai ứng dụng.
- Phân công dưới đây xác định đầu mối phụ trách; các hạng mục giao nhau cần trao đổi và rà soát chéo.
- Thay đổi ảnh hưởng đến phạm vi, cấu trúc dữ liệu hoặc luồng demo cần được thông báo cho cả nhóm và cập nhật tài liệu.
- Dùng dữ liệu mô phỏng trong môi trường học tập; không trình bày dữ liệu này như kết quả kinh doanh thực.

## 2. Phân công theo thành viên

| Thành viên | Hạng mục phụ trách |
|---|---|
| **Hương** | Frontend; giao diện responsive; blog SEO; landing page; Flash Sale; social sharing; UTM và event tracking. Phối hợp thống nhất nội dung, trạng thái giao diện và sự kiện cần theo dõi với các thành viên liên quan. |
| **Kiệt** | Backend; cơ sở dữ liệu; xác thực và phân quyền; sản phẩm; tồn kho; giỏ hàng; đơn hàng; voucher; Google Maps API; thanh toán Sandbox; bảo mật. Phối hợp thống nhất hợp đồng dữ liệu và luồng tích hợp với giao diện, truy xuất và dashboard. |
| **Khoa** | Quản lý lô hàng; nhật ký canh tác; truy xuất QR Code; dữ liệu mô phỏng; phân tích dữ liệu; dashboard tương tác. Phối hợp thống nhất cấu trúc dữ liệu lô hàng, sản phẩm và giao dịch để QR và dashboard sử dụng nhất quán. |

## 3. Kế hoạch triển khai

Thời lượng từng giai đoạn do nhóm xác định theo lịch môn học. Các giai đoạn và đầu ra dự kiến:

| Giai đoạn | Công việc chính | Đầu ra / điểm rà soát |
|---|---|---|
| 1. Thống nhất yêu cầu | Chốt MVP, vai trò, luồng nghiệp vụ, dữ liệu, lựa chọn công nghệ và cách demo; ghi nhận phụ thuộc tích hợp. | Phạm vi và luồng được cả nhóm thống nhất; danh sách quyết định và câu hỏi còn mở. |
| 2. Thiết kế và chuẩn bị dữ liệu | Thống nhất cấu trúc sản phẩm, lô hàng, nhật ký, đơn và sự kiện; lập kế hoạch dữ liệu mô phỏng, nội dung và dashboard. | Mô hình dữ liệu/đặc tả giao tiếp được rà soát; quy ước mã và dữ liệu dùng chung. |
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

- Chuẩn bị **50–100 sản phẩm** với mã định danh ổn định, danh mục, giá, đơn vị bán và trạng thái hàng phù hợp.
- Tạo **200–500 giao dịch mô phỏng trong 3–6 tháng**. Tối thiểu dữ liệu cần có ngày, mã đơn, sản phẩm, số lượng, giá trị và trạng thái để tổng hợp các chỉ số đã chọn.
- Nếu cần dữ liệu khách hàng, chỉ dùng định danh giả lập; không đưa thông tin cá nhân thật vào bộ dữ liệu demo.
- Khoa phụ trách chuẩn bị dữ liệu mô phỏng và phân tích; Kiệt phối hợp để bảo đảm dữ liệu phù hợp cấu trúc nghiệp vụ; Hương phối hợp với cách trình bày và theo dõi sự kiện.
- Dashboard có tối thiểu **5 biểu đồ tương tác**, dự kiến gồm doanh thu theo thời gian, số đơn theo thời gian hoặc trạng thái, sản phẩm bán chạy, cơ cấu danh mục và giá trị đơn trung bình. Nhóm thống nhất định nghĩa chỉ số, bộ lọc và cách xử lý dữ liệu thiếu trước khi hoàn thiện.
- Gắn nhãn dữ liệu mô phỏng trong dashboard và trong phần trình bày; không suy diễn dữ liệu mẫu thành bằng chứng về hiệu quả thị trường.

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

- Quy mô dữ liệu nằm trong khoảng 50–100 sản phẩm và 200–500 giao dịch mô phỏng trải trên 3–6 tháng, hoặc sai khác được nhóm giải thích rõ trong báo cáo.
- Tối thiểu 5 biểu đồ có tương tác phù hợp (ví dụ chọn khoảng thời gian, danh mục hoặc xem chi tiết); biểu đồ phản ánh đúng dữ liệu nguồn và định nghĩa chỉ số.
- Nhãn mô phỏng, đơn vị, thời gian và trạng thái dữ liệu được thể hiện đủ để người xem hiểu.

## 7. Kịch bản demo đề xuất

1. **Giới thiệu:** nêu bài toán, mô hình B2C Smart Retail, phạm vi MVP và thông báo dữ liệu dùng cho demo là dữ liệu mô phỏng.
2. **Khám phá sản phẩm:** mở landing page, duyệt hoặc lọc danh mục, xem chi tiết sản phẩm, ưu đãi và nội dung liên quan.
3. **Truy xuất nguồn gốc:** quét hoặc mở QR mẫu; trình bày mã lô, thông tin sản phẩm, nhật ký canh tác và các mốc được khai báo.
4. **Mua hàng:** đăng nhập tài khoản demo nếu cần; thêm hàng vào giỏ, cập nhật số lượng, áp dụng voucher, nhập địa chỉ và tạo đơn.
5. **Thanh toán và đơn hàng:** minh họa trạng thái thanh toán Sandbox nếu tích hợp khả dụng, sau đó xem trạng thái đơn; nếu dịch vụ ngoài không khả dụng, dùng phương án dự phòng đã chuẩn bị và nêu rõ giới hạn.
6. **Quản lý và phân tích:** xem dữ liệu sản phẩm/lô hàng theo vai trò quản lý, mở dashboard, thao tác với ít nhất 5 biểu đồ/bộ lọc và giải thích chỉ số từ dữ liệu mô phỏng.
7. **Kết thúc:** tóm tắt kết quả, giới hạn MVP và các hướng phát triển tiếp theo.

## 8. Danh sách chuẩn bị trước buổi demo

- Tài khoản theo vai trò, dữ liệu sản phẩm, lô hàng, voucher và đơn mẫu đã sẵn sàng.
- QR Code mẫu được kiểm tra và dẫn đến đúng bản ghi lô hàng.
- Dashboard có đủ dữ liệu để hiển thị ít nhất 5 biểu đồ tương tác.
- Có ảnh chụp hoặc phương án trình bày dự phòng cho tích hợp phụ thuộc mạng/dịch vụ ngoài.
- Các thành viên thống nhất thứ tự trình bày, người chuyển màn hình và thông điệp về dữ liệu mô phỏng.
