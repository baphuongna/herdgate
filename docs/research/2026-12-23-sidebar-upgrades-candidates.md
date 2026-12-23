# Ứng viên nâng cấp tiếp cho Spaces Sidebar & Agents Sidebar (vòng 2)

- **Ngày**: 2026-12-23. **Trạng thái**: đã triển khai **vòng 1**, **đợt 2a** (S1 + U1/U2, A1, S4),
  **UI hai tab Spaces | Agents (U6)**, **đợt 2b/2c**: S2, S5, A3, A6, A7, U7 (opt-in), B2, B3
  (glint opt-in, mặc định tắt) và **đợt 2d**: S3/A4 multi-select, S6 dirty status (opt-in, mặc định
  tắt) ngày 2026-12-23. Còn để sau/không làm theo bảng: S7–S11, A2, U3, U4 (S8 chưa có API trên
  Herdr 0.1.21; S7/S9/S10/S11/A2 ngoài phạm vi hoặc rủi ro cao; U3 đã có layout/U6; U4 i18n chưa
  có yêu cầu). Chi tiết ở mục 8–11 và `docs/specs/2026-12-23-sidebar-upgrades/README.md`.
- **Nguồn**: 5 repo tham khảo (bản clone ở `/tmp/refs/`), Herdr `herdr-app 0.1.21`, manual
  `~/.config/herdr-app/AGENTS.md`, `gpui-kit.d.ts` (0.1.21), mã hiện tại trong
  `herdapp/packages/{spaces-sidebar,mark-agents-unread}` và mod shipped `new-menu`.
- **Giấy phép nguồn**: better-sidebar Apache-2.0 (© 2026 Tawsif Aqib); herdr-ray MIT (© 2026
  speardragon); herdr-adam MIT (© 2026 adembilge); herdr-over9k MIT (© 2026 the Over9k authors);
  herdr-falconherd **không có tệp LICENSE** trong repo (README không nêu) → không chép mã từ repo này.
  Nếu chép thêm mã/icon nào ở vòng 2 phải cập nhật `herdapp/NOTICE` tương ứng.
- **Môi trường đo**: Linux, Node 22, `herdr-app 0.1.21`. Không có cửa sổ Herdr đang chạy (socket
  `~/.config/herdr-app/herdr-app.sock` connection refused) nên mọi kết luận dưới đây dựa trên mã
  nguồn, `gpui-kit.d.ts`, manual, `herdr-app check`, `node --test` và smoke render bằng stub — **chưa
  có kiểm thử click thật trên UI**.

## 0. Trạng thái vòng 1 và một lỗi đã sửa

Vòng 1 đã xong 5 nhóm: agent color marks, grouping agents (folder/prefix), filter agents + spaces,
PR status trên space row + switch `pr_status`, docs/license/test. Số test 3 mod: **135/135 pass**;
`check-shared.py` OK; `herdr-app check` pass 3 mod.

Trong lúc rà lại mã vòng 1 phát hiện một lỗi trùng tên trong `spaces-sidebar/main.js`: cờ focus của
ô filter spaces và `Set` `this.finding` của lượt quét stack tình cờ dùng chung một thuộc tính
(`this.finding`). Đã sửa: cờ filter đổi thành `this.filterFocused`, giữ nguyên
`this.finding = new Set()` (vì `compose.test.mjs` đọc `sidebar.finding.size`). Sau sửa: 135/135 test,
`herdr-app check`, `check-shared.py` và smoke spaces đều lại xanh.

## 1. Bảng ưu tiên ứng viên

Đánh giá theo: **Giá trị** với người dùng sidebar hằng ngày; **Công sức** S (≤ nửa ngày), M (1–2
ngày), L (nhiều ngày); **Rủi ro** (đụng dữ liệu Herdr/khả năng phá UI/khó test vì không có cửa sổ).

| Mã | Ý tưởng | Nguồn | Giá trị | Công sức | Rủi ro | Đề xuất |
|---|---|---|---|---|---|---|
| S1 | Sắp xếp spaces Manual / Recent / Name + nút sort ở header | better-sidebar `views/spaces.js` | Cao | M | Vừa–cao | **Đã triển khai (đợt 2a)** |
| A1 | Tách chi tiết Codex từ title (task sạch, model, effort, context %) + `sentenceCase` Antigravity | over9k `agent-name.js` | Vừa–cao | S | Thấp | **Đã triển khai (đợt 2a)** |
| S4 | PR status v2: override `branch.<branch>.herdr-pr`, đọc mọi remote, cache/backoff, lỗi rõ hơn | better-sidebar `git/pr-status.js` | Vừa | S–M | Thấp | **Đã triển khai (đợt 2a)** |
| S2 | Command next/prev space theo thứ tự đang vẽ (Alt+Up/Down tuỳ chọn) | falcon `main.js:step(by)` | Thấp–vừa (chỉ đáng sau S1) | S | Thấp–vừa (trùng phím) | **Đã triển khai (đợt 2b)** |
| S5 | "New conversation" trong menu space (knownAgents + `tab.new` có folder/tên) | adam `views/spaces.js` + mod shipped `new-menu` | Vừa | S–M | Vừa | **Đã triển khai (đợt 2b)** |
| A3 | Nhóm agent theo "main space" cho worktree | better-sidebar `publishParents` + `grouping` | Vừa | M | Vừa | **Đã triển khai (đợt 2b)** |
| S3 | Chọn nhiều space (Ctrl/Shift-click) + thao tác hàng loạt | over9k `multi/pick` | Vừa | M–L | Cao (đóng/mở nhiều space) | **Đã triển khai (đợt 2d)** |
| A4 | Chọn nhiều agent + thao tác hàng loạt (mark read, pin, close) | over9k `multi/pick` | Vừa | M | Vừa–cao | **Đã triển khai (đợt 2d)** |
| S6 | Badge dirty (uncommitted) trên project row | over9k `counts/gitCheck` | Vừa | M | Vừa (quét worktree) | **Đã triển khai (đợt 2d, opt-in, mặc định tắt)** |
| U1 | Thêm icon sort `grip-vertical.svg`, `arrow-down-a-z.svg` | better-sidebar `icons/` | — | S | Thấp | **Đã làm cùng S1** (Lucide ISC) |
| U2 | Nút sort trên header (mở popup 3 lựa chọn) | better-sidebar `sortMenu()` | — | S | Thấp | **Đã làm cùng S1** |
| S7 | Favicon cho space | ray `favicon.js` | Thấp | M | Vừa (mạng, ghi tệp) | Trì hoãn |
| A2 | Model/context cho Pi/Claude bằng đọc terminal/`hc read` hoặc file session | over9k `piFooter`, `claude-info.py` | Vừa | M–L | Cao (phụ thuộc ngoài, nặng) | Trì hoãn |
| S8 | Tô viền pane theo màu space (`colors.space_focus`) | falcon `store.js:tint()` | — | — | **Chưa xác minh trên 0.1.21** | **Không làm khi chưa có bằng chứng** |
| S9 | Folder tự động theo glob "where they work" | falcon `store.js` | Thấp | L | Vừa | Không ưu tiên (ta đã có folder thủ công) |
| S10 | Git issues/stars trên row | over9k `counts` | Thấp | M | Vừa (gh API, rate limit) | Không làm |
| S11 | Handoff / recap / cache cold / script session Claude | over9k, adam | Thấp | L | Cao | Không làm |
| U3 | Gộp block/footer/panel toggle của better-sidebar | better-sidebar `views/` | — | M | Vừa | **Không làm** (layout herdgate đã có footer/status/panel; riêng 2 tab Spaces/Agents đã làm ở U6) |
| U6 | Hai tab Spaces/Agents trong sidebar (shared `sidebar-tabs.js`, option `agents=tabs` mặc định) | better-sidebar `views/lists.js` | Cao | M | Vừa | **Đã triển khai (2026-12-23)** |
| U7 | Hiện tabs/terminal của space dưới mỗi space trong tab Spaces | better-sidebar `views/lists.js`, ray `agent-rows.js` | Vừa–cao | M | Vừa | **Đã triển khai (đợt 2c, opt-in, mặc định tắt)** |
| A6 | Chip lọc nhanh trạng thái agent (Needs you / Working / Done / Idle + count) | over9k `filterBar` | Vừa | S–M | Thấp | **Đã triển khai (đợt 2c)** |
| A7 | Chọn tên agent: tab hay terminal title | better-sidebar/adam `agent_name` | Thấp–vừa | S | Thấp | **Đã triển khai (đợt 2c, shared setting)** |
| B2 | Menu kết nối máy: Connect/Reconnect/Disconnect/Update hc/Forget + confirm | falcon `machines.js`, `menus.js` | Thấp–vừa | M | Vừa–cao | **Đã triển khai (đợt 2c)** (confirm bắt buộc, chạy `hc` qua terminal ẩn) |
| B3 | Glint trên tên agent working (opt-in, mặc định tắt) | adam `views/glint.js` / kanso `ui-glint.js` | Trang trí | S | Thấp | **Đã triển khai (opt-in, mặc định tắt)** |
| U4 | i18n (ray chỉ có tiếng Anh/Hàn) | ray `i18n/` | Thấp | L | Thấp | Trì hoãn |
| A5 | Sort "Tab order" / rail đánh số / màu máy | ray, falcon | Thấp | S | Thấp | Tuỳ chọn, không ưu tiên |

