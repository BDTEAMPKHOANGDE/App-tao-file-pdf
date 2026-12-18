# Sắp xếp bảng giá PDF

App chạy trên trình duyệt: chọn một hoặc nhiều file PDF báo giá của công ty (và ảnh nếu cần), app tự ghép và sắp lại thành bản PDF gọn gàng, chữ to, có mục lục, ảnh rõ, giá và tình trạng hàng dễ nhìn. Xem tốt trên điện thoại và máy tính.

**Mở app:** https://bdteampkhoangde.github.io/app-tao-file-pdf/

File PDF được xử lý ngay trên máy của bạn, không gửi lên máy chủ nào.

## Cách dùng

1. Mở link trên (điện thoại hoặc máy tính).
2. Bấm **Chọn file PDF hoặc ảnh**, hoặc kéo file thả vào khung. Chọn được **nhiều file cùng lúc**: nhiều file PDF sẽ được ghép thành 1 file (nhóm hàng trùng tên nối tiếp nhau), ảnh (JPG, PNG) được đưa vào nhóm **Hình ảnh**, mỗi ảnh chiếm hết bề ngang trang.
3. Chờ app đọc file (mỗi trang khoảng một giây).
4. Chọn **Khổ giấy**:
   - **Điện thoại (chữ to)**: để gửi khách xem trên Zalo, Messenger.
   - **A4 (để in)**.
5. Nếu cần, **Lọc trước khi tải**: tìm theo tên, chọn Còn hàng / Hết hàng, chọn nhóm hàng. Chỉ sản phẩm khớp bộ lọc mới có trong file.
6. Nếu cần, mở **Sửa tiêu đề, ngày, liên hệ** để đổi chữ trên bìa và chân trang, thêm dòng chữ nhỏ dưới dòng giới thiệu, và nhập số điện thoại, Zalo. App tự nhớ những gì đã gõ.
7. Xem trước ở cột bên cạnh, rồi bấm **Tải PDF đẹp về máy**. Bấm **Gửi PDF qua Zalo** để mở bảng chia sẻ của điện thoại và chọn Zalo.
8. Bấm **Xuất ảnh JPG** để biến mỗi trang thành một ảnh. Sau đó bấm nút xanh **Gửi ảnh sang Zalo** (mỗi nút 20 ảnh). Trên máy tính, ảnh được tải về trong 1 file .zip.

Gửi Zalo và tải file cần mở app bằng **Safari** hoặc trình duyệt thường; trong app Claude trên iPhone việc này bị chặn.

Mỗi trang PDF có nút **Gọi điện** và **Zalo**, khách bấm là liên hệ được ngay.

## Nút Mua ngay (khách đặt hàng qua Zalo)

- Nhập **Số Zalo** ở mục Sửa tiêu đề… Mỗi trang PDF sẽ có thêm nút đỏ **Mua ngay** (bỏ tích ô "Nút Mua ngay" nếu không cần).
- Khách bấm **Mua ngay** trong file PDF: mở trang **Đặt hàng nhanh** có sẵn danh sách sản phẩm của file đó. Khách tích sản phẩm, chọn số lượng, điền tên, số điện thoại, địa chỉ.
- Bấm **Gửi đơn qua Zalo**: trang tạo ảnh JPG của đơn hàng (tên hàng, số lượng, giá, tổng tiền). Sau đó:
  - **Gửi vào Zalo của shop**: chép ảnh đơn rồi mở khung chat Zalo của số đã nhập, khách nhấn giữ ô chat, chọn Dán, Gửi.
  - **Chia sẻ ảnh đơn**: mở bảng Chia sẻ, khách chọn Zalo rồi chọn shop.
- Danh sách sản phẩm nằm ngay trong link, không lưu trên máy chủ nào. Bảng Cường lực dạng ảnh chưa đặt được qua trang này.

## Lịch sử và cập nhật giá

- Sau khi tạo xong, bấm **Lưu vào lịch sử**: đặt tên, chọn thư mục (hoặc **+ Tạo thư mục mới…**), bấm Lưu.
- Phần **Lịch sử trên máy này** có các thư mục (ví dụ Wekome), danh sách các bản đã lưu, nút **Mở** và **Xoá**. Có ô tạo thư mục mới.
- Lịch sử chỉ nằm trên máy và trình duyệt đã lưu. Máy khác, hoặc trình duyệt khác trên cùng máy, có lịch sử riêng.
- Khi có file giá mới: chọn file mới, ở mục **Cập nhật vào bản đã lưu** chọn bản cũ, bấm **Cập nhật giá và hàng**. App so với bản cũ:
  - Sản phẩm mới được thêm vào, có nhãn **Hàng mới**.
  - Sản phẩm đổi giá có nhãn **Tăng giá** hoặc **Giảm giá**, kèm giá cũ gạch ngang.
  - Sản phẩm vừa hết hàng có nhãn **Mới hết hàng**.
  - Bìa PDF ghi tóm tắt số thay đổi. Bấm **Lưu vào lịch sử** để giữ bản đã cập nhật.

## Ví dụ

Thư mục [`vi-du/`](vi-du/):

- `bang-gia-mau.pdf`: bảng giá đã sắp xếp đầy đủ.
- `vi-du-loc-sac-du-phong.pdf`: bản đã lọc chỉ còn sạc dự phòng còn hàng.
- `anh/`: ảnh chụp màn hình app và trang PDF (bản 9 có nút gọi điện, Zalo; bản 11 có chọn nhiều file, xuất JPG, gửi Zalo; bản 12 có lịch sử, thư mục, cập nhật giá; bản 13 có nút Mua ngay).

![Trang PDF có nút gọi điện và Zalo](vi-du/anh/trang-co-nut-goi-zalo.png)

## Các file trong kho

| File | Việc |
|---|---|
| `index.html` | Giao diện app |
| `app.js` | Xử lý nút bấm, ghép nhiều file, đọc ảnh, bộ lọc, tải file, xuất JPG, chia sẻ |
| `parse.js` | Đọc file PDF báo giá gốc |
| `build.js` | Dựng file PDF mới |
| `dat-hang.html` | Trang đặt hàng nhanh mở từ nút Mua ngay |
| `history.js` | Lưu lịch sử, thư mục trên máy, so giá bản mới với bản cũ |
| `fonts.js` | Phông chữ tiếng Việt nhúng vào PDF |

App dùng thư viện pdf.js, jsPDF, JSZip và pako tải từ cdnjs, nên cần có mạng khi mở.

## Chạy thử trên máy

Mở thư mục này bằng một máy chủ tĩnh bất kỳ, ví dụ:

```
npx serve .
```

rồi vào địa chỉ nó in ra.
