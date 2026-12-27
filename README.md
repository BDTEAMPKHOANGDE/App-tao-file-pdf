# Sắp xếp bảng giá PDF

App chạy trên trình duyệt: chọn một hoặc nhiều file PDF báo giá của công ty (và ảnh nếu cần), app tự ghép và sắp lại thành bản PDF gọn gàng, chữ to, có mục lục, ảnh rõ, giá và tình trạng hàng dễ nhìn. Xem tốt trên điện thoại và máy tính.

**Mở app:** https://bdteampkhoangde.github.io/app-tao-file-pdf/

File PDF được xử lý ngay trên máy của bạn, không gửi lên máy chủ nào.

## Cách dùng

1. Mở link trên (điện thoại hoặc máy tính).
2. Bấm **Chọn file PDF hoặc ảnh**, hoặc kéo file thả vào khung. Chọn được **nhiều file cùng lúc**: nhiều file PDF sẽ được ghép thành 1 file (nhóm hàng trùng tên nối tiếp nhau), ảnh (JPG, PNG) thành thẻ sản phẩm (xem dưới).
   Đã tạo xong mà muốn thêm ảnh hay file PDF nữa: bấm nút đen **+ Thêm ảnh hoặc file PDF vào bản này** (không làm mất phần đã có).
   Ảnh sản phẩm anh thêm sẽ thành **thẻ sản phẩm** giống hàng trong bảng giá (ảnh, số thứ tự, tên, giá, tình trạng), không dán nguyên ảnh. Ở ô **Ảnh sản phẩm đã thêm**, anh gõ tên, giá (để trống là "Liên hệ"), chọn tình trạng và nhóm hàng. Ảnh chưa chọn nhóm nằm ở nhóm **SẢN PHẨM MỚI**.
   Ảnh **tờ rơi có chữ** (ví dụ ảnh đồng hồ PICOM có tên, giá, màu, 8 tính năng): app **tự đọc chữ** ngay trên máy, điền sẵn tên, giá, phân loại, tính năng, VAT, tự tách ảnh sản phẩm trong tờ rơi và xếp vào nhóm theo loại hàng. App lấy **hết ảnh** trong tờ rơi: ảnh to nhất làm ảnh chính, các ảnh còn lại xếp hàng bên dưới. Anh chỉ cần xem lại và sửa chỗ đọc sai ở ô **Mô tả**. Lần đầu cần tải bộ đọc chữ (khoảng 5 MB).
3. Chờ app đọc file (mỗi trang khoảng một giây). App đọc được 3 kiểu file:
   - **Bảng giá dạng bảng** (cột STT, tên, ảnh, giá, tình trạng), khổ ngang hay dọc, 1 hoặc 2 cột ảnh (ví dụ WK, PICOM, Hàng xưởng). Chữ "(CÓ VAT)" hay "(GIÁ ĐÃ BAO GỒM VAT)" thành nhãn VAT.
   - **Catalog / tờ rơi PDF** không có bảng (ví dụ Bảng sỉ PICOM): mỗi khối tên + thông số + "GIÁ BÁN : …" thành 1 sản phẩm, lấy ảnh bên cạnh, nhóm hàng theo dòng tiêu đề trang.
   - Nếu file gộp nhiều loại vào 1 nhóm (ví dụ nhóm Cáp sạc có cả Bộ sạc, Sạc dự phòng), app **tự chia nhóm theo loại hàng** để mục lục rõ ràng.
4. Chọn **Khổ giấy**:
   - **Điện thoại (chữ to)**: để gửi khách xem trên Zalo, Messenger.
   - **A4 (để in)**.
5. Nếu cần, **Lọc trước khi tải**: tìm theo tên, chọn Còn hàng / Hết hàng, chọn nhóm hàng. Chỉ sản phẩm khớp bộ lọc mới có trong file.
6. Nếu cần, mở **Sửa tiêu đề, ngày, liên hệ** để đổi chữ trên bìa và chân trang, thêm dòng chữ nhỏ dưới dòng giới thiệu, và nhập số điện thoại, Zalo. App tự nhớ những gì đã gõ.
7. Xem trước ở cột bên cạnh, rồi bấm **Tải PDF đẹp về máy**. Bấm **Gửi PDF qua Zalo** để mở bảng chia sẻ của điện thoại và chọn Zalo.
8. Bấm **Xuất ảnh JPG** để biến mỗi trang thành một ảnh. Sau đó bấm nút xanh **Gửi ảnh sang Zalo** (mỗi nút 20 ảnh). Trên máy tính, ảnh được tải về trong 1 file .zip.

Gửi Zalo và tải file cần mở app bằng **Safari** hoặc trình duyệt thường; trong app Claude trên iPhone việc này bị chặn.

Mỗi trang PDF có nút **Gọi điện** và **Zalo**, khách bấm là liên hệ được ngay.

**Hình chìm chống lấy ảnh** (bật sẵn, tắt ở ô "Hình chìm logo…"): logo sư tử Phụ kiện Hoàng Đế được gắn rất nhẹ thẳng vào giữa từng ảnh sản phẩm, kèm dòng chữ nhỏ "© Phụ kiện Hoàng Đế" ở góc ảnh; bìa có logo vàng. Ai cắt hay tách ảnh ra cũng còn logo.

Mục lục ở trang đầu có thêm mục cuối **Hướng dẫn sử dụng file thông minh**, bấm vào là tới trang hướng dẫn khách cách dùng file: mục lục, thanh thư mục, nhãn màu, nút Gọi và Zalo. File hướng dẫn riêng để gửi kèm: [`vi-du/huong-dan-su-dung-file.pdf`](vi-du/huong-dan-su-dung-file.pdf).

