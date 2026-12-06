# O5b-3b — Khép lại O5b-3: truy flake `s5-workbench` và một câu sai trong AGENTS.md

Cha đã kiểm lại bản O5b-3 của em trong checkout (env sạch) và commit là `445b5e54` (xem thông điệp commit
cho số đo của Cha). Gần như đủ; còn ba việc dưới. Cây sạch trừ `docs/research/2026-12-05-crossdesk/`
(không phải của em). KHÔNG commit.

## 1. Flake `s5-workbench` ở `test/ui/s5-workbench-firefox.mjs:368` (chờ write `pane.zoom`)

Số đo của Cha — mỗi lần chạy riêng một suite, xen kẽ bản cũ / bản mới trên cùng máy:
- bản mới (suite mới × build mới `/tmp/hv-o5b3-verify/build`): **2 fail / 13 lần** (1 lần trong
  `npm run verify` đầy đủ, 1 lần chạy riêng) — cả hai đứt ở `:368` "condition not met within 8000 ms";
- bản cũ (suite ở HEAD~ × build của `27c29094`, `/tmp/hv-o5b2b-verify/build`): **0 fail / 12 lần**.

Mẫu còn nhỏ (p ≈ 0,23) nhưng hai lần cùng một bước, ngay sau bước Swap. Việc:
a. Đo lại A/B đủ lớn (≥ 20 lần mỗi bên, xen kẽ), ghi bảng kết quả vào trả lời.
b. Nếu bản mới flake nhiều hơn có ý nghĩa → tìm nguyên nhân trong thay đổi của em và sửa.
   Giả thuyết của Cha (chưa kiểm): `item()` bắt được **menu cũ đang đóng** (exit animation nên
   `getClientRects().length > 0` vẫn đúng) của bước Swap, click vào item đã chết → không có write.
   Nếu đo đúng thì sửa helper: trước khi mở menu mới, chờ tới khi không còn `[role="menuitem"]` nào
   hiện; sau `item()` chờ menu đóng hẳn. Nếu nguyên nhân nằm ở app thì sửa trong phạm vi file được
   phép; cần file ngoài phạm vi thì hỏi Cha.
c. Trả lời nêu rõ: flake có sẵn từ trước hay do thay đổi của em, kèm số đo.

## 2. Câu sai trong `herdview/AGENTS.md` (đoạn Exception)

"The row's own edit button widens from 28 to 44 px, so one key fewer is wholly in view" sai đối tượng.
Nút rộng thêm 16 px và chiếm chỗ của phím là **nút ⌨ gọi bàn phím mềm** trong `TerminalComposer.tsx`
(`.hv-keyrow > .ui-icbc`, dính theo rule `#hv-terminal .hv-keyrow :is(.ui-icbc, .ui-buttonc)`); nút
"Edit key bar" nằm cuối hàng cuộn, không chiếm chỗ. Sửa câu cho đúng và thêm số đo: ở 390 px, hàng phím
nhìn thấy không cần lướt 6 phím trọn + ↑ cắt một phần, ↓ phải lướt (trước: 8 phím trọn, kể cả ↓).

## 3. Một phép đo thêm (rẻ)

Ở 390×844 coarse: sau khi kéo hàng phím sang trái (drag-scroll như `s3-input` làm), hit-test tâm + 4 góc
của ↓ và → phải trúng đúng phím đó. Báo kết quả; nếu không trúng thì sửa (trong file được phép) và báo.

## Trả lời ba câu của em (đã chốt, không cần hỏi lại)
1. Band header phone theo `--hv-frame` (`ux.frame = 48`): **đồng ý**.
2. "Reading tools" thành hàng đầu của ⋯ pane; gập thanh trạng thái thành mục ⋯ ứng dụng: **đồng ý**.
3. Kéo 44×44 ra 561–767 px: **chưa làm trong lát này** — Cha ghi follow-up.

## Ràng buộc (giữ nguyên)
Timeout mọi lệnh bash (test/build ≤ 300 s, một suite Firefox ≤ 900 s; lượt đo 20+ lần thì chia nhiều
lệnh, mỗi lệnh có timeout); env sạch; build ra `/tmp`; không commit; không đụng file ngoài phạm vi mà
không hỏi. Kết thúc bằng đúng một dòng `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
EOF