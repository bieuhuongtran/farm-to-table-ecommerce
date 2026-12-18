# Nền tảng thương mại điện tử nông sản sạch và thực phẩm hữu cơ

**Môn học:** Thương mại điện tử (ECOM430984)
**Định hướng đề tài:** Nền tảng B2C Smart Retail tích hợp truy xuất nguồn gốc bằng QR Code.

## 1. Phát biểu bài toán

Người tiêu dùng ngày càng quan tâm đến chất lượng, độ an toàn và nguồn gốc nông sản, nhưng việc tìm kiếm thông tin đáng tin cậy và mua hàng từ các nhà cung cấp phù hợp còn phân tán. Ở chiều ngược lại, hộ sản xuất và đơn vị kinh doanh nông sản cần một kênh trực tuyến để giới thiệu sản phẩm, tiếp cận khách hàng và cung cấp thông tin lô hàng minh bạch.

Đề tài xây dựng đề xuất một nền tảng thương mại điện tử kết nối người mua với nhà cung cấp nông sản sạch và thực phẩm hữu cơ. Nền tảng hỗ trợ khám phá và mua sản phẩm trực tuyến, đồng thời cung cấp thông tin canh tác và hành trình lô hàng qua QR Code. Phạm vi triển khai được giới hạn ở MVP phục vụ trình bày và đánh giá trong khuôn khổ môn học.

## 2. Thực trạng và cơ hội

- Thông tin sản phẩm và nguồn gốc thường nằm ở nhiều kênh, khiến người mua khó kiểm tra và so sánh.
- Quy trình mua hàng trực tuyến cần thể hiện rõ sản phẩm, giá, tồn kho, ưu đãi và trạng thái đơn.
- Nhật ký sản xuất và thông tin lô hàng nếu được trình bày có cấu trúc có thể giúp tăng khả năng kiểm chứng và niềm tin.
- Dữ liệu giao dịch có thể hỗ trợ nhóm minh họa hoạt động kinh doanh và theo dõi một số chỉ số vận hành.

Các nhận định trên là bối cảnh định hướng của đề tài; MVP sử dụng dữ liệu mô phỏng và không đại diện cho chứng nhận chất lượng hay kiểm định độc lập.

## 3. Mục tiêu

1. Mô tả và hiện thực hóa luồng mua sắm B2C trực tuyến cho nông sản sạch và thực phẩm hữu cơ.
2. Cung cấp thông tin sản phẩm, lô hàng, nhật ký canh tác và trang truy xuất qua QR Code.
3. Minh họa các bước từ tìm sản phẩm, thêm vào giỏ, áp dụng voucher đến tạo đơn hàng trong môi trường trình diễn.
4. Tạo dữ liệu mô phỏng có cấu trúc để trình bày hoạt động kinh doanh qua dashboard tương tác.
5. Hoàn thiện tài liệu, tiêu chí nghiệm thu và kịch bản demo thống nhất cho nhóm.

## 4. Mô hình B2C Smart Retail

Mô hình định hướng là **Business-to-Consumer (B2C)**: nền tảng đóng vai trò kênh bán lẻ số, giúp người mua khám phá và đặt hàng trực tiếp từ danh mục sản phẩm của các nhà cung cấp được giới thiệu trên hệ thống. Thành phần Smart Retail trong phạm vi đề tài tập trung vào trải nghiệm đa kênh số, thông tin sản phẩm và nguồn gốc có thể tra cứu, khuyến mại, theo dõi đơn hàng và sử dụng dữ liệu mô phỏng để quan sát hoạt động bán hàng.

Luồng nghiệp vụ dự kiến: nhà cung cấp/nhóm quản trị cập nhật sản phẩm và thông tin lô hàng → người mua tìm kiếm, xem chi tiết và quét QR để tra cứu → thêm sản phẩm vào giỏ, áp dụng ưu đãi và nhập thông tin giao hàng → tạo đơn và thực hiện thanh toán Sandbox (nếu tích hợp được trong môi trường demo) → theo dõi đơn; dữ liệu mô phỏng được tổng hợp trên dashboard.

## 5. Đối tượng người dùng

- **Khách hàng:** tìm hiểu, lọc và xem sản phẩm; tra cứu nguồn gốc; quản lý giỏ hàng; đặt và theo dõi đơn.
- **Nhà cung cấp/người quản lý cửa hàng:** cập nhật danh mục, thông tin sản phẩm và lô hàng; theo dõi đơn và tồn kho theo phạm vi MVP.
- **Quản trị viên:** quản lý dữ liệu nền, tài khoản và nội dung; theo dõi hoạt động trên dashboard.
- **Giảng viên/người đánh giá:** xem luồng nghiệp vụ, dữ liệu minh họa và kết quả demo.

## 6. Yêu cầu chức năng dự kiến

