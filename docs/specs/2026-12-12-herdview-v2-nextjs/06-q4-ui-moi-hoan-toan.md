# 06 — Q4 chốt: build UI mới hoàn toàn, không mang gì từ UI cũ

Chủ dự án chốt 12/12: *làm mới hoàn toàn, không mang gì UI cũ qua cả, build full từ Tavrix-là-base*.
File này ghi lại **chính xác** điều đó vứt bỏ cái gì, cứu được cái gì, và ba thứ bị đặt cược.

## 1. Ranh giới: cái gì chết, cái gì sống

| Hạng mục | Số đo [Đ] | Q4 xử lý |
|---|---|---|
| `src/components/**` | **148 file TSX, 23 946 dòng** | **Vứt.** Dựng lại từ Tavrix + kit mới |
| `src/components/kit/**` | 35 file, 3 374 dòng | **Vứt.** Kit mới viết trên base Tavrix, không port |
| `src/**/*.css` | **32 file, 9 257 dòng** (+ kit.css 1 488) | **Vứt.** Token Tavrix + CSS của chính base |
| `src/lib/**` | **101 file, 24 468 dòng** | **Sống.** Copy nguyên (Q1a), không sửa |
| `src/lib/i18n.ts` + `i18n.vi.ts` | 2 112 key mỗi bên | **Sống**, nhưng là *bản dịch* của UI cũ — xem §3 |
| `server/` + `adapter/` | 29 file, 5 633 dòng | **Sống**, không đụng |
| `vendor/tavrix/` | 537 file, 208 663 dòng | **Sống**, là base |

Tỉ lệ: vứt **33 203 dòng UI/CSS**, giữ **30 101 dòng logic**. Đây là lần đầu tiên trong dự án
phần bị vứt lớn hơn phần giữ.

## 2. Ba thứ bị đặt cược

### Cược 1 — 46 suite trình duyệt: giữ được bao nhiêu?

**[Đ]** đếm trên 46 suite (18 947 dòng):

| Suite | Dòng | `data-testid` | role/text |
|---|---|---|---|
| `evidence-firefox.mjs` | 912 | 121 | 44 |
| `feedback-firefox.mjs` | 383 | 19 | 15 |
| `decision-card-firefox.mjs` | 377 | 9 | 23 |
| `deeplink-firefox.mjs` | 271 | 16 | 18 |
| `catalog-firefox.mjs` | 251 | 6 | 25 |
| `cloud-firefox.mjs` | 76 | 3 | 6 |

Suite **không** chỉ bám `data-testid` — chúng bám **chữ** (role/text). Dựng UI mới không giữ
`data-testid` thì suite đỏ hàng loạt; giữ `data-testid` mà đổi chữ thì cũng đỏ.

Kết luận phải nói thẳng: **D11 (suite là seam, chạy không sửa) chết theo Q4.** Thay bằng:

- **D11′** — Suite được **viết lại** theo UI mới, nhưng mỗi suite phải giữ **cùng một hành vi đo được**.
  Bằng chứng "không mất gì" không còn là "suite cũ xanh" mà là **ma trận hành vi**: mỗi suite cũ
  → suite mới tương ứng → cùng khẳng định. Bảng này là thứ ticket 12 phải nộp.

Đây là chi phí thật của Q4 và nó lớn hơn 33 000 dòng code: **~19 000 dòng test phải viết lại**, và
đó là chỗ không thể đẩy cho agent chạy song song một cách dễ dãi, vì mỗi suite phải hiểu UI mới.

### Cược 2 — chữ và tiếng Việt

**[Đ]** 2 112 key trong `i18n.ts`, 2 112 trong `i18n.vi.ts`. Đây là toàn bộ chữ của UI cũ.

Hai đường:
- **Q4-a** — giữ nguyên 2 112 key, UI mới đọc đúng key cũ. Rẻ, và tiếng Việt không mất. Nhưng UI
  mới sẽ bị ép theo *cách đặt câu* của UI cũ, kể cả chỗ UI mới cần câu khác.
- **Q4-b** — viết lại chữ theo UI mới, giữ key ổn định ở nơi nghĩa không đổi, xoá key chết.

**[T]** đề xuất **Q4-a làm mặc định, Q4-b cho từng màn khi dựng**: giữ key + bản dịch, thêm key mới
khi cần, xoá key chỉ khi màn tương ứng đã dựng xong và không còn ai đọc. Lý do: 2 112 key tiếng Việt
là tài sản không tái tạo được trong một buổi.

### Cược 3 — theme sáng

**[Đ]** TavrixUI **có** bảng token sáng: `.light { --shell #f6f6f7; --canvas #ffffff; --surface
#fafafb; --raised #f2f2f4; --stage #f4f4f5; --line #e2e2e7; --ink #1c1c20; --muted #65646c;
--accent #a22173; --accent-ink #ffffff; --primary #6234ac }` — 11 token, đầy đủ.

Nhưng đó là **token của trang catalog**, không phải một giao diện đã được kiểm ở theme sáng. **[Chưa]**
kiểm: 163 component dưới `.light` trông thế nào. Đây là việc của ticket 03, và nếu nhiều component
hỏng ở theme sáng thì phải nói ra chứ không được lặng lẽ bỏ theme sáng.

Điểm cộng: Q4 xoá 9 257 dòng CSS tự viết, nên **không còn hai bảng màu cùng sống** — Q4 trước đó
không cần nữa, D15 thành tuyệt đối.

## 3. Cái Q4 làm dễ hơn hẳn

- **Không còn bài toán port 148 file TSX.** Vứt và dựng lại theo base, thay vì dịch từng file.
- **Không còn `--aui-*` phải map.** Không còn hai bảng token. Q4 (câu hỏi) biến mất.
- **Không còn kit cũ 3 374 dòng phải port.** Kit mới viết từ đầu, chỉ giữ ý niệm về *cái gì cần*.
- **Không còn `src/components/catalog/**`** — catalog của herdview là bản sao của chính Tavrix; dựng
  lại thì dùng luôn cơ chế của base.

## 4. Cái Q4 làm khó hơn, phải nói trước

| Việc | Trước | Sau Q4 |
|---|---|---|
| Dựng lại toàn bộ UI | port 148 file | **viết mới 148 file tương đương**, trên base |
| Test | 46 suite chạy không sửa | **46 suite viết lại**, mỗi cái khớp một hành vi cũ |
| Rủi ro mất hành vi | thấp (port từng file) | **cao** — không có gì bảo đảm màn mới làm đủ việc màn cũ làm |
| Thời gian | ~12 giờ port + verify | **lớn hơn nhiều**, và không ước lượng được bằng số dòng |

Biện pháp duy nhất đủ mạnh: **ma trận hành vi** ở §2 Cược 1, lập **trước** khi dựng màn đầu tiên.
Không có nó thì "UI mới đủ việc" là niềm tin, không phải bằng chứng.

## 5. Việc phải làm ngay, trước ticket 01

1. Lập `07-behaviour-matrix.md`: 46 suite cũ → mỗi cái một dòng "khẳng định gì", "màn mới tương ứng",
   "cách đo lại". Đây là danh sách nghiệm thu thật của cả đợt.
2. Chốt Q4-a/Q4-b ở §2 Cược 2.
3. Kiểm theme sáng trên 163 component (ticket 03, nhưng biết trước để không hứa suông).