## 2. Nhóm Spaces Sidebar

### S1 — Sắp xếp spaces Manual / Recent / Name

**Nguồn**: better-sidebar `views/spaces.js`: `SPACE_SORTS` (manual `grip-vertical`, recent `clock`,
name `arrow-down-a-z`), `spaceSortOf()` đọc shared `spaces.sort`, `sorted(rows)`, `track(sp, now)` +
`since(w)` + `localStorage "spaces.changed"`, `sortMenu()`.

**Hiện trạng của ta**: thứ tự space nằm trong model folder + `space.move` để đồng bộ với Herdr; kéo
thả trong `spaces-sidebar/main.js` đổi thứ tự thật. Header `spaces-head` (cuối `render()` trong
`main.js`, khoảng dòng 1642) chỉ có `folder-new` và `space-new`. Kéo space hiện cũng là đường duy
nhất để đổi thứ tự.

**Dữ liệu/API sẵn có**: `TabInfo.changed_at` và `TabInfo.working_since` có trong `gpui-kit.d.ts`
0.1.21 (đã kiểm tra, dòng ~22488–22492). Icon `clock.svg` có sẵn trong
`mods/workspace-chrome`; thiếu `grip-vertical.svg`, `arrow-down-a-z.svg` (lấy từ better-sidebar
`icons/`, Apache-2.0, ghi vào NOTICE, hoặc tự vẽ SVG 14px).

**Thiết kế đề xuất**:
- Shared key `spaces.sort` = `manual` (mặc định) | `recent` | `name`. Sort **chỉ ở tầng hiển thị**:
  không gọi `space.move` khi không phải manual, để thứ tự thật của Herdr không bị xáo.
- Nhóm main + worktree (`row.tree === true`) đi liền nhau, sort theo khoá của dòng đầu nhóm như
  better-sidebar (`sorted()` gom nhóm theo cờ `tree`, tie giữ thứ tự Herdr).
- `name`: `localeCompare(..., undefined, { sensitivity: "base" })` để "alpha" = "Alpha".
- `recent`: `track()` quét `w.tabs`, trạng thái done ≈ idle, tab thấy lần đầu lấy
  `max(tab.changed_at, tab.working_since, 0)`; lưu `localStorage "spaces.changed"` dạng
  `{ [tabId]: { s, at } }`, dọn mục không còn list sau 30 ngày; `since(w)` = max `at` của các tab.
  Chỉ ghi localStorage khi có thay đổi.
- Đóng băng thứ tự khi đang giữ chuột (`this.pressed !== null`) để hàng dưới con trỏ không nhảy.
- **Kéo thả**: chỉ cho đổi thứ tự khi `manual` (better-sidebar: `const manual = spaceSortOf().id ===
  "manual"`). Thả vào folder header để chuyển folder vẫn giữ được ở mọi chế độ (không phải đổi thứ
  tự). Kéo giữa các folder/dòng khi đang sort khác: huỷ drop reorder, hiện như bình thường.
- `this.drawnOrder` (dùng cho `setAgentOrder`) và chỉ số `activeAt` phải lấy từ thứ tự đã sort,
  không lấy thứ tự model thô.
- **UI**: nút `space-sort` cạnh `space-new` (icon theo sort hiện tại, tooltip
  `Sort spaces: <label>`), bấm mở popup kiểu menu sẵn có của mod (thêm `kind: "sort"` trong
  `menu.js`, 3 dòng có check, chọn xong `setShared("spaces.sort", id)` + `closeOverlay`). Cũng có
  thể thêm mục "Sort spaces" vào menu chuột phải `root` cho dễ khám phá.

**Kiểm thử**: tách hàm thuần (ví dụ `sort-spaces.js`: `SPACE_SORTS`, `sortRows(rows, sortId, {since,
frozen})`, `changedState(prev, spaces, now)`) và viết test node: nhóm tree, tie, name không phân biệt
hoa thường, `recent` đọc timestamp, prune 30 ngày, đổi sort khi đang pressed. Test tích hợp với
`compose.test.mjs`/`ordering.test.mjs` để chắc `finding`/`listing` không đổi.

**Rủi ro chính**: sort khác thứ tự Herdr → các phím `space.next/prev` built-in (Cmd+Alt+] / [) đi theo
thứ tự Herdr, không theo thứ tự đang vẽ (xem S2). Worktree phải đi cùng main. `space.move` chỉ được
gọi ở manual.

### S4 — PR status v2

**Nguồn**: better-sidebar `git/pr-status.js`: `lookup(place)` đọc `git symbolic-ref`, đọc
`git config --get branch.<branch>.herdr-pr` dạng `owner/repo#N` (`gh pr view`), rồi mới `gh pr list`;
đọc **mọi** GitHub remote; `query()` cache 60s theo args; lỗi mạng giữ PR cũ nhưng không mang PR của
branch cũ sang branch mới (`isCurrent`, lưu `branch` trong entry).

**Hiện trạng của ta** (`spaces-sidebar/pr.js`): đã có `prAppearance` đầy đủ (merged/closed/draft/
Conflicts/Checks failed/Changes requested/Ready to merge/Open), `pickPrs` (lọc head repo, dedupe, ưu
tiên OPEN, tối đa 3), throttle 60s/place, lỗi giữ PR cũ + `error` trong tooltip, prune. `check()`
trong `main.js` (khoảng dòng 520–562) chỉ lấy **remote GitHub đầu tiên** (`githubRemote()`), không
có override `herdr-pr`, không cache kết quả `gh`, không chặn kết quả trễ khi branch vừa đổi (kết quả
được ghi theo key `[machine, top, branch]` nên không lẫn branch, nhưng vẫn có thể ghi đè bản mới
hơn của cùng key — hiện `busy` chặn gọi trùng nên rủi ro thấp).