- Hiển thị landing page, danh sách và trang chi tiết sản phẩm; tìm kiếm và lọc danh mục.
- Hiển thị giá, đơn vị bán, tình trạng hàng, ưu đãi và thông tin nhà cung cấp.
- Đăng ký/đăng nhập và phân quyền theo vai trò trong phạm vi demo.
- Thêm, cập nhật, xóa sản phẩm trong giỏ; tính tạm tính và áp dụng voucher hợp lệ.
- Nhập thông tin nhận hàng, tạo đơn, xem trạng thái đơn và minh họa thanh toán Sandbox.
- Quản lý sản phẩm, tồn kho, lô hàng và nhật ký canh tác theo vai trò phù hợp.
- Tạo/hiển thị QR Code dẫn đến trang truy xuất lô hàng, gồm thông tin nguồn gốc và các mốc canh tác được cung cấp.
- Có nội dung blog hỗ trợ SEO, Flash Sale, chia sẻ mạng xã hội, UTM và theo dõi sự kiện ở phạm vi được thống nhất.
- Cung cấp dashboard tương tác với tối thiểu 5 biểu đồ, hỗ trợ quan sát dữ liệu theo thời gian hoặc danh mục khi dữ liệu cho phép.

## 7. Yêu cầu phi chức năng dự kiến

- Giao diện dễ hiểu, nhất quán và hiển thị phù hợp trên thiết bị di động, máy tính bảng và máy tính.
- Luồng mua hàng và tra cứu nguồn gốc có phản hồi rõ ràng; dữ liệu trình bày nhất quán giữa các màn hình.
- Áp dụng xác thực, phân quyền và xử lý dữ liệu đầu vào phù hợp với phạm vi bài tập; không đưa thông tin bí mật vào kho mã nguồn.
- Các trạng thái lỗi, dữ liệu trống và thao tác thành công cần được thông báo dễ hiểu.
- Tài liệu hướng dẫn demo cần nêu rõ dữ liệu nào là mô phỏng; QR Code chỉ phản ánh thông tin được nhập vào hệ thống.
- Các lựa chọn công nghệ, kiến trúc và dịch vụ tích hợp sẽ do nhóm thống nhất trước khi triển khai; tài liệu này không chỉ định công nghệ.

## 8. Phạm vi MVP

**Trong phạm vi:** danh mục sản phẩm; tài khoản và vai trò cơ bản; giỏ hàng và tạo đơn; voucher ở mức demo; thông tin lô hàng và nhật ký canh tác; truy xuất bằng QR Code; dữ liệu giao dịch mô phỏng; dashboard tối thiểu 5 biểu đồ tương tác; giao diện responsive và các nội dung/hoạt động tiếp thị được phân công.

**Ngoài phạm vi:** vận hành thương mại thực tế; xác minh chứng nhận hữu cơ độc lập; thanh toán tiền thật; tích hợp kho vận hoặc hệ thống bên ngoài chưa được nhóm thống nhất; dự báo hoặc kết luận kinh doanh dựa trên dữ liệu mô phỏng như thể là dữ liệu thực.

Tích hợp Google Maps API và thanh toán Sandbox là hạng mục dự kiến trong phân công; khả năng và cách tích hợp cần được nhóm thống nhất. Không lưu trữ thông tin thanh toán thật trong MVP.

## 9. Dữ liệu và dashboard dự kiến

- Danh mục gồm **50–100 sản phẩm**.
- **200–500 giao dịch mô phỏng** trải trên khoảng **3–6 tháng**, có ngày giao dịch, sản phẩm, số lượng, giá trị và trạng thái phù hợp cho phân tích.
- Dữ liệu sản phẩm và giao dịch cần nhất quán, có thể truy nguyên về bộ dữ liệu mô phỏng và được ghi chú rõ trong demo.
- Dashboard có **tối thiểu 5 biểu đồ tương tác**. Các góc nhìn dự kiến gồm doanh thu theo thời gian, số đơn theo thời gian/trạng thái, sản phẩm bán chạy, cơ cấu danh mục và giá trị đơn trung bình. Bộ lọc thời gian/danh mục được áp dụng khi dữ liệu hỗ trợ.

## 10. Kết quả dự kiến

- Tài liệu mô tả bài toán, phạm vi, phân công, kế hoạch và tiêu chí hoàn thành.
- MVP minh họa được luồng mua sắm B2C và tra cứu nguồn gốc lô hàng bằng QR Code.
- Bộ dữ liệu mô phỏng theo quy mô dự kiến và dashboard có ít nhất 5 biểu đồ tương tác.
- Kịch bản demo có thể thực hiện nhất quán; các giới hạn, dữ liệu mô phỏng và tích hợp Sandbox được trình bày minh bạch.

## 11. Phân công và kế hoạch

Phân công chi tiết, trách nhiệm phối hợp, kế hoạch triển khai, tiêu chí hoàn thành và kịch bản demo được ghi tại [docs/TASK_ASSIGNMENT.md](docs/TASK_ASSIGNMENT.md).

## 12. Module truy xuất và phân tích của Khoa

MVP độc lập cho quản lý lô, QR truy xuất, dữ liệu mô phỏng, event tracking và Dashboard Admin nằm tại [khoa/README.md](khoa/README.md). Module dùng Flask và SQLite, có hướng dẫn chạy, API, mô hình dữ liệu, định nghĩa chỉ số và giới hạn dữ liệu. Để khởi động, xem hướng dẫn trong thư mục đó. Phần này cần được tích hợp vào stack/chung CSDL và cơ chế phân quyền của nhóm sau khi API được thống nhất.
