# 01 — `shell`: bài phone lấy attach cuối cùng của *mọi* trang, không của trang phone

**Status:** needs-triage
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

- [ ] `shell` pass 3 lần liên tiếp khi chạy đủ (`npm run verify`, không `--only`) trên máy đang có tải khác
- [ ] `shell-firefox.mjs` không còn giả định "attach cuối cùng là của trang phone"
- [ ] `shell-contrast`: 3 lần liên tiếp xanh khi chạy đủ, **hoặc** một ticket riêng có `reason` từ report

## Comments

- 2026-12-22 20:15 — mở sau lần lấy chứng từ phát hành 0.23.3 (xem `../README.md`). Không sửa trong lần này:
  `herdview_v2/` là phần của agent khác, và record 0.23.3 không nên đợi ticket này.
