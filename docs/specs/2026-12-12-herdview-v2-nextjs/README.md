# herdview_v2 — dựng lại trên Next.js, TavrixUI là base UI (spec, 12/12/2026)

Bối cảnh: herdview hiện tại là **Vite 8 + React 19** (`herdview/package.json`). Yêu cầu: dựng **một
herdview_v2 mới trên Next.js**, tận dụng tối đa core xử lý FE đang có, phần không tận dụng được thì
viết mới. **TavrixUI là base UI chính** — không phải thư viện tham khảo, không phải nguồn cảm hứng.

| File | Nội dung |
|---|---|
| [`01-learn.md`](01-learn.md) | Số đo trên checkout `5c9e97897a31`: cái gì bê nguyên, cái gì viết lại, cái gì không được mất |
| [`02-spec.md`](02-spec.md) | Spec theo mẫu `to-spec` — Problem, Solution, User Stories, Implementation Decisions, Testing Decisions, Out of Scope |
| [`03-decisions.md`](03-decisions.md) | Sổ quyết định D1–D12 kèm bằng chứng, và 3 câu **chưa** có câu trả lời chặn đường |
| [`05-tavrix-base.md`](05-tavrix-base.md) | **TavrixUI là base**: 3 tầng T1/T2/T3, luật từng tầng, cái gì phải kiểm |
| [`04-tickets/`](04-tickets/) | 12 ticket tracer-bullet theo mẫu `to-tickets`, mỗi file một ticket, có blocking edge |

## Đọc theo thứ tự

1. `05-tavrix-base.md` — vì sao TavrixUI-là-base đã có 86 % ở bản Vite, và cái chặn là 53 item hỏng.
2. `01-learn.md` §2 — tại sao việc này nhỏ hơn vẻ ngoài: 12 757 dòng `src/lib` bê nguyên được.
3. `03-decisions.md` Q1–Q3 — ba câu phải trả lời **trước khi** viết dòng code đầu.
4. `04-tickets/01-…` — nhát cắt đầu tiên chạy được end-to-end.

## Số đo quyết định

| Sự thật | Số | Nghĩa |
|---|---|---|
| `src/lib` thuần (0 React, 0 DOM) | **69 file / 12 757 dòng** | bê nguyên, không sửa một dòng |
| `vendor/tavrix/` | **537 file / 208 663 dòng** + 64 495 CSS | base UI đã nằm trong repo |
| Kit bọc vendor / tự viết | **29 file 2 833 dòng / 6 file 350 dòng** | 86 % kit đã là adapter trên TavrixUI |
| Item Tavrix có `"use client"` | **163/163 components, 16/16 blocks, 8/8 motion** | về mặt Next, chúng không phải sửa gì |
| Import `@tavrix/*` trong `src/` | **82 file** | chặn kỹ thuật, giải bằng codegen |
| Item hỏng vì không có `next/navigation` | **53** (51 screen + 2 block) | lên Next thì chạy — đây là lý do thật để đổi framework |
| Suite trình duyệt | **46**, dùng **284** `data-testid` | seam chính, chạy lại được không sửa |

## Trạng thái

Spec này **chưa được thực thi**. Không ticket nào đã mở, không nhánh nào đã tạo.
Điều kiện để bắt đầu: chủ dự án trả lời Q1–Q3 ở `03-decisions.md`.
