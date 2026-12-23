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
| [01](tickets/01-shell-phone-cols-takes-the-last-attach-of-any-page.md) | `shell`: bài test phone lấy attach **cuối cùng của mọi trang**, không của trang phone; **và** audit contrast đọc khi màu đang chuyển (cả `shell` lẫn `shell-contrast`) | Thấp (test) — `done` 22/12 tối |
| [02](tickets/02-chat-sync-resolves-a-held-read-the-fixture-has-not-received.md) | `chat-sync`: test `resolve()` một read giữ sẵn mà fixture **chưa nhận được** (`held` còn `null`) | Thấp (test) — `done` 23/12 sáng |

Chưa chẩn đoán: lần đỏ `shell-contrast` lúc 19:13 — proof dọn scratch cùng report; lần chạy đủ có report giữ lại
(20:00) thì cổng đó xanh. Đọc `reason` ở lần đỏ kế tiếp (chạy tay với `--out` ngoài scratch).
→ 22/12 tối: đọc được (mục "Cập nhật" dưới) — cùng cơ chế contrast đang chuyển với một lần đỏ của `shell`.

## Cập nhật 22/12 tối

- **0.23.3 được duyệt.** Lần chạy thứ 6 của `verify-full` trên commit của tag (`861ccd1f`) xanh — 57 pass / 0 fail /
  4 skipped, 526 s (22:03–22:12; load 1,7 lúc xuất phát, không có test Herdr thật của agent khác). Lần thứ 5 cùng
  tối (21:43–21:51) đỏ ở **`ime`** — cùng một bản cây: chạy đủ dưới tải không chỉ `shell` đỏ. `release approve …
  --environment gate` ghi lời chủ dự án ("lên mỗi 0.23.3 thôi"); `prove deploy`, `prove probe` → `pass`;
  `serving: checked`. Gate không restart, không đổi pin.
- **`shell` có hai họ flake, `shell-contrast` một — cả ba là test, không phải sản phẩm** (ticket 01):
  1. *Thứ tự attach* (tiêu đề ticket): bài phone lấy attach cuối cùng của **mọi** tab. Sửa: đóng tab desktop trước
     bước phone — các tab trong một Firefox dùng chung một profile nên cùng một device, bản ghi attach không mang
     được id trang.
  2. *Đo contrast khi màu đang chuyển*: lần chạy đủ thứ hai trên `main` sau khi sửa (1) (22:58–23:08, report giữ ở
     `/tmp/hg-verify-main-2/logs/`) đỏ `shell` ở `light ink contrast 1.19 < 4.5` và `shell-contrast` ở
     `SPAN "Machines" contrast 4.18` — cả hai là audit **sáng** ngay sau `dataset.theme = "light"` với `delay(250)`
     cố định; dưới tải transition màu chưa chạy xong. Sửa: `settle(page)` trong `test/ui/firefox.mjs` — chờ các
     transition/animation **hữu hạn** kết thúc rồi mới đọc computed style.
- **Đo trên `main`** (mỗi lần là một `node scripts/verify.mjs --out …` đầy đủ, 62 cổng, 3 job trình duyệt song
  song — chính là "tải khác"; các agent khác chỉ chạy nền):

  | Lần | Cây | Kết quả | `shell` / `shell-contrast` / `ime` |
  |---|---|---|---|
  | 22:49–22:58 | sửa (1) | 58 / 0 / 4 xanh | 98,8 s / 12,2 s / 33,4 s |
  | 22:58–23:08 | sửa (1) | 56 / **2** / 4 — `shell`, `shell-contrast` | contrast đang chuyển (2) |
  | 23:12–23:22 | sửa (1)+(2) | 58 / 0 / 4 xanh | 99,3 s / 12,8 s / 32,5 s |
  | 23:22–23:31 | sửa (1)+(2) | 58 / 0 / 4 xanh | 98,6 s / 12,8 s / 32,3 s |
  | 23:31–23:40 | sửa (1)+(2) | 57 / **1** / 4 — `chat-sync` (ticket 02) | 102,3 s / 13,9 s / 33,6 s |

  `shell` và `shell-contrast` xanh **3 lần liên tiếp** khi chạy đủ sau (2) — điều kiện của ticket 01.
- `ime`: một lần đỏ (21:43, proof dọn scratch) — chưa có report, chưa chẩn đoán. `verify-full` trên `main` vẫn
  **chưa xanh chắc** khi `chat-sync` còn flake: bản phát hành kế tiếp (0.23.4) sẽ gặp lại nếu chưa sửa ticket 02.
  → đã sửa trước tag đó; xem "Cập nhật 23/12 sáng".

## Cập nhật 23/12 sáng — 0.23.4 lấy chứng từ xanh ngay lần đầu

- Ticket 02 sửa **trước** tag `v0.23.4` (`ba14e604` = `main` sau bump + `heldIn()`), để chứng từ của bản đó chạy
  trên cây đã đóng cả ba họ flake (chủ dự án: "làm cả 2" — push `main` và phát hành 0.23.4).
- **`verify-full` xanh 3 lần chạy đủ liên tiếp trên cùng một cây** — lần đầu là suite trong chứng từ
  `rel_ba14e60_0.23.4` (clone chia sẻ tại commit của tag), rồi hai lần trên `main` (`node scripts/verify.mjs
  --out …`, report ở `/tmp/hg-verify-main-6/`, `/tmp/hg-verify-main-7/`):

  | Lần | Cây | Kết quả | `shell` / `shell-contrast` / `ime` / `chat-sync` |
  |---|---|---|---|
  | 23/12 08:17–08:25 | `ba14e604` (chứng từ) | 58 / 0 / 4 xanh | 466 s cả cổng — proof chỉ giữ tổng |
  | 23/12 08:29–08:37 | `main` = `ba14e604` | 58 / 0 / 4 xanh | 100 s / 13 s / 33 s / 41 s |
  | 23/12 08:37–08:46 | `main` = `ba14e604` | 58 / 0 / 4 xanh | 97 s / 13 s / 33 s / 42 s |

  `heldAfterMs` trong JSON cuối `chat-sync`: `[12, 8]` và `[14, 8]` ms — khoảng chờ handler cầm read rất ngắn,
  chỉ dài ra dưới tải. `ime` xanh cả ba (lần đỏ 21:43 hôm trước vẫn chưa chẩn đoán — một lần, không lặp lại).
- Hệ quả phát hành: `release approve` ghi được ngay sau `record`; `prove deploy` / `prove probe` → `pass`;
  `serving: checked` (runbook `gate-migration.md` §5, lần 2).
