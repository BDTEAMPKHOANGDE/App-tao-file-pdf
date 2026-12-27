# CLAUDE.md: App "Sắp xếp bảng giá PDF" (Phụ kiện Hoàng Đế - BD Team)

> Hướng dẫn cho Claude Code khi làm việc trong kho này. Tóm tắt toàn bộ quá trình làm app trong dự án Claude "App tạo file PDF" (18/12/2026).
> Người dùng: anh Nhật (GitHub `BDTEAMPKHOANGDE`). Luôn trả lời bằng **tiếng Việt**, xưng "em", gọi "anh", câu ngắn, dễ hiểu, không dùng thuật ngữ lập trình khi không cần.

---

## 1. Mục tiêu

App chạy trên trình duyệt: anh chọn file **PDF bảng giá/báo giá của công ty** (bảng xuất từ Excel, khổ ngang, ví dụ "BẢNG GIÁ WK CHUẨN P2 15-12"), app tự sắp lại thành **một cuốn PDF chuyên nghiệp**:

- Xem đẹp trên **điện thoại và máy tính**, chữ to, không phải phóng to.
- **Không vỡ ảnh, không lệch dòng**, giao diện rõ ràng, chuyên nghiệp.
- Dùng để gửi khách qua Zalo, Messenger, hoặc in A4.

Mọi xử lý chạy ngay trên máy người dùng, không gửi file lên máy chủ.

## 2. Kho mã

- GitHub: https://github.com/bdteampkhoangde/app-tao-file-pdf (nhánh `main`, kho **công khai**).
- Bản mới nhất: **bản 26** (chọn lại file app đã làm, cả bảng nhà phân phối lẫn bảng thường, app đọc lại nguyên như cũ); bản 25: (bảng nhà phân phối thêm kiểu "Ảnh to, 2 sp/trang" theo mẫu Nhật Huy, bỏ được cả nhóm, chiết khấu 1–4 mức); bản 24: (thẻ "Bảng gửi nhà phân phối": bản riêng đen vàng có chiết khấu, sửa tên đối tác/số/chú thích ngay trên app); bản 23: (mục lục không đè chữ, ảnh nét hơn); bản 22: (xếp 2 sản phẩm mỗi trang, ảnh tự co vừa); bản 21: (lấy hết ảnh của mỗi sản phẩm, ảnh to hơn); bản 20: (đọc thêm bảng PICOM, Hàng xưởng, catalog sỉ PICOM, ảnh tờ rơi bằng OCR, tự chia nhóm); bản 19: nút thêm ảnh/PDF vào bản đang có; bản 18: hình chìm logo siêu nhẹ giữa ảnh; (mục lục có mục cuối "Hướng dẫn sử dụng file thông minh" và trang hướng dẫn ở cuối file; file hướng dẫn riêng `vi-du/huong-dan-su-dung-file.pdf`).
- Bản sao mã ở thư mục dự án Claude: `/mnt/project-files/bang-gia/ma-app/` (giống kho; `index.html` ở đó có thêm 1 dòng `<script type="module">` do nền tảng artifact tự chèn, **không** đưa dòng đó vào kho).
- App cũng từng chạy dưới dạng artifact Claude: https://claude.ai/artifact/Dmk2HFTXxYWCiQiVsmdNBD

### Cấu trúc file