**Đề xuất**:
- Thêm `lookup` hỗ trợ `branch.<branch>.herdr-pr` (`owner/repo#N`) trước khi đoán theo tên branch;
  validate regex như better-sidebar, không truyền remote lạ cho `gh`.
- Đọc mọi remote GitHub (`git config --get-regexp ...` đã có sẵn) thay vì chỉ remote đầu; truyền
  danh sách repo vào `refresh`/`lookup`.
- Cache `gh pr view/list` 60s theo tham số để tránh gọi trùng khi nhiều space cùng repo/branch.
- Hiện lỗi PR rõ hơn ngoài tooltip (dấu nhỏ cạnh badge khi `status.error` và vẫn còn `prs` cũ, hoặc
  tooltip đã đủ thì thêm `aria`/text phụ) — cân nhắc giữ hàng gọn.
- Nếu branch detached mà `herdr-pr` có gán thì vẫn hỏi được (better-sidebar tự đọc HEAD nên hỗ trợ;
  ta đang bỏ qua detached trong `refresh()`).

**Công sức S–M**, test `pr.test.mjs` thêm case override, nhiều remote, cache, detached + override.

### S2 — Next/Prev space theo thứ tự đang vẽ (tuỳ chọn)

**Nguồn**: falcon `main.js:step(by)` — lấy `shownOrder`, tìm space active, `(at + by +
order.length) % order.length`, `run("space.select", { id })`.

**Hiện trạng**: Herdr đã có lệnh `space.next`/`space.prev` (trong `herdapp/keys.json` global:
`cmd-alt-]` / `cmd-alt-[`), đi theo thứ tự Herdr. Khi sort ở S1 là manual, lệnh built-in đã đúng.
Chỉ khi S1 chọn `recent`/`name`, hoặc khi có filter/rail thu gọn, lệnh mod mới khác biệt.

**Đề xuất (chỉ làm cùng S1)**: thêm `command("next")`/`command("prev")` trong
`spaces-sidebar/main.js` (đã có sẵn `nextCommand()` loop ở dòng ~229), đi theo `drawnOrder` (hoặc
tập đang hiện khi filter) và `package.json`/`mod.json` palette "Next Space"/"Previous Space". Không
tự thêm `alt-up/alt-down` vào `keys.json` global vì repo đã dùng cho `pane.go`/mod khác
(`file-editor.line-up`, `project-search.older`); ai muốn thì tự bind vào section của mod.

### S5 — "New conversation" từ menu space

**Nguồn**: adam `views/spaces.js` (`knownAgents()` lọc `claude`/`cursor`, nút + mở popup
`adam-menu` kind `conversation`), rồi `run("tab.new", { space, folder, name, argv: [...prog.run,
"--resume", id] })`. Mod shipped `new-menu` đã có "Start an agent" + "Terminal" + "New space" +
"New worktree…" cho **space đang active**, `knownAgents({ on: machine })`, cache shared
`new-menu.agents`, `agent.run` và `agent.installed` (`~/.config/herdr-app/mods/new-menu/main.js`).

**Đề xuất**: thêm mục "New conversation…" trong menu space (kind `space` của `menu.js`) mở popup
liệt kê agent đã cài từ `knownAgents({ on: space.machine })`, click chạy
`run("tab.new", { space: id, folder: <cwd hoặc space.folder>, argv: agent.run })`. Như vậy dùng được
cho space **không active** và chọn được folder. Bỏ phần lịch sử/resume: adam phải đọc file session
Claude/Cursor bằng script PowerShell từng máy — không portable và nặng.

**Công sức S–M**, rủi ro vừa (thêm popup/keyboard/xử lý lỗi khi `knownAgents` chậm; cần test host
stub vì không có cửa sổ). Giá trị vừa vì `new-menu` đã phủ trường hợp cơ bản.

### S3 — Chọn nhiều space (Ctrl/Shift-click)

**Nguồn**: over9k `multi(e)` (shift/platform/control) + `pick(key, cx, e)` và menu hàng loạt.

**Đề xuất**: chỉ nên làm nếu cần thao tác hàng loạt (chuyển folder nhiều space, gán màu/icon, đóng
nhiều space). Cần: state `this.selected = new Set()`, Shift-click chọn dải theo `drawnOrder`,
Ctrl/Cmd-click toggle, click thường xoá chọn; menu chuột phải hiện "N spaces selected" + hành động.
Đóng nhiều space phải có xác nhận hoặc chỉ cho đóng space không có agent đang chạy.
**Công sức M–L, rủi ro cao** (phá vỡ mô hình 1 target của `menu.js`/`openOverlay` hiện tại, thao
tác phá huỷ). Để 2b/2c.

### S6 — Dirty (uncommitted) trên project row

**Nguồn**: over9k `gitCheck` chạy `git status` đếm dòng dirty (màu `ansi3`), click 2 lần mới push/pull.

**Lưu ý**: `spaces-sidebar/main.js` cố ý ghi chú "Ref-only reads avoid scanning the worktree or
waking its index watch" (khoảng dòng 527) — thêm `git status --porcelain` là quét worktree và có thể
đánh thức watch; trên repo lớn hoặc remote chậm sẽ tốn kém, phải throttle riêng và mặc định tắt
(switch trong Herdgate Settings). Chưa đề xuất làm ngay.

### S7 — Favicon cho space

**Nguồn**: ray `favicon.js` + `logo.js` + `logo-editor.js` (lấy favicon từ URL, lưu shared
`space.logos` + thư mục ảnh `ray-sidebar/logos`, `SIDE=128`).

**Hiện trạng**: `spaces-sidebar/appearance.js` + `menu.js` đã có **Color & Icon…** (màu, chữ/emoji,
bộ icon SVG rộng hơn ray, upload SVG/PNG/JPEG). Thiếu duy nhất nguồn ảnh tự động từ favicon. Cần
mạng (`curl`/HTTP), xử lý ảnh, dọn tệp cũ — giá trị thấp so với công sức/rủi ro. Trì hoãn.

### S8 — Viền pane theo màu space (`colors.space_focus`)

falcon `store.js:tint()` đọc `shared("space.colors")[activeSpace.id]` rồi ghi
`settings.json` → `colors.space_focus = "#hex"`.

**Kiểm chứng trên `herdr-app 0.1.21` hiện cài**:
- `strings herdr-app | grep -c "space_focus"` → **0**; tìm `space_` không thấy key này.
- Manual `~/.config/herdr-app/AGENTS.md` chỉ mô tả `colors` là override **tên màu theme** (ví dụ
  `{"accent":"#ff8800"}`), không có `space_focus`.
→ Tính năng này **chưa được xác minh** trên bản đang cài; nếu ghi key lạ vào `settings.json` có thể
bị bỏ qua (vô hại) hoặc bị coi là màu không tồn tại. **Không làm** cho đến khi Herdr công bố/hỗ
trợ, hoặc thử trong cửa sổ sống trước.

### S9, S10, S11 — không ưu tiên

- **S9 folder theo glob (falcon)**: tự phân loại space theo đường dẫn; ta đã có folder thủ công +
  kéo thả + `space.folders` shared. Phức tạp, dễ xung đột với thứ tự tay.
