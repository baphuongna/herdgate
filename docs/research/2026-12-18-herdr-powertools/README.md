# Đánh giá hiệu năng và hiệu quả — herdr-powertools trong herdgate (`herdapp/`)

- **Ngày**: 2026-12-18. **Trạng thái**: đã commit trên `main` (chưa push): `3548a987` vendor nguyên bản, `0de22e00` Pi + Oracle + xoá spotify, `00dd39e7` `herdgate mods`, `9544decd` docs, và bản sửa stage release Windows (ticket 11) — spec ở `docs/specs/2026-12-18-herdr-powertools/`. ĐÁNH GIÁ xong; **đã bổ sung Pi (Agent Usage) và Oracle (Database Explorer) trong `herdapp/`** (mục 7), **đã xoá `spotify-mini`** (7.5), **đã có lệnh `herdgate mods`** (7.6; upstream `/tmp/herdr-powertools` không đổi).
- **Nguồn**: `stefanoginella/herdr-powertools` @ `5b698f57a68e86d279f06847f166fff4ce347603` (2026-12-16),
  Apache-2.0 (`LICENSE`, `NOTICE` giữ nguyên trong `herdapp/`).
- **Bản đã nhập**: toàn bộ cây upstream tại `herdapp/` (1896 tệp, 12 MB apparent / 18 MB disk,
  `git archive HEAD` nên không có `.git`; đã xoá 22 cặp `*.d.ts` / `jsconfig.json` do
  `herdr-app check` sinh ra, `.gitignore` của `herdapp/` đã bỏ qua các tệp đó).
- **Môi trường đo**: Linux, Node **v22.23.5**, `herdr-app 0.1.16`, `herdr 0.9.5`, `hc 0.1.21`,
  `LANG=en_US.UTF-8` nhưng **`LC_NUMERIC=vi_VN`**; có `rg 14.1.0`, `gh 2.45.0`, `docker`, `jq`,
  `python3 3.12`, `soffice`, `pdftoppm`, `nvidia-smi`; **không có** `go`, `ddev`, `sqlite3`,
  `osascript` (macOS). Không có cửa sổ Herdr đang chạy (`herdr-app status` → `Connection refused`),
  nên **không có phép đo trong cửa sổ sống** (FPS, CPU của app khi vẽ); mọi số dưới đây là đo
  trên tệp / tiến trình con / `herdr-app check` tĩnh. **Bổ sung 2026-12-21:** phép đo trong cửa sổ sống
  của Herdr 0.1.21 (headless, Xvfb) và những gì đã sửa theo nó ở mục 8.

Không có số nào là suy đoán từ mã nguồn: chỗ suy ra từ mã thì ghi rõ "theo mã". Con số đã đo ghi
kèm lệnh hoặc bối cảnh ở cột đo.

## 1. Kết luận điều hành

1. **Phần lớn mod vừa nặng mà không mang lại giá trị tương xứng.** `agent-usage` chiếm
   **10.250/47.724 dòng** (21 %) và **529 KB** runtime, nhưng khi chạy thật ngốn **80 MB RSS,
   0,5–1,0 s CPU, mở 64 tệp JSONL / 152 MB** mỗi lần quét (đo `node collect.mjs`:
   wall 0.89–1.00 s, maxrss 80.756 KB), và bộ test của nó chiếm **70.8 s / 62.4 s** tổng thời gian
   test. Đây là mod duy nhất có chi phí "cảm nhận được".
2. **`file-explorer` là mod nặng đĩa nhất**: **5.680 KB / 1.368 KB apparent** chỉ vì bộ 1.259 icon SVG
   Material Icon Theme nằm dưới `icons/` (còn lại 68 KB mã). Nhưng nó lại là mod được dùng nhiều
   nhất (thay cho `files` của Herdr) — nên giữ, chỉ cần quyết định có bán theo dõi 5,4 MB icon
   trong repo herdgate hay không.
3. **15/23 mod không chạy được trên Herdr 0.1.16 đang cài** (`layoutOptions`, `pickFiles`,
   nút `back`, `on_window_mouse_move` là API 0.1.19–0.1.21). Upstream khai "built against
   Herdr 0.1.21; layout cần 0.1.19+". Đây là **chặn cứng**: nhập về mà không nâng Herdr (hoặc
   port 4 API đó) thì người dùng 0.1.16 chỉ dùng được **7/23** mod (`git-panel`, `go-to`,
   `go-to-file`, `pane-menu`, `project-search`, `pane-names`, `toast-names`).
4. **Hiệu quả test rất lệch**: 887 pass / 19 skip / 0 fail, nhưng `quick-actions` **0 test**,
   `project-search` **4 test**, `pane-menu` 3, `powertools-settings` 9. Ba mod 0–4 test này đều
   có shell/exec (quick-actions 15 lệnh `sh`, 4 timer) — điểm mù rủi ro.
5. **Trùng lặp có chủ đích nhưng tốn kém**: 210 tệp `.js/.mjs` runtime, **151 nội dung khác nhau**
   → 59 bản sao (352 KB), `sh.js` chép **11 lần**, `alias.js` **12 lần**, `task-processes.mjs`,
   `agent-row.js`, `agent-menu.js`, `tasks.js` (21.887 byte) chép 2 lần. Không thể import chéo
   giữa mod (mod chỉ import được tệp trong thư mục của nó) nên đây là **giá phải trả của nền
   tảng**, không phải lỗi — nhưng nên biết khi sửa bug phải sửa đủ N bản.
6. **Khoá phím**: `keys.json` upstream có **88 phím global**, trong đó **75 phím chưa có trong
   `~/.config/herdr-app/keys.json`**, **9 phím đụng cùng tổ hợp** (`ctrl-1..9`: local
   `tab.select:N` vs upstream `space.select:N` — **không thuộc mod nào**, là hành vi Herdr), và
   **8 mục `mod:*` chưa tồn tại** local. Không có xung đột nào với action do powertools tạo.
7. **Locale là lỗi thật**: trên máy `LC_NUMERIC=vi_VN`, script Linux của `machine-stats` in
   `cpu=47,5` và `parseSh` đọc thành `cpu=47` (mất phần thập phân); 2 test `parse.test.mjs` fail
   nếu không có `LC_ALL=C`. TEST ĐO: `LC_NUMERIC=vi_VN node --test …parse.test.mjs` → 2 fail;
   chạy thật: `parseSh` cho `{"cpu":76,"ram":45}` (node) so với `{"cpu":64.1,"ram":45.3}` (C).
   Test hiện chỉ xanh vì CI/upstream chạy `LC_ALL=C`.
8. **Mod phụ thuộc công cụ ngoài**: `database-explorer` cần helper **Go ≥1.24** tự build
   (`helper/`, máy này không có `go`) → chưa dùng được; `spotify-mini` **chỉ macOS** (đã xoá, 7.5)
   (`osascript`, không có trên Linux); `file-editor` cần `python3` (có), `soffice`/`pdftoppm`
   hoặc Chromium cho preview Office/HTML (có LibreOffice, **không có chromium**); `project-search`
   & `go-to-file` cần `rg` (có); `git-panel` cần `gh` và (tuỳ chọn) `claude|codex|copilot` (có
   `gh`); `spaces-sidebar` cần `ddev` / `docker` (có docker, **không có ddev**).
9. **Hầu hết mod có "cổng" chuẩn để không đốt CPU khi Herdr không ở trước**: 13/18 package kiểm
   `window()?.active` hoặc `window()?.visible` trước khi đọc; `machine-stats` còn backoff
   `next` ×2 tới 300 s, `file-explorer`/`git-panel`/`git-diff`/`file-editor` có cache + `pollAt`
   + `cost*4`/`FRESH`, `spaces-sidebar` chỉ poll docker khi `window()?.active`. Điểm mở là
   **`quick-actions`**: 4 `timer.every` chạy **bất kể active hay không** (chỉ kiểm `visible`) —
   beat 500 ms + track 1000 ms + refresh 1000 ms + preview 400 ms = **4 timer, 2.4 lần/giây**,
   suốt thời gian Herdr mở. Và `mark-agents-unread`/`spaces-sidebar` poll task mỗi 4 s chỉ khi
   `visible`.

## 2. Bảng đo từng module

Cột *Runtime* = `.js/.mjs` không kể test, *KB* = dung lượng apparent của mod trừ test/README/preview.
*Timer* = `cx.timer.every` (không tính `timer.after` dùng một lần). *exec* = số lần gọi `exec()`/`sh()`.
*Cổng* = có kiểm `window()?.active` / `visible` trước khi đọc không. *Test* = số test thực chạy (`pass + skip`) trong package; *ms* = thời gian chạy riêng package (`LC_ALL=C node --test`). *Check 0.1.16* = kết quả
`herdr-app check` trên `herdr-app` 0.1.16.

| Package | Mod | Runtime LOC | KB | Timer | exec | Cổng | Test | ms | Check 0.1.16 |
|---|---|---:|---:|---:|---:|---|---:|---:|---|
| agent-usage | `agent-usage` | 10.250 | 529 | 2 | 24 | active | 326 | 70.752 | FAIL `layoutOptions` |
| spaces-sidebar | `spaces-sidebar` | 5.392 | 270 | 4 | 49 | active+visible | 56 | 457 | FAIL `layoutOptions` |
| file-editor | `file-editor`, `editor-links` | 4.657 | 249 | 1 | 41 | active | 89 | 783 | FAIL `on_window_mouse_move` / không có `main.js` (link handler) |
| git-panel | `git-panel` | 3.428 | 199 | 1 | 38 | active | 82 | 1.639 | **OK** |
| hide-names | `hide-names`, `tabs-names`, `side-names`, `pane-names`, `toast-names` | 3.310 | 172 | 3 | 27 | active+visible | 24 | 210 | 2 OK (`pane-names`, `toast-names`); 3 FAIL `layoutOptions` |
| database-explorer | `database-explorer` | 2.695 | 154 | 0 | 4 | — | 35 | 515 | FAIL `pickFiles` (+ cần Go helper) |
| git-diff | `git-diff` | 2.450 | 131 | 1 | 21 | active | 24 | 1.664 | FAIL nút `back` |
| file-explorer | `file-explorer` | 2.416 | 1.368 | 1 | 37 | active | 35 | 314 | FAIL `pickFiles` |
| mark-agents-unread | `mark-agents-unread` | 2.361 | 117 | 2 | 16 | visible | 57 | 1.523 | FAIL `layoutOptions` |
| quick-actions | `quick-actions` | 2.315 | 122 | **4** (2 vĩnh viễn) | 15 | visible (chỉ dialog) | **0** | 13 | FAIL `pickFiles` |
| powertools-settings | `powertools-settings` | 2.115 | 117 | 0 | 2 | — | 9 | 139 | FAIL `layoutOptions` |
| project-search | `project-search` | 1.871 | 96 | 0 | 24 | active | 4 | 106 | **OK** |
| machine-stats | `machine-stats` | 1.608 | 91 | 1 | 17 | active | 106 | 514 | FAIL `layoutOptions` |
| go-to-file | `go-to-file` | 783 | 40 | 0 | 11 | — | 10 | 625 | **OK** |
| spotify-mini | `spotify-mini` | 775 | 50 | 0 | 5 | active+visible | 20 | 167 | **ĐÃ XOÁ** khỏi `herdapp/` (macOS-only; xem 7.5) |
| go-to | `go-to` | 576 | 28 | 1 | 1 | active+visible | 14 | 117 | **OK** |
| back-and-forward | `back-and-forward` | 404 | 21 | 0 | 1 | — | 12 | 112 | FAIL nút `back` |
| pane-menu | `pane-menu` | 318 | 14 | 0 | 9 | — | 3 | 94 | **OK** |
| **Tổng** | 23 thư mục mod | **47.724** | 3.858 | **21** | 321 | | **887 pass, 19 skip = 906** | **62.4 s** | **7 OK / 15 FAIL** (+1 link handler) |

### 2.1 Chi phí đo được của từng mod nặng

