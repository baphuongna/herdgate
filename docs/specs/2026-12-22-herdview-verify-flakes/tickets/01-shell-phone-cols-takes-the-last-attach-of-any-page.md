# 01 — `shell`: bài phone lấy attach cuối cùng của *mọi* trang, không của trang phone

**Status:** done — đóng tab desktop trước bước phone; audit contrast chờ transition xong; `shell` và `shell-contrast` xanh 3 lần liên tiếp khi chạy đủ (22/12 tối).
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md`)

- `herdview_v2/test/ui/shell-firefox.mjs:1381-1382`: `const phoneOpen = attachOpens.slice(opensBefore).at(-1);`
  rồi `assert.ok(phoneOpen.cols >= 30 && phoneOpen.cols <= 64, "phone attach cols fitted to 390px …")`.
- `attachOpens` (`:127`, đẩy vào tại `:201` trong `tui.openAttach` của backend giả) ghi **mọi** attach của mọi
  trang đang mở trong bài test (trang desktop `app`, trang deep-link, …) — không phân biệt trang.
- Bước phone (từ `:1333`) gọi `app.dropConnections()` hai lần (`:1362`, `:1374`): mọi trang nối lại và re-attach;
  trang nào về sau là attach cuối. Desktop → `{"cols":105,"rows":41,"terminal":"tui:w1:p1"}` → fail.
- Chứng từ: ba lần chạy đủ 62 cổng qua proof (record `rel_861ccd1_0.23.3`, 19:37 và 19:50 đỏ `shell`, 19:13 đỏ
  `shell-contrast`) + một lần tay 20:00 với report giữ lại: `shell` fail exit 1 sau 74 s (`timeoutSec` 900 — không
  phải timeout), log `FAIL phone (390x844): … phone attach cols fitted to 390px: {"cols":105,"rows":41,…}`.
  Chạy riêng `--only shell,shell-contrast` lúc 19:47: pass (93 s + 13 s).
- Không do bản 0.23.3: `git diff --stat v0.23.2 v0.23.3 -- herdview_v2` rỗng; `rel_8960700_0.23.0` đã đỏ `shell`
  lần một (21/12 10:35) rồi xanh lần hai (10:59). Trên máy 4 nhân, lúc đỏ có tiến trình `pi`/`herdr server` của
  các agent khác chạy nền; lúc xanh máy load 0,64 — nhưng 19:50 xuất phát từ 0,64 vẫn đỏ.

## Việc

1. Bài test lấy attach của **trang phone**: lọc `attachOpens` theo `cols`/`rows` của preset phone, hoặc gắn trang
   vào bản ghi (`tui.openAttach` đã có `device`/`stream` — ghi kèm id trang), rồi `.at(-1)` trên tập đó.
2. Hoặc: trước bước phone đóng các trang không phải phone, hoặc chờ *mọi* trang nối lại xong rồi mới đo.
3. `shell-contrast`: ở lần đỏ kế tiếp, giữ report (`--out` ngoài scratch) để đọc `reason`; nếu cũng là cuộc đua
   thì gom vào ticket này, không thì mở ticket riêng.

## Acceptance

- [x] `shell` pass 3 lần liên tiếp khi chạy đủ (`npm run verify`, không `--only`) trên máy đang có tải khác
      → 23:12–23:22, 23:22–23:31, 23:31–23:40 (99,3 s / 98,6 s / 102,3 s), mỗi lần đủ 62 cổng với 3 job trình duyệt
      song song; bảng đo ở `../README.md`.
- [x] `shell-firefox.mjs` không còn giả định "attach cuối cùng là của trang phone"
      → trước bước phone `await page.close()`: từ đó mọi attach trong `attachOpens` đều của trang phone.
- [x] `shell-contrast`: 3 lần liên tiếp xanh khi chạy đủ, **hoặc** một ticket riêng có `reason` từ report
      → cả hai: `reason` đọc được từ report giữ lại (lần đỏ 22:58–23:08) và 3 lần xanh liên tiếp sau khi sửa.

## Comments

- 2026-12-22 20:15 — mở sau lần lấy chứng từ phát hành 0.23.3 (xem `../README.md`). Không sửa trong lần này:
  `herdview_v2/` là phần của agent khác, và record 0.23.3 không nên đợi ticket này.
- 2026-12-22 tối — **sửa, và tìm ra họ flake thứ hai.**
  - *Thứ tự attach*: cách 1 của "Việc" (gắn trang vào bản ghi) không làm được — mọi tab trong một Firefox dùng chung
    một profile (`browsingContext.create` loại tab) nên **cùng một device**; `openAttach(device, params, stream)`
    nhận `device` là chuỗi id chung, `params` chỉ có `cols`/`rows`/`terminal`. Chọn cách 2: `await page.close()`
    ngay trước `opensBefore` — tab desktop đã xong việc ở đó (sau bước phone chỉ còn đọc `page.err()`, và harness
    giữ log lỗi phía Node theo `context`, nên vẫn đọc được sau khi tab đóng). Lọc theo `cols` không dùng: đó chính
    là điều cần kiểm.
  - *Contrast đang chuyển*: lần chạy đủ thứ hai sau khi sửa thứ tự attach (22:58–23:08) `shell` đỏ ở bước khác hẳn —
    `shots: 1440 desktop Terminal dark & light + contrast audit + terminal palette tokens: light ink contrast 1.19 <
    4.5` (`shell-firefox.mjs:387`) — và `shell-contrast` đỏ `phone drawer 390 light: SPAN "Machines" contrast 4.18`.
    Cả hai đọc computed style **sáng** sau `dataset.theme = "light"` + `delay(250)`; dưới tải transition màu chưa
    xong (1.19 = mực còn màu theme tối trên nền sáng). Sửa: `settle(page)` trong `test/ui/firefox.mjs` — chờ
    `document.getAnimations()` **hữu hạn** (`endTime !== Infinity`: một nhấp nháy không bao giờ xong) kết thúc, tối
    đa 3 s, rồi 50 ms (không dùng rAF: tab nền không nhận frame); gọi đầu `auditContrast` và trước `audit` của
    `shell-contrast`. Đây cũng là cơ chế của lần `shell-contrast` đỏ 19:13 hôm trước.
  - Lần chạy đủ thứ năm (23:31–23:40) đỏ ở `chat-sync` — cổng khác, cơ chế khác: ticket 02.
  - Hệ quả cho phát hành: `herdview_v2/` của `v0.23.3` và `main` trùng byte, nhưng chứng từ của 0.23.3 chạy trên cây
    của tag nên các sửa này **không** vào bản ghi 0.23.3 (xanh nhờ lần chạy thứ sáu); 0.23.4 có chúng — tag
    `ba14e604`, chứng từ `verify-full` của bản đó xanh ngay lần đầu (58 / 0 / 4).