- **S10 issues/stars (over9k)**: thêm nhiều lệnh `gh`, giới hạn rate limit, giá trị thấp với sidebar.
- **S11 handoff/recap/cache-cold/claude-info**: phụ thuộc script ngoài, đọc file session từng OS,
  gửi prompt qua `hc send` — nặng, không portable, dễ gây bất ngờ cho người dùng.

## 3. Nhóm Agents Sidebar

### A1 — Tách chi tiết từ title (Codex, Antigravity)

**Nguồn**: over9k `agent-name.js`:
- `codexTitle(title)`: tách `" | "`, nhận `Context (\d+)% used` → `context`, `^(\S+)
  (none|minimal|low|medium|high|xhigh|max)$` → `model`/`effort`, bỏ UUID, ghép phần còn lại thành
  `task` sạch.
- `sentenceCase(s)`: title Antigravity viết Title Case → sentence case an toàn (chỉ đổi từ viết hoa
  đơn giản, giữ README/TASK.md/Objective-C).
- `agentTask(a, cwd)`: với title dạng `<app> - <name> - <folder>` (Pi, ...) lấy phần giữa; với
  Claude/Codex trả task; loại title chỉ là folder/address/tên program.

**Hiện trạng**: `agent-row.js` `title()`/`labelsOf()` (hai bản shared) trả nguyên `clean(title)` cho
Codex → hàng dài kiểu `Fix login | gpt-5.4 high | Context 12% used`, trong khi filter/tooltip cũng
dùng chuỗi đó. Tooltip row hiện chưa có model/effort/context.

**Đề xuất**:
- Thêm `agent-name.js` (bản shared, khai báo trong `check-shared.py` cho `mark-agents-unread` +
  `spaces-sidebar`) gồm `isCodex`, `codexTitle`, `sentenceCase`, `agentTask` (thuần, không đọc gì
  bên ngoài — bản quyền MIT over9k → thêm vào `NOTICE`).
- Trong `agent-row.js` `title()`: nếu là Codex thì dùng `codexTitle(l.title).task` khi có
  `model`/`context` (giữ fallback title đầy đủ nếu không parse được); Antigravity dùng
  `sentenceCase`.
- Truyền thêm chi tiết (model/effort/context) vào tooltip row (ví dụ thêm dòng
  `gpt-5.4 · high · Context 12%`) và có thể là hậu tố nhỏ cạnh `when` nếu hàng còn chỗ (cân nhắc
  tránh chật).
- `labelsOf`/`nameUnder`/filter sẽ tự sạch hơn nhờ title ngắn; test filter hiện có phải cập nhật
  fixture nếu dùng title Codex.

**Công sức S, rủi ro thấp** (thuần parser + test), tác động UI vừa–cao vì hàng agent gọn hơn và có
thêm tin hữu ích.

### A2 — Chi tiết cho Pi/Claude/Antigravity bằng dữ liệu ngoài

**Nguồn**: over9k `piFooter()` đoạn cuối terminal của Pi (`% / model • effort`), đọc bằng
`hc(["read", address, "--lines", "8"])`; `claude-info.py`/`agy-info.py` đọc file session/status.

**Lưu ý**: `herdr-app` không có API đọc nội dung terminal cho mod; over9k phải gọi CLI `hc` ngoài
(mod Herdr không đảm bảo có `hc` trong PATH trên mọi máy, nhất là remote/máy khác). Đọc file session
Claude/Cursor phụ thuộc định dạng nội bộ và OS. **Trì hoãn**; nếu làm thì tách thành helper tuỳ chọn
có gate cấu hình, không bật mặc định.

### A3 — Nhóm agent theo "main space" (worktree về với main)

**Nguồn**: better-sidebar: `spaces.js` `publishParents(sp, ps)` → `setShared("better-sidebar.space-
parents", { key: g.repo, label: main?.w.name || folder })`; `views/agents.js` `grouping()` với sort
`parent`; `groupInfo` gộp agent của worktree theo main.

**Hiện trạng**: `mark-agents-unread` có 4 sort: Priority, Grouped by space, Grouped by folder,
Grouped by prefix. Agent trong worktree nằm nhóm riêng theo space của worktree.

**Đề xuất**: `spaces-sidebar` đã có `this.git[key] = { repo, top, linked, .. }` và biết space nào
là worktree của main (cùng `repo`, `linked`); publish shared map `herdgate.space-parents` (hoặc
`agents.spaceParents`) `{[worktreeSpaceId]: { key: repoKey, label: mainSpaceName }}`. `grouping.js`
thêm sort "Grouped by main space" (`layers`/`branch` icon) gộp theo label chính; khi static/không có
map thì fallback về space name. Cần cẩn thận: main space có thể bị ẩn/filter/đổi tên → label có thể
mờ, theo dõi thay đổi; hai mod phải thống nhất key shared và test `check-shared` vẫn OK (không thêm
file shared mới nếu chỉ là logic thuần trong grouping.js).

**Công sức M, rủi ro vừa** (thay đổi dữ liệu shared giữa 2 mod, phải cập nhật cả 2 bản
`mark-agents-unread`? Chỉ `mark-agents-unread` có grouping; `spaces-sidebar` chỉ cần publish).

### A4 — Chọn nhiều agent (Ctrl/Shift-click)

Như S3 nhưng cho agent list: chọn nhiều để mark read/unread, pin/unpin, close idle. Thao tác nguy
hiểm ít hơn space (close chỉ pane idle) nhưng vẫn cần xác nhận cho "Close N". Công sức M, rủi ro
vừa–cao do menu popup hiện tại nhận 1 target. Để sau.

### A5 — Các mục nhỏ khác

- **Sort `Tab order`** (ray): agent đã có thứ tự theo space/tab/pane và sort Priority mặc định; thêm
  sort tab order chỉ hữu ích khi Priority đang xáo theo trạng thái, giá trị thấp.
- **Rail đánh số** (ray `line(id, n, ...)`) và **màu máy** (falcon): chỉ là trang trí, giá trị thấp.
- **Task/prompt cuối từ session** (adam `sessions.js: SESSIONS_KEY`, đọc file Claude/Cursor):
  không portable (PowerShell, định dạng session riêng), không làm.
- **Handoff/recap** (over9k): script ngoài + `hc send`, không làm.

## 4. Nhóm UI / trải nghiệm chung

- **U2 nút sort ở header Spaces** (kèm S1): đặt cạnh `space-new`, icon theo sort hiện tại, tooltip
  `Sort spaces: Manual/Recent/Name`; popup 3 dòng có check. Phù hợp mô hình menu popup của mod
  (không cần thêm framework).
- **U5 nhất quán tooltip/trạng thái**: PR badge đã có tooltip chi tiết + lỗi; cân nhắc thêm dấu cảnh
  báo nhỏ khi `error` (S4). Finder của 2 mod đã có `-clear` + Escape + câu "No agents/spaces match
  the filter."; nên rà focus border (lỗi `this.finding` vừa sửa) và thêm test render cho focus.
- **Rail thu gọn**: hiện rail dùng mark màu/chữ cái, PR badge compact; ray đánh số. Không ưu tiên.
- **U3**: phần gộp **block thành 2 tab Spaces/Agents** đã làm ở U6 (không gộp 2 mod làm một; xem mục 8),
  nhưng **không** làm footer Settings/Add machine, nút toggle panel của better-sidebar — layout
  `layouts/herdgate-mods.json` của herdgate đã có `sidebar-footer`, `herdgate-status`, panel và các block
  riêng.