| File | Việc |
|---|---|
| `index.html` | Giao diện app (một trang, CSS viết sẵn trong file). Nhãn **"bản 26"** ở góc trên bên phải. Hai thẻ ở đầu: Bảng giá thường / Bảng gửi nhà phân phối (lớp `std`/`npp`, `body.npp`). Nạp pdf.js 3.11.174, jsPDF 2.5.1, JSZip 3.10.1 từ cdnjs, rồi nạp `fonts.js`, `parse.js`, `build.js`, `logo.js`, `history.js`, `ocr.js`, `npp-logo.js`, `npp.js`, `app.js` kèm `?v=26` (đổi số này mỗi bản để điện thoại không dùng bản cũ đã lưu). |
| `parse.js` | `window.QuoteParser.parse(file, onProgress)`: đọc PDF gốc bằng pdf.js. Quét đường kẻ bảng và ảnh trong từng trang (`scanOps`), gom chữ theo dòng, cắt ảnh sản phẩm ở độ phân giải 3x (216 dpi). Trả về `{ title, notes, sections: [{ name, items }], pages }`. Mỗi item là `{type:'product', no, name, vat, pics, desc, variants:[{label, price, status}]}` hoặc `{type:'block', img}` (phần không phải bảng sản phẩm, giữ dạng ảnh), `{type:'title', text}` và `{type:'pic', img, wide}` (bảng Cường lực tách thành tên + ảnh). Bảng phụ như **Cường lực** được tách đôi theo đường kẻ giữa để in to gấp đôi. |
| `build.js` | `window.QuoteBuilder.build(data, opt)`: dựng PDF mới bằng jsPDF. Khổ **điện thoại 120×250 mm** (mặc định) hoặc **A4 210×297 mm**. Trang bìa + mục lục có liên kết, thanh tên nhóm hàng ở đầu mỗi trang, thẻ sản phẩm (ảnh, số thứ tự, tên, VAT, mô tả, giá, tình trạng màu), nút Gọi/Zalo, chân trang, trang **Hướng dẫn sử dụng file thông minh** ở cuối (`drawGuide`, 5 bước có hình minh hoạ) và mục cuối trong mục lục trỏ tới nó. `opt.guideOnly` dựng file hướng dẫn riêng 1 trang. Áp dụng bộ lọc. Trả về `{ blob, pages, products, sections }`. |
| `app.js` | Xử lý giao diện: chọn/kéo thả **nhiều file** (PDF ghép qua `merge()`, ảnh qua `readImage()` + `trimImage()` thành thẻ sản phẩm (`fromImg`) trong nhóm `SẢN PHẨM MỚI`, sửa ở `renderImgEdit()`), xuất ảnh JPG từng trang (`makeJpg`, 1080 px) và chia sẻ (`shareFiles`: Web Share, máy tính thì tải .zip qua JSZip), thanh tiến trình, bộ lọc, khổ giấy, ô sửa chữ (tự nhớ vào `localStorage` khoá `bgd-text`), xem trước từng trang bằng canvas (vẽ lười khi cuộn tới), nút tải và nút "Mở PDF để chia sẻ". |
| `ocr.js` | `window.FlyerOCR.read(file)`: đọc ảnh tờ rơi bằng Tesseract.js 5.1.1 (jsDelivr, tiếng Việt `@tesseract.js-data/vie/4.0.0_best_int`, chỉ tải khi thêm ảnh). Đọc 2 lần (ảnh xám đảo màu cho chữ trắng trên nền đỏ + ảnh xám thường), gộp dòng, sửa lỗi dấu hay gặp (`FIX`). Lấy giá (dòng số to nhất), tên (dòng chữ to nhất phía trên giá; sót thì đọc riêng khoảng trống dưới dòng loại hàng, chế độ 1 dòng), dòng loại hàng → nhóm, dòng ngay dưới giá → phân loại, các dòng "1. … 5. …" → tính năng, có "VAT" → nhãn VAT. Ảnh sản phẩm: vùng không chữ lớn nhất, tách 2 khối ảnh lớn nhất (khác màu nền). Trả về `{group, name, price, vat, desc, pics}` hoặc `null` (ảnh thường). `done()` tắt bộ đọc. |
| `logo.js` | `window.BRAND_LOGO = { gold, mono, ratio }`: logo sư tử Phụ kiện Hoàng Đế (anh gửi) tách nền đen thành trong suốt. `gold` (PNG 64 màu) cho bìa, `mono` (đen + độ trong) cho hình chìm. |
| `history.js` | `window.QuoteHistory`: lưu lịch sử bằng IndexedDB `bgd-history` (kho `meta`, `data`, `folders`), mỗi máy/trình duyệt một lịch sử. Hàm `list, folders, addFolder, get, save, remove, update(base, fresh)`. `update` so theo tên (bỏ dấu): sản phẩm mới `chg='new'`, giá tăng/giảm `chg='up'/'down'` kèm `old` (giá cũ), mới hết hàng `nowOut`; trả về `{data, sum:{added, up, down, out, back}}`. `build.js` vẽ nhãn Hàng mới/Tăng giá/Giảm giá/Mới hết hàng, giá cũ gạch ngang, dòng tóm tắt ở bìa từ `data.changes`. |
| `npp.js` | `window.NppBuilder`: bảng gửi nhà phân phối (bản 24). `model(data, edits)` làm sạch dữ liệu đã đọc (tách loại/tên "CÁP SẠC PICOM" + "PC 01 IP", sửa chú thích như `cleanSpec`, đồng hồ tách màu sắc và bộ sản phẩm, 2 sản phẩm trùng tên thì thêm dòng khác nhau vào tên), áp chỗ anh sửa (`edits[key]`: cat, code, specs, price, colors, pack, hide; key = tên bỏ dấu + `#` số lần xuất hiện). `build(model, opt)` (async) dựng PDF 120×250 mm bằng jsPDF: bìa, trang chiết khấu (`opt.tiers`), mục lục, trang sản phẩm (3 thẻ/trang; đồng hồ hoặc sản phẩm ≥3 ảnh 1 trang/sp), trang cảm ơn. Nền, dải vàng, biểu tượng, con dấu, khẩu hiệu nghiêng vẽ bằng canvas rồi đặt vào PDF; chữ là chữ thật (phông BVP). Thiết kế theo mẫu đã duyệt `bang-gia/nha-phan-phoi-picom/ma-tao/` (bản HTML cũ). |
| `npp-logo.js` | `window.PICOM_LOGO = { icon, word }`: logo PICOM dạng SVG (currentColor). |
| `fonts.js` | `window.BVP = { Regular, SemiBold, Bold }`: phông **Be Vietnam Pro** dạng base64 nhúng vào PDF để hiện đúng tiếng Việt. File lớn (~187 KB), không cần sửa. |
| `README.md` | Hướng dẫn dùng bằng tiếng Việt cho người dùng. |
| `vi-du/` | `bang-gia-mau.pdf` (bản đầy đủ đã sắp xếp), `vi-du-loc-sac-du-phong.pdf` (bản lọc thử), `anh/` (ảnh chụp app và trang PDF). |

