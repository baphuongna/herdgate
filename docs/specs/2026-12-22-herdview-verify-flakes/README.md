# Herdview verify — cổng `shell` đỏ theo cuộc đua (ghi nhận 2026-12-22)

Phát hiện khi lấy chứng từ phát hành 0.23.3 (`herdgate release prove package rel_861ccd1_0.23.3 --rerun
verify-full`): `root-unit` (1185 / 1166 pass / 0 fail) và `herdview-unit` (2052 / 2035 / 0) xanh ngay, còn
`verify-full` đỏ ở **cả bốn** lần chạy đủ 62 cổng — mỗi lần đúng **một** cổng trong họ render giao diện shell trên
Firefox headless (`shell-contrast` một lần, `shell` ba lần), luôn 57 pass / 1 fail / 4 skipped; lần thứ năm
(20:11) hỏng sau 50 s với 0 cổng chạy xong — cùng lúc agent khác chạy E2E Herdr thật trên máy. Chạy riêng
`npm run verify -- --only shell,shell-contrast` trên cùng commit: xanh. `herdview_v2/` của `v0.23.3` **trùng
byte** `v0.23.2` (`git diff --stat v0.23.2 v0.23.3 -- herdview_v2` rỗng) — lỗi có sẵn, không do bản patch.
Lịch sử record cũng vậy: `rel_8960700_0.23.0` đỏ `ime` + `shell` lần một (21/12 10:35), xanh lần hai (10:59).

Hệ quả: `herdgate release approve` (cần proof **mới nhất** của cả ba suite pass) không ghi được, nên `deploy` của
0.23.3 đứng `pending` dù gate đã chạy đúng bản (journal, byte phục vụ, sha — xem
[`gate-migration.md` §5](../../runbooks/gate-migration.md)). Luật "không tự chấp nhận flake" đúng; chỉ là flake
nằm trong test, không trong sản phẩm. Chạy `verify-full` khi máy không có test Herdr thật của agent khác.

| Ticket | Vấn đề | Mức |
|---|---|---|
| [01](tickets/01-shell-phone-cols-takes-the-last-attach-of-any-page.md) | `shell`: bài test phone lấy attach **cuối cùng của mọi trang**, không của trang phone | Thấp (test) |

Chưa chẩn đoán: lần đỏ `shell-contrast` lúc 19:13 — proof dọn scratch cùng report; lần chạy đủ có report giữ lại
(20:00) thì cổng đó xanh. Đọc `reason` ở lần đỏ kế tiếp (chạy tay với `--out` ngoài scratch).