- **U4 i18n**: ray chỉ có bản tiếng Anh + tiếng Hàn, toàn bộ chuỗi UI của ta đang tiếng Anh; làm
  i18n là việc lớn, chưa có yêu cầu. Trì hoãn.

## 5. Đề xuất chia đợt

**Đợt 2a (nhỏ, an toàn, nên làm trước)**:
1. **S1 + U1 + U2**: sort spaces Manual/Recent/Name, tracking Recent, nút sort + popup, 2 icon mới,
   test parser/sort; kéo thả chỉ ở manual.
2. **A1**: `agent-name.js` (Codex/Antigravity title), cập nhật `title()`+tooltip + test.
3. **S4**: PR v2 (`herdr-pr`, mọi remote, cache, detached + override) + test.

**Đợt 2b (vừa, cần quyết định thiết kế)**:
- S2 (next/prev theo thứ tự đang vẽ, palette command; bind Alt+Up/Down tuỳ người dùng).
- S5 ("New conversation…" cho space không active, dùng `knownAgents`).
- A3 (group theo main space, shared state 2 mod).
- (tuỳ chọn) A4/S3 multi-select.

**Đợt 2c (nhỏ, ưu tiên sau 2b; xem mục 9)**:
- A6 chip lọc nhanh trạng thái agent, A7 chọn tên agent tab/title.
- U7 tabs của space dưới mỗi space (tuỳ chọn, cần test kỹ drag/drop/filter).
- B2 machine connection menu (cân nhắc; có thao tác phá huỷ `hc machine rm`).

**Không làm / chờ**:
- S8 viền pane theo màu space (chờ Herdr hỗ trợ `space_focus`).
- S7 favicon, S9 folder glob, S10 issues/stars, S11 handoff/session, A2 metadata ngoài, U3 (footer/panel), U4.
- (S6 dirty đã làm ở đợt 2d dưới dạng opt-in tắt mặc định, throttle 60 s.)

## 6. Việc kiểm chứng còn thiếu

Không có cửa sổ Herdr sống trong phiên này nên chưa click thử: finder spaces/agents, PR badge +
Cmd/Ctrl-click, menu màu agent, sort folder/prefix, popup focus, nút sort spaces + popup, kéo thả
khi đang sort (frozen), gh thật cho PR v2, **và UI 2 tab** (click Spaces/Agents, tab bar <240 px, rail
<160 px khi `tabs`, đổi Settings → Look → Agents giữa `tabs`/`list`/`spaces`, kiểm `keep()` xoá 0 px khi
rời `tabs` và `layout.resize` không bị option binding chặn). Khi mở Herdr:
`herdr-app check packages/spaces-sidebar/mods/spaces-sidebar`,
`herdr-app check packages/mark-agents-unread/mods/mark-agents-unread`,
`herdr-app check packages/herdgate-settings/mods/herdgate-settings`;
`cd herdapp && node --test packages/spaces-sidebar/mods/spaces-sidebar/*.test.mjs
packages/mark-agents-unread/mods/mark-agents-unread/*.test.mjs
packages/herdgate-settings/mods/herdgate-settings/*.test.mjs`;
`python3 docs/check-shared.py`. Smoke stub `/tmp/smoke-*.mjs` (không commit) đã cập nhật cho menu/nút
sort và tooltip/chip Codex.

## 7. Kết quả triển khai đợt 2a (2026-12-23)

- **S1 + U1/U2** (`spaces-sidebar/sort-spaces.js`, `main.js`, `menu.js`): `spaces.sort` mặc định
  `manual`; `sortTree()` sort từng folder và từng dải space root, worktree đi cùng main; khi đang giữ
  chuột (`this.drag.kind === "space"`) dùng `this.sortFrozen.rank` để hàng không nhảy; `spaces.changed`
  lưu stamp tab, done ≈ idle, dọn tab mất >30 ngày khi có thay đổi. Không thêm mục sort vào menu
  chuột phải root (chỉ nút header + popup). Icon `grip-vertical.svg`/`arrow-down-a-z.svg` lấy từ
  better-sidebar (gốc Lucide ISC) → `LICENSE.lucide` + `NOTICE`. Không đổi thứ tự thật của Herdr:
  `space.move` vẫn theo model (Manual).
- **A1** (`agent-name.js` shared, `agent-row.js`): làm `tidy`, `isCodex`, `codexTitle`, `sentenceCase`
  (không làm `agentTask` theo cwd — `title()`/`clean()` hiện có đã lo phần lọc title đường dẫn/app);
  title chỉ UUID trả `{ task: "" }` để fallback; chip `%` ở cuối row và dòng tooltip
  `model effort · Context N%`; test `agent-name.test.mjs`, `agent-row.test.mjs`.
- **S4** (`pr.js`, `spaces-sidebar/main.js`): đọc mọi remote GitHub + binding `branch.<branch>.herdr-pr`
  (dòng cuối thắng, sai giá trị bỏ qua), `gh pr view` cho binding, `gh pr list` cho từng repo khi
  không binding (một repo lỗi không che repo khác), cache 60 s theo dòng lệnh, throttle 60 s/place,
  lỗi giữ PR cũ cùng branch. Binding dùng được trên `main`/`master`, **không** áp cho detached (git
  không có `branch.<name>` cho detached HEAD — `prBinding()` trả null). Khi PR bật, `check()` đọc
  thêm 2 lệnh `git config`; `prune()` giữ place có binding.
- **Kiểm chứng**: 148/148 test 3 mod pass; `check-shared.py` OK; `herdr-app check` 3 mod pass; smoke
  stub xác nhận nút/menu sort và tooltip/chip Codex. Docs: `NOTICE`, `AGENTS.md`,
  `docs/agents/{spaces-sidebar,agents-unread}.md`, `docs/{spaces-sidebar,unread-agents}.md`,
  `docs/specs/2026-12-23-sidebar-upgrades/README.md`.

## 8. UI hai tab Spaces | Agents (đã triển khai 2026-12-23)

- **Người dùng yêu cầu**: "nghiên cứu thêm xem có thể nâng cấp được những gì, và UI theo hướng 2 tab nha".
- **Đã làm**: option `agents` trong `layouts/herdgate-mods.json` thêm `tabs` ("Second tab") làm mặc định,
  giữ `list` và `spaces`; set `tabs` chỉ `min: 0` + bỏ divider để `layout.resize` hợp lệ trên Herdr 0.1.21.
  `sidebar-tabs.js` shared (copy y hệt 2 mod, khai báo `docs/check-shared.py`) lo tab bar, shared
  `sidebar.tab`, `wanted()/plan()/apply()/pick()/keep()`; hai mod gọi `keep()` và ẩn list không active
  bằng `px: 0` (vẫn shown để commands/next-attention/unread/pins chạy). Tab bar kiểu better-sidebar
  (Apache-2.0, ghi `NOTICE`): tab Agents có count/tooltip needs you; <240 px nút hành động xuống hàng 2;
  rail <160 px không tab bar, 2 block weight 1. Chi tiết kiến trúc ở README mục 4.