## Bảng gửi nhà phân phối

Ở đầu app có 2 thẻ: **Bảng giá thường** và **Bảng gửi nhà phân phối**. Thẻ thứ hai dựng bản riêng tông đen vàng để gửi khách lớn (đại lý, nhà phân phối):

- Bìa có dấu **Bản riêng · Bảo mật**, dòng **Kính gửi** tên đối tác, ô vàng "Chiết khấu lên tới …%", mã tài liệu, ngày áp dụng, danh mục nhóm hàng, nút Gọi và Zalo.
- Trang **Chính sách chiết khấu đại lý** (4 mức theo doanh số, mức cao nhất tô vàng, có ví dụ cách tính), trang **Mục lục** bấm được.
- Mỗi trang sản phẩm: thanh nhóm hàng, thẻ sản phẩm có ảnh, tên, chú thích, **giá sỉ**; đồng hồ định vị mỗi chiếc một trang với đủ ảnh, màu sắc, tính năng, nhãn VAT.
- Chân mỗi trang ghi "Tài liệu dành riêng cho [tên đối tác] · Vui lòng không chia sẻ". Trang cuối cảm ơn đối tác.

Có 2 **kiểu bảng** (chọn ở đầu phần sửa):

- **Ảnh to, 2 sp/trang** (mặc định, bản 25): trang sản phẩm nền tối, mỗi thẻ có ảnh to trên nền trắng (app tự làm trắng nền ảnh, cắt sát sản phẩm), ô giá sỉ vàng bên phải. Dùng màu đều, không màu chuyển, nên xem đúng màu trên iPhone.
- **Gọn, 3 sp/trang**: kiểu đầu tiên, nền kem.

Cách dùng: bấm thẻ **Bảng gửi nhà phân phối**, chọn file bảng giá (ví dụ Bảng sỉ PICOM) và ảnh tờ rơi đồng hồ như bình thường. Sau đó sửa ngay trên app:

- **Tên đối tác**, **số điện thoại**, **số Zalo** (tích "Số Zalo giống số điện thoại" nếu dùng 1 số), mã tài liệu, ngày áp dụng, dòng dưới tiêu đề ở bìa.
- **Mức chiết khấu** (tối đa 4 mức: doanh số trên … triệu, chiết khấu … %). Xoá trắng mức nào thì bỏ mức đó, ví dụ chỉ giữ 2 mức 5 triệu 8% và 10 triệu 10%. Xoá hết thì file không có trang chiết khấu.
- **Bỏ cả nhóm** (ví dụ đồng hồ): mở nhóm, bỏ tích "Có nhóm này trong bảng".
- **Từng sản phẩm**: loại, tên, chú thích (mỗi dòng một ý), giá sỉ, màu sắc và bộ sản phẩm (đồng hồ), bỏ tích để ẩn sản phẩm. Nút **Khôi phục…** đưa về như file gốc.

**Dùng file đã làm làm mẫu** (bản 26): chọn lại file bảng nhà phân phối đã tải về trước đó (do app tạo, hoặc file em làm sẵn như bản gửi Nguyễn Phước, Nhật Huy). App đọc lại đủ sản phẩm, ảnh, chú thích, giá sỉ, tên đối tác, số Gọi/Zalo, mã tài liệu, ngày, các mức chiết khấu và kiểu bảng, tự chuyển sang thẻ Bảng gửi nhà phân phối. File ra giữ nguyên như file mẫu; anh chỉ cần sửa chỗ muốn đổi (ví dụ tên đối tác mới). File bảng giá thường do app tạo cũng chọn lại được như vậy.

App tự nhớ những gì đã sửa trên máy này; bấm **Lưu vào lịch sử** để lưu kèm bản đó. Tải, gửi Zalo, xuất JPG dùng chung các nút như bảng giá thường.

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
- `anh/`: ảnh chụp màn hình app và trang PDF (bản 9 có nút gọi điện, Zalo; bản 11 có chọn nhiều file, xuất JPG, gửi Zalo; bản 12 có lịch sử, thư mục, cập nhật giá; bản 15 có trang hướng dẫn; bản 17 có hình chìm logo).

![Trang PDF có nút gọi điện và Zalo](vi-du/anh/trang-co-nut-goi-zalo.png)

## Các file trong kho

| File | Việc |
|---|---|
| `index.html` | Giao diện app |
| `app.js` | Xử lý nút bấm, ghép nhiều file, đọc ảnh, bộ lọc, tải file, xuất JPG, chia sẻ |
| `parse.js` | Đọc file PDF báo giá gốc |
| `build.js` | Dựng file PDF mới |
| `logo.js` | Logo Phụ kiện Hoàng Đế (bản vàng cho bìa, bản một màu cho hình chìm) |
| `ocr.js` | Đọc chữ trong ảnh tờ rơi (Tesseract.js, tải từ jsDelivr khi cần), tách ảnh sản phẩm |
| `history.js` | Lưu lịch sử, thư mục trên máy, so giá bản mới với bản cũ |
| `fonts.js` | Phông chữ tiếng Việt nhúng vào PDF |
| `npp.js` | Dựng bảng gửi nhà phân phối (bản riêng đen vàng, có chiết khấu) |
| `npp-logo.js` | Logo PICOM cho bảng gửi nhà phân phối |

App dùng thư viện pdf.js, jsPDF và JSZip tải từ cdnjs, bộ đọc chữ Tesseract.js tải từ jsDelivr, nên cần có mạng khi mở.

## Chạy thử trên máy

Mở thư mục này bằng một máy chủ tĩnh bất kỳ, ví dụ:

```
npx serve .
```

rồi vào địa chỉ nó in ra.