**agent-usage** — `node collect.mjs` (đo 3 lần):
- wall **0.89 s / 1.00 s / 0.51 s** (lần đầu sau khi cache hết), **maxrss 80.756 KB** (node trống ~42 MB);
- `node collect.mjs --limits` (nhịp 60 s của sidebar): **0.14 s, 48.976 KB RSS**;
- `strace`: mở **64 tệp `.jsonl` / 152 MB** (máy này: `~/.claude/projects` 159 MB / 207 tệp;
  `~/.codex` 638 MB — **không** nằm trong lần quét này), **31 lần `execve`** (rg + docker);
- test: 318 pass / 8 skip, 29 tệp test, **70,8 s** (riêng `quota-lifecycle` 30,4 s, `collect` 26,6 s).

**machine-stats** — script `SH` trên Linux:
- có `sleep 1` bắt buộc để lấy 2 mẫu `/proc/stat` → **wall 1,07–1,29 s**, `sh` maxrss 21,5 MB
  (node + sh 46,5 MB), dù chỉ 445 byte output;
- vòng lặp đọc `sh` mỗi 10 s khi Herdr active (tối thiểu 5 s, backoff tới 300 s khi lỗi) → **~1 s
  CPU/10 s = 10 % CPU** (theo mã + đo wall; đây là mod tốn CPU nền nhiều thứ hai sau agent-usage);
- bug locale: xem §1.7.

**file-explorer**:
- `icons/`: **1.259 tệp SVG, 1.368 KB apparent / 5.680 KB disk** (do block nhỏ trên ext4), 1256 map;
  `import icons/map.js` 24,5 ms, 47 MB RSS (node trống 42 MB), 2000 lookup `fileIcon` 6,2 ms → **rẻ
  khi dùng**, nhưng đĩa đắt;
- timer 500 ms gọi `refreshIfDue` (rẻ: trả về ngay nếu `!active || loading`); `refresh` chạy
  `git status --porcelain -z --ignored=matching` (đo 0,16 s, 8 MB) với cache `max(10 s, delay)`;
  `watchFolder` + `pollAt` 10 s; `atRoot` chỉ quét 1 lần/`scan` theo `repo`.

**spaces-sidebar / mark-agents-unread**:
- `TaskReader` (cùng một tệp `tasks.js`, 21,9 KB, chép 2 lần) quét log agent mỗi **4 s** khi
  `visible`; `sh` 1 lần cho tất cả agent, paged 128 KiB, batch 32 agent, timeout 20 s;
- `spaces-sidebar` còn `timer.every(250 ms)` `checkNew` (rẻ khi không có gì mới), `15 s`
  `refreshMachines` (`hc machine ls` đo 8 ms), `2 s` `pollStacks` **chỉ khi `window()?.active`**
  (`ddev list` — không có ddev → lỗi ngay; `docker compose ls` 145 ms, `docker ps` 45 ms,
  `STACK_POLL` 15 s, `STACK_FIND` 300 s);
- cả hai có nhánh `window()?.visible === false` để dừng đọc khi cửa sổ ẩn.

**git-panel / git-diff / file-editor** (nhóm đọc git/file):
- `git-panel`: `TICK` 1,5 s nhưng `HERE_EVERY` 15 s / `THERE_EVERY` 8 s, cache `cost*4`,
  bỏ qua khi `app()?.active === false`, `HUB_EVERY` 60 s hoặc `HUB_RUNNING` 15 s cho GitHub;
  `git log -300` 0,01 s, `for-each-ref` 0,02 s, `diff HEAD` 0,02 s → **rất rẻ**;
- `git-diff`: `TICK` 2 s, `THERE_EVERY` 8 s, `FRESH` 10 s, chỉ đọc khi active;
- `file-editor`: `LOOK_TICK` 1 s, `LOOK_EVERY` 5 s, `HEAD_EVERY` 2 s, chỉ đọc khi active;
  12 `timer.after` chỉ là refocus/undo/refresh một lần; preview media dùng `python3`,
  `soffice`, `pdftoppm` hoặc Chromium (máy này thiếu Chromium).

**quick-actions** — bất thường:
- `part === "status"` (một block luôn hiện trong layout) chạy **2 timer vĩnh viễn, không kiểm `active` hay `visible`**: `BEAT_MS` 500 ms
  (`setShared` khi focus đổi, `ALIVE_MS` 20 s) và 1000 ms `track` (kiểm job nền);
- `part === "dialog"` chạy thêm 2 timer 1000 ms/400 ms khi `visible` (refresh + preview), rồi tự dừng khi ẩn;
- không kiểm `window()?.active` ở đâu cả; **0 test**; `kitOff()` chỉ kiểm `shared("herdr-mods.disabled")`,
  không kiểm `powertools.features` → **không tắt được qua Power Tools Settings**.

**hide-names** — 3 timer (`30 s` notify, `15 s` machines + `250 ms` checkNew trong `side-names`/`tabs-names`)
chỉ khi `visible`; chủ yếu là bản sao `sheet-*` của Herdr nên cần đồng bộ khi Herdr đổi giao diện.

## 3. Hiệu quả theo từng module (giữ / cân nhắc / bỏ)

Xếp theo *giá trị cho herdgate* — nhớ rằng herdgate **đã có** herdview (web) với Files/Git/Usage
riêng bằng React (`herdview_v2/src/components/pane-tools/` 14 tệp, 2.919 dòng; `UsageTab`,
`FilesTool`, `GitTool`). Vì vậy tiêu chí là **bổ sung cho herdview**, không phải thay nó.

| Module | Giá trị | Hiệu quả | Kết luận |
|---|---|---|---|
| `file-explorer` | Cao: thay `files` của Herdr, icon + git marks + kéo thả, mở bằng `file-editor` | 1.368 KB / 1.259 icon, 37 exec; rẻ khi chạy | **Giữ**, cân nhắc nén icon hoặc sinh lại từ theme; cần `pickFiles` |
| `file-editor` + `editor-links` | Cao: editor trong pane, Cmd-click path, preview Markdown/PDF/Office | 4.657 dòng, 41 exec, cần python3/soffice/Chromium | **Giữ**, tài liệu rõ phụ thuộc; cần `on_window_mouse_move` |
| `git-panel` | Cao: graph + action git + `gh` PR/checks | Rẻ (đo 0,01–0,16 s), 1.639 ms test | **Giữ** — mod "xịn" nhất về tỉ lệ giá trị/chi phí |
| `git-diff` | Cao: diff cạnh nhau, word-diff, review branch | 2.450 dòng, 1.664 ms test, rẻ | **Giữ** (cần nút `back` hoặc thay bằng chuột trái) |
| `project-search` | Trung bình–cao: `rg` trong project, thay tìm kiếm cơ bản | 4 test, 24 exec, `rg` đo 93 ms/9091 tệp | **Giữ**, **bổ sung test** (4 quá ít cho 1.871 dòng) |
| `go-to`, `go-to-file` | Trung bình: nhảy agent/pane, mở tệp theo tên | Rẻ, test 10–14, OK 0.1.16 | **Giữ** |
| `machine-stats` | Trung bình: CPU/RAM/đĩa các máy, sống dưới `spaces-sidebar` | **1 s wall / 10 s** (sleep 1 trong script), 17 exec, 103 test, bug locale | **Giữ có điều kiện**: sửa locale (`LC_ALL=C` trong script + `parseSh` nhận dấu phẩy) và giãn `DEFAULT_SEC`; cần `layoutOptions` |
| `mark-agents-unread` | Trung bình–cao: task list, mark unread, pin | 4 s TaskReader, 57 test, 1.523 ms | **Giữ**; đừng bật cùng `spaces-sidebar` ở chế độ `agents: spaces` (trùng `TaskReader`) |
| `spaces-sidebar` | Trung bình: folder spaces, container ddev/docker | 4 timer (2 s docker khi active), 49 exec, 56 test | **Giữ có điều kiện**: chỉ khi có `ddev`/docker; trùng việc với `mark-agents-unread` |
| `powertools-settings` | Trung bình: bật/tắt tính năng, cấu hình | 2 exec, 9 test | **Giữ** (cần `layoutOptions` hoặc thay bằng `shared`) |
| `hide-names` (+4 mod con) | Thấp–trung bình: ẩn tên khi screenshot | 3310 dòng; bản sao nội bộ Herdr, dễ vỡ khi Herdr đổi | **Cân nhắc**: chỉ giữ nếu cần chụp/stream; 3/5 mod cần `layoutOptions` |
| `back-and-forward` | Thấp–trung bình | 404 dòng, rẻ, cần nút `back` | **Cân nhắc** |
| `pane-menu` | Thấp: 1 mục menu "Equalize panes" | 318 dòng, OK | **Giữ** (rẻ) |
| `database-explorer` | Trung bình nếu dùng DB | Cần **Go ≥1.24** build helper; `docker ps`; 35 test | **Cân nhắc**: chỉ khi có `go` + nhu cầu SQL |
| `agent-usage` | Cao về ý tưởng (quota Claude/Codex/Copilot/OpenCode/Agy + dự báo), nhưng **herdview v2 đã có UsageTab** | **80 MB RSS, 1 s CPU, 152 MB đọc mỗi quét**, 70,8 s test, 529 KB | **Không nên bật mặc định**; nếu cần thì chỉ dùng chế độ "Simple" (dừng quét) hoặc giữ phía herdview |
| `spotify-mini` | Thấp trên Linux, thấp cả trên macOS (chỉ Spotify) | 775 dòng, `osascript` | **Đã xoá** khỏi `herdapp/` theo yêu cầu (7.5) |
| `quick-actions` | Trung bình: lưu lệnh hay dùng | **0 test**, 4 timer vĩnh viễn, không tắt qua Settings | **Cân nhắc**: chỉ giữ sau khi có test + cổng `active` + cổng tính năng |
| `agent-usage/collect.mjs` (như dịch vụ) | — | 1 tiến trình node riêng mỗi lần quét | Nếu herdgate cần quota, **dùng `plugin/server` hoặc `src/host` sẵn có** thay vì spawn node mỗi 2 phút |

## 4. Tương thích Herdr 0.1.16 — 15 mod không load được

**Bổ sung 2026-12-21 (ticket 09):** trên Herdr **0.1.21** cả 21 mod load được đều qua `herdr-app check`
(ok = 21, fail = 0); 15 FAIL dưới đây chỉ là API mới hơn 0.1.16, không phải lỗi trong `herdapp/`.

`herdr-app check` trên 23 thư mục mod: **7 OK** (`git-panel`, `go-to`, `go-to-file`, `pane-menu`,
`project-search`, `pane-names`, `toast-names`), **15 FAIL**, 1 là link handler không có `main.js`
(`editor-links`, đúng như thiết kế — nhưng 0.1.16 không có `link_handlers` trong `herdr.d.ts`).

Nguyên nhân FAIL (đều là API Herdr mới hơn 0.1.16):

| API thiếu | Mod bị |
|---|---|
| `layoutOptions` export từ `herdr` | `agent-usage`, `hide-names`, `side-names`, `tabs-names`, `machine-stats`, `mark-agents-unread`, `powertools-settings`, `spaces-sidebar`, `spotify-mini` |
| `pickFiles` export từ `herdr` | `database-explorer`, `file-explorer`, `quick-actions` |
| `on_mouse_down("back")` / `"forward"` (MouseButton chỉ left/right/middle) | `back-and-forward`, `git-diff`, (và `hide-names/pane-names` nhưng check OK vì nhánh khác) |
| `on_window_mouse_move` (element method) | `file-editor` |
| `link_handlers` trong layout | `editor-links` |

Ba lựa chọn cho herdgate:
1. **Yêu cầu Herdr ≥0.1.21** (upstream khai vậy) — đơn giản, đúng thiết kế upstream.
2. **Port xuống 0.1.16**: `layoutOptions` → `shared("powertools.features") ?? {}` (đã có sẵn
   fallback trong mã!), `pickFiles` → `pickFolder` (có trong `herdr.d.ts` 0.1.16), nút `back`/
   `forward` bỏ hoặc đổi sang `"left"`, `on_window_mouse_move` → `on_mouse_move` (0.1.16 không
   theo dõi pointer ngoài element — mất tính năng kéo). **Không nhỏ**: ~17 tệp, sửa tay, dễ trôi
   khi upstream đổi. Chỉ nên làm nếu herdgate phải hỗ trợ 0.1.16.