### Chạy thử

Không có bước build, không có `package.json`. Mở bằng máy chủ tĩnh bất kỳ:

```
npx serve .
# hoặc
python3 -m http.server 8000
```

Cần mạng để tải pdf.js và jsPDF từ cdnjs. File mẫu để thử: `/mnt/project-files/bang-gia/` hoặc file PDF gốc của anh (35 trang ngang, 7 nhóm hàng, 93 sản phẩm).

Kiểm tra nhanh bằng Playwright (Chromium đã cài sẵn trên máy đám mây): mở trang, `setInputFiles('#file', ...)`, chờ `#done` hiện, đọc `window.__out` (kết quả build) và `window.__data` (kết quả đọc file). Hàm `window.__handle(file)` cũng gọi trực tiếp được.

## 3. Các tính năng và yêu cầu của anh, theo thứ tự

1. **Bản đầu:** đọc file báo giá, lấy đủ **93 sản phẩm / 7 nhóm**, giữ số thứ tự như file gốc (kể cả chỗ file gốc nhảy số 20 và 23). Mỗi sản phẩm một khung: ảnh rõ, tên, nhãn VAT, mô tả, giá in to. Tình trạng có màu: xanh còn hàng, đỏ hết hàng, vàng còn ít. Sản phẩm nhiều loại (Micro, Lightning, Type C…) mỗi loại một dòng giá. Giá sale hiện giá cũ gạch ngang (dạng "17000 SALE 13.000"). Trang đầu có mục lục, bấm tên nhóm nhảy tới trang. Ô sửa tiêu đề, ngày, liên hệ; tuỳ chọn ẩn hàng hết.
2. Anh không mở được app trên iPhone (máy đòi cập nhật iOS, anh không muốn cập nhật) → gửi ảnh chụp khổ iPhone để xem.
3. **Thanh thư mục** (tên các nhóm hàng) ở đầu **mỗi trang PDF**, nhóm đang xem tô vàng, bấm là nhảy tới nhóm, nút "Mục lục" về trang đầu. **Bộ lọc trong app** trước khi tải: tìm theo tên (không phân biệt dấu), tình trạng (Tất cả / Còn hàng / Hết hàng), chọn nhóm hàng, nút "Bỏ lọc". (PDF không tự lọc được nên lọc nằm trong app.)
4. Phần **Cường lực** quá nhỏ trên iPhone → cắt đôi bảng, mỗi nửa chiếm hết bề ngang trang.
5. Chữ vẫn bé → **chữ to hơn ở tất cả các nhóm**: chuyển sang **khổ điện thoại** (hẹp, dài như màn hình iPhone, ~2 sản phẩm/trang, ảnh trên chữ dưới), file dài ~61 trang. Thêm lựa chọn **"A4 (để in)"** ở mục Khổ giấy.
6. Nút tải không chạy trong app Claude trên iPhone ("Không tìm thấy ứng dụng") → thử dùng quyền `downloads` của Claude, thêm nút **"Mở PDF để chia sẻ (Zalo, Tệp)"** (bản 7). Thêm `?v=` vào các file để máy luôn lấy bản mới.
7. **Bản 8:** ô **"Dòng chữ nhỏ dưới dòng giới thiệu"**: dòng chữ nhỏ tuỳ chỉnh ở bìa, ngay dưới "Phụ kiện Hoàng Đế … (BD Team)", ví dụ "(Trực thuộc đội phát triển thị trường)". App tự nhớ chữ đã gõ ở các ô (dòng giới thiệu, dòng chữ nhỏ, ngày, liên hệ).
8. **Bản 9:** ô **Số điện thoại** và **Số Zalo** (tự nhớ). Mỗi trang PDF và trang bìa có nút xanh lá **"Gọi 09xx…"** (`tel:`) và nút xanh dương **"Zalo 09xx…"** (`https://zalo.me/<số>`). Nút chỉ bấm được trong trình xem PDF có hỗ trợ liên kết (Tệp, Safari, Zalo).
9. **Bản 10:** tải PDF chạy tốt khi mở app bằng **Safari / trình duyệt thường**: nút vàng dùng bảng Chia sẻ của iPhone (`navigator.share` với file), nếu không có thì tải trực tiếp (vào Tệp > Tải về). "Mở PDF để chia sẻ" mở PDF ở thẻ mới. Đã thử trên trình duyệt máy tính: tải về ngay.

