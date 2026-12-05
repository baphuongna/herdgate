# Herdview UX trên TavrixUI — tài liệu thiết kế (05/12/2026)

Quyết định của chủ repo (05/12 15:20, ghi ở
[`../2026-12-05-herdview-ux-completion-sdd.md`](../2026-12-05-herdview-ux-completion-sdd.md) §6): UI/UX
của các tính năng được **thiết kế trên đủ 268 component của TavrixUI**
(`herdview/vendor/tavrix/catalog.json`); chỗ catalog không có thì **dựa trên chúng để viết component
mới**, đầy đủ nhất có thể, "không được kiểm qua loa cho có". Thư mục này giữ tài liệu thiết kế; chưa có
code. Tính năng đích nằm ở spec trên (§2), quy tắc component ở §3, ngân sách hiệu năng ở §4.

## Giai đoạn và cổng kiểm

| Giai đoạn | Nội dung | File | Cổng qua (Cha kiểm trước khi nhận) |
|---|---|---|---|
| **A — Kiểm kê** | 268/268 mục có bằng chứng đã đọc code: file + số dòng, export, props, dependency, chuyển động, a11y, cờ rỗng/gãy, fit cho từng vùng tính năng | `01-catalog-audit.md`, `01-catalog-audit.json`, `01-check.mjs` | `node 01-check.mjs` xanh: đủ 268 id, `section/access/status` khớp catalog, mọi đường dẫn tồn tại, số dòng khớp `wc -l`, mọi export/prop/thuộc tính a11y trích dẫn có thật trong file, 49 mục 0 byte được nêu; Cha đọc thử 20 mục ngẫu nhiên so với code |
| **B — Thiết kế** | Mỗi vùng tính năng (Kết nối, Tìm, Đọc, Hành động, Tạo, Giao, Lấy bằng chứng, Duyệt/gộp, Phát hành, Vận hành, Học) + Shell/điều hướng/phone: màn và bề mặt, bảng trạng thái (tải/rỗng/lỗi/offline/read-act), thành phần TavrixUI theo id, component viết mới (dựa mục nào, API, trạng thái, a11y, i18n vi/en), hành vi phone, ghi chú hiệu năng | `02-…` trở đi | Mỗi vùng §2 có mục; mọi id TavrixUI được nhắc có trong bản kiểm kê giai đoạn A; component mới nêu mục gốc; xung đột với `herdview/AGENTS.md` (frame terminal) nêu thành quyết định cho chủ repo |

## Quy tắc chung

- Mọi nhận định về một component TavrixUI phải dẫn `file:dòng` dưới `herdview/vendor/tavrix/code/`.
- Frame terminal là bản đã duyệt (`herdview/AGENTS.md:15–44`): thiết kế có thể đề nghị thay, nhưng phải nêu
  thành quyết định kèm hệ quả (frame-diff, suite), không tự coi là được phép đổi.
- 49 mục có file nguồn 0 byte: không có gì để dựa ngoài mô tả — thiết kế phải nói rõ là viết mới.
- Giấy phép: 75 mục `free` MIT; 193 mục `pro` không nêu giấy phép (`herdview/vendor/tavrix/UPSTREAM.md`)
  — dùng trong repo là quyết định của chủ repo; trước khi công khai phải rà (blueprint §12.1).
- Thư viện ngoài: Herdview không có `motion`/`framer-motion`/`radix-ui`; component nào cần thì thiết kế
  phải nêu dependency và chi phí thêm.