- **Kiểm chứng**: 155/155 test 3 mod (thêm 4 test cho `pick`/`keep`/reset khi rời `tabs`), full suite
  1008 test → 987 pass, 2 fail có sẵn (`machine-stats`), 19 skipped; root `test/mods.test.ts` 31/31;
  `check-shared.py` OK; `herdr-app check` 3 mod pass; smoke stub 2 mod xác nhận tab bar rộng/narrow/rail,
  click ghi `sidebar.tab`, list không active trả rỗng; `git diff --check` + UTF-8 sạch. Chưa click UI thật
  vì không có cửa sổ Herdr.

## 9. Nghiên cứu bổ sung: còn nâng cấp được gì (sau 2 tab)

Đã rà lại 5 repo sau khi có tabs/filter/sort/PR/color/grouping/A1. Các ứng viên **không trùng** những gì
đã làm, kèm mã nguồn tham chiếu, API Herdr đã kiểm chứng và đề xuất:

### 9.1 U7 — Tabs/terminal của space dưới mỗi space (better-sidebar, ray) — *tuỳ chọn*

- **Nguồn**: better-sidebar `views/lists.js` (`under()` duyệt `w.tabs`, tab nào có agent thì vẽ agent,
  tab không có agent vẽ `tabRow()` với `Rail` tree lines; `shownTab = focused()?.tab`; space đang focus ẩn
  highlight để hàng con sáng) và ray `agent-rows.js` (`terms` = pane terminal không phải agent, theo
  `space.tabs`). README better-sidebar: "Spaces: ... each space's tabs beneath it in order, joined by
  tree lines ... Clicking one opens it; pinned agents above every space".
- **Hiện trạng của ta**: `spaces-sidebar` đã có `spaces()[].tabs` (`{id,name,named,...}`), `panes()` có
  pane, `run("tab.select", { id })` (Herdr `commands.rs:54`) và `run("tab.select", { index })`; tab bar
  `tabs-names` đã vẽ tên tab. Sidebar hiện chỉ có tiêu đề space, agent/container; không liệt kê tab thường
  (terminal shell) của space. Chế độ `spaces` chỉ đưa agent row xuống dưới space.
- **Đề xuất**: thêm option layout (hoặc shared setting) **tắt mặc định** `space_tabs`: `off` | `tabs` |
  `tabs+terminals` — hoặc chỉ làm trong tab **Spaces** khi option `agents=tabs`. Mỗi space hiện các tab
  (tên tab như `tabs-names`, chương trình/agent bên phải nhẹ), click gọi `run("tab.select", { id })`
  (kèm `space.select` nếu space khác), highlight tab đang focus; giữ tree line + indent, không phá
  drag/drop space, filter spaces và `activeAt` scroll. Nếu làm cả terminal thường như ray thì cần map
  `panes()` theo tab/pane, tránh trùng agent pane.
- **Giá trị** vừa–cao (nhất là khi mỗi space nhiều tab); **công sức M**; **rủi ro vừa** (mật độ UI,
  scroll index, worktree/nesting, drag handlers); nên opt-in và có test render/ordering.

### 9.2 A6 — Chip lọc nhanh trạng thái trên Agents tab (over9k) — *nên làm*

- **Nguồn**: over9k `main.js:2369` `filterBar()`: chip `All` + `Agents` có **count**, chip bấm lần nữa để
  quay lại All; toggle `Space`/`Status` (`agentsBy`, localStorage `agents.by`) để nhóm theo state hoặc
  space; màu dot theo state.
- **Hiện trạng của ta**: đã có query text (`filter.js`), sort Priority (section Needs you/Done/Working/Idle
  có count), sort Grouped by space/folder/prefix; tab Agents có badge count/tooltip needs you. Thiếu một
  **lọc nhanh một click** kiểu "chỉ xem Needs you / Working / Idle" mà không phải gõ query hay gập section.
- **Đề xuất**: hàng chip nhỏ ngay dưới tab bar/heading ở Agents (không thay sort): `All` (mặc định),
  `Needs you N`, `Working N`, `Idle N` (hoặc `Done` gộp unread) — click chip bật/tắt lọc, lưu shared
  `agents.filter.status` hoặc localStorage `agents.statusFilter`; chip nào 0 ẩn/disable; dùng chung logic
  với filter hiện có (lọc trước grouping, count trên chip tính từ danh sách gốc chưa lọc hoặc có query
  theo thiết kế, cần ghi rõ trong docs). **Không** chép toggle Space/Status vì đã có sort Grouped by
  space / Priority.
- **Giá trị** vừa; **công sức S–M**; **rủi ro thấp**; cần test `filter` + count + ẩn chip ở rail/narrow.

### 9.3 A7 — Chọn tên agent: tab hay terminal title (better-sidebar, adam) — *nhỏ, nên làm nếu muốn cấu hình*

- **Nguồn**: better-sidebar `settings.agent_name` (`"tab"` mặc định | `"title"`, schema `mod.schema.json`);
  adam `defaults.js:9`, `views/agents.js:772-779` (`nameBy === "title" ? clean(a.title) || tab : tab`).
- **Hiện trạng của ta**: `title(tab, l)` trong `agent-row.js` ưu tiên tên tab đã đặt tên (`tab.named`),
  nếu không có mới lấy live title đã tách Codex/Antigravity (`agent-name.js`). Tức mặc định đã giống
  `"tab"`; người dùng nào đặt tên tab để trang trí nhưng muốn thấy task live của agent sẽ không đổi được.
- **Đề xuất**: shared `agents.name_by` = `"tab"` (mặc định) | `"title"`, xử lý trong `title()` (khi
  `"title"` ưu tiên `plainTitle`/`codexTitle`/`sentenceCase` trước, fallback tab); thêm vào
  Herdgate Settings (một hàng "Agent names" trong Features? hoặc section Sidebar mới) hoặc chỉ shared key
  không UI. Cần đảm bảo `labelsOf` / `nameUnder` / filter / hide-names dùng cùng tên đã chọn.
- **Giá trị** thấp–vừa; **công sức S**; **rủi ro thấp**; test `agent-name`/`agent-row` thêm case.

### 9.4 A3 — Nhóm agent theo main space cho worktree (better-sidebar) — *đợt 2b, giá trị cao*

- **Nguồn**: better-sidebar `views/spaces.js` `publishParents()` + `views/agents.js` grouping "main space".
  README: worktree agents gộp dưới main checkout; worktree chưa mở main thì gộp theo folder repo.
- **Hiện trạng**: `spaces-sidebar` đã biết worktree qua `this.git[key]` (`repo`, `top`, `linked`); agent
  list có sort Grouped by space/folder/prefix nhưng agent của worktree nằm nhóm worktree riêng.
- **Đề xuất**: `spaces-sidebar` publish shared map `agents.spaceParents` (`{[worktreeSpaceId]:
  { key: repoKey, label: mainSpaceName || folderName }}`), cập nhật khi `arrange()`/`due()` biết git;
  `grouping.js` thêm sort "Grouped by main space" (label main, fallback tên space); prune khi space đóng;
  test mapping + grouping; lưu ý 2 mod dùng key shared thống nhất, hide-names băm label.

### 9.5 S2 + S5 + B2 + B3 — các mục đã bàn hoặc cân nhắc

- **S2** next/prev space theo `drawnOrder` và **S5** "New conversation…" vẫn là hai việc đợt 2b rõ ràng
  nhất (xem mục S2/S5; S5 dùng `knownAgents({ on })` + `run("tab.new", { space, folder, argv: agent.run })`
  như mod shipped `new-menu`; chỉ làm new, bỏ resume lịch sử).