3. **Chỉ ship nhóm OK 0.1.16 (7 mod)** trong khi chờ nâng Herdr.

Khuyến nghị: **(1)** — ghim Herdr ≥0.1.19 (layout cần 0.1.19, mã cần 0.1.21) và ghi rõ trong README;
không port vì chi phí bảo trì cao hơn lợi ích.

## 5. Những việc còn lại (chưa làm — chờ chủ dự án quyết)

1. **`package.json.files` + release**: hiện chỉ có `app-mod/herdgate/*`; nếu ship `herdapp/` trong
   npm thì cần thêm glob `herdapp/packages/*/mods/*/**` (loại test/README/preview) — sẽ đội tarball
   từ 3,7 MB lên ~10 MB (toàn bộ 18 MB cây). Hoặc **không ship `herdapp/` trong npm**, chỉ để trong
   repo và cài bằng `herdgate appmod install` (chưa có lệnh này).
2. **`bin/herdgate.mjs`**: thêm lệnh cài powertools (hiện `setup-host` chỉ copy `app-mod/herdgate`);
   cần chọn layout nào là mặc định (`herdgate-main` hiện có vs `herdr-powertools`), và xử lý xung
   đột `keys.json` (9 phím `ctrl-1..9` + 8 mục `mod:*`).
3. **Kiểm tra sống**: cần mở Herdr để `herdr-app check` thật và đo FPS/CPU app; hiện socket chết.
4. **`herdr-app check` sinh `*.d.ts`/`jsconfig.json`** trong từng thư mục mod — `/home/bom/source/herdgate/herdapp/.gitignore`
   đã bỏ qua, nên nhớ đừng commit chúng (đã xoá 22 cặp sau lần check ở trên).
5. **Sửa locale `machine-stats`** nếu giữ: thêm `LC_ALL=C` vào `SH` hoặc cho `num()` đọc dấu phẩy,
   và thêm test chạy dưới `LC_NUMERIC=vi_VN`.
6. **Cập nhật `docs/research` / README** khi chốt phương án nhập.
7. **Cache cho reader Pi** (mục 7.3): một lần quét với Pi mất ~10 s vì corpus 3,15 GB trong khi chỉ
   3 tệp đổi mỗi ngày; đã đề xuất, chưa làm vì đổi thiết kế "quét lại toàn bộ" của upstream.
8. **Oracle chưa chạy thật**: không có Oracle server; chỉ kiểm tra hình dạng câu lệnh + build
   (mục 7.4). Cần một Oracle XE/Free (Docker `gvenzl/oracle-free`) để chạy `TestServers/oracle`.

## 6. Lệnh đã chạy (tái lập)

```sh
# Vào repo, đưa toàn bộ upstream vào herdapp/ (không .git)
git -C /tmp/herdr-powertools archive HEAD | tar -x -C /home/bom/source/herdgate/herdapp

# Dọn tệp do herdr-app check sinh ra
find herdapp -name '*.d.ts' -delete; find herdapp -name jsconfig.json -delete

# Kiểm từng mod trên herdr-app 0.1.16
for d in herdapp/packages/*/mods/*/; do herdr-app check "$d"; done   # 7 OK / 15 FAIL

# Test toàn bộ (LC_ALL=C): 906 test, 887 pass, 19 skip, 0 fail, 62,4 s
LC_ALL=C node --test herdapp/packages/*/mods/*/*.test.mjs

# Lỗi locale (tái hiện)
LC_NUMERIC=vi_VN LC_ALL=vi_VN.utf8 node --test herdapp/packages/machine-stats/mods/machine-stats/parse.test.mjs
# -> 2 fail (expected 47.0 / 50.0, got 47,0 / 50,0)

# agent-usage
cd herdapp/packages/agent-usage/mods/agent-usage
/usr/bin/time -f 'wall=%es maxrss=%MKB' node collect.mjs        # 0.89–1.00 s, ~80 MB
/usr/bin/time -f 'wall=%es maxrss=%MKB' node collect.mjs --limits # 0.14 s, ~49 MB
strace -f -e trace=openat -o /tmp/au-open.txt node collect.mjs  # 64 jsonl, 152 MB

# machine-stats
node --input-type=module -e 'import {SH} from "./parse.js"; import {execFileSync} from "node:child_process"; ...'
# sh full: 1,07–1,29 s; node+SH: 1,44 s; maxrss sh 21,5 MB

# file-explorer icon map
node --input-type=module -e 'const t=performance.now(); await import("./.../icons/map.js"); ...'  # 24,5 ms
```

## 7. Bổ sung đã làm trong `herdapp/`: Pi trong Agent Usage, Oracle trong Database Explorer

Yêu cầu: "usage thì bổ sung thêm pi, sql thì thêm oracle". Mọi sửa đổi nằm trong cây đã nhập
`herdapp/`; `/tmp/herdr-powertools` giữ nguyên để đối chiếu. Test toàn bộ sau khi sửa:
`LC_ALL=C node --test packages/*/mods/*/*.test.mjs` → **908 test, 889 pass, 0 fail, 19 skip, 62,9 s**
(trước: 906 / 887 / 0 / 19). `python3 docs/check-shared.py` và `python3 docs/gallery.py --check` sạch.

### 7.1 Pi — `packages/agent-usage` (collector `collect.mjs`, registry `usage-agents.js`)

Đo trên corpus thật `~/.pi/agent/sessions` (load máy 3–4 trên 4 lõi, lấy 2 lần chạy):

| Việc | Số đo | Bối cảnh |
|---|---|---|
| Corpus | **8.850 tệp `.jsonl`, 3,15 GB**, 1.016 thư mục; 2 tệp `.bak-*` (72 + 119 MB) đã loại | `find` + `collect.mjs --no-state` |
| Dòng khớp needle (4 needle) | 340.044 dòng / 1,08 GB; **4 dòng hỏng** (ghi đứt) | `took.lines`, `took.bad` |
| Chỉ Pi, đường `rg` | **wall 9,8 s, user 10,8–10,9 s, maxrss 208–226 MB** | `/usr/bin/time node collect.mjs --no-state --no-devcontainers --no-claude … --no-agy` |
| Chỉ Pi, đường thuần Node (`--no-rg`) | wall 15,1 s, user 14,5 s, maxrss 192 MB | cùng lệnh + `--no-rg` |
| Cả sáu agent (không docker) | **wall 10,4 s, user 11,6 s, maxrss 235 MB** — trước khi thêm Pi, chỉ Claude: 1,0 s / 77 MB | `collect.mjs --no-state --no-devcontainers` |
| Tệp đổi trong 24 h | **3 tệp**; 2,63 GB (84 % byte) đứng yên ≥ 24 h | `find -mmin` |

Quyết định thiết kế (đều từ dữ liệu đo, không suy đoán):

- **Needle** `PI_NEEDLES = ["type":"session" | "session_info" | "model_change" | "usage":{]`:
  339.665 dòng / 1,08 GB so với bộ 5 `"type":"…"` (765.093 dòng / 3,23 GB, parse 20,9 s) —
  mọi entry có usage đều chứa `"usage":{`, decoy trong chuỗi JSON là bất khả thi vì `"` luôn bị
  escape. Header cần cho `cwd`/`id`, `model_change` cho model của compaction (không có model riêng).
- **Entry id của Pi chỉ là 8 hex** (134.980 id mẫu, 100 % dài 8; header id là UUID) → **không**
  khử trùng theo entry id giữa các tệp (sẽ va chạm ~80 lần trên 832k entry); đếm theo tệp, gộp
  phiên theo id header (phiên `crew-*` chạy lại 3 lần → 1 phiên).
- **`.bak-*.jsonl` và `.jsonl.tmp`**: Pi không bao giờ ghi (dist grep), cùng id header nhưng entry
  rời nhau → quét mù sẽ đếm đôi; loại ở `findSources` (PI_BAK) và ở `rg` (`-g '!*.bak-*.jsonl'`,
  test chứng minh rg == thuần Node).
- **Dòng usage toàn 0 = `stopReason:"error"` (429 retry)** → không phải một reply, bỏ.
- **`reasoning` là tập con của `output`** (19.173/19.173), `totalTokens = input+output+cacheRead+cacheWrite`
  (29.396/29.396) → lấy nguyên `in/out/cr/cw`, không cộng reasoning, không trừ cache khỏi input.
  Compaction/branch_summary/`usage` entry và `toolResult` có usage cộng vào dòng model, `n` không tăng
  (như "title/summary calls" của Claude). `cost.total` = 0 → `null` ("no price", như OpenCode).
- **Bộ nhớ**: bản đầu giữ một object 9 trường cho mỗi entry → **heap sống 86 MB trước `finish()`,
  OOM ở cap 96 MB** (đo bằng bản copy gắn `global.gc()`); đổi sang **8 số/entry trong một mảng
  double** (64 B, không object, không box double vì Node không có pointer compression) → chạy được
  với `--max-old-space-size=64`. RSS đỉnh ~200–235 MB là rác tạm (bằng nhau ở cả hai bản), heap sống < 64 MB.
- Registry: `{ id: "pi", tint: true, files: "~/.pi/agent/sessions", cost: "usd" }`, không `limit`/`window`
  (usage-only, như OpenCode), không `otherRules`. Icon `icons/pi.svg` là mask trắng, Herdr tự khai
  `"pi": { tint: true }` trong bảng program builtin. `kindOf()` nhận `pi` là **từ** (`\bpi\b`) để
  "copilot" không bị nhận nhầm. `--no-pi` tự có qua `AGENTS`; `HELP`, `docs/usage.md`, `README.md`,
  `RECIPE.md`, `docs/agents/usage.md` đã cập nhật ("five agents" → "six").
- Test mới `pi.test.mjs` (2 test: fixture header/model_change/usage/retry-429/compaction/session_info/
  `.bak`/`.tmp`/phiên crew 2 tệp/dòng đứt/không header; rg == thuần Node; `--no-pi`). Test cũ sửa:
  `switches.test.mjs` (`kindOf`, icon tinted, `limits` không có pi), `settings.test.mjs` (dòng Pi),
  `opencode.test.mjs` (`kindOf({app:'pi'})` giờ là `'pi'`).

**Chi phí để chủ dự án quyết (mục 7.3):** với người có corpus Pi lớn, một lần quét mỗi 2–5 phút
đi từ ~1 s lên **~10 s wall, +150 MB RSS**. Người không có `~/.pi` không mất gì (`findSources` chỉ
thêm nguồn khi thư mục tồn tại); tắt được trong Settings → Collection → Pi.

### 7.2 Oracle — `packages/database-explorer` (helper Go + mod JS)

| Việc | Số đo | Bối cảnh |
|---|---|---|
| Driver | `github.com/sijms/go-ora/v2 v2.9.0` thuần Go, **duy nhất 1 module thêm** (`go version -m`), ~102k dòng | `go mod tidy` |
| `herdr-db` binary | **15,4 MB → 29,9 MB (+14,5 MB)** | build upstream và bản sửa bằng `/tmp/go/bin/go` (1.24.11) |
| `go vet` / `go test ./...` | sạch / **pass** (7,2 s; `TestServers` skip cả 4 engine, không có server) | không `LC_ALL=C` cần |
| Mod JS | **35/35 test** pass (`model.test.mjs`, `privacy.test.mjs`) | `LC_ALL=C node --test` |
| Chạy thật với Oracle | **chưa** — chỉ `TestOracleStatements` kiểm hình dạng câu lệnh | chặn: không có Oracle server |

Những điểm phải biết về Oracle (khác MySQL/PostgreSQL, xử lý trong code):

