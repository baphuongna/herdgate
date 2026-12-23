# 18 — `herdgate-status` không gọi CLI `herdgate agents ls` liên tục

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md). Số đo: §9 của [evaluation](../../../research/2026-12-18-herdr-powertools/README.md),
ticket [17](17-mod-resource-budget.md), và §10 (sau khi sửa).

## Vấn đề

Sau khi sửa rò rỉ panel ẩn (`fbd5fbab`), `herdgate-status` vẫn là mod tốn tài nguyên nhất:

- Status bar đọc `herdgate agents ls --owner --json` mỗi **15 s** (chỉ bỏ khi `window().visible === false`,
  không bỏ khi Herdr ở sau cửa sổ khác) — mỗi lần gọi 1,7–1,8 s CPU, ~150 MB RSS, 2,4–3,5 s wall, 2 node
  (`herdgate.mjs` bọc + `plugin/agents/server/index.mjs`) ⇒ **~13 % một lõi liên tục**.
- Panel Workers, khi hiện, đọc `… ls -a` mỗi **4 s** — 574 KB JSON parse vào QuickJS, RSS app +11 MB,
  5 lần gọi/20 s ⇒ **~48 % một lõi** cộng status bar.
- Nguyên nhân gốc: `herdgate agents ls` đọc toàn bộ 324 worker trong SQLite (1,8 MB `request`) và với
  worker đang mở còn quét transcript (`parseLine`/`indexOfString`/`slice` ≈ 1,5 s CPU trên 159 MB
  `~/.claude/projects`). Node khởi động chỉ ~0,17 s CPU khi chưa có worker.

## Đề xuất (chọn một hoặc kết hợp)

1. **Cổng theo active + giãn nhịp**: status bar chỉ đọc khi `window().active !== false` (như machine-stats,
   file-editor, git-panel), giãn 15 s → 60 s (hoặc 30 s), đọc lại ngay khi mở panel / nhận lệnh / cửa sổ
   active trở lại. Panel: 4 s → 15–30 s khi hiện.
2. **Một lần đọc dùng chung**: trạng thái + panel dùng chung promise in-flight và bản đọc mới nhất (TTL),
   thay vì hai timer độc lập mỗi cái spawn một CLI.
3. **Đường nhanh cho CLI**: `herdgate agents ls --owner --json --brief` (bỏ `sessionModel`/đọc transcript,
   chỉ đọc SQLite), hoặc cache `sessionModel` ra đĩa theo stamp file để lần sau không quét lại; đo lại
   phải còn ≤ 0,3 s CPU một lần gọi.

## Acceptance (gợi ý)

- [x] Panel ẩn: **0** tiến trình con từ panel (đo: panel 0; thanh trạng thái còn đúng 1 lần đọc/60 s khi Herdr active).
- [x] Khi Herdr không active: không spawn `herdgate agents ls` (70 s panel ẩn và 40 s panel hiện → 0 tiến trình).
- [x] Panel hiện: tối đa 1 lần đọc trong 15 s (đo: 1 lần/30 s); phần mod idle ≤ 3 % một lõi (1,06 %; nền app 2,8 % là vẽ Xvfb).
- [x] Đo lại trước/sau bằng `monitor3.py` + `/usr/bin/time`; ghi vào §10 và ticket này.

## Đã làm (2026-12-23 — chủ máy: "sửa luôn phần đề xuất")

- **CLI — `plugin/agents/server/transcript.mjs`** (c + thay cho `--brief`): cache `sessionModel` ra đĩa theo
  stamp file (`model-cache.json` trong thư mục state của phiên plugin, `{v:1, entries:{[path]:{stamp,value}}}`,
  tối đa 512, chỉ câu trả lời model/thinking/mốc thời gian, ghi nguyên tử 0600 một lần mỗi vòng loop, timer
  không `unref`; file hỏng/không ghi được bị nuốt) và cổng `mentions(line, token)` tìm token trong 4 KiB đầu
  của dòng thay vì cả dòng (dòng parse ra vẫn kiểm tra đúng type/role). Test mới ở
  `test/agents-transcript.test.ts` (15/15): dòng user 3 MB chứa cả 3 token bị bỏ qua, dòng assistant 3 MB
  vẫn ra model; tiến trình con đọc câu trả lời từ cache (sửa entry trên đĩa → in `cached/model`), phiên đổi
  thì đọc lại, cache hỏng bị bỏ qua.
  - Đo trên state thật (324 worker, 311 phiên Pi): **cold** 3,05 s wall / 2,19 s CPU / 155 MB (ghi cache
    165.960 B, 0600) → **warm** `ls` 0,32–0,34 s / 0,35 s CPU / 90 MB, `ls -a` 0,34–0,35 s / 0,36 s CPU /
    92–95 MB; output giống hệt từng byte (cold, warm, trước khi sửa). Sàn không quét đo được 0,31 s wall /
    0,22–0,26 s user / 94 MB (2 node + SQLite + JSON), nên phần quét còn ~0.
