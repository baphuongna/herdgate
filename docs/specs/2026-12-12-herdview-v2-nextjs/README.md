# herdview_v2 — dựng lại trên Next.js, TavrixUI là base UI (spec, 12/12/2026)

Bối cảnh: herdview hiện tại là **Vite 8 + React 19** (`herdview/package.json`). Yêu cầu đã chốt:
dựng **herdview_v2 mới trên Next.js**, **TavrixUI là base UI chính**, và **UI làm mới hoàn toàn —
không mang gì từ UI cũ qua**. Core xử lý FE (`src/lib`) được copy sang (Q1a).

| File | Nội dung |
|---|---|
| [`01-learn.md`](01-learn.md) | Số đo trên checkout `5c9e97897a31`: cái gì bê nguyên, cái gì viết lại, cái gì không được mất |
| [`02-spec.md`](02-spec.md) | Spec theo mẫu `to-spec` — 39 user story, Implementation Decisions, Testing Decisions, Out of Scope |
| [`03-decisions.md`](03-decisions.md) | Sổ quyết định D1–D16 + Q1–Q4 **đã có câu trả lời** |
| [`05-tavrix-base.md`](05-tavrix-base.md) | TavrixUI là base: ba tầng T1/T2/T3, luật từng tầng |
| [`06-q4-ui-moi-hoan-toan.md`](06-q4-ui-moi-hoan-toan.md) | **Hệ quả của Q4**: vứt cái gì, giữ cái gì, ba thứ bị đặt cược |
| [`07-behaviour-matrix.md`](07-behaviour-matrix.md) | **Danh sách nghiệm thu thật**: 46 suite cũ → 45 dựng lại + 1 bỏ, mỗi dòng một hành vi |
| [`04-tickets/`](04-tickets/) | 12 ticket tracer-bullet, mỗi file một ticket, có blocking edge |

## Đọc theo thứ tự

1. `06-q4-ui-moi-hoan-toan.md` — Q4 đổi hẳn kế hoạch: phần bị vứt (33 203 dòng) **lớn hơn** phần giữ (30 101 dòng). Biết trước cái giá.
2. `07-behaviour-matrix.md` — hàng rào duy nhất chống mất hành vi. Lập trước khi dựng màn đầu tiên.
3. `05-tavrix-base.md` — ba tầng base và luật: T3 chỉ mượn bố cục, không import screen vào route.
4. `03-decisions.md` — Q1–Q4 đã chốt; còn Q4-a/Q4-b (chữ) và câu "có lấy design-system không".
5. `04-tickets/01-…` — nhát cắt đầu tiên, và nó có thể giết cả kế hoạch (CSP).

## Số đo quyết định

| Sự thật | Số | Nghĩa |
|---|---|---|
| `src/lib` thuần (0 React, 0 DOM) | **69 file / 12 757 dòng** | copy nguyên, không sửa một dòng |
| `src/lib` tổng | **101 file / 24 468 dòng** | phần duy nhất sống qua Q4 |
| **Vứt theo Q4** | **148 TSX / 23 946 dòng + kit 35 file / 3 374 dòng + 32 CSS / 9 257 dòng** | dựng lại trên base |
| `vendor/tavrix/` | **537 file / 208 663 dòng** + 64 495 dòng CSS | base UI đã nằm trong repo |
| Item Tavrix đã có `"use client"` | **163/163**, 16/16 blocks, 8/8 motion | về mặt Next, base không phải sửa gì |
| Import `@tavrix/*` | **82 file** (sẽ là toàn bộ app mới) | giải bằng codegen |
| Item hỏng vì thiếu `next/navigation` | **53** (51 screen + 2 block) | lên Next thì chạy — lý do thật để đổi framework |
| Suite trình duyệt phải viết lại | **45** (+1 bỏ có lý do) | cái giá thật của Q4 |
| Key i18n giữ lại | **2 112** mỗi ngôn ngữ | tài sản không tái tạo trong một buổi |

## Trạng thái

**Chưa thực thi.** Không nhánh nào đã tạo, không ticket nào đã mở.
Q1–Q4 đã có câu trả lời của chủ dự án. Còn hai câu mở, không chặn ticket 01:
Q4-a/Q4-b (chữ và tiếng Việt) và "có fetch `design-system` 10 trang không".