- `BeginTx(ReadOnly)` bị go-ora từ chối (`"readonly transaction is not supported"`) → transaction
  thường, đọc xong rollback; `classify()` đã chặn `FOR UPDATE` qua needle `UPDATE`.
- Không có `LIMIT`: `OFFSET n ROWS FETCH NEXT m ROWS ONLY` (trang, preview của write, bảng).
- Catalog: `ALL_TABLES`/`ALL_VIEWS`/`ALL_TAB_COLUMNS`/`ALL_CONSTRAINTS`+`ALL_CONS_COLUMNS`/
  `ALL_INDEXES`+`ALL_IND_COLUMNS`, schema hiện hành = `SYS_CONTEXT('USERENV','CURRENT_SCHEMA')`,
  tên không quote viết HOA; bind `:1`,`:2`.
- **Bảng không khóa**: Oracle không sắp được CLOB/BLOB/LONG → `oraOrder()` chỉ sắp các cột có thứ
  tự, giữ đúng vị trí cột (tránh ORA-00932).
- **Filter**: `filter()` ép kiểu theo từng cột (go-ora đặt tên kiểu TNS: `TIMESTAMP`, `TimeStampDTY`,
  `OCIClobLocator`…): ngày/giờ `TO_CHAR(...,'YYYY-MM-DD HH24:MI:SS')`, CLOB `DBMS_LOB.SUBSTR`, bỏ
  BLOB/RAW/XML; grid in `time.Time` cùng định dạng, số không dạng mũ (`strconv.FormatFloat 'f' -1`,
  áp dụng cho mọi engine — INTEGER 9 chữ số của SQLite REAL trước đây in `1.23456789e+08`).
- `EXPLAIN PLAN FOR` + `DBMS_XPLAN.DISPLAY()` (plan_table công cộng); identity cho token write:
  `DB_NAME`/`INSTANCE_NAME`/`SERVER_HOST` + thời điểm khởi động (now − `DBMS_UTILITY.GET_TIME`, sai số ±3 s
  như MySQL). ** Hai câu này chưa từng chạy trên server thật** — nếu `GET_TIME` không tính từ lúc khởi động
  thì write luôn bị từ chối "review again" (an toàn nhưng phiền); đọc/duyệt không ảnh hưởng.
- JS: `ENGINE`/`ENGINES`/`PORTS` (1521), gợi ý "database is the service name", `numeric()` thêm
  `BFLOAT|BDOUBLE`; palette thêm "oracle"; docs (`docs/database-explorer.md`, `README.md`,
  `RECIPE.md`, `docs/agents/database-explorer.md`) đã cập nhật, ghi rõ phần chưa thử.

### 7.3 Đề xuất giảm chi phí Pi (chưa làm)

Đo cho thấy chỉ **3/8.850 tệp đổi trong 24 h**. Một cache `(đường dẫn, size, mtime) → 8 số/entry`
trong `~/.local/state/herdr-usage/` (~20 MB cho 320k entry) và chỉ đưa cho `rg` các tệp đổi
(`rg … -- <tệp>`) sẽ đưa một lần quét từ **~10 s về ~1 s** và bỏ gần như toàn bộ `JSON.parse`.
Chưa làm vì: (1) đổi hợp đồng "collector quét lại toàn bộ, chỉ ghép ngày đã settle" của upstream;
(2) thêm một tệp state phải xử lý tệp bị cắt/ghi đè (torn write); (3) cần quyết định của chủ dự án
về việc Pi có bật mặc định không. Phương án rẻ hơn ngay được: tắt Pi theo mặc định cho herdgate
(`agent-usage.pi: false` khi cài) và để người dùng bật trong Collection.

### 7.4 Lệnh tái lập cho mục 7

```sh
cd herdapp/packages/agent-usage/mods/agent-usage
F="--no-state --no-devcontainers --no-claude --no-codex --no-copilot --no-opencode --no-agy --no-quotas"
LC_ALL=C /usr/bin/time -f 'wall %es user %Us maxrss %MKB' node collect.mjs $F            # rg: 9.8 s
LC_ALL=C /usr/bin/time -f 'wall %es user %Us maxrss %MKB' node collect.mjs $F --no-rg     # 15.1 s
node --max-old-space-size=64 collect.mjs $F >/dev/null && echo OK                       # heap sống < 64 MB
LC_ALL=C node --test pi.test.mjs                                                          # 2 pass
find ~/.pi/agent/sessions -name '*.jsonl' ! -name '*.bak-*' -mmin -1440 | wc -l           # 3

cd ../../../database-explorer/helper
GOFLAGS=-mod=mod /tmp/go/bin/go mod tidy && /tmp/go/bin/go vet ./... && /tmp/go/bin/go test ./...
/tmp/go/bin/go build -o /tmp/herdr-db . && ls -l /tmp/herdr-db     # 29.9 MB (upstream: 15.4 MB)
cd ../mods/database-explorer && LC_ALL=C node --test *.test.mjs   # 35 pass
```

### 7.5 Đã xoá `spotify-mini` (theo yêu cầu)

Dọn toàn bộ vết, không để lại công tắc chết: package `packages/spotify-mini/`; block
`spotify-status` trong `layouts/herdr-powertools.json`; 7 phím `ctrl-cmd-*` trong `keys.json`;
công tắc `spotify_mini` + card "Status bar" trong `powertools-settings` (`main.js`, `mod.json`,
test); block + `noteSpotifySwitch()` + import `layoutOptions` trong `hide-names` (code, 5 test,
`RECIPE.md`); chú thích trong 5 bản sao `shortcut.js` và `docs/check-shared.py`; card trong
`docs/gallery-cards.json` (+ ảnh `docs/images/spotify-mini.webp`); bước chụp màn hình
(`shoot.sh`, `build.sh`, `pictures.json`, xoá `spotify-osascript.sh`); `docs/spotify-mini.md`,
`docs/agents/spotify-mini.md`; đoạn MIT của `jeffarese/herdr-spotify` trong `NOTICE`; các danh sách
trong `README.md`, `AGENTS.md`, `RECIPE.md`, `docs/powertools-settings.md`, `docs/agents/*.md`,
issue templates, `install-windows.py` (`SKIP = []`), `sync-mods.py`.

Kết quả: **17 package / 22 mod**; `check-shared.py`, `gallery.py --check` sạch; full suite
**888 test, 869 pass, 0 fail, 19 skip, 61,3 s** (trước xoá: 908 / 889). Hiệu ứng phụ: `hide-names`
không còn import `layoutOptions` từ `main.js` — một trong 4 API làm mod này fail trên Herdr 0.1.16
(chưa kiểm lại vì không có cửa sổ Herdr).

```sh
grep -rIil spotify herdapp | wc -l                      # 0
LC_ALL=C node --test herdapp/packages/*/mods/*/*.test.mjs
```


### 7.6 Lệnh `herdgate mods` — một danh sách sống: xem trạng thái, đánh dấu, áp dụng (theo yêu cầu)

Đã làm ở phía herdgate (không đổi `herdapp/` ngoài một đoạn chú thích cài đặt trong `herdapp/README.md`).
Bản đầu tách thành `list` / `install` / `uninstall` / `check`; theo phản hồi "hiển thị danh sách có
sẵn trạng thái và chọn dòng luôn, không chia nhiều lệnh", bản này gộp lại:

- `mods.manifest.json` (theo mẫu `skills.manifest.json`): 17 package, mỗi package mô tả một dòng,
  công cụ cần thêm ngoài Herdr, **Herdr tối thiểu** lấy từ đo `herdr-app check` ở mục 4, mod do
  layout đăng ký (`editor-links`). Đọc lười, chỉ khi có lệnh cần.
- `bin/mods.mjs` (+ `bin/mods.d.mts`), gọi từ `bin/herdgate.mjs` (`herdgate mods …`, thêm dòng help):
  - **Trong terminal** (stdin và stdout đều là TTY), `herdgate mods` hoặc `herdgate mods list` mở
    **một màn hình duy nhất**: hai dòng đầu (nguồn, home, `herdr-app` đang có, số mod cần Herdr mới
    hơn), một dòng mỗi package (số thứ tự, tên, trạng thái `yes` / `partly` / `changed` / `-`,
    Herdr tối thiểu với `!` nếu máy đang cũ hơn, mô tả), dưới đó là các mod của dòng con trỏ
    (chỗ hiện ra, Herdr, trạng thái) và dòng `needs:`, rồi kết quả lần áp dụng trước và dòng phím.
    Phím: `↑ ↓` di chuyển, `space` đánh dấu dòng (chưa cài → `install`, đã cài → `remove`, gõ lần
    nữa bỏ dấu), `↵` áp dụng, `a` đánh dấu mọi package chưa cài, `c` xoá mọi dấu, `l` bật/tắt
    "kèm layout" (layout `herdr-powertools` **và mọi mod layout đó tên** — Herdr giấu layout thiếu
    block mod), `k` bật/tắt gộp keys (mặc định bật: gộp `keys.json` của mọi package bundled home
    đang giữ, phím người dùng đã đặt được giữ và báo ra, bản đầu giữ `keys.json.bak-powertools`),
    `q` thoát. Sau `↵`: chép (chỉ tệp `shipped()` — không `*.test.mjs`, `*.d.ts`, `jsconfig.json`),
    xoá, cài layout, chạy `herdr-app check` từng mod vừa cài và in kết quả ngay dưới danh sách;
    dấu và công tắc `l` là một lần (one-shot), danh sách refresh trạng thái. Mod không load được
    **vẫn được cài** (tệp vô hại) nhưng báo FAIL + lý do, exit 1. Vẽ lại bằng dịch con trỏ lên +
    `\x1b[0J`, raw mode qua `readline.emitKeypressEvents`, màu ANSI khi có TTY và không có
    `NO_COLOR`; canh lề trước khi tô màu để cột không lệch.
  - Tùy chọn của dòng lệnh **tiền chọn** trong màn hình này: `--all` (đánh dấu mọi package chưa
    cài), `--layout`, `--switch` (app đang chạy: `herdr-app do layout.switch`; app tắt: ghi
    `shared.json`), `--dry-run` (chỉ báo "would …", giữ dấu), `--no-check`.
  - Ngoài terminal (script, pipe) vẫn là các lệnh riêng lẻ: `list` in bảng (`--json`), `installed` liệt kê
    mọi thư mục dưới `<home>/mods` với nguồn `herdgate` / `herdr` (có trong `installed.json`) /
    `other`; `install <tên…>` (tên là package hoặc mod → cả package), `uninstall <tên…>` (chỉ mod
    bundled, mod trong `installed.json` của Herdr giữ nguyên, cảnh báo layout mất block), `check`
    (exit 1 khi FAIL, xoá stub `gpui-kit.d.ts` / `jsconfig.json` mà `check` sinh ra), `layout`.
- Logic tách khỏi vòng lặp stdin để test được: `createSession` (trạng thái thuần), `press`
  (một phím → `"apply"` / `"quit"` / null), `applySession` (áp dụng, trả `notes` / `fails` /
  `changed`), `renderSession` (cả màn hình thành text).
- `package.json` `files`: `mods.manifest.json`, `herdapp/{README.md,LICENSE,NOTICE,keys.json}`,
  `herdapp/layouts/*.json`, `herdapp/packages/*/keys.json`, `herdapp/packages/*/mods/**`, nguồn Go
  của helper, và ba mẫu phủ định (`!…*.test.mjs`, `!…*.d.ts`, `!…jsconfig.json`) — npm 10.9.9
  honour phủ định trong `files` (đo: 0 tệp test trong packlist).
- `test/mods.test.ts` (13 test, `herdr-app` giả trên PATH — cả trong tiến trình test cho các hàm
  gọi tại chỗ — nên không phụ thuộc máy), đoạn README "Herdr app mods — `herdgate mods`".

Số đo (2026-12-18, máy này, `herdr-app 0.1.16`, không có cửa sổ Herdr):