10. **Bản 11:** chọn **nhiều file PDF** cùng lúc, ghép thành 1 file (nhóm hàng trùng tên nối tiếp nhau). Chọn **ảnh** (JPG, PNG…) để đưa vào PDF: mỗi ảnh một khối rộng hết trang, trong nhóm **HÌNH ẢNH** (chưa đọc chữ trong ảnh). Nút **"Xuất ảnh JPG"**: mỗi trang thành 1 ảnh 1080 px, hiện ảnh thu nhỏ, kèm nút xanh **"Gửi ảnh sang Zalo"** (mỗi nút 20 ảnh, qua bảng Chia sẻ). Nút **"Gửi PDF qua Zalo"**. Gửi/tải chỉ chạy ở Safari/trình duyệt thường.

11. **Bản 12:** **Lưu vào lịch sử** (tên, chọn thư mục hoặc tạo thư mục mới, nhớ thư mục dùng gần nhất ở `localStorage` khoá `bgd-folder`). Phần **Lịch sử trên máy này**: lọc theo thư mục, tạo thư mục, Mở, Xoá (bấm 2 lần). **Cập nhật vào bản đã lưu**: chọn file giá mới, chọn bản cũ, app thêm hàng mới, đổi giá, báo hết hàng, hiện tóm tắt và gắn nhãn trong PDF.

12. **Bản 13:** nút **"Mua ngay"** ở mỗi trang PDF (cần Số Zalo; ô "Nút Mua ngay" để bật/tắt). Khách bấm → trang `dat-hang.html` → tích sản phẩm, số lượng → tạo ảnh JPG đơn hàng → gửi vào Zalo của anh. Quy trình của anh: gửi file PDF cho khách khi đi chào hàng.
13. **Bản 14:** anh thử Mua ngay từ Zalo thấy chưa chuyên nghiệp (Zalo hỏi "Rời khỏi Zalo", link dài, trang đặt hàng chỉ có chữ) → **xoá nút Mua ngay** và trang `dat-hang.html`. Không làm lại khi anh chưa yêu cầu. Ý đã đề xuất (anh chưa chọn): gửi khách link bảng giá web có tích chọn ngay trên sản phẩm, link ngắn/tên miền riêng.

14. **Bản 15:** mục lục thêm **mục số 8 "Hướng dẫn sử dụng file thông minh"** (số = số nhóm hàng + 1) dẫn tới trang hướng dẫn ở cuối file: mở mục lục, thanh thư mục, tìm sản phẩm (kính lúp), đọc nhãn màu, nút Gọi/Zalo, cách xử lý khi không bấm được. Thêm **file hướng dẫn nhanh** riêng (PDF + JPG) để anh gửi kèm cho khách.

15. **Bản 16:** anh góp ý: khách không có chức năng tìm (kính lúp) → **bỏ bước "Tìm nhanh sản phẩm"**, còn 5 bước; mục 8 trong mục lục dùng **ô số vàng và chữ in hoa** giống mục 1–7 (trước là ô đen). File hướng dẫn riêng in sẵn số Gọi 0878701888 / Zalo 0857573888 của anh.

