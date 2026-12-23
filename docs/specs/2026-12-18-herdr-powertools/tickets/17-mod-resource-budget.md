# 17 — Tài nguyên từng mod: CPU, tiến trình con, RSS, nhịp chạy

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md) Q3 (measured numbers only). Report: §9 of the
[evaluation](../../../research/2026-12-18-herdr-powertools/README.md).

## What

Chủ máy hỏi (2026-12-23): *"đánh giá hiệu năng và chiếm tài nguyên của từng mods"*.

Đo trên Herdr 0.1.21, máy 4 lõi / 16 GB: home thử `w1` (bản sao home thật, đủ 18 package / 23 mod,
Xvfb `:99`, một bash rỗng, cửa sổ focus) và home thật `~/.config/herdr-app` (app `:20`, terminal Pi
đang in). `/tmp/hg-perf/monitor3.py` đọc `/proc/<pid>/stat` + `statm` và cộng CPU **mọi hậu duệ** của app;
các lệnh đo bằng `/usr/bin/time -v` và `node --cpu-prof`.

## Kết quả chính (chi tiết §9)

- **`herdgate-status` là chi phí lớn nhất, xa các mod còn lại** — nhưng vì gọi CLI chứ không phải JS:
  `herdgate agents ls --owner --json` = 1,7–1,8 s CPU, ~150 MB RSS, 2,4–3,5 s wall (2 node; 324 worker
  trong SQLite + đọc transcript worker đang mở). Status bar gọi 15 s/lần (chỉ bỏ khi `visible === false`,
  không bỏ khi cửa sổ không active) → ~13 % một lõi **liên tục sau khi panel ẩn**; panel Workers gọi
  `ls -a` mỗi 4 s khi hiện (574 KB JSON, RSS app +11 MB) → ~48 % lõi. Trước đó panel ẩn vẫn poll 4 s
  (lỗi rò rỉ `this.onScreen`, đã sửa ở `fbd5fbab`): home thật 4× `-a`/12 s = 8,8 s CPU con (~76 % lõi cả app).
- **`agent-usage`**: idle ~0,3–0,5 % + burst ~1 s CPU mỗi 5 phút (`agy usage --json` 0,52 s, `codex
  app-server` 0,16 s), `node collect.mjs --limits` 0,04–0,06 s mỗi 60 s; dialog quét 64 JSONL/152 MB
  (~0,9–1,0 s CPU, 80 MB) mỗi 5 phút khi mở. `claude-statusline.mjs` chạy trong mỗi session Claude.
- **`git-panel`**: ẩn = 0 (`shows()`); hiện: 6–8 `git` mỗi 15 s + `gh` (0,40 s CPU/4 lần trong 20 s) 60 s
  (15 s khi workflow run đang chạy) + RSS +~20 MB.
- **`file-explorer`**: ẩn = 0; hiện ~1 % lõi trên repo herdgate (`git status --ignored` 2 lần/20 s = 0,21 s,
  `sh` liệt kê mỗi folder).
- **`machine-stats` + `spaces-sidebar`**: CPU ~0,05–0,2 % nhưng nhiều tiến trình ngắn (`sh`+`sleep 1` mỗi
  10 s; `docker compose ls`/`ddev list` mỗi 15 s) và mỗi publish là một burst vẽ lại cả cửa sổ.
- **`mark-agents-unread`**: máy này (chỉ Pi) 0 tiến trình; với agent Claude/Codex/OMP mở: ~6 tiến trình
  con mỗi agent mỗi 4 s (§8.1).
- Nền Herdr trống: 1,4 % CPU, 225,5 MB RSS; đủ 18 package idle (trừ `herdgate-status`): 1,7 %, 230 MB.
- RSS app không trả lại sau khi ghé panel (225 → 286 MB).

## Đã sửa trong lượt này

- `fbd5fbab`: panel Workers chỉ đọc khi `place()?.shown`, không đọc lúc `init` khi đã ẩn; timer kiểm tra
  `place()` trực tiếp (không chờ `render`). Đã cài vào home thật (hot-reload; không còn `-a` mỗi 4 s khi
  panel ẩn; `herdr-app status` errors `[]`; đo 8 s sau sửa: 0 lệnh `agents ls`).

## Acceptance

- [x] Mỗi package có số đo (idle / khi hiện / chi phí lệnh), ghi rõ cái nào ước lượng.
- [x] Lỗi rò rỉ panel ẩn sửa + kiểm trên home thử và home thật.
- [x] Báo cáo §9 + ticket 18 cho nhịp polling của `herdgate-status`.

## Comments

**2026-12-23 — done.** `herdr-app check` (0.1.21) pass cho `herdgate-status`; `node --check panel.js`;
`herdr-app status` errors `[]` trên `w1` và home thật; đo lại home thử sau sửa: ẩn panel 32 s → app
2,8 % CPU, con 6,1 s (chỉ 3× `agents ls` của status bar); Workers hiện 20 s → con 13,9 s (7 lần `ls`).
Chi tiết bảng ở §9 của báo cáo.
