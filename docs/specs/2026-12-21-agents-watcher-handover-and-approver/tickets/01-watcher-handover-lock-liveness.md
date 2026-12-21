# 01 — Watcher tự bàn giao khi bundle bị thay; lock của process đã chết rỗng ngay

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** —

Sau `agents install`, watcher đang chạy từ bundle cũ giữ lock `watcher` và tiếp tục sweep bằng code cũ
mãi mãi; bundle mới không sinh được watcher (`ensureWatcher` thấy lock). Kill watcher cũ thì lock "ma"
giữ thêm tới 11 phút vì `lockHolder` chỉ xét hạn. Gặp thật 21/12/2026 (README H1, H2).

## Acceptance

- [x] `watch()` nhận `registered` (mặc định: hỏi Herdr `plugin_root` qua `installedAgents`; lỗi → `null`).
  Mỗi vòng, trước khi `takeLock`: `root` khác thư mục của watcher → `releaseLock` và trả
  `{ stopped: "bundle replaced", root }`. `root === null` → không suy diễn, chạy như cũ.
- [x] `lockHolder(db, name, now, alive)` và `takeLock(…, { alive })`: holder `kind:pid:…` mà pid chết →
  xoá dòng, coi là rỗng. `alive` mặc định `pidAlive` (signal 0; `EPERM` = còn sống). Holder không có pid →
  không xét.
- [x] `.d.mts` cập nhật (`watcher.d.mts`, `tables.d.mts`).
- [x] Test: `agents-team-supervisor.test.ts` "one whose bundle Herdr no longer runs…" (ở lại khi Herdr
  nói đúng mình; nhả lock khi khác; không suy diễn khi `null`); `agents-core-tables.test.ts` "a lock held
  by a process that is gone…" (chết → rỗng ngay, successor lấy được trước hạn; sống → giữ; không pid →
  theo hạn).

## Out of scope

- `install` kill watcher cũ (xem README "Vì sao không làm gì hơn").
- Grant theo phiên/terminal.

## Comments

**2026-12-21 — làm trên nhánh `agents-watcher-handover-approver`.** Trên máy thật sau khi cài: watcher
cũ được thay bởi watcher của bundle mới trong vòng một vòng sweep.
