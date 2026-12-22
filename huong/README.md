# Frontend Hương — Mùa Lành

Frontend thương mại điện tử responsive, dùng JavaScript module thuần và Node.js 18+ built-ins. Không cần cài package bên thứ ba. Phần giao diện nằm độc lập trong `huong/`; module Flask của Kiệt và Khoa không bị sửa.

## Chạy local

1. Chạy backend Kiệt ở cổng `5001` và backend truy xuất Khoa ở cổng `5000`. Cấu hình database theo README của từng module. Backend Kiệt mặc định dùng SQLite local; Khoa mặc định dùng MySQL và cần đổi sang SQLite nếu chỉ chạy local.
2. Tại thư mục `huong/`, chạy:

```powershell
npm run build
npm run dev
```

3. Mở `http://127.0.0.1:4173`.

Máy chủ frontend chuyển tiếp `/api/*` đến Kiệt và `/khoa/*` đến Khoa để giữ session cookie/CSRF cùng origin. Có thể đổi đích proxy bằng `KIET_API_ORIGIN`, `KHOA_API_ORIGIN`, và cổng frontend bằng `FRONTEND_PORT`. Không cần `.env` và không có khóa API trong frontend.

Nếu backend chưa chạy hoặc database chưa sẵn sàng, trang hiển thị trạng thái API lỗi/đang chờ. Không có danh sách sản phẩm, lô hàng, voucher, đơn hay nhật ký dự phòng được tạo cục bộ.

## Lệnh kiểm tra

```powershell
npm test
npm run build
```

`npm test` dùng Node test runner, kiểm tra quy tắc event phía trình duyệt, UTM, lọc danh mục và các helper hiển thị. Frontend dùng Node built-ins và có browser smoke runner điều khiển Chrome DevTools Protocol. Responsive được cấu hình bằng breakpoint desktop/tablet/mobile trong `src/styles.css`; đã kiểm thử trên Chrome tại năm viewport; xem `docs/TEST_REPORT.md`.

## Màn hình

- `/` — trang chủ, danh mục từ API, liên kết truy xuất và bài viết.
- `/san-pham` và `/san-pham/:id` — tìm kiếm, lọc danh mục, tình trạng còn hàng, sắp xếp và chi tiết.
- `/truy-xuat`, `/truy-xuat/:batchId` và alias `/trace/:batchId` — tra mã; alias nhận URL QR phổ biến từ Khoa. Chỉ hiển thị lô có trong API Khoa và dẫn tới trang nhật ký của Khoa.
- `/gio-hang`, `/thanh-toan`, `/dang-nhap`, `/dang-ky`, `/don-hang` — cart/order/auth/payment qua API Kiệt.
- `/blog` và `/blog/:slug` — ba bài biên tập. Build tạo HTML có nội dung và meta description riêng để công cụ tìm kiếm có thể đọc nội dung bài trước khi JavaScript chạy.
- `/uu-dai` — landing page Flash Sale/voucher; không hiển thị mức giảm, countdown hoặc mã chưa được backend xác nhận.

Ảnh stock và hình minh họa giao diện chỉ mang tính minh họa. API danh mục hiện không trả ảnh sản phẩm; thẻ sản phẩm đánh dấu minh họa. Không dùng hình ảnh để xác nhận trang trại hay lô cụ thể.

## API đã nối và giới hạn

- Kiệt: auth/session/CSRF, products, cart, voucher validation, orders, Sandbox session/confirm và browser event API.
- Khoa: danh mục OCOP công khai qua API, batch list, QR SVG và trang `/trace/:batch_id`.
- Chưa có dữ liệu thương mại seed trong Kiệt; danh mục rỗng là empty state hợp lệ. Khoa có tối đa năm bản ghi sản phẩm công khai và chưa có batch/log sẵn. Không có bản ghi nào được tạo bởi frontend.
- Kiệt và Khoa dùng khóa sản phẩm khác kiểu và chưa có mapping dùng chung. Frontend không tự nối hai danh mục theo tên.
- API không có trường ảnh, danh sách voucher công khai, endpoint Flash Sale hay UTM medium. Medium được giữ trong session storage và gắn vào link chia sẻ; API Kiệt hiện chỉ lưu source/campaign. Chi tiết tại [`../docs/INTEGRATION_CONTRACT.md`](../docs/INTEGRATION_CONTRACT.md).
- Checkout dùng Sandbox nội bộ của Kiệt; không gọi cổng thanh toán ngoài và không thu tiền thật. Purchase không được gửi từ trình duyệt.
- Google Maps/geocoding chưa được dùng vì backend chưa có key được cấp. Form địa chỉ không giả lập tọa độ.

## Nội dung SEO

Ba bài trong `src/content.mjs` hướng dẫn chọn theo mùa, đọc QR truy xuất và bảo quản rau củ. Nội dung không quảng bá một sản phẩm/nhà cung cấp cụ thể hoặc tuyên bố chứng nhận. Ảnh trong bài là stock minh họa.

## Kiểm thử trình duyệt và môi trường

- Dự án không có npm dependency hoặc package-lock; Node.js portable được dùng khi `node`/`npm` chưa có trong system PATH. Bản kiểm thử ở workspace dùng Node.js 26.15.1 và npm 11.21.3 trong `huong/.tools/` (thư mục bị ignore, không commit).
- Chạy `npm test` cho test logic và `npm run test:browser` để kiểm tra Chrome headless. Có thể đổi Chrome bằng biến `CHROME_PATH`.
- Browser smoke thực tế đã chạy trên 375x812, 390x844, 768x1024, 1366x768 và 1920x1080. Ảnh chụp và kết quả hiện có ở `evidence/screenshots/`; báo cáo chi tiết ở `docs/TEST_REPORT.md`.
- API session/CSRF và trạng thái dữ liệu được ghi tại `docs/API_INTEGRATION_STATUS.md`. Kiet local có 0 sản phẩm commerce; Khoa có 5 sản phẩm nguồn public và 0 batch, nên không thể hoàn tất một đơn hàng end-to-end với dữ liệu hiện có.
- Lighthouse JSON/HTML được lưu trong `evidence/lighthouse/`. Trước khi deploy, build với `PUBLIC_SITE_URL=https://<domain>` để canonical và sitemap trỏ tới origin công khai HTTPS.