| Việc | Kết quả |
|---|---|
| `herdr-app check` 22 mod bundled | **8 OK** (git-panel, go-to-file, go-to, hide-names, pane-names, toast-names, pane-menu, project-search) / **14 FAIL**: `layoutOptions` ×7 (agent-usage, side-names, tabs-names, machine-stats, mark-agents-unread, powertools-settings, spaces-sidebar), `pickFiles` ×3 (database-explorer, file-explorer, quick-actions), "`back`/nút chuột" ×2 (back-and-forward, git-diff), `on_window_mouse_move` ×1 (file-editor), không có `main.js` ×1 (editor-links — link handler, đúng ra là không check) |
| `node --test test/mods.test.ts` | 13 / 13 pass |
| `npx tsc -p tsconfig.json` | sạch (exit 0) |
| full suite herdgate `node --test test/*.test.ts` | **1152 test, 1136 pass, 0 fail, 16 skip, 635,8 s** (bản 13 test này) |
| `node --test test/release-shape.test.ts` | 5 / 5 (packlist khô == tarball thật) |
| `npm pack --dry-run --json` | 2881 tệp, 16,0 MB giải nén; `herdapp/` chiếm 1638 tệp (riêng icon `file-explorer` 1280), **0** `*.test.mjs`, **0** `*.d.ts` |
| TTY giả (`script -qec`, phím gửi theo thì): `space ↓ space ↵ q` vào home trống | cài agent-usage + back-and-forward, `keys.json: 3 added`, `check … 0 of 2 load` kèm lý do, hai dòng thành `yes`, exit 1 |
| TTY giả: `l ↵ q` với `--switch --no-check` | layout + 12 package của layout (18 mod trong home), `shared.json` `layout: herdr-powertools`, exit 0 |
| TTY giả: `Home ↓×7 space ↵ q` trên home có go-to | `removed go-to`, 0 mod còn lại |

Lỗi tìm được nhờ chạy TTY thật: bản picker in số (đã bỏ) lấy `status` từ `ctx.mods` nên home trống
vẫn hiện `partly`; và ở bản màn hình sống, `padEnd` tính cả mã ANSI làm lệch cột khi có màu — cả hai đã sửa
và có test (`pickerRows`, `renderSession` với `color: true`). Test tự động không phủ được vòng lặp
stdin (stdin không phải TTY → `herdgate mods` in help, `list` in bảng, `install` không tên báo lỗi —
đều có test); vòng lặp thật đã kiểm tay qua `script` như bảng trên.