16. **Bản 17:** **hình chìm logo chống cắt ghép, lấy ảnh** (ô `oWm`, bật sẵn). `app.js` `markAll/markOne` vẽ thẳng vào điểm ảnh của mọi ảnh (sản phẩm, Cường lực, ảnh anh thêm): logo giữa ảnh kiểu dập nổi (lớp trắng 16% lệch + lớp đen 11%), ảnh dài ngang thì lặp logo cách đều; chữ "© Phụ kiện Hoàng Đế" nhỏ ở góc dưới phải. Lưu bộ nhớ đệm theo ảnh gốc (`WM`), `build.js` dùng `U(url)` lấy ảnh đã gắn. Mỗi trang (trừ bìa) có logo rất mờ (4,5%) giữa trang; bìa có logo vàng góc phải. Yêu cầu của anh: chuyên nghiệp, không ảnh hưởng sản phẩm, không rối mắt.

17. **Bản 18:** anh thấy bản 17 nhìn khó chịu → **bỏ logo mờ giữa trang**; anh chọn kiểu **"chìm siêu nhẹ giữa ảnh"** (so với kiểu logo vàng nhỏ ở góc): logo 30% bề ngang ảnh, lớp trắng 7% + lớp đen 4,5%, ảnh dài thì lặp; chữ "© Phụ kiện Hoàng Đế" ở góc 25%. Bìa vẫn có logo vàng. Đừng làm hình chìm đậm hơn khi anh chưa yêu cầu.

18. **Bản 19:** anh báo tải file xong không thêm ảnh được → nút đen **"+ Thêm ảnh hoặc file PDF vào bản này"** (`#addBtn`, input `#fileAdd`, `handle(files, true)`): nối vào `data` đang có, giữ tiêu đề và chữ đã sửa. Anh cũng báo "chọn file khác thì mục lục không tự phân loại nhóm": chưa tái hiện được với file mẫu, đang chờ anh gửi file đó. Anh dặn thêm: ảnh sản phẩm phải theo form app, không bê nguyên ảnh → mỗi ảnh thành **thẻ sản phẩm** (`{type:'product', fromImg}`), tự cắt viền trắng (`trimImage`), vào nhóm `SẢN PHẨM MỚI`; ô **"Ảnh sản phẩm đã thêm"** (`#imgEdit`) để gõ tên, giá, tình trạng, chuyển nhóm (đánh lại số), bỏ ảnh. App không đọc chữ trong ảnh. Sửa luôn lỗi giá "120000" bị tách thành "12.000" + "0" trong `build.js`.

Mỗi lần sửa app: **tăng số bản** ở `index.html` (nhãn "bản N" và `?v=N` ở các thẻ script của file trong kho), cập nhật README nếu tính năng đổi, và báo anh cách dùng bằng tiếng Việt kèm ảnh chụp khổ iPhone (anh hay xem bằng ảnh).

19. **Bản 20:** anh gửi file mẫu "BẢNG GIÁ PICOM p2", "BẢNG SỈ PICOM" (catalog A1, 12 trang), "BẢNG GIÁ HÀNG XƯỞNG CHUẨN P2 2" và 5 ảnh tờ rơi đồng hồ PICOM, nhờ app "học". Lỗi mục lục không chia nhóm: file PICOM chỉ có 1 dòng nhóm "CÁP SẠC PICOM CHÍNH HÃNG" nhưng chứa cả bộ sạc, sạc dự phòng → `parse.js` `autoGroup()` chia nhóm theo đầu tên sản phẩm (`CATS`: Sạc dự phòng, Bộ sạc, Củ sạc, Cáp sạc, Tai nghe, Loa, Đồng hồ, Cường lực, Ốp lưng), chỉ khi tên nhóm nói đúng 1 loại và không có `- + & , /` hay "KHÁC"; tên nhóm mới thay chữ loại trong tên cũ ("BỘ SẠC PICOM CHÍNH HÃNG"). Với file WK, nhóm BỘ SẠC (15) giờ tách thành CỦ SẠC (9) + BỘ SẠC (6). Hàng xưởng: chữ "HÌNH ẢNH 1" để sẵn trong ô ảnh bị bỏ (`PH`), "(CÓ VAT)" thành nhãn VAT, trang có ảnh dài phủ nhiều ô (trang chụp lại) cắt theo từng ô (`inBox`, chỉ nhận cột không có chữ), "HÉT" → "HẾT", giá dạng "55K", "SALE 10K". Catalog không có bảng: `isFlyer` + `flyer()` (dòng "GIÁ BÁN : 15.000", tên = dòng đầu khối, thông số, ảnh cùng hàng, nhóm = dòng tiêu đề trang, khẩu hiệu chân trang thành dòng giới thiệu). Trang khổ lớn vẽ ở độ phân giải thấp hơn (`S` theo trang, tối đa 14 triệu điểm ảnh). Ảnh tờ rơi: `ocr.js`, ô sửa ảnh có thêm **Mô tả, tính năng**; ảnh cùng loại với nhóm đã có thì vào nhóm đó. `build.js`: giá "1.015.000" không còn bị tách, "10K" → 10.000 đ. Kết quả thử: PICOM p2 18 sp / 3 nhóm; Sỉ PICOM 33 sp / 5 nhóm; Hàng xưởng 108 sp / 9 nhóm; 5 ảnh → 5 sp đủ tên, giá, tính năng; WK vẫn 93 sp.

