# 01 · step0-fixes-and-no-code-loss

**Status:** done · **Wave:** 01 · **Blocked by:** — · **Blocks:** 02, 03

Bước 0 (README §5): sửa lỗi và chống mất code, giữ nguyên hành vi hiện có.

## Acceptance

- [x] Kết quả `interrupted`/`provider_error` không còn kẹt `pending`: được báo về cha (T13).
- [x] Vai chỉ đọc (`advisor`, `committee`, `verify`) khởi chạy với `--no-mcp` (05 R, MCP leak).
- [x] `close --yes` không xoá checkout khi lưu patch lỗi (`control.mjs:421-442`).
- [x] retry `no_brief` (`control.mjs:1746`), `backwardLines` vắt chunk (`transcript.mjs:334`), `log --base` được kiểm (`worktree.mjs:223`), `forget --dead` không ghi đè (`control.mjs:1400`), phân trang review queue (`review-index.mjs:92`).
- [x] Snapshot (02 §7.2): `refs/herdgate/snap/<member>/<seq>` bằng index tạm chép từ index thật; bỏ file >50MB và file giống secret; chụp mỗi lượt kết thúc và trước `close`/gc; lệnh `snap [list|restore]`.
- [x] `close` chỉ xoá worktree khi đã có snapshot của trạng thái hiện tại; gc chụp snapshot rồi mới dọn thư mục bẩn.
- [x] Mỗi mục có test hồi quy; bộ test agents hiện có vẫn xanh.

## Comments

### 2026-12-15 — agent (worktree `herdgate-teams`, branch `herdgate-teams`, base df998e70)

Line numbers in the acceptance refer to `main`'s `control.mjs`; every cited bug still existed on the branch and was fixed. Each fix has a regression test that was red before it and green after.

Commits:
- 4d2ef89e read-only roles launch Pi with `--no-mcp` (advisor, committee; handoff unchanged). There is no Pi role named `verify`: `verify` is a command that runs the project's verification in the checkout, not a Pi worker, so nothing to change there.
- e9ccb8ed live `send` records its follow-up as the request's brief, so a scheduled retry resends it (no more `no_brief`).
- 53e22fea `backwardLines` visits the line that crosses a 1 MiB read chunk.
- ebc0167b `log --base` checked like `diff --base`; `--end-of-options` before the range.
- bbca8b28 `forget --dead` re-observes each row under its lock and writes that row (a verdict or new request written meanwhile survives; a changed row is kept with a reason).
- 28ca98ec + 07ec6057 review queue cursor resumes at its place in the order (`:v` suffix when the page ended on a judged row; herdview's cursor check accepts it).
- bb086e01 `close --yes` keeps a dirty checkout whose patch/tarball failed, or whose status is unknown.
- 80e86bc6 (T13) a provider error held for a retry is queued for the parent when the retry chain stops (close, parent gone, no brief) instead of staying pending.
- 643e5081 (T13) a turn typed by hand after an interrupted/failed one is not adopted (which replaced the record carrying the queued result) until that result reached the live parent; the turn is remembered meanwhile so an early finish is not lost.
- b119e9f8 `snapshot.mjs`: `refs/herdgate/snap/<member>/<seq>` through a temporary index copied from the real one; untracked >50 MB and `.env*`, `*.pem`, `id_*`, `*.key` left out and named in the snapshot commit; same tree on same HEAD reuses the last snapshot; create-only `update-ref`.
- 89c4ffef snapshot at each turn end (worker with a worktree, or a handoff in the parent's directory; recorded as `request.snapshot`, failure recorded, never blocks Pi) and before close; `removeWorktree` keeps any checkout no snapshot holds ("no snapshot of its current state"); `gc --yes` snapshots + saves the patch, then removes dirty checkouts (dry run says so); CLI `snap <id>`, `snap list <id>`, `snap restore <id> <n>` (current state snapshotted first; HEAD, index, branches untouched; refused while a request is in flight).
- 5a06fa07 `snapshot.d.mts`, test typings. 373a1aea bundle `snapshot.mjs` in `install.mjs`.

Behaviour change to note: `gc --yes` now removes dirty checkouts (after snapshot + patch), as this ticket asks; the existing gc test was updated accordingly. A parent's explicit new `send` while a retry is scheduled still supersedes the held result (its deliberate choice).

Commands and results:
- `node --test test/agents-*.test.ts`: 233 tests, 231 pass, 0 fail, 2 skip (baseline 216/0/2; +15 new). A first full run had 2 install failures (snapshot.mjs not bundled, fixed in 373a1aea) and 2 load-related flakes (history ordering, a timeout) that pass alone and in the rerun.
- `npx tsc -p tsconfig.json`: 284 errors, equal to the baseline; no new errors in touched files.
