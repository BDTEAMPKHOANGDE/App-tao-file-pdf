# Sắp xếp bảng giá PDF

App chạy trên trình duyệt: chọn file PDF báo giá của công ty, app tự sắp lại thành bản PDF gọn gàng, chữ to, có mục lục, ảnh rõ, giá và tình trạng hàng dễ nhìn. Xem tốt trên điện thoại và máy tính.

**Mở app:** https://bdteampkhoangde.github.io/app-tao-file-pdf/

File PDF được xử lý ngay trên máy của bạn, không gửi lên máy chủ nào.

## Cách dùng

1. Mở link trên (điện thoại hoặc máy tính).
2. Bấm **Chọn file PDF báo giá**, hoặc kéo file thả vào khung.
3. Chờ app đọc file (mỗi trang khoảng một giây).
4. Chọn **Khổ giấy**:
   - **Điện thoại (chữ to)**: để gửi khách xem trên Zalo, Messenger.
   - **A4 (để in)**.
5. Nếu cần, **Lọc trước khi tải**: tìm theo tên, chọn Còn hàng / Hết hàng, chọn nhóm hàng. Chỉ sản phẩm khớp bộ lọc mới có trong file.
6. Nếu cần, mở **Sửa tiêu đề, ngày, liên hệ** để đổi chữ trên bìa và chân trang, thêm dòng chữ nhỏ dưới dòng giới thiệu, và nhập số điện thoại, Zalo. App tự nhớ những gì đã gõ.
7. Xem trước ở cột bên cạnh, rồi bấm **Tải PDF đẹp về máy**. Trên iPhone có thể bấm **Mở PDF để chia sẻ** để gửi qua Zalo.

Mỗi trang PDF có nút **Gọi điện** và **Zalo**, khách bấm là liên hệ được ngay.

## Ví dụ

Thư mục [`vi-du/`](vi-du/):

- `bang-gia-mau.pdf`: bảng giá đã sắp xếp đầy đủ.
- `vi-du-loc-sac-du-phong.pdf`: bản đã lọc chỉ còn sạc dự phòng còn hàng.
- `anh/`: ảnh chụp màn hình app và trang PDF (bản 9 có nút gọi điện, Zalo).

![Trang PDF có nút gọi điện và Zalo](vi-du/anh/trang-co-nut-goi-zalo.png)

## Các file trong kho

| File | Việc |
|---|---|
| `index.html` | Giao diện app |
| `app.js` | Xử lý nút bấm, bộ lọc, tải file |
| `parse.js` | Đọc file PDF báo giá gốc |
| `build.js` | Dựng file PDF mới |
| `fonts.js` | Phông chữ tiếng Việt nhúng vào PDF |

App dùng thư viện pdf.js và jsPDF tải từ cdnjs, nên cần có mạng khi mở.

## Chạy thử trên máy

Mở thư mục này bằng một máy chủ tĩnh bất kỳ, ví dụ:

```
npx serve .
```

rồi vào địa chỉ nó in ra.