20. **Bản 21:** anh thấy đọc ảnh tờ rơi chỉ lấy 2 ảnh, ảnh vẫn bé (khi thử file PICOM) → **lấy hết ảnh** của mỗi sản phẩm, không giới hạn số lượng: `ocr.js` lấy mọi khối ảnh (bỏ mảng màu trơn, dải mỏng, phần khung lấn xuống), ảnh to nhất làm ảnh chính, còn lại theo thứ tự đọc; `parse.js` `flyer()` lấy mọi ảnh cùng hàng với khối chữ; bảng thì vốn đã lấy hết. `build.js` `card()`: 1 ảnh → to hết bề ngang; 2 ảnh → 2 ô vuông cạnh nhau (trước là ô dẹt); từ 3 ảnh → 1 ảnh chính to + ảnh nhỏ 3 ảnh mỗi hàng; khổ A4 cột ảnh rộng 96 mm (trước 66 mm). Thẻ cao quá 1 trang thì thu khung ảnh cho vừa. File WK giờ 75 trang (trước 63).

21. **Bản 22:** anh thấy mỗi trang 1 sản phẩm, thừa nhiều khoảng trống → `build.js` `fitK()` trước mỗi thẻ: nếu thẻ không vừa chỗ còn lại thì co khung ảnh (tối đa còn 62%, `KMIN`) cho vừa; nếu vừa thì thử co cả thẻ này và thẻ sau để 2 thẻ nằm chung trang. Hệ số co lưu trong `K` (Map, không ghi vào dữ liệu). `card(p, {measure, k})` đo chiều cao mà không vẽ. Kết quả: WK 63 trang (bản 21: 75), PICOM p2 12 trang, Hàng xưởng 59, Sỉ PICOM 20, ảnh tờ rơi nhiều ảnh vẫn 1 thẻ/trang (thẻ cao gần hết trang).

22. **Bản 23:** anh báo file Hàng xưởng (9 nhóm + mục Hướng dẫn = 10 dòng) mục lục đè lên dòng "Ký hiệu", ảnh mờ. Mục lục: chiều cao dòng `tocH` tự co (7,5–12,5 mm) theo số nhóm, ô số, cỡ chữ, đường kẻ co theo `tz`; dòng Ký hiệu đặt ngay dưới. Ảnh: `parse.js` vẽ trang ở 4x (288 dpi, trước 3x), cắt ảnh tối đa 1000 px (trước 720), làm nét nhẹ (`sharpen`, unsharp mask 0,7), JPEG 0,93; hình chìm JPEG 0,93; xem trước trong app theo độ nét màn hình tới 3x (iPhone). Ảnh gốc trong file Hàng xưởng rất nhỏ (~150–200 px) nên chỉ nét hơn được một chút; muốn thật nét cần ảnh gốc to hơn. File WK nặng hơn (5,6 → 9,6 MB).

