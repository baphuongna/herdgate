# 05 — TavrixUI là base UI của herdview_v2, không phải "thư viện tham khảo"

Yêu cầu từ chủ dự án (12/12): *dùng TavrixUI làm base UI chính để xây herdview_v2*. File này đo
xem điều đó nghĩa là gì trong code, và nó đổi gì so với herdview hiện tại.

## 1. Hiện tại TavrixUI đã là base — nhưng bị chặn ở đúng một tầng

**[Đ]** `herdview/vendor/tavrix/` = **537 file TS/TSX, 208 663 dòng** + **64 495 dòng CSS**.
Đó là toàn bộ TavrixUI, không phải một bản rút gọn.

**[Đ]** `herdview/src/components/kit/` = 35 file. Trong đó:

| Nhóm | File | Dòng |
|---|---|---|
| **Bọc vendor** (`import … from "@tavrix/…"`) | 29 | 2 833 |
| Tự viết hoàn toàn | 6 | 350 |

Nghĩa là **86 % dòng của kit là adapter mỏng trên TavrixUI** (`Field` 8 refs, `Feedback` 14 refs,
`StatCard` 7 refs, `Picker` 6 refs). Kiến trúc "TavrixUI là base" **đã có** ở herdview bản Vite.

Cái chặn nó đúng một tầng: `vendor/tavrix/BROKEN.json` — **53 item**. Vì herdview là Vite, không có
`next/navigation`, nên:

- **51 screen** không dựng được → kit không có screen nào để bọc.
- 2 block (`agent-overview`, `app-directory`) là shim chụp tay.

Và `src/app/(catalog)/design-system/` của TavrixUI (**[Đ]** 10 trang: colors, typography, spacing,
radius, shadows, focus, iconography, layers, motion, design-system) là thứ dạy *cách* dùng base —
herdview hiện **không** dùng nó, chỉ dùng item lẻ.

## 2. Vì sao Next.js đổi hẳn phương trình này

**[Đ]** đếm trên `src/catalog/code/` của TavrixUI bản vendor:

| Section | Item | có `"use client"` | tự `import "./index.css"` |
|---|---|---|---|
| components | 163 | **163** | 108 |
| blocks | 16 | **16** | 9 |
| motion | 8 | **8** | 0 |

**100 % item đã là client component độc lập.** Nghĩa là về mặt Next, chúng **không phải sửa một
dòng nào** — chúng đã đúng hình dạng. Khó khăn duy nhất hiện nay là alias `@tavrix/*` (D6, codegen).

Và khi herdview_v2 **là** Next:

- 51 screen chạy được → **kit bọc thêm được screen**, không chỉ component rời.
- `design-system` 10 trang dùng được như tài liệu nội bộ → mọi quyết định UI có chỗ tra.
- Catalog thành **269/269**, hết "Live preview unavailable".

Đây là lý do kỹ thuật thật để đổi framework — không phải "Next mới hơn Vite".

## 3. Ba tầng base, và luật của từng tầng

| Tầng | Nguồn | Luật |
|---|---|---|
| **T1 — token** | `vendor/tavrix/**` CSS biến (`--shell`, `--canvas`, `--surface`, `--raised`, `--line`, `--ink`, `--muted`, `--accent`, …) | **Đọc, không ghi.** herdview map token của mình (`--aui-*`, **[Đ]** 76 trong `styles.css` + 103 trong `themes.css`) lên token Tavrix, không đổi token vendor |
| **T2 — component** | 163 components + 16 blocks + 8 motion của vendor | **Không sửa vendor.** Mọi điều chỉnh nằm trong `kit/` — đó là lý do kit tồn tại |
| **T3 — screen** | 51 screen của vendor | **Dùng được sau khi lên Next**, nhưng là *screen mẫu*, không phải màn của herdview. Chỉ mượn bố cục, không import thẳng vào route |
| **Ratchet** | `design-system` 10 trang | Nguồn duy nhất để trả lời "cái này theo base thì phải thế nào" |

Ranh giới T2/T3 quan trọng: một screen của TavrixUI giả định dữ liệu demo của TavrixUI. herdview có
dữ liệu thật từ `adapter/`. Bọc screen nguyên xi nghĩa là bọc luôn cả dữ liệu giả — sai.
Mượn **bố cục** (grid, nhịp, thứ tự khối), dựng lại bằng kit. Đó là cách `03-*-report.md` của đợt
trước đã làm và đã cho kết quả.

## 4. Cái này đổi gì trong spec

| Trước | Sau khi TavrixUI là base chính |
|---|---|
| `src/components` 148 file / 23 946 dòng phải chuyển sang Next | **Giữ nguyên hình dạng** — 110 file đó vốn đã là React client component gọi kit; chỉ thêm `"use client"` và đổi entry. Kit 35 file đã đúng |
| Catalog là tính năng phụ | Catalog là **công cụ tra cứu của chính đội dựng UI** — 269 item + 10 trang design-system là tài liệu sống, không phải trang trưng bày |
| Không có ràng buộc thị giác | **Có**: mọi màn mới phải chỉ ra được nó dùng T1/T2 nào; không tự đặt màu, bo góc, đổ bóng ngoài token |
| Ticket chỉ là port | Thêm ticket **quy chiếu base**: đối chiếu từng màn với design-system trước khi coi là xong |

## 5. Điều phải kiểm, chưa kiểm

| Việc | Cách kiểm | Ở ticket |
|---|---|---|
| Token Tavrix (`--shell`…`--accent`) phủ được bảng màu herdview không, hay phải mở rộng | dựng trang so hai bảng token cạnh nhau, chụp ảnh | 03 |
| `--aui-radius` 7 px vs 8 px (nợ đã ghi từ đợt trước) có tự khớp khi theo token Tavrix không | đo sau khi map token | 03 |
| 51 screen dùng được thật dưới Next, không chỉ build được | mở từng cái, chụp ảnh — không tin `tsc` | 06 |
| `@tailwindcss/turbopack` có compile đúng `@apply` trong CSS vendor không | build rồi so sha của CSS đầu ra với bản Vite | 03 |
| Kit hiện tại (35 file) port sang Next cần sửa bao nhiêu dòng | đếm diff thật, ghi vào commit | 04 |

## 6. Không được làm

- **Không** sửa `vendor/tavrix/**`. Nó được fetch bằng `scripts/fetch-tavrix.mjs` với PIN_SHA
  `7a8b51195f37babeda61cd55e07f9706f8a549fd`; sửa tay là mất khả năng cập nhật.
- **Không** import thẳng một screen Tavrix vào một route của herdview. Bọc bố cục, không bọc dữ liệu.
- **Không** để kit phình thành tầng thứ hai thay thế base. Kit chỉ được chứa thứ **khác** base:
  adapter dữ liệu (roster, pane, milestone) và quy ước của herdview. Component thuần trình bày mà
  base đã có thì không viết lại.