- **Mod — `herdgate-status`** (a + b):
  - `fleet.js` (mới, thuần, 7 test): một lần đọc `agents ls` dùng chung cho mọi bản sao của mod — một CLI
    tại một thời điểm, lệnh đang chạy được gộp, câu trả lời tốt giữ `FRESH` = 15 s, `-a` đủ cho bar hỏi tập
    mở (ngược lại không), `latest({all})` trả câu trả lời tốt cuối kèm `seq`/`at` để bản sao kia vẽ lại
    không cần CLI, lỗi thì không giữ.
  - `wire.js`: `isOpen`/`openOnly` lặp luật `open` của CLI (`!closed/gone` hoặc worktree `kept`) + test.
  - `gate-cli.js`: một fleet cho mỗi máy, `fleet({all,force,on})`, `latest({all,on})`; `where()` gọi `home()`
    lúc tìm CLI lần đầu thay vì lúc load module.
  - `panel.js`: timer thức mỗi `CHECK` 2 s; đọc `fleet({all:true})` mỗi `READ_EVERY` 30 s chỉ khi panel
    đang hiện và `window().active !== false`; đọc ngay khi panel hiện lại / Herdr active trở lại; nút
    refresh dùng `force`; lấy câu trả lời mới hơn qua `latest`; lỗi thử lại sau `RETRY` 15 s.
  - `statusbar.js`: timer 2 s; đọc `fleet({all})` mỗi `EVERY` 60 s chỉ khi active; đọc ngay khi bấm, khi
    nhận lệnh `herdgate-status.workers` và khi active trở lại; panel đang hiện thì hỏi luôn tập đầy đủ (một
    lần đọc chung với panel); khi panel vừa đọc thì lấy câu trả lời của panel; lỗi thử lại sau 15 s.
  - Docs: `herdapp/docs/herdgate-status.md`, `herdapp/docs/agents/herdgate-status.md`.
- **Đo lại trên probe `w1`** (Herdr 0.1.21, Xvfb `:99`, cửa sổ active, CLI thật 324 worker):
  - Panel ẩn, active, 130 s: đúng 2 lần `agents ls` (không `-a`) cách nhau 60 s; panel 0.
  - Panel hiện, active, 62 s: đúng 2 lần `ls -a` cách nhau ~32 s; 0,66 s CPU con ⇒ **1,06 % một lõi**
    (trước §9: 13,9 s/20 s = 69 %); app 3,7 % (trước 5,1 %; nền Xvfb 2,8 %); RSS 218,5 → 220,7 MB.
  - Panel ẩn, active, 75 s: 1 lần `ls` (0,33 s CPU) ⇒ **0,44 % một lõi** (trước §9: 6,1 s/32 s = 19 %).
  - Không active: 0 tiến trình (70 s panel ẩn, 40 s panel hiện). Focus lại: đọc sau 2,4–2,5 s. Mở panel:
    1 `ls -a` ngay, lần kế +32 s, không có `ls` riêng của bar.
  - Chi tiết bảng và lệnh tái lập: §10 của `docs/research/2026-12-18-herdr-powertools/README.md`.
- Chưa làm (mục 2–6 của §9.5): `agent-usage`, `git-panel` `HUB_RUNNING`, `machine-stats` + `spaces-sidebar`,
  `mark-agents-unread`, RSS app.

## Comments

**2026-12-23 — done.** Mod tests `herdapp` 37 pass (shape 21, wire 9, fleet 7); `check-shared.py` sạch;
`herdr-app check` qua; `npx tsc --noEmit` sạch; `test/agents-transcript.test.ts` 15/15,
`test/agents-owner-read.test.ts` 6/6, `test/agents-plugin.test.ts` 106/106 (đợt chạy nền ~751 s sau patch
`transcript.mjs`). Probe `w1`: `herdr-app status` errors `[]`, ảnh chụp panel Workers hiện đủ
`246 done · 28 missed · 50 closed`.