Chưa làm / chưa đo: `--switch` khi app đang chạy (không có cửa sổ); Windows (`herdr-app.exe`, dấu `\`
trong đường dẫn, raw mode qua console); `--keys` chỉ gộp `keys.json` của 11 package có file, không
gộp mục `terminal` của `keys.json` gốc upstream (11 phím, 9 đã có trong home của máy này); không
cập nhật lại số mục 4 cho `hide-names` (giờ OK trên 0.1.16 nhờ bỏ import `layoutOptions` ở 7.5 —
đã xác nhận bằng `herdr-app check`).

```sh
node bin/herdgate.mjs mods                      # trong terminal: danh sách sống
node bin/herdgate.mjs mods list                 # ngoài terminal: bảng (--json để máy đọc)
node bin/herdgate.mjs mods install go-to git-panel --keys   # script: thẳng tuột
node --test test/mods.test.ts && npx tsc -p tsconfig.json
# vòng lặp TTY không tương tác được:
( sleep 1; printf ' '; sleep .3; printf '\n'; sleep 3; printf q ) | script -qec "node bin/herdgate.mjs mods --app-home /tmp/h" /dev/null
```

### 7.7 Tài liệu theo quy ước của repo (sau câu hỏi "đã đủ readme và docs chưa")

Rà soát: lệnh có README (mục "Herdr app mods"), help của `herdgate` và của `bin/mods.mjs`, và mục 7.6 của báo cáo
này; **thiếu** những gì mọi feature khác ở đây đều có, và người dùng bản npm không với tới một trang tài liệu tính
năng nào. Đã bổ sung:

- `docs/specs/2026-12-18-herdr-powertools/` — entry README (lời yêu cầu của chủ dự án, quyết định Q1–Q8, cách đọc,
  frontier) + 11 ticket theo `docs/agents/issue-tracker.md`: 01 đánh giá, 02 Pi, 03 Oracle, 04 xoá `spotify-mini`,
  05 `herdgate mods`, 06 tài liệu — `done`; 07 chi phí quét Pi — `needs-triage`; 08 Oracle chạy thật —
  `ready-for-agent`; 09 kiểm trên Herdr 0.1.21 — `needs-info`; 10 locale `machine-stats` — `ready-for-agent`;
  11 commit & release — `needs-triage`.
- `docs/adr/0003-herdr-powertools-vendored-under-herdapp.md` — vì sao vendor chứ không submodule/dependency/
  `herdr-pkg`; các lựa chọn đã loại; hệ quả (sync thủ công theo `ref`, ~3,9 MB ship, ZIP không có, các quy tắc
  lệnh không "sửa").
- `GLOSSARY.md` — mục "Herdr and its mods": Herdr home, mod, Herdr's own mod, mod package, Power Tools, layout.
- Trang tính năng đi kèm bản npm: `mods.manifest.json` có `docs` (trang trong `herdapp/`) và `docsUrl` (cùng trang
  upstream tại `ref`); `package.json` `files` thêm `herdapp/docs/*.md`, `herdapp/docs/agents/*.md` (36 tệp, không
  ảnh, +0,6 MB → tarball 2917 tệp, 16,6 MB); `herdgate mods docs <tên>` in đường dẫn ở đây + URL upstream; danh
  sách sống và bảng `list` ghi `docs: herdapp/docs/<trang>.md`.
- `dist-readme.md` (README của host ZIP): ZIP này không có `bin/herdgate.mjs` lẫn `herdapp/` → ghi chú trỏ sang bản
  npm cho Power Tools. `herdapp/README.md` đã có đoạn cài từ herdgate (7.6).

Số đo sau bổ sung: `node --test test/mods.test.ts` **13 / 13** (thêm kiểm: mọi package có `docs` và tệp tồn tại,
URL upstream, `mods docs`, dòng `docs:` trong màn hình); `npx tsc -p tsconfig.json` sạch; `release-shape` 5/5;
`npm pack --dry-run` 2917 tệp, 16,6 MB (trước: 2881 / 16,0).

```sh
node bin/herdgate.mjs mods docs hide-names            # đường dẫn ở đây + URL upstream tại ref
node bin/herdgate.mjs mods list | grep -c "docs:"     # 17
```

### 7.8 Bản sửa: release CLI trên Windows thiếu `herdapp/` (theo phản hồi "check sao chạy báo lỗi nhỉ")

`herdgate mods` trên bản cài Windows báo `no Herdr mods under …\releases\tui-…\herdapp`: `windows/install-cli.mjs`
`inputs()` chỉ stage `plugin`, `windows`, `bin`, `app-mod`, `templates`, `package.json`, `src/host/view.mjs`,
`.agents/skills`, `node_modules/ws` — **không có `herdapp/` lẫn `mods.manifest.json`**. Đã sửa `inputs()` stage
đúng tập npm `files` ship (1675 tệp: runtime mod, layouts, keys, `docs/*.md`, `docs/agents/*.md`, nguồn Go của
helper; không test, stub, ảnh, screenshot), có guard cho bundle làm trước bản này và guard khi `bin/mods.mjs`
chưa có; thông báo lỗi trong `bin/mods.mjs` nói rõ cách sửa. Đo: `node windows/install-cli.mjs --root … --stage` →
release 13 MB, `herdgate mods list --json` trong release trả 22 mod, `herdgate mods docs hide-names` in đường dẫn
trong release; `test/windows-cli.test.ts` thêm test stage rồi chạy lệnh từ trong release (**6 / 6 pass**);
`tsc` sạch. Release đã cài trên máy người dùng vẫn thiếu cây cho tới khi cài lại từ bản mới.

## 8. Chi phí trong cửa sổ sống trên Herdr 0.1.21 — đo, và những gì đã sửa (2026-12-21)

Mục 1–4 đo trên 0.1.16, không có cửa sổ sống. Mục này đo **trong cửa sổ thật** của Herdr 0.1.21 (`herdr-app`
binary, sha256 đã đối chiếu), chạy headless dưới Xvfb `:77` 1600×1000 với lavapipe, home thử nghiệm có đủ 17
package và layout `herdr-powertools`, bốn terminal giả (`fx/agent.py working` viết 20 lần/s, `fx/tui.py` 10 lần/s,
một `idle`, một `blocked`) trong 4 space. Bộ đếm `HERDR_APP_BENCH=<file>` (một dòng JSON mỗi giây: `scripts`,
`script_ms`, `window_ms`, `frame_ms`, …). Mỗi lần chạy: 25 s ấm rồi đo 60–120 s; máy 4 lõi, 15 GB. Các phép
đo lặp lại dao động ±15% (burst rời rạc), nên chỉ so sánh những cặp chạy trong cùng một điều kiện.

### 8.1 Steady state là các *burst*, không phải tải đều

- Layout Herdr gốc: **0,23 scripts/s, 0,56–0,66 ms script/s**. Power Tools: **2,1–2,5 scripts/s, 2,5–4,1 ms/s**
  (trung bình mỗi giây), RSS 243–253 MB so với 241–246 MB. CPU của app (63–138%) là của việc vẽ terminal giả,
  giống nhau ở cả hai layout; khi mọi agent idle, app của Power Tools ở **5% CPU**.
- Nhìn theo từng giây: giữa các burst **không có script nào** (output của terminal không làm mod vẽ lại —
  `window_ms` 5–8 ms/s là Rust vẽ grid). Mỗi burst là **13–16 script, 16–23 ms**, đến **8–9 lần/phút**:
  **160–250 ms script/phút** cho cả layout. Một burst = một `setShared()` (hoặc `cx.notify()`) ở bất kỳ mod
  nào: Herdr vẽ lại **mọi** mod trong cửa sổ (manual: "setting re-renders all").
- Nguồn burst (đo bằng cách bỏ từng package): `machine-stats` ≈ 4,6 burst/phút (mỗi lần publish), `quick-actions`
  ≈ 2/phút (nhịp "runner còn trên màn hình" 20 s), `agent-usage` ≈ 1/phút (poll nguồn), còn lại là focus,
  space, toast.
- Chi phí **mỗi lần vẽ** của từng mod (stub `render()` của một mod, phần chênh lệch mỗi phút): `spaces-sidebar`
  ≈ 3,3 ms (đo trong engine: đọc host 0,4; `agentSnapshot` 0,6; `grouped()` 2,2 — trong đó `arrange()`
  0,7–1,0 và các dòng ≈ 1,3; dựng element 0,2), `mark-agents-unread` ≈ 5 ms, `agent-usage` (glance) ≈ 3,5 ms,
  `file-editor` ≈ 3,5 ms, `git-panel` ≈ 0 khi panel ẩn (đã có cổng `shows()`).
- Giá mỗi lần gọi host trong QuickJS của Herdr (µs/lần, đo bằng mod `zz-probe`): `machines` 1,6; `focused`,
  `window` 5; `settings` 21; `theme` 33; `spaces` 33; `agents` 47; `panes` 87; `terminals` 126; `layout` 190;
  `keys` 238 (+ ~90 µs `JSON.stringify` cả keymap); `commands` 446; `themes` 484; `layouts` 1 420;
  `layoutOptions` 4. Element: `div` 1,4; `div` có style 6,8; `svg` 2,7; dòng 4 element 19,4; dòng 4 element
  gọi `theme()` bên trong 47 (2,4×). QuickJS chậm hơn Node ≈ 4,5–5× (sort 1000: 4 314 so với 952 µs).
- Tiến trình con (đếm `execve` bằng strace, mỗi phút): Power Tools **305** so với Herdr gốc **38**: `awk` 102,
  `cat` 46, `sh -c` của task reader (agent-usage, ~6 tiến trình mỗi agent mỗi tick ấm) và `machine-stats`,
  `docker-compose`, `git`.

### 8.2 Đã sửa (một mod một mục; test và `herdr-app check` xanh cho từng cái)

Nguyên tắc: đọc host **một lần mỗi lần vẽ** khi trước đó đọc mỗi dòng/mỗi phần tử; **không publish** khi không
có gì mới; **không vẽ** khi block không ở trên màn hình.

| Mod | Trước | Sau |
|---|---|---|
| `machine-stats` + `spaces-sidebar` (`stats-row.js`, hai bản giống nhau) | Thẻ chi tiết dựng mỗi lần vẽ cho mọi máy dù đóng (`statsRow` 1 032 µs); style đặt lên `Popover` (Herdr cảnh báo mỗi lần vẽ) | Thẻ chỉ dựng khi mở (`cardOpen`, `Popover.open`), 214 µs khi đóng / 1 040 µs khi mở; publish chỉ khi **hình vẽ thay đổi**: bốn phần trăm tính theo **bước 2 điểm** (`PCT_STEP`), hình của thẻ (`moreKey`) chỉ tính khi **thẻ máy đó đang mở** (`CARD_KEY`; thẻ vừa mở được đọc lại ngay) — giảm một nửa số burst đến từ package này |
| `agent-usage` (glance, dashboard) | `layout()` 2 lần mỗi lần vẽ của widget luôn bật; `quotaPrefs()` + JSON ~30 lần mỗi lần vẽ dashboard (ước 3,5–6 ms) | `layout()` một lần, truyền cây xuống `sidebarWidth`/`scrollRows`/`side`/`rail`; `agentIcon` nhận màu theme; dashboard đọc prefs **một lần mỗi draw** (`withinFrame`, `frame.test.mjs`) |
| `file-editor` | `keys()` mỗi lần vẽ cho `hints()`; `poll()` cho tab ẩn; đọc lại tệp mỗi `look()` | keymap một lần mỗi draw (`endDraw`); `poll()` chỉ khi tab đang hiện (`tabShown`); `look()` chỉ đọc tệp khi `stamp` đổi (`look.test.mjs`) |
| `quick-actions` | `keys()` mỗi dòng action mỗi lần vẽ; nhịp runner 20 s | keymap một lần mỗi draw (`shortcutKeymap`, `actionShortcuts(id, keymap, …)`); nhịp **45 s**, stale 100 s |
| `hide-names` (status row), `pane-names` | `keys()` mỗi lần vẽ cho hint; `layout()` cho **mỗi** header pane | hint giữ key 2 s (`HINT_EVERY`, `hint.test.mjs`); `layout()` chỉ cho header terminal có nút history (190 µs tiết kiệm mỗi header mod-pane) |
| `fieldkeys.js` (5 bản: `go-to`, `go-to-file`, `project-search`, `file-editor`, `database-explorer`) | `watch()` đọc `keys()` + stringify **mỗi lần vẽ** (~330 µs) | đọc lại nhiều nhất mỗi 1,5 s (`WATCH_EVERY`, `fieldkeys.test.mjs`); lưu keys.json vẫn được thấy trong ≤ 1,5 s |
| `pane-menu`, `side-names` (menus) | `keys()` + `window()` mỗi dòng menu | một lần mỗi lần vẽ / mỗi menu (`shortcut.test.mjs`) |
| `git-panel` | `settings()` + `viewport_size()` mỗi dòng graph | `rowWidth()` một lần mỗi range của virtual list |
| `mark-agents-unread` | `tree(all, addr)` 3 lần mỗi agent mỗi lần vẽ | một lần mỗi agent (`kids()`, Map theo address) |
| `file-explorer` | vẽ đủ cây khi panel ẩn; refresh (listing, `git status`) khi ẩn; `keyOf()` ×2 mỗi vẽ | `place()`: một lần đi layout nói ở trong `sheet` và **có hiện không**; ẩn → block rỗng, refresh đợi draw đầu tiên trên màn hình (`place.test.mjs`); `keyOf()` một lần |
| `database-explorer` | vẽ toàn bộ panel (tới ~115 dòng) khi block ẩn; `spaceFolders(space, panes())` mỗi vẽ | `pathShown()`: chỉ vẽ khi trên màn hình, sau phần bắt buộc (space mới, request) (`model.test.mjs`) |

Kết quả A/B cùng điều kiện (trước = commit `bfe65d1c`, sau = cây này), 120 s đo mỗi lần:

| | burst/phút | ms mỗi burst | ms script/phút | scripts/s | ms script/s |
|---|---|---|---|---|---|
| trước, lần 1 | 9,0 | 20,9 | 244 | 2,24 | 4,07 |
| sau, lần 1 | 7,5 | 16,1 | **148** (−39%) | 1,80 | 2,45 |
| trước, lần 2 | 8,5 | 17,5 | 192 | 2,24 | 3,20 |
| sau, lần 2 | 7,0 | 19,3 | **174** (−9%) | 1,79 | 2,87 |

Trung bình hai cặp: **218 → 161 ms script/phút (−26%)**, burst **8,75 → 7,25/phút**, `materialize_ms` 0,86 →
0,54/s; `window_ms` (Rust vẽ) không đổi (5,0–5,5 ms/s). Nhiễu giữa các lần là ±15% (số burst phụ thuộc CPU
của máy lúc đo — `machine-stats` chỉ publish khi số đổi), nên con số đúng nhất là **phần trăm mỗi burst** và
các phép đo từng hàm ở 8.2.

### 8.3 Còn lại (đã đo, chưa sửa — đề xuất)

- **Redraw của cả cửa sổ mỗi `setShared`** là cơ chế của Herdr; giảm further nghĩa là giảm burst: `machine-stats`
  còn ≈ 2–3/phút (CPU nhảy > 2 điểm), `quick-actions` ≈ 1,3/phút, `agent-usage` ≈ 1/phút. Một tuỳ chọn nữa:
  `agent-usage` chỉ publish `pollSources` khi `quotas`/`copilot` đổi (hiện publish mỗi poll vì `quotasAt` đổi).
- **`spaces-sidebar` 3,3 ms mỗi lần vẽ**: `arrange()` gọi `model.save()` (2 lần `load`, 2–4 lần `canon()`
  stringify cả model) mỗi vẽ; các dòng ≈ 1,3 ms (mỗi dòng ~10 closure handler + tooltip); `sidebarWidth()`
  đi `layout()` mỗi vẽ.
- **`mark-agents-unread` ≈ 5 ms mỗi lần vẽ** (đọc `terminals`/`panes`/`spaces` + tasks); **`agent-usage` glance**
  ≈ 3,5 ms; **`file-editor`** ≈ 3,5 ms khi tab ẩn dưới veil.
- **Tiến trình con**: task reader của `agent-usage` (~6 tiến trình mỗi agent mỗi tick ấm: `awk`, `cat`, `sh`),
  `docker-compose` của `database-explorer`, `git` của `git-panel`/`file-explorer` (đã cổng theo window active,
  chưa cổng theo panel hiện — `file-explorer` đã cổng ở 8.2).
- Nhật ký mỗi lần chạy: `styles on a Popover are ignored` ×32–35 (Herdr cảnh báo một Popover nào đó vẫn đặt
  style — chưa xác định mod), `a reload stranded script tasks … re-register background work from init()`
  ×40–46 (các mod đăng ký `cx.timer.after` trong render thay vì init).
- Các P2 nhỏ trong báo cáo review (`/tmp/hg-review/g*/review.md`, 8 nhóm, không commit): `git-panel` `layout()`
  ×2 và `settings()` ×10 mỗi vẽ, danh sách tệp 500 dòng mỗi vẽ; `spaces-sidebar` `due()` parse lại mọi place
  key mỗi tick 250 ms, `stackFiles` không prune; `file-explorer`/`project-search` `saved`/`held`/`tops` mọc
  không giới hạn.

### 8.4 Lệnh tái lập cho mục 8

```sh
B=/tmp/herdr-0.1.21/herdr-app/herdr-app            # Herdr 0.1.21, sha256 đã đối chiếu
Xvfb :77 -screen 0 1600x1000x24 &                  # VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json
HERDR_APP_HOME=/tmp/hg-live/home-after $B check /home/bom/source/herdgate/herdapp/packages/<pkg>/mods/<mod>
python3 /tmp/hg-live/drive.py <tên> --home /tmp/hg-live/home-after --warm 25 --secs 120 --keep   # HERDR_APP_BENCH
python3 /tmp/hg-live/drive.py no-<pkg> --home /tmp/hg-live/home-after --drop <pkg>                 # bỏ một package
```

`drive.py` tạo 4 space với terminal giả, tắt overlay, chờ ấm, rồi cộng các dòng `frames.jsonl` của 60–120 s
cuối; mỗi lần chạy dùng một `HC_SESSION` riêng (dùng chung sẽ để lại terminal của lần trước: 90+ scripts/s
giả). Bộ đo trong engine: mod `zz-probe` trên Xvfb `:78` (`/tmp/hg-live/y/`), `Date.now()` quanh từng lời
gọi host 1 000 lần.

## 9. Tài nguyên từng mod — đo lại 2026-12-23 (Herdr 0.1.21, home thật + home thử)

Mục 8 đo chi phí *script trong engine*. Mục này đo **tài nguyên theo từng package**: CPU của app, CPU
của **mọi tiến trình con** (`node`, `sh`, `git`, `gh`, `docker`, `agy`, `codex`…), RSS, số tiến trình, và
nhịp chạy.

### 9.1 Cách đo

- Máy 4 lõi (i5-6300HQ), 16 GB; Herdr 0.1.21; X11 không DRI3 nên Vulkan là lavapipe/llvmpipe. Vì vậy
  app CPU khi một terminal đang in liên tục là chi phí **vẽ terminal**, không phải mod (đo cả lúc ẩn panel
  hay trước/sau khi sửa mod đều 35–42 %).
- Home thử `w1` = bản sao home thật (`/tmp/hg-mods-probe/w1`, đủ 18 package/23 mod, layout `herdgate-mods`),
  Xvfb `:99`, một bash rỗng, cửa sổ được `xdotool windowfocus`. Home thật: `~/.config/herdr-app`, app trên
  `:20`, terminal Pi đang in.
- `/tmp/hg-perf/monitor3.py <pid> <giây>`: đọc `/proc/<pid>/stat` (app CPU) và `statm` (RSS), quét mọi
  **hậu duệ** của app mỗi 15 ms (`ppid` chain) để cộng CPU và đếm số tiến trình con. Con số app CPU dao
  động ±0,3–0,5 pp; tiến trình sống <15 ms có thể bị bỏ sót CPU.
- `herdgate agents ls` đo bằng `/usr/bin/time -v` và `node --cpu-prof` cho cả node bọc lẫn node con
  `plugin/agents/server/index.mjs`.
- `herdgate-status`: sửa lỗi rò rỉ ở `fbd5fbab` (panel ẩn vẫn đọc mỗi 4 s); các phép đo "ẩn" bên dưới là
  **sau** khi sửa, trừ dòng home thật trước khi sửa được ghi chú rõ.

### 9.2 Theo trạng thái (home thử `w1`, app + tất cả con)

| Trạng thái | app CPU | app RSS | CPU con (ước) | Nguồn chính |
|---|---|---|---|---|
| Home trống (chỉ mod dựng sẵn của Herdr) | 1,4 % | 225,5 MB | 0,08 s / 25 s | 2 `curl` kiểm bản cập nhật lúc mở |
| Đủ gói, panel ẩn (sau sửa rò rỉ) | 2,8 % | 234 MB | 6,1 s / 32 s = **19 % một lõi** | 3× `herdgate agents ls` (status bar, 15 s) = 5,97 s |
| `w3` = đủ gói **trừ** `herdgate-status` | 1,7 % | 230 MB | 0,01 s / 30 s | `sh`+`sleep 1` của `machine-stats` ×3 |
| Panel Files hiện | 3,3 % | 252 MB | 2,24 s / 20 s | 1× `agents ls` (1,93 s), 2× `git status` (0,21 s) |
| Panel Changes (git-panel) hiện | 5,1 % | 271 MB | 4,56 s / 20 s | 2× `agents ls` (3,96 s), 4× `gh` (0,40 s), 2× `git` (0,15 s) |
| Panel Search hiện | 2,9 % | 273 MB | 2,11 s / 20 s | 1× `agents ls` (2,06 s) |
| Panel Workers hiện | 5,1 % | 274→286 MB | 13,9 s / 20 s = **69 % một lõi** | 5× `agents ls -a` (panel, 4 s) + 2× `agents ls` (status bar) = 13,4 s node con; JSON 574 KB→QuickJS, RSS +11 MB |
| Home thật, panel ẩn, **trước khi sửa rò rỉ** | 38,6 %* | 302 MB | 9,15 s / 12 s = **76 % một lõi** | 4× `agents ls -a` rò rỉ (8,78 s) + 1× `ls` status bar + `sh`/`docker`/`collect --limits` |

\* App CPU home thật là terminal Pi đang in (lavapipe): đo 35–42 % cả khi panel ẩn hay trước khi sửa mod.
Không tính vào chi phí mod.

Ghi chú: RSS app **không trả lại** sau khi ghé các panel (225 → 234 → 252 → 271 → 273 → 286 MB): đỉnh
QuickJS heap theo những gì đã parse, không thấy rò rỉ tăng dần theo thời gian trong 30 s đo.

### 9.3 Chi phí một lần gọi lệnh (đo trên máy này)

| Lệnh | Wall | CPU | RSS đỉnh | Ghi chú |
|---|---|---|---|---|
| `herdgate agents ls --owner --json` | 2,7–3,5 s | 1,71 s user + 0,25 s sys | ~155 MB | 2 tiến trình node; 2,8 KB output; 324 worker trong SQLite (1,8 MB `request`) + đọc transcript worker đang mở (`parseLine`/`indexOfString`/`slice` ≈ 1,5 s CPU; `~/.claude/projects` 159 MB) |
| `herdgate agents ls --owner --json -a` | 2,4–2,6 s | 1,68–1,75 s user + 0,25 s sys | ~155 MB | như trên, output **574 KB** (324 worker) |
| `herdgate --version` | 0,07 s | 0,05 s | — | node + import module |
| `node collect.mjs --limits` (agent-usage, 60 s) | ~0,05–0,1 s | 0,04–0,06 s | ~50 MB | 1 node |
| `agy usage --json` (agent-usage online, 5 phút) | ~2 s | 0,52 s | — | 2 tiến trình (`agy` + binary) |
| `codex … app-server` (agent-usage online, 5 phút) | 2,2 s | 0,16 s | — | 1 tiến trình |
| `docker compose ls --all --format json` (spaces-sidebar, 15 s) | ~0,1 s | 0,01–0,04 s | — | + `docker-compose` plugin metadata |
| `sh` của machine-stats (10 s) | 1,0–1,1 s | 3–5 ms | ~21 MB | có `sleep 1` bắt buộc; thêm `nvidia-smi`/`awk`/`head` vài ms |
| `git status --porcelain --ignored` (file-explorer, hiện) | ~0,1 s | ~0,1 s | — | 2 lần/20 s trên repo herdgate |
| `gh repo view` / `gh pr list` / `gh run list` (git-panel, hiện) | ~0,1–0,2 s | 0,10–0,12 s | — | 4 lần/20 s trong home thử = 0,40 s + mạng |

### 9.4 Từng package

| Package (mod) | Khi nào chạy | Nhịp / tiến trình con | Đo & đánh giá |
|---|---|---|---|
| **`herdgate-status`** | status bar luôn bật; panel `herdgate-workers` khi hiện | bar: `agents ls` mỗi 15 s; panel: `agents ls -a` mỗi 4 s khi hiện | **Nặng nhất, xa các mod còn lại.** Vì mỗi lần gọi là 1,9 s CPU + 150 MB (CLI chậm, không phải JS mod). Ẩn (sau sửa `fbd5fbab`): ~13 % một lõi (status bar); hiện: ~48 % lõi + 574 KB JSON mỗi 4 s và RSS +11 MB. Trước `fbd5fbab` panel ẩn vẫn poll 4 s (rò rỉ). Đề xuất: bỏ qua khi `window().active === false`, giãn nhịp (bar 60 s, panel 15–30 s), dùng chung một lần đọc giữa bar và panel, và/hoặc đường nhanh cho CLI (`--brief`, cache `sessionModel`). Ticket 18. |
| `agent-usage` | glance ở sidebar (khi hiện) + dialog khi mở; `claude-statusline.mjs` cài trong Claude Code | glance: 60 s `node collect.mjs --limits`; 5 phút: `agy usage --json`, `codex app-server`, copilot; dialog: `collect.mjs` 5 phút (2 phút khi agent working) | Idle ~0,3–0,5 % + burst ~1 s CPU mỗi 5 phút (2 CLI ngoài, ~2 s wall); `--limits` 0,05 s mỗi phút. Dialog: 1 lần quét đọc 64 JSONL/152 MB (~0,9–1,0 s CPU, 80 MB RSS — §1) — chỉ khi mở. Ngoài Herdr: mỗi lần Claude vẽ statusline chạy `node claude-statusline.mjs` (~vài chục ms). Chấp nhận được; tăng `SLOW_POLL` nếu muốn tiết kiệm hơn. |
| `machine-stats` | headless dưới sidebar (luôn bật khi feature on); thẻ khi hover | timer 1 s, đọc mỗi 10 s (min 5, `interval`); `sh`+`sleep 1` + `nvidia-smi`/`awk`/`head` mỗi read | ~0,01–0,02 s CPU/20 s (~0,05 % lõi); ~5–6 tiến trình/10 s, wall 1,0–1,1 s; publish chỉ khi hình đổi (bước 2 điểm) + heartbeat 60 s → mỗi lần publish là một burst vẽ lại mọi mod (~16 ms script, §8). Rẻ, chỉ ồn tiến trình; giãn 10 → 15 s được. |
| `spaces-sidebar` | sidebar (luôn bật) | 250 ms `checkNew` (JS); 15 s `refreshMachines`; 15 s (có space hiện, feature bật) `docker compose ls` + `ddev list`; git check mỗi space lúc đầu/đổi (4 `git rev-parse`/`rev-list`); `watchFolder` theo repo; quét folder tìm stacks mỗi 5 phút; PR `gh pr list` mỗi 60 s nếu bật | ~0,1–0,2 % CPU idle + 3–4 tiến trình mỗi 15 s (docker/ddev). Vẽ ~3,3 ms/lần vẽ — **nặng nhất theo draw** (§8). |
| `mark-agents-unread` | agents list (sidebar) | 30 s notify khi có agent; task reader 4 s: `sh -c SCRIPT` (`stat`/`tail`/`awk`/`cksum`) cho mỗi batch claude/codex/omp đang mở, chỉ khi `window().visible` | Trên máy này (chỉ Pi) = **0 tiến trình**. Với agent Claude/Codex/OMP đang mở: ~6 tiến trình con mỗi agent mỗi tick ấm (§8.1) — đáng kể khi có nhiều agent. Vẽ ~5 ms/lần (§8). |
| `side-names` | sidebar-top/foot (luôn bật) | 250 ms `checkNew`; 15 s `refreshMachines`; git check/refresh như spaces-sidebar; 30 s notify khi có agent; `sh -c BOOT` ×1 lúc mở (cùng hide-names) | Rẻ; không tiến trình định kỳ ngoài git check/space và `watchFolder`. |
| `hide-names` | status bar + feature switches (luôn bật) | 1 lần `sh -c BOOT` (ps) lúc khởi động; không timer | Rẻ. |
| `tabs-names` | tab bar + nút panel | `timer.after` 30 ms/1 s khi layout đổi; không poll | Rẻ. |
| `pane-names` | header terminal | không timer; `layout()` một lần/header có history | Rẻ. |
| `toast-names` | toast | không timer | Rẻ. |
| `quick-actions` | status block luôn bật; dialog khi mở | 500 ms `beat()` (focus + ghi shared khi target đổi; lease runner 45 s → ~1,3 burst/phút, §8); 1 s `track()` (chỉ khi job chạy: `terminalInfo`, `hc kill` khi quá hạn); dialog: 1 s refresh + 400 ms preview (đọc file script 2 s/lần, `prepare` khi draft đổi) | JS idle rất nhẹ; tiến trình con chỉ khi chạy action. Ghi shared → cả cửa sổ vẽ lại. |
| `back-and-forward` | nút status | không timer, không tiến trình idle | Rẻ. |
| `file-explorer` (Files) | panel Files, khi hiện | `sh` liệt kê mỗi folder; `git status --porcelain --ignored` mỗi lần đổi/poll ≥10 s; `git rev-parse` cho folder có `.git`; `watchFolder` | Ẩn = 0 (ticket 12). Hiện: đo 2 `git status`/20 s = 0,21 s CPU (~1 % lõi trên repo herdgate) + `sh`/folder; giữ tối đa 5000 entry. Tỉ lệ với kích thước repo. |
| `git-panel` (Changes) | panel Changes, khi hiện | tick 1,5 s; refresh khi stale hoặc 15 s (local)/8 s (remote) → 6–8 `git` song song; hub `gh repo view`/`pr list`/`run list` 60 s (**15 s khi có workflow run đang chạy**); peek repo khác 30 s/lần (tối đa 12) | Ẩn = 0 (`shows()`). Hiện: đo 4 `gh` + 2 `git`/20 s (0,55 s CPU) + mạng GitHub; RSS app +~20 MB (252→271). Hiện ~2–3 % CPU; coi chừng rate limit `gh` khi có run đang chạy. |
| `git-diff` | pane diff, khi tab hiện | tick 2 s (chỉ khi tab hiện) + `watchFolder` → `git diff` khi đổi | Rẻ; chỉ tốn khi xem diff. |
| `file-editor` + `editor-links` | overlay/mở file (không nằm trong layout) | tick 1 s; `look` 5 s (đọc lại file khi stamp đổi); `head`: `git rev-parse`/`cat-file` mỗi 5 s khi file local hiện; preview markdown gọi tool ngoài; ảnh timer 20–45 s chỉ khi đang xem ảnh; click link → `test -f` | Idle 0. Mở 1 file local: 1–2 `git` + đọc file mỗi 5 s (~0,3 % lõi) + vẽ ~3,5 ms (§8). |
| `project-search` | panel Search, khi gõ | không timer; mỗi lần gõ (debounce 150 ms) chạy `rg --json` trên project; `git rev-parse` 1 lần/project | Idle 0; chỉ tốn khi gõ (CPU tỉ lệ repo). |
| `database-explorer` | panel/database viewer khi dùng | không timer; mỗi kết nối/query spawn helper CLI (`exec(engine, …)`, timeout 20–125 s) + client DB | Idle 0; chỉ tốn khi dùng (tiến trình helper ngoài). |
| `go-to`, `go-to-file` | overlay | `go-to`: 30 s notify khi hiện (vẽ lại); `go-to-file`: `sh`/git tìm file sau 180 ms khi gõ | Idle 0. |
| `herdgate-settings` | dialog cấu hình | không timer; không spawn khi đóng | Idle 0; ~0,9 MB bản sao code shared với agent-usage (đĩa). |
| `pane-menu` | menu chuột phải terminal | `exec`/`hc` chỉ khi bấm entry | Idle 0. |

### 9.5 Kết luận và việc nên làm (xếp theo mức tiết kiệm)

1. **`herdgate-status`** — chi phối toàn bộ bảng: không phải vẽ, mà vì gọi CLI `herdgate agents ls` (1,8–2,0 s
   CPU, ~150 MB RSS, 2,5–3,4 s wall trên máy này) ở nhịp 4 s (panel) và 15 s (status bar). Sau `fbd5fbab`:
   ẩn ≈ 13 % một lõi; mở panel ≈ 48 % một lõi (cộng thêm 574 KB JSON + 11 MB RSS mỗi 4 s). Ticket 18:
   (a) status bar chỉ đọc khi `window().active`, giãn nhịp 60 s (hoặc 30 s), đọc ngay khi mở panel/lệnh;
   (b) panel và status bar dùng chung một lần đọc (in-flight + TTL), panel 15–30 s;
   (c) đường nhanh cho CLI: `--brief` bỏ `sessionModel`/đọc transcript (0,17 s CPU khi chưa có worker) hoặc
   cache `sessionModel` ra đĩa theo stamp. **→ đã làm 2026-12-23 (a, b và cache đĩa của c), đo lại ở §10.**
2. **`agent-usage`** — chấp nhận được; nếu cần: giãn `SLOW_POLL` 5 phút, cache kết quả `--limits` nhiều hơn
   60 s, hoặc bỏ `claude-statusline.mjs` khỏi Claude Code nếu không cần số liệu cây.
3. **`git-panel`** — chỉ mở khi cần; `gh` hub 15 s khi có run đang chạy là tiền + mạng; cân nhắc giãn
   `HUB_RUNNING` và chỉ đọc `gh` khi panel hiện (đã gated theo `shows()` + `active`).
4. **`machine-stats` + `spaces-sidebar`** — CPU rất thấp nhưng nhiều tiến trình ngắn (`sh`/`sleep`/docker/ddev)
   và mỗi publish là một burst vẽ lại cả cửa sổ; giãn interval 10 → 15–20 s, bỏ `ddev list` khi máy không có
   ddev, và tránh ghi shared khi hình không đổi (đã làm).
5. **`mark-agents-unread`** — với nhiều agent Claude/Codex/OMP đang mở, task reader spawn ~6 tiến trình
   mỗi agent mỗi 4 s; tăng nhịp hoặc gộp một script cho mọi agent.
6. **RSS app không giảm** sau khi ghé panel (225 → 286 MB trong home thử): cân nhắc giải phóng dữ liệu panel
   (git-panel/workers) khi ẩn lâu, hoặc đo thêm nếu thấy tăng lâu dài.

Cách tái lập nhanh: `python3 /tmp/hg-perf/monitor3.py <pid-app> <giây> "nhãn"`; đổi panel bằng
`herdr-app do layout.hide '{"id":"panel"}'` / `layout.select` + `layout.show`; đo lệnh bằng
`/usr/bin/time -f 'wall %es user %Us sys %Ss maxrss %MKB' <lệnh>`.

## 10. Đã làm phần đề xuất của §9.5 — ticket 18 (2026-12-23)

Theo yêu cầu "sửa luôn phần đề xuất", làm mục 1 của §9.5: `herdgate-status` (cổng active, giãn nhịp,
một lần đọc dùng chung) và đường nhanh cho CLI `herdgate agents ls` (cache `sessionModel` ra đĩa theo
stamp). Các mục 2–6 của §9.5 chưa làm.

### 10.1 CLI: cache `sessionModel` ra đĩa theo stamp + cổng 4 KiB

- Nguyên nhân: mỗi lần gọi CLI là một tiến trình Node mới (2 node), nên `modelCache` trong bộ nhớ
  (`transcript.mjs`) lạnh mỗi lần; 311 phiên Pi (336 MB, 76.267 dòng) bị quét lại mỗi lần gọi (~1,5 s CPU).
- `plugin/agents/server/transcript.mjs`:
  - `model-cache.json` trong thư mục state của plugin (`sessions/<key>/`), `{ v: 1, entries: { [path]: { stamp, value } } }`,
    khóa theo `fileStamp` (`dev:ino:size:mtimeMs:ctimeMs`), tối đa `MODEL_CACHE_MAX` = 512, chỉ giữ câu trả lời
    (model, thinking, các mốc thời gian — không có nội dung tin nhắn), ghi nguyên tử (tmp + rename, mode 0600)
    một lần mỗi vòng event loop. Timer **không** `unref` để một lệnh CLI ngắn vẫn ghi file trước khi thoát.
    File hỏng/không ghi được đều bị nuốt ("a cache that cannot be written costs time, never an answer").
  - `mentions(line, token)`: tìm `"model_change"`, `"thinking_level_change"`, `"role":"assistant"` trong
    **4 KiB đầu** của dòng thay vì cả dòng (tool result có thể vài MiB); dòng parse ra vẫn được kiểm tra đúng type/role.
- Đo trên state thật của máy này (324 worker, 311 phiên Pi; cây repo có patch):

| Lệnh | Wall | user + sys | RSS đỉnh | Output |
|---|---|---|---|---|
| `ls` **cold** (đã bỏ `model-cache.json`) | 3,05 s | 2,19 s (1,66 + 0,53) | 155 MB | 2,8 KB; **giống hệt** warm |
| `ls` **warm** | 0,32–0,34 s | 0,35 s (0,27–0,28 + 0,07) | 90 MB | 2,8 KB |
| `ls -a` **warm** | 0,34–0,35 s | 0,36 s (0,29 + 0,07) | 92–95 MB | 573.900 B; **giống hệt** trước khi sửa |
| trước (§9.3) | 2,4–3,5 s | 1,93–2,0 s | ~155 MB | |

- `model-cache.json` sau lần cold: 165.960 B, mode 0600 (311 entry). Cold/warm/`-a` so bằng `cmp` với output
  trước khi sửa: giống từng byte.
- Trong tiến trình (`sessionModel` trên 311 worker thật): lần 1 = 1641 ms, lần sau = 13 ms. Tiến trình mới,
  chỉ `sessionModel`: 1,63 s → 0,10 s. Warm 0,35 s CPU ≈ sàn không quét (2 node + đọc SQLite 324 worker +
  in 574 KB JSON cho `-a`; sàn đo được 0,31 s wall / 0,22–0,26 s user / 94 MB): phần quét transcript còn ~0.
  Khi chưa có cache (hoặc cache bị xoá) lần đầu là 3,05 s wall / 2,19 s CPU; sau đó phiên nào đổi stamp
  thì chỉ phiên đó được đọc lại, entry của nó ghi đè.

### 10.2 Mod `herdgate-status`: cổng active, giãn nhịp, một lần đọc dùng chung

- `fleet.js` (mới, thuần, 7 test): một lần đọc `agents ls` dùng chung cho mọi bản sao của mod — một CLI
  tại một thời điểm, lệnh đang chạy được gộp (join), câu trả lời tốt giữ `FRESH` 15 s, câu trả lời `-a`
  đủ cho bar hỏi tập mở (ngược lại thì không), `latest({ all })` trả câu trả lời tốt cuối (kèm `seq`, `at`)
  để bản sao kia vẽ lại mà không gọi CLI, lỗi thì không giữ. `wire.js`: `isOpen`/`openOnly` lặp đúng luật
  `open` của CLI (`!closed/gone` hoặc worktree `kept`) để cắt `-a` cho thanh trạng thái.
- `gate-cli.js`: một fleet cho mỗi máy (`fleets`), `fleet({ all, force, on })`, `latest({ all, on })`; `where()`
  gọi `home()` lúc tìm CLI lần đầu chứ không lúc load module (để mod load được trong `herdr-app check`).
- `panel.js`: timer thức mỗi `CHECK` 2 s; đọc `fleet({ all: true })` mỗi `READ_EVERY` 30 s, chỉ khi panel
  đang hiện và `window().active !== false`; đọc ngay khi panel hiện lại hoặc Herdr active trở lại; nút
  refresh dùng `force`; lấy câu trả lời mới hơn của bản sao khác qua `latest` (không gọi CLI); lỗi thử lại
  sau `RETRY` 15 s; tuổi lần đọc = `at` của câu trả lời.
- `statusbar.js`: timer 2 s; đọc `fleet({ all })` mỗi `EVERY` 60 s chỉ khi active; đọc ngay khi bấm, khi nhận
  lệnh `herdgate-status.workers` và khi active trở lại; khi panel đang hiện thì hỏi luôn tập đầy đủ (dùng
  chung lần đọc của panel); khi panel vừa đọc thì lấy câu trả lời của panel (`latest`); lỗi thử lại sau 15 s.
- Tài liệu cập nhật: `herdapp/docs/herdgate-status.md`, `herdapp/docs/agents/herdgate-status.md`. Test:
  `herdapp` 37 (shape 21, wire 9, fleet 7); `herdr-app check` qua; `check-shared.py` sạch.

### 10.3 Đo lại (probe `w1`, Herdr 0.1.21, Xvfb `:99`, cửa sổ `xdotool windowfocus`, CLI thật 324 worker)

- Mốc đọc (bắt tiến trình con xuất hiện mỗi 15 ms):
  - Panel ẩn, active, 130 s: đúng 2 lần `agents ls` (không `-a`), cách nhau 60 s (+59 s và +121 s); panel = 0.
  - Panel hiện, active, 62 s (`monitor3.py`): đúng 2 lần `ls -a`, cách nhau ~32 s; 2 node × 0,33 s = 0,66 s
    CPU ⇒ **1,06 % một lõi**. App 2,30 s = 3,7 % (nền Xvfb/lavapipe của home này 2,8 %; §9 trước là 5,1 %
    với 5 lần đọc/20 s); RSS app 218,5 → 220,7 MB.
  - Cửa sổ không active (chuyển focus sang cửa sổ probe khác): 70 s panel ẩn → **0** tiến trình `herdgate`;
    40 s panel hiện → **0**.
  - Focus lại: đọc sau 2,4–2,5 s (lần thức 2 s kế tiếp). Mở panel: 1 `ls -a` ngay, lần kế +32 s, không có
    `ls` riêng của bar.

| Trạng thái | Trước (§9.2): con / lõi | Sau: con / lõi | app CPU trước → sau |
|---|---|---|---|
| Đủ gói, panel ẩn | 19 % (6,1 s/32 s) | **0,44 %** (0,33 s/75 s — bar 1 lần/60 s) | 2,8 % → 2,8 % |
| Panel Workers hiện | 69 % (13,9 s/20 s) | **1,06 %** (0,66 s/62 s) | 5,1 % → 3,7 % |
| Herdr không active | (không có cổng) | **0** | — |

- Mục tiêu đề xuất (a)+(b)+(c) đều đạt; tiêu chí "≤ 3 % một lõi" tính riêng phần mod (child + parse):
  0,44 % khi ẩn panel, 1,06 % khi hiện — nền 2,8 % của app là vẽ Xvfb/lavapipe, không phải mod.
- Panel ẩn: 0 tiến trình từ panel; thanh trạng thái còn đúng 1 lần đọc/60 s khi Herdr active (đã giãn từ 15 s).
- Chưa làm trong §9.5: (2) `agent-usage`, (3) `git-panel` `HUB_RUNNING`, (4) `machine-stats` + `spaces-sidebar`,
  (5) `mark-agents-unread` gộp task reader, (6) giữ RSS app.

### 10.4 Lệnh tái lập cho mục 10

- Mod: `cd herdapp && node --test packages/herdgate-status/mods/herdgate-status/*.test.mjs` (37 pass);
  `python3 docs/check-shared.py`; `herdr-app check packages/herdgate-status/mods/herdgate-status` (`DISPLAY` + `VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json`).
- Plugin: `npx tsx --test test/agents-transcript.test.ts` (15 pass), `test/agents-owner-read.test.ts` (6 pass),
  `test/agents-plugin.test.ts` (106 pass, ~751 s, nền); `npx tsc --noEmit`.
- CLI: `herdgate agents ls --owner --json` bằng `/usr/bin/time -f 'wall %es user %Us sys %Ss maxrss %MKB'`;
  cold bằng cách `mv` `model-cache.json` ra ngoài rồi gọi lại (tự ghi lại 165.960 B, 0600).
- Probe: `python3 /tmp/readtimes.py <pid-app> <giây>` (in mỗi tiến trình `herdgate` con xuất hiện);
  `/tmp/hg-perf/monitor3.py <pid-app> <giây> "nhãn"`; `DISPLAY=:99 xdotool windowfocus <win>` để đổi active;
  panel bằng `herdr-app do layout.select` + `layout.show`.
