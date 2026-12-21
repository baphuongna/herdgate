# 02 — `teamGc` giữ đúng `files_days`, `cache_gb`, nhánh workstream đã đóng; watcher tự chạy gc

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** 03 (cùng nhánh, không phụ thuộc code)

`files_days: 30` và `cache_gb: 5` có trong `DEFAULTS.gc` nhưng chỉ được validate, không được đọc
(this@bc3f7935:plugin/agents/server/teams-config.mjs:33). `teamGc` chỉ được gọi từ lệnh `gc`.

## Acceptance

- [x] **Files của người đã đi** (this@bc3f7935:plugin/agents/server/team-flow.mjs:404): `reports/`,
  `packs/`, `pi/<id>` của worker `closed|gone|exited` (theo mtime của thư mục) hoặc member `retired`
  (theo `retired_at`), quá `files_days` → xoá; `dryRun` chỉ báo. Id sống, id mới, id không có trong
  registry → không đụng.
- [x] **Cache** (this@bc3f7935:plugin/agents/server/team-flow.mjs:426): `trimCache(state, { maxBytes:
  cache_gb * 1e9, dryRun })` (this@bc3f7935:plugin/agents/server/worktree.mjs:255) — đo byte thật
  (không đi theo symlink), sắp theo mtime mới nhất, bỏ đến khi vừa mức; `maxBytes: 0` = tắt.
- [x] **Nhánh workstream đã đóng** (this@bc3f7935:plugin/agents/server/team-flow.mjs:436): `work`/`int`
  của charter `closed` — `keep` của owner hoặc đang checkout → giữ; nằm trọn trong `main` → xoá;
  không → `keep` kèm "N commit(s) not in main — merge them, or delete <branch> by hand".
- [x] **Watcher**: `watchOnce(…, { gc })` gọi gc khi `config.gc.auto !== false`, lỗi → `done.gc =
  null` (this@bc3f7935:plugin/agents/server/watcher.mjs:47); `watch()` gọi ở vòng đầu rồi mỗi giờ
  (this@bc3f7935:plugin/agents/server/watcher.mjs:82), main nạp `teamGc` với `dryRun: false`.
- [x] **Retire**: `teamRetire` chạy `teamGc` ngay (this@bc3f7935:plugin/agents/server/control.mjs:2376).
- [x] `gc.auto` trong `DEFAULTS` và validate kiểu boolean; `.d.mts` (`teams-config`, `watcher`,
  `worktree`).
- [x] `render.mjs` in `x.branch ?? x.ref ?? x.path` cho item mới.
- [x] Test: `agents-team-flow.test.ts` "gc: files of the gone go after gc.files_days…"; "trimCache…"
  (`agents-worktree.test.ts`); "watcher: every round now also collects…" (`agents-team-supervisor.test.ts`:
  gọi một lần trong 3 vòng, truyền `state`, tắt bằng `gc.auto`, gc quăng lỗi vẫn `{ ran: 1 }`).

## Out of scope

- Dọn `wt-cache` theo thời gian; dọn file của id không có trong registry.