23. **Bản 24:** anh có bảng giá PICOM riêng gửi nhà phân phối (làm ở thread khác bằng HTML → PDF, 20 trang đen vàng, chiết khấu 8/10/14/17% theo ảnh chính sách, tên đối tác "Nguyễn Phước", số Gọi 0878701888 / Zalo 0857573888) và muốn đưa vào app thành **mục riêng**, sửa được chú thích sản phẩm, số điện thoại, tên đối tác ngay trên app. Thêm thẻ **"Bảng gửi nhà phân phối"** ở đầu app (`app.js` `setMode`, nhớ ở `localStorage` khoá `bgd-mode`); ô Thông tin gửi đối tác (`nName`, `nPhone`, `nSame`, `nZalo`, `nCode`, `nDate`, `nSub`, nhớ ở khoá `bgd-npp`), 4 mức chiết khấu (`#nTiers`), danh sách sản phẩm theo nhóm (`renderNpp`) sửa loại, tên, chú thích, giá sỉ, màu, bộ sản phẩm, ẩn/hiện (nhớ ở khoá `bgd-npp-items` và `data.npp` để lưu kèm lịch sử). Khi ở thẻ này, các phần Khổ giấy, Lọc, Sửa tiêu đề, Cập nhật giá, Ảnh sản phẩm đã thêm bị ẩn. Tên file tải: "Bang gia Nha phan phoi PICOM - <tên đối tác>.pdf". Thử với Bảng sỉ PICOM + 5 ảnh đồng hồ: 38 sp / 6 nhóm / 20 trang, giống bản đã duyệt; bảng thường vẫn 33 trang.

24. **Bản 25:** anh nhờ tích hợp mẫu bảng gửi "Siêu thị điện thoại Nhật Huy" (làm ở thread khác bằng `ma-tao/gen2.js` + `style2.css`: 21 trang, 2 sản phẩm/trang ảnh to, bỏ đồng hồ, 2 mức chiết khấu 5tr 8% / 10tr 10%). Bản đầu của mẫu đó lỗi trên iPhone (màu chuyển thành vệt đen, ảnh hoà màu bị ám vàng) nên mẫu dùng màu đều. `npp.js`: `opt.style` `'v2'` (mặc định) / `'v1'`; v2: vàng đều `#e2b45a` (`gold()` tô màu đều), nền bìa đều, trang sản phẩm nền `#111012`, `card2()` (ảnh trên nền trắng, chữ trên nền tối, ô giá vàng 34 mm, 2 thẻ chia đều trang), trang chiết khấu ô cao hơn khi ít mức và phần dưới đặt sát chân trang, mục lục dòng tới 24 mm, ví dụ chiết khấu lấy mức cao nhất khi ≤2 mức. Ảnh v2 làm sạch bằng `levelAll()`/`level()` (theo `ma-tao/trim.py` + `lv.py`: bỏ dải màu sát mép, đưa nền về trắng theo màu mép, cắt sát sản phẩm, mép mờ về trắng), rồi `app.js` gắn hình chìm lên ảnh đã làm sạch, truyền `opt.lv`. Ô chọn kiểu `nV2`/`nV1` (lưu trong `bgd-npp`), ô "Có nhóm này trong bảng" ở mỗi nhóm. Thử: Sỉ PICOM + 5 ảnh đồng hồ, bỏ nhóm đồng hồ, 2 mức → 33 sp / 21 trang như mẫu; kiểu gọn 15 trang; có đồng hồ 26 trang; bảng thường vẫn 33 trang.

25. **Bản 26:** anh tải file bảng nhà phân phối đã làm (gửi Nhật Huy) lên app để làm mẫu thì app báo 0 sản phẩm, không ra ảnh (app chỉ đọc kiểu bảng Excel). Anh muốn file mẫu tải lên giữ nguyên, không phải chỉnh. `parse.js`: `isNppDoc()` nhận file bảng nhà phân phối (chữ "BẢNG GIÁ NHÀ PHÂN PHỐI", "Tài liệu dành riêng cho", bìa có "Mã tài liệu"), cả file app tạo (jsPDF, kiểu v1/v2) lẫn file làm bằng HTML (Chromium). `nppInfo()` đọc tên đối tác, số Gọi/Zalo, mã, ngày, dòng dưới tiêu đề, các mức chiết khấu (trang chính sách); `nppPage()` tìm thẻ theo cặp dòng loại nhỏ in hoa + tên to ngay dưới, lấy chú thích, giá, màu sắc, bộ sản phẩm, VAT, nhóm (dòng tên nhóm ở đầu trang). Ảnh lấy thẳng ảnh gốc nhúng trong file (`rawImage`, qua `page.objs`, không vẽ lại trang nên không dính số thứ tự), gắn `nowm` để không gắn hình chìm lần 2. Kết quả `out.nppInfo` (cả `style`: ≥3 thẻ/trang là v1). `npp.js` `model()` nhận thêm `it.cat`, `it.colors`, `it.pack`. `app.js`: điền ô đối tác theo file, xoá chỗ sửa cũ của các sản phẩm đó, chuyển thẻ nhà phân phối. File bảng giá thường do app tạo (Creator "Sắp xếp bảng giá"): `stdCover()` + `stdPage()` đọc tiêu đề, dòng giới thiệu, dòng chữ nhỏ, số, nhóm (dòng có "N sản phẩm" hoặc tên to đầu trang), tên, VAT, mô tả, giá/nhiều loại/SALE, tình trạng, ảnh (khổ điện thoại ảnh trên chữ, A4 ảnh bên trái), tên + ảnh cường lực. Thử: Nhật Huy (HTML và app) 33 sp / 21 trang, Nguyễn Phước 38 / 20, số 0399 33 / 15, bảng thường PICOM 38 / 34 (cả A4), WK đọc lại 93 / 61, giống file mẫu; file gốc WK, Sỉ PICOM không đổi.