- **B2 — Machine connection menu** (falcon `machines.js`, `menus.js:147-211`): thêm trang/menu cho header
  máy: Reconnect (đã có cho rebuilt), Connect (khi đã disconnect), Disconnect / Update hc / Forget — chạy
  `hc` qua terminal ẩn cho lệnh hỏi mật khẩu/mã (`hc run --bg` + `hc wait` + `hc get`, như falcon
  `asking()`), lưu `DISCONNECTED` để connect lại, confirm trước `hc machine rm`/forget. Ta **đã có**
  rebuilt Connect, login note + Copy (`hc machine login <m>`), cảnh báo `keeps_running_after_logout` và
  nút `+` theo máy; thiếu Update hc/Disconnect/Forget (đang nằm ở Herdr Settings → Machines/machine-add).
  **Giá trị thấp–vừa, công sức M, rủi ro vừa–cao** (thao tác phá huỷ kết nối, cần confirm/password) → để
  sau, không vội.
- **B3 — Glint/typography polish**: adam `views/glint.js` ghi adapted from kanso `ui-glint.js` Apache-2.0
  (**không** chỉ MIT của adam; nếu chép phải thêm NOTICE kanso), animation chữ khi agent working dùng
  `.loop("left", ...)` (gpui-kit 0.1.21 có `.loop`, ta đã dùng trong `agent-usage`); chỉ là trang trí, có
  thể gây phân tâm/CPU nhẹ → **không ưu tiên**, nếu làm thì opt-in và có shared toggle.
- **Ngược lại, không nên làm**: `sessions.js`/lịch sử Claude/Cursor bằng PowerShell (adam, không portable;
  đọc prompt lịch sử nặng/privacy); push/pull/dirty/issues/stars trên space row kiểu over9k (S6 quét
  worktree, S10 rate limit, thao tác ghi git — rủi ro, cần opt-in riêng); parked projects/closed rows của
  over9k (khái niệm mới, làm rối mô hình spaces); badge/handoff/recap/terminal reading (A2/S11); favicon
  S7; folder glob S9; viền pane S8 (chưa có API 0.1.21); i18n U4; thay Herdgate Settings bằng `mod.json`
  settings schema (better-sidebar/ADAM làm vì họ không có Settings mod; ta đã có Herdgate Settings +
  shared keys nên `mod.schema.json` không cần).


## 10. Kết quả triển khai đợt 2b/2c (2026-12-23)

- **A6 — chip lọc nhanh trạng thái** (`mark-agents-unread/status-filter.js`, `status-filter.test.mjs`,
  `main.js`): shared `agents.filter.status` (`""` | `blocked` | `done` | `working` | `idle`); `CHIPS`
  All/Needs you/Done/Working/Idle; `counts()` đếm trên list đã lọc query trước khi lọc status;
  `filter()` lọc trước grouping; `statusBar()` dưới tab bar/heading (`ag-status`, `ag-status-*`), chip
  0 ẩn trừ khi đang active, click chip active/All để xoá, ẩn ở rail (<160) và sidebar <240; empty state
  và heading count theo list đã lọc. Test `status-filter.test.mjs` + smoke agents.
- **A7 + B3 — tên agent và glint** (`agent-row.js` shared, `glint.js` shared mới,
  `herdgate-settings/main.js`): shared `agents.name_by` (`"tab"` mặc định | `"title"`; live title ưu tiên
  khi hợp lệ, fallback tab), shared `agents.glint` (mặc định tắt; chỉ row `working`); `glint.js` 3 cửa sổ
  highlight trượt ngược chiều dùng `.loop("left", ...)`, nhịp theo seed; copy y hệt 2 mod, khai báo
  `docs/check-shared.py`; Herdgate Settings → Features thêm **Agent names** và **Glint on working
  agents**; test `agent-row.test.mjs`, `settings.test.mjs`. NOTICE thêm adam MIT + kanso Apache-2.0;
  `LICENSE.adam` đã có ở cả 2 mod.
- **S2 — next/prev space theo thứ tự đang vẽ** (`spaces-sidebar/main.js` `drawOrderOf()`/`stepSpace()`,
  `mod.json` palette): `visibleOrder` = thứ tự thực sự vẽ (theo máy, subfolder trước space, bỏ folder
  gập/space filter, worktree sau main); command `spaces-sidebar.next`/`spaces-sidebar.prev` cuộn vòng,
  active bị ẩn → space đầu/cuối; `visibleOrder` rỗng (filter ẩn hết) không làm gì; không bind
  `alt-up/down` hay đè phím Herdr. Test `ordering.test.mjs`.
- **S5 — New conversation…** (`spaces-sidebar/menu.js`, `space-menu.test.mjs`): mục menu space mở popup
  `conversation`, đọc cache shared `new-menu.agents` rồi `knownAgents({ on })`, hiện agent đã cài trước
  (agent chưa cài tối đa 2 dòng disabled, lỗi hiện "Could not check installed agents"), click chạy
  `run("tab.new", { space, folder, argv: agent.run })`; icon svg/image đúng kiểu `new-menu`.
- **A3 — Grouped by main space** (`spaces-sidebar/main.js` `publishParents()`,
  `mark-agents-unread/grouping.js`, `main.js`): shared `agents.spaceParents` =
  `{ [spaceId]: { key: repo, label: mainSpaceName || repoFolderName } }`, published khi `arrange()` (không
  ghi lại nếu không đổi, prune space đóng); sort `parent` (`Grouped by main space`, icon `git-branch`)
  gom theo `repo-<key>` với `parentOf` fallback space name; query theo parent label; hide-names alias
  `repo-*` bằng `alias.project`. Test `ordering.test.mjs`, `grouping.test.mjs`.
- **U7 — Space tabs dưới mỗi space** (`spaces-sidebar/space-tabs.js`, `space-tabs.test.mjs`,
  `main.js`, `layouts/herdgate-mods.json`): option `space_tabs` = `off` (mặc định) | `tabs` | `terminals`;
  row tab (icon chương trình dẫn đầu, tên tab, program nếu khác, click `space.select` + `tab.select`,
  highlight tab focus) và row terminal thường (icon terminal, title/program, folder, tooltip cwd, click
  `pane.focus`); bỏ pane mod/agent; khi **Under their spaces** bỏ tab row của tab đã có agent row; row
  bọc qua `underRow()` để giữ drag/drop/reveal; không vẽ ở rail; hide-names dùng `alias.label/path`.
  Smoke spaces xác nhận cả `tabs` và `terminals`.
- **B2 — Machine connection menu** (`spaces-sidebar/menu.js`, `main.js`, `space-menu.test.mjs`,
  `machine-actions.test.mjs`): root menu trên header máy (target `{ machine, info }`) có section
  **Machine**: disconnected → Connect + Remove from the sidebar (`drop`); kết nối → Reconnect (hoặc Connect
  `rebuilt`), Disconnect… (chỉ khi có `target && !via`), Update hc there, Forget…; Disconnect/Forget mở
  popup `confirm` (Cancel không đổi gì). Popup chỉ để request shared `spaces-sidebar.machine-ask`; sidebar
  xử lý trong `render()`/`machineAction()`: Connect/Disconnect nhớ `{ target, session, via }` trong
  localStorage `machines.disconnected` (restore nếu `hc machine rm` fail), `hcAsk()` chạy lệnh có thể hỏi
  mật khẩu/mã trong terminal ẩn (`hc run --json --bg`, `wait`, `get --json`; còn `live` → `terminal.peek`
  + notify), `reportHcAsk()`, một action/máy (`machineBusy` hiện trên header), `refreshMachines()` xoá
  record khi máy được list lại. Không chép mã falcon (repo không LICENSE): chỉ theo mô thức tương tác và
  dạng lệnh `hc`, đã ghi rõ trong NOTICE.
