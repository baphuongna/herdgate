# 02 — Bằng chứng trích dẫn kiểm được: `key@sha:path:line` và `docs/specs/tools/cite.py`

**Status:** done
**Wave:** 02
**Blocked by:** 01 (Lead phải biết `--test` để đặt tên checker cho task research)
**Blocks:** — (04 §7 evidence-freshness của P1 có thể dùng chung định dạng và verifier này — chưa làm)

Đo ngày 20/12 trên `docs/`: **5.575** trích dẫn `file:line`, **261 (4,7%)** resolve trong repo; **4.031 (72%)** là tên trần
(`control.mjs:421`) mà `store.ts` chỉ trong openclaw đã có ≥5 file; repo ngoài drift hoặc mất gốc — `packages/shared/inbox/store.ts:7803`
không tồn tại ở clone `/home/bom/openclaw` nào trên máy, kể cả ghim theo ngày nghiên cứu. Task research không có unit test → cổng kiểm
(03 §4.3 bước 5) không chạy được, phải `accept --override`.

Học từ ICM: *quote + cite, kiểm bằng script, không sửa cho dễ đọc* (`quotes.py` của ICM kiểm `"quote" (key position)`). Ghép với
04 §7 của herdgate (blob id + hash dòng, kiểm bằng `git cat-file`): cùng một định dạng, một verifier, cho research hôm nay và P1 ngày mai.

## Acceptance

- [x] Định dạng: `` `key@sha:path:line` ``, `` `key@sha:path:first-last` `` (L1); `"nguyên văn" (key@sha:path:line)` (L2, khớp trong ±5 dòng,
  `--window`). `sha` là 7–40 hex; `key` là `this` hoặc một dòng `key = /path` trong roots file (cấu hình chủ dự án).
- [x] Kiểm bằng `git cat-file`/`git show`, không checkout, không fetch. Lỗi được gọi tên: commit không có trong root, path không có ở
  commit, dòng vượt quá cuối file (kèm số dòng thật), range đảo, quote không có ở đâu, root không phải git repo, root vắng trên máy, key lạ.
- [x] Phạm vi mặc định: **chỉ trích dẫn trên dòng thêm mới** so với `--base` (mặc định `main`), từ `git diff -U0 base...HEAD -- '*.md'`,
  giới hạn bởi tiền tố PATH nếu cho. `--all` kiểm mọi `*.md`. Trích dẫn cũ không bao giờ bị kéo vào.
- [x] Trích dẫn không ghim là warning (`--strict-unpinned` → problem); root vắng là problem (`--allow-missing-roots` → warning).
  Exit 0 không problem, 1 có problem, 2 lỗi dùng; `python3 -I`, stdlib thôi.
- [x] Test: `test/cite-tool.test.ts` (5 test, dựng repo ngoài + repo docs thật trong tmp; skip khi không có Python 3.9+): mọi lớp lỗi,
  history không bị kiểm, dòng append thì được, `--all`, PATH prefix, strict, allow-missing, usage exit 2.
- [x] Chạy thật: worktree so với `main` → 0 file, ok; `--all` lên spec teams → 38 warning (legacy), exit 0; trích dẫn ghim vào openclaw
  `openclaw@3e6c623c:README.md:1-3` ok, `"openclaw" (openclaw@3e6c623c:README.md:1)` ok, cùng key với dòng `4000` → "beyond the end (539 lines at 3e6c623c)" — root `openclaw` đọc từ roots file.
- [ ] Chủ dự án đăng ký **một dòng** trong `teams.json`: `"citations": "python3 -I docs/specs/tools/cite.py --roots <path>/cite-roots.txt"`,
  và tạo `cite-roots.txt` (`openclaw = /home/bom/openclaw`, …). Chưa làm: cấu hình theo máy, là bước của chủ dự án; gate chỉ chạy tên có
  trong `test_commands` (`this@5d495468:plugin/agents/server/charter.mjs:78`).

## Open for triage

- `--strict-unpinned` mặc định cho hiến chương research? (README Q1)

## Out of scope

- Viết lại 5.575 trích dẫn cũ. Legacy là warning; chỉ dòng thêm mới bị kiểm.
- Snippet bắt buộc (L2) cho mọi trích dẫn mới: để hiến chương quyết qua `--window`/convention, không ép trong tool.

## Comments

**2026-12-20 — làm trên nhánh `agents-brief-inputs-and-evidence`, closing commit `810595f8`.** Lệnh đã chạy: `node --test test/cite-tool.test.ts` → 5/5 pass; `python3 -I docs/specs/tools/cite.py` trên chính nhánh này → 12 pinned resolve, 7 warning (ví dụ minh hoạ), exit 0; `npm test` toàn suite → xem README.