## 4. Vấn đề đã biết

- **Tải file bị chặn trong app Claude trên iPhone.** Trang artifact chạy trong app Claude iOS không được phép lưu/xuất file (quyền `downloads` và `assets` không có; "Mở PDF để chia sẻ" báo "Không chuẩn bị được file ở đây"). Đây là giới hạn của app Claude, không sửa được từ mã. Trong app Claude chỉ xem trước và lọc được. **Cách chắc chắn: mở app bằng Safari** (bản 10).
- Mã `app.js` vẫn còn nhánh xử lý riêng cho môi trường Claude (`window.claude`, `claude.use('downloads')`, `claude.use('assets')`). Khi chạy trên GitHub Pages/Safari, `window.claude` không có nên app đi thẳng nhánh trình duyệt thường. Có thể giữ hoặc dọn đi nếu không dùng artifact nữa.
- App phụ thuộc cdnjs (pdf.js, jsPDF) và Google Fonts cho giao diện; không có mạng thì không chạy.
- Đọc chữ trong ảnh (OCR) có thể sai dấu vài chữ; anh sửa ở ô Mô tả. Ảnh không có giá thì để anh tự gõ.
- Parser được viết theo đúng mẫu bảng giá WK hiện tại (cột STT / TÊN SẢN PHẨM / ảnh / giá / tình trạng). File có bố cục khác có thể đọc sai; phần không nhận ra bảng sẽ giữ nguyên dạng ảnh.
- Chưa có kiểm thử tự động; kiểm tra bằng tay với file mẫu.

## 5. Việc còn chờ anh quyết định

- **Link mở app trực tiếp (GitHub Pages):** https://bdteampkhoangde.github.io/app-tao-file-pdf/ (README đã ghi link này). Trong dự án, Claude **chưa bật** vì sẽ thành trang công khai và anh chưa trả lời đồng ý. Lưu ý: lúc làm file này, GitHub báo kho đã có `has_pages: true` (có thể anh đã tự bật), nhưng em chưa mở được link để kiểm tra. Phiên mới nên hỏi anh, hoặc mở link xem đã chạy chưa. **Không tự bật/tắt Pages khi anh chưa đồng ý.**
- **Kho công khai có bảng giá mẫu:** anh đã chọn **giữ nguyên** bảng giá mẫu trong `vi-du/`. Không gỡ.

## 6. Gợi ý bước tiếp theo

1. Xác nhận link GitHub Pages chạy được, rồi nhờ anh mở bằng **Safari trên iPhone**, thử chọn file và bấm "Tải PDF đẹp về máy".
2. Điền sẵn số điện thoại / Zalo thật khi anh cung cấp (hiện app để anh tự gõ, có lưu trên máy).
3. Thử với các file bảng giá khác (đợt sau, nhóm hàng khác) để chắc parser không lệch dòng.
4. Đọc chữ trong ảnh (OCR) để biến ảnh chụp bảng giá thành sản phẩm thật; hiện ảnh chỉ được đặt nguyên vào PDF.
5. Cân nhắc thêm: logo công ty ở bìa, chọn màu chủ đạo, cho app chạy không cần mạng (đóng gói pdf.js/jsPDF vào kho, thêm PWA để "Thêm vào Màn hình chính").
6. Nếu bỏ hẳn bản artifact, dọn nhánh `window.claude` trong `app.js` cho gọn.

## 7. Quy tắc làm việc

- Làm trên nhánh riêng, mở PR vào `main` để anh xem; chỉ đẩy thẳng `main` khi anh bảo.
- Không bật GitHub Pages, không đổi kho sang riêng tư/công khai, không xoá file mẫu khi anh chưa đồng ý.
- Trả lời bằng tiếng Việt, ngắn gọn, nói kết quả trước, kèm ảnh chụp khổ iPhone khi đổi giao diện.