- **Kiểm chứng**: `python3 docs/check-shared.py` OK; `herdr-app check` 3 mod (và `machine-stats`) pass;
  **169/169** test 3 mod pass; full mod suite **1022 test → 1001 pass, 2 fail có sẵn (`machine-stats`), 19
  skipped**; root `test/mods.test.ts` **31/31**; smoke `/tmp/smoke-spaces.mjs` và
  `/tmp/smoke-agents.mjs` pass (thêm space tabs, status chip, parent grouping, machine connect/drop);
  `git diff --check` + UTF-8 sạch. Chưa click UI thật (không có cửa sổ Herdr) và chưa chạy `hc machine`
  thật. Khi ghi mục 10 còn để S3/A4 multi-select và các mục để sau/không làm S6–S11, A2, U3, U4;
  đợt 2d (mục 11) đã làm nốt S3/A4 và S6.


## 11. Kết quả triển khai đợt 2d (2026-12-23): S3/A4 multi-select và S6 dirty

Theo yêu cầu "làm tiếp các mục chưa làm", đã triển khai nốt hai mục còn khả thi trong bảng:
multi-select S3/A4 (trước đây để tuỳ chọn vì rủi ro cao) và dirty status S6 (opt-in, mặc định tắt).

- **Multi-select shared** (`multi-select.js`, copy y hệt ở cả 2 mod, thêm vào `docs/check-shared.py`):
  `multi(e)` nhận Shift / Cmd-Meta (`platform`) / Ctrl; `pickSelection(selected, anchor, order, id, e)`
  trả `{ selected, anchor }` mới (Shift chọn dải theo thứ tự đang vẽ, không giữ Cmd/Ctrl thì thay dải cũ;
  Cmd/Ctrl toggle một dòng và đổi anchor; plain click caller tự xoá); `pruneSelection(selected, ids)`
  bỏ id đã đóng. Test `multi-select.test.mjs` (trong `mark-agents-unread`).
- **A4 — Agents** (`mark-agents-unread/main.js`, `agent-row.js`, `agent-menu.js`, `agent-pins.js`):
  - `this.selected` + `this.selectionAnchor` + `this.visibleOrder` (thứ tự list cuối cùng sau filter/status/grouping,
    trước khi vẽ); `render()` prune theo `agents()`; `pickAgent()` xử lý Cmd/Ctrl/Shift, plain click xoá chọn
    và `pane.focus`; rail cũng dùng `pickAgent()`; row truyền `selected`/`onClick` vào `agentRow()` shared
    (tint `t.selected`).
  - Chuột phải row đang được chọn (>1) gọi `openAgentMenu(MOD, a, [...this.selected])` → popup
    `agentMenu.selection`; `agent-menu.js` `bulkRows()` chỉ hiện hành động áp dụng được: **Mark N as read**,
    **Mark N idle as unread**, **Pin N**, **Unpin N**, **Close N idle agent(s)** (bỏ agent pinned; nút close
    có `confirm` bắt buộc bấm lần 2, hiện "Click again"; `AgentMenu.armed` reset khi đổi phím). `agent-pins.js`
    thêm `setPinned(list, pinned)` ghi một lần shared `agents.pendingPins` cho các agent đổi trạng thái.
  - Test `agent-menu.test.mjs`, `agent-pins` (`pins.test.mjs`), smoke agents.
- **S3 — Spaces** (`spaces-sidebar/main.js`, `menu.js`):
  - `this.selected`/`this.selectionAnchor`; `grouped()` đã có `this.visibleOrder`; `render()` prune theo `spaces()`;
    `pickSpace()` xử lý modifier; `row()` highlight `picked`, mouse-down modifier không bắt đầu kéo,
    mouse-up modifier chọn thay vì `release()`, plain click xoá chọn rồi `space.select`; giữ nguyên drag/drop.
  - Chuột phải row đang chọn (>1) mở `menu("selection", { ids })`: tiêu đề "N spaces selected"; **Move to top level**
    nếu có space trong folder; danh sách folder của (các) máy của selection (**chỉ move space cùng máy**, label
    kèm máy khi selection trộn máy); quick **Color**/**Icon** áp cho mọi space; **Close N spaces…** mở popup
    `confirm` target `{ kind: "close-spaces", ids }`, chỉ bấm lần 2 mới chạy `space.close` từng space.
  - Test `space-menu.test.mjs` (selection rows, move đúng máy, recolor, confirm close), smoke spaces.
- **S6 — Dirty status** (`spaces-sidebar/dirty.js`, `main.js`, `herdgate-settings/main.js`):
  - Shared `herdgate.features.space_dirty` (mặc định **tắt**, chỉ bật khi `=== true`). Herdgate Settings → Features
    thêm hàng **Dirty status in Spaces** (toggle đảo trạng thái, available khi có `spaces-sidebar`), test
    `settings.test.mjs`.
  - Khi tắt, `check()` không gọi thêm lệnh nào. Khi bật, `check()` chạy song song `git status --porcelain`
    tối đa mỗi `DIRTY_EVERY = 60 s` cho mỗi place (`this.dirtyAt[key]`), đếm dòng bằng `dirty.count()`, lưu
    `git[key].dirty`; `due()` chỉ thêm place có `git` khi window active và `dirtyAt` quá hạn; prune
    `dirtyAt` khi place đóng. `gitTail()` vẽ `●` màu `ansi3` (`dirty-<space>`) sau ahead/behind, tooltip
    `N uncommitted file(s)`; tắt switch thì ẩn dot mà không cần refresh.
  - Test `dirty.test.mjs` (helper thuần + `check()` tắt/ghi/không quét lại trong 60 s/quét lại sau 60 s),
    smoke spaces.
- **Docs/giấy phép**: `herdapp/NOTICE` ghi multi-select + dirty theo mô thức herdr-over9k (MIT, đã có
  `LICENSE.over9k` ở cả 2 mod); `herdapp/AGENTS.md` thêm `multi-select.js` vào danh sách file shared;
  cập nhật `docs/agents/{spaces-sidebar,agents-unread,herdgate-settings}.md`,
  `docs/{spaces-sidebar,unread-agents,herdgate-settings}.md`, file này và research doc.
- **Kiểm chứng**: chạy lại `check-shared.py`, `node --check`, `herdr-app check` các mod, full mod test
  suite, `test/mods.test.ts`, smoke `/tmp/smoke-spaces.mjs` + `/tmp/smoke-agents.mjs`, `git diff --check`
  (xem mục 6.2 của spec README và báo cáo cuối phiên). Vẫn **chưa click UI thật** vì không có cửa sổ Herdr đang chạy; chưa chạy
  `git status` thật qua UI (chỉ stub `exec`).
- **Không làm tiếp**: S7 favicon (mạng/ghi tệp, giá trị thấp), S8 `space_focus` (không có trong Herdr
  0.1.21), S9 folder glob, S10 issues/stars, S11 handoff/session, A2 metadata ngoài, U3 footer/panel
  (đã có layout + U6), U4 i18n; A5 sort Tab order chỉ là tuỳ chọn thấp.
