# Nâng cấp Spaces Sidebar và Agents Sidebar (từ 5 repo tham khảo)

Viết 2026-12-23. Ghi lại các nâng cấp đã làm cho `herdapp`'s `spaces-sidebar` và `mark-agents-unread`
(Agents Sidebar), đối chiếu 5 repo tham khảo, cùng danh sách việc có thể làm tiếp.

## 1. Nguồn tham khảo

| Repo | Mod | Giấy phép | Đã học |
|---|---|---|---|
| https://github.com/munza/herdr-mods/tree/main/better-sidebar | better-sidebar | Apache-2.0 (© 2026 Tawsif Aqib) | PR status + icon/mở bằng Cmd/Ctrl-click, grouping theo prefix & main space, sort spaces (Manual/Recent/Name), branch.<branch>.herdr-pr override, stale/PR unavailable, settings agent_name, thanh 2 tab Spaces/Agents |
| https://github.com/herunan/herdr-over9k/tree/main/over9k-sidebar | over9k-sidebar | MIT | Bộ lọc All/Agents, chi tiết agent (model, effort, context %, thời gian từ trả lời cuối), việc agent đã start (subagent, background command, scheduled prompt), project rows có GitHub mark, uncommitted, ahead/behind, issue/star, multi-select Ctrl/Shift-click, handoff |
| https://github.com/HugoFMiranda/herdr-falconherd/tree/main/falcon-sidebar | falcon-sidebar | (không rõ license) | Folders theo "where they work" (glob) lưu JSON trên máy, Alt+Up/Down chuyển space, viền pane theo màu space |
| https://github.com/speardragon/herdr-ray/tree/main/ray-sidebar | ray-sidebar | MIT (© 2026 speardragon) | Agent color marks 8 màu, logo/favicon cho space, plain terminals dưới space, tab nhiều pane vẽ dạng hộp, sort Priority/Tab order cho agents, rail theo số, i18n |
| https://github.com/adembilge/herdr-adam/tree/main/sidebar | adam-sidebar | MIT (© 2026 adembilge) | PR status, space tô màu theo PR, task/prompt cuối của agent từ session, menu space tạo conversation mới (Claude/Cursor/...), PRStatusObserver |

Clone đã khảo sát ở `/tmp/refs/{herdr-mods,herdr-over9k,herdr-falconherd,herdr-ray,herdr-adam}`.

## 2. Đã làm trong đợt này

### 2.1 Agent color marks (từ ray-sidebar)
- `agent-colors.js`: `PALETTE` 8 màu, shared `agent.colors` theo terminal address, `setColor()` prune address
  đã đóng, `null` xoá màu, `tint()` nền `#rrggbb26` / `#rrggbb47` khi focused.
- `agent-color-menu.js`, `color.svg`: popup chọn màu; Escape đóng; click đổi màu và đóng.
- `agent-row.js`: hover hiện swatch `color-<address>`; row có màu được tô nền.
- `agent-menu.js`: **Mark with a color… / Change color…**.
- Cả `mark-agents-unread` và `spaces-sidebar` dùng chung (kể cả khi agent ở dưới space).

### 2.2 Grouping agents (từ better-sidebar)
- `mark-agents-unread/grouping.js`:
  - **Grouped by folder**: đọc `space.folders` + `space.folders.parents`, tên tổ tiên trước (`Work / Clients`),
    bỏ parent khác machine, chống cycle.
  - **Grouped by prefix**: regex `PR-12`, `INS-4`, `PLAT-work`, cả sau `feature/INS-4`; `No prefix` cuối.
- Thêm 2 mục sort, icon `tag.svg`; hide-names băm folder/prefix qua `alias`.

### 2.3 Filter agents & spaces (từ falcon/better-sidebar/ray)
- `filter.js` shared: `tokens()` tách từ, `matches()` AND không phân biệt hoa thường.
- Agents: **Filter agents** (`ag-find`, `ag-find-clear`), Escape xoá query/blur, đếm heading/“need(s) you”
  theo danh sách lọc, “No agents match the filter.”.
- Spaces: `space-filter.js` + **Filter spaces** (`spaces-find`), lọc theo tên/repo/branch **như đang vẽ**
  (hide-names chỉ khớp tên giả), giữ folder/worktree liên quan, ẩn machine rỗng, `spaces-no-match`.
- **Sửa rò rỉ hide-names** ở cả hai filter.

### 2.4 PR status trên space row (từ better-sidebar + adam)
- `pr.js`: chỉ GitHub.com (https/git@/ssh), bỏ main/master/detached, `gh pr list ... --state all --limit 100`,
  throttle 60s/place, timeout 20s, chọn PR trùng branch/repo, dedupe, mới nhất trước, ưu tiên OPEN, tối đa 3;
  lỗi giữ PR cũ + `error`.
- `prBadge()`: icon `pr.svg`, `pr-merged.svg`, `pr-closed.svg`, `pr-draft.svg`; `#number` (`✓` khi ready),
  `+N`; tooltip repo#num, title, URL, lỗi refresh, PR khác.
- Cmd-click (macOS) / Ctrl-click mở `cx.open_url`; click thường vẫn chọn space.
- `check()` thêm `git config --get-regexp "^remote\..*\.url$"` khi bật PR; `due()` prune.

### 2.5 Herdgate Settings
- Switch **Pull requests in Spaces** (`pr_status`, mặc định on), chỉ hiện khi có `spaces-sidebar`.

### 2.6 Docs & giấy phép
- Cập nhật `herdapp/AGENTS.md`, `herdapp/NOTICE`, `herdapp/docs/agents/{spaces-sidebar,agents-unread,herdgate-settings}.md`,
  user docs `herdapp/docs/{spaces-sidebar,unread-agents,herdgate-settings}.md`, `herdapp/docs/check-shared.py`.
- Thêm `LICENSE.ray-sidebar` (cả 2 mod), `LICENSE.adam` (`spaces-sidebar`).

### 2.7 Kiểm tra
- `python3 docs/check-shared.py`: OK.
- `herdr-app check` cho 3 mod: pass.
- 135 test của 3 mod pass; full suite 956 test → 935 pass, 2 fail có sẵn (`machine-stats`), 19 skipped.
- Smoke render bằng stub host xác nhận finder/filter/PR badge/color menu/grouping; đã sửa lỗi shadow `pr`
  trong `prBadge`.
- Sửa lỗi trùng tên `this.finding` trong `spaces-sidebar/main.js` (cờ focus filter đổi thành
  `this.filterFocused`, giữ `this.finding = new Set()` cho stack scan); sau sửa test/check/smoke lại xanh.

## 3. Vòng 2 — đợt 2a đã triển khai (2026-12-23)

Phân tích chi tiết các ứng viên (và các mục còn lại cho đợt 2b/2c, mục không nên làm) ở
`docs/research/2026-12-23-sidebar-upgrades-candidates.md`. Đợt 2a gồm S1 + U1/U2, A1, S4:

### 3.1 Sort spaces (S1 + U1 + U2, từ better-sidebar)
- `spaces-sidebar/sort-spaces.js`: shared `spaces.sort` = `manual` (mặc định) / `recent` / `name`;
  `trackChanged()` lưu localStorage `spaces.changed` (`{ [tabId]: { s, at } }`), done ≈ idle, tab
  mới lấy `max(changed_at, working_since, 0)`, dọn tab mất quá 30 ngày khi có thay đổi; `sinceOf()`;
  `sortTree()` sort từng folder + từng dải space ở root, worktree đi cùng main (Name theo tên main,
  Recent theo stamp mới nhất của cả nhóm), so tên `localeCompare` base, tie giữ thứ tự model;
  tham số `frozen` giữ thứ tự khi đang giữ chuột.
- `spaces-sidebar/main.js`: `this.changed`, `track()` trong `checkNew()`, `since()`, `manualSort()`;
  `grouped()` sort khi khác manual và dựng lại `drawnOrder` theo thứ tự đã vẽ (setAgentOrder /
  `activeAt` khớp); kéo thả chỉ đổi thứ tự ở Manual, thả vào folder header vẫn chuyển folder; thứ tự
  khi đang giữ chuột được giữ (`sortFrozen`). Không đổi cách ghi `space.move`: thứ tự thật vẫn ở
  model (Manual).
- Nút `space-sort` cạnh `+` (icon theo sort hiện tại, tooltip `Sort spaces: <label>`), popup
  `menu("sort")` trong `menu.js` (3 dòng có dấu check), icon `grip-vertical.svg`,
  `arrow-down-a-z.svg` (Lucide, ISC — `LICENSE.lucide`), `clock` từ workspace-chrome; `modIcon()` /
  `OWN_ICONS`.
- Test `sort-spaces.test.mjs` (lựa chọn sort, sort cây, frozen order, stamp/prune gần đây).

### 3.2 Tách chi tiết title agent (A1, từ over9k)
- `agent-name.js` (shared 2 mod, thêm vào `docs/check-shared.py`): `tidy`, `isCodex`, `codexTitle`
  (`<task> | <model> <effort> | Context N% used`, bỏ UUID; chỉ UUID → `task: ""` để caller fallback),
  `sentenceCase` (Antigravity Title Case → sentence case); không đọc file/terminal.
- `agent-row.js`: `title()` dùng `codexTitle`/`sentenceCase`; `plainTitle()` cho row không có tab;
  row Codex hiện task, tooltip thêm dòng `model effort · Context N%`, chip `%` (ansi2 <50, ansi3
  50–79, ansi1 ≥80) khi không hover; `labelsOf()` fallback tab/program. Test
  `agent-name.test.mjs`, `agent-row.test.mjs`.

### 3.3 PR status v2 (S4, từ better-sidebar/adam)
- `pr.js`: `githubRemotes()` đọc mọi remote GitHub (dedupe không phân biệt hoa thường);
  `prBinding(text, branch)` đọc `branch.<branch>.herdr-pr` dạng `owner/repo#N` (dòng cuối thắng,
  giá trị sai bị bỏ; null cho detached); `lookup()` theo binding gọi `gh pr view`, không binding gọi
  `gh pr list` từng repo, chịu lỗi một repo và chỉ ném lỗi khi tất cả fail; `PRStatus` cache kết quả
  `gh` thành công 60 s theo dòng lệnh (2 checkout cùng repo+branch dùng chung 1 lệnh), throttle theo
  `[machine, top, branch]` 60 s, lỗi giữ PR cùng branch cũ + `error`; `prune()` giữ place có binding
  kể cả trên `main`; binding hỏi được trên `main`/`master`.
- `spaces-sidebar/main.js` `check()`: khi PR bật đọc thêm 2 `git config --get-regexp` (remote URLs,
  branch bindings) song song; lưu `github`/`githubs`/`binding`; `due()` prune theo `githubs`/`binding`.
  Tắt PR thì không gọi `gh`, không đọc config, ẩn badge.
- Test `pr.test.mjs` viết lại (remote, binding, nhiều remote, cache, prune, switch).

### 3.4 Docs, giấy phép, kiểm chứng
- `NOTICE` thêm nguồn over9k (`agent-name.js`), better-sidebar (`sort-spaces.js`, sort menu),
  Lucide ISC (`grip-vertical.svg`, `arrow-down-a-z.svg`); thêm `LICENSE.over9k` (2 mod),
  `LICENSE.lucide` (`spaces-sidebar`); cập nhật `AGENTS.md`,
  `docs/agents/{spaces-sidebar,agents-unread}.md`, `docs/{spaces-sidebar,unread-agents}.md`.
- `python3 docs/check-shared.py`: OK; `herdr-app check` 3 mod: pass; **148/148** test 3 mod pass;
  smoke stub `/tmp/smoke-*.mjs` xác nhận nút/menu sort và tooltip/chip Codex.
- Chưa click thử UI thật vì không có cửa sổ Herdr đang chạy.
- Đợt 2b/2c (S2, S5, A3, A6, A7, U7, B2, B3) đã làm ở mục 5; S3/A4 multi-select và S6 dirty
  (opt-in) đã làm tiếp ở mục 6; các mục để sau/không làm S7–S11, A2, U3, U4 — xem research doc.

## 4. UI hai tab Spaces | Agents (2026-12-23)

Theo yêu cầu "nghiên cứu thêm ... và UI theo hướng 2 tab", sidebar chuyển từ 2 list xếp dọc mặc định sang
thanh 2 tab **Spaces | Agents** (chọn cách cũ vẫn còn trong Settings → Look → Agents):

### 4.1 Thiết kế

- Option `agents` trong `herdapp/layouts/herdgate-mods.json` có thêm lựa chọn **`tabs`** ("Second tab")
  và đặt làm **mặc định**; **`list`** ("Separate list") và **`spaces`** ("Under their spaces") giữ nguyên.
- Giữ cả 2 block `spaces` và `agents` trong cột `sidebar-lists` (không dùng `stack`, vì stack chỉ render
  child đang active → mod copy không shown sẽ mất command `mark-agents-unread.toggle`/`next-attention`).
  Tab đang chọn được đặt `weight: 1`, tab kia `px: 0` bằng `run("layout.resize")`; block 0 px **vẫn shown**
  (không `hidden`), nên vẫn settle unread marks, ghi pins, nhận menu request, giữ space colors.
- Herdr 0.1.21: option set bind field sẽ chặn `layout.resize` (`Projection::binds(id, "size")` trong
  `window.rs:4135`). Vì vậy `set.tabs` chỉ đặt `min: 0` cho `spaces`/`agents` và bỏ divider
  `sidebar-lists`, **không đặt `size`**; `set.spaces` cũ vẫn giữ `agents.size.px = 0`.
- `sidebar-tabs.js` (shared, copy y hệt giữa `spaces-sidebar` và `mark-agents-unread`, khai báo trong
  `docs/check-shared.py`): `KEY = "sidebar.tab"`, `isTabs()`, `tabOf()`, `sidebarWidth()`, `wanted()`,
  `plan()`, `apply()`, `pick()`, `keep()`, `bar()`. Shared `sidebar.tab` nhớ tab đã chọn (mặc định
  `spaces`); `plan()` chỉ trả block lệch kích thước, xếp **active trước** (không bao giờ cả 2 cùng 0 px).
- `keep(cx, holder, tab, collapsed)` chạy sau draw, qua `cx.spawn` + `cx.sleep(0)` và cờ `holder.tabSyncing`:
  - Đang `tabs`: nếu layout lệch (ví dụ người dùng kéo divider hoặc đổi từ option khác sang) thì resize lại.
  - Rời `tabs` sang `list`: xoá `px: 0` mà tab click để lại cho `spaces`/`agents`.
  - Rời `tabs` sang `spaces`: chỉ xoá `px: 0` của `spaces`, **không** đụng `agents` (option set `spaces` sở hữu).
- `bar()` theo thanh 2 tab của better-sidebar (Apache-2.0, đã ghi `NOTICE`): tab đang chọn có nền
  `t.selected`; tab nằm trái, nút hành động của tab đang chọn nằm phải (`Spaces`: New folder, Sort spaces,
  New space; `Agents`: Sort agents); tab Agents có count, màu đỏ khi có blocked và tooltip
  `N agents · K needs you`; dưới 240 px các nút xuống hàng 2 để cả 2 tab vẫn đọc được.
- Trên mỗi mod: `spaces-sidebar/main.js` gọi `tabs.keep`, trả `div()` rỗng khi đang ở Agents tab (sau khi
  xử lý request menu/overlay và `assignColors()`, trước khi dựng list); `mark-agents-unread/main.js` gọi
  `tabs.keep`, vẫn settle marks/ghi pins/setAgentOrder rồi trả `div()` rỗng khi ở Spaces tab. Tab bar
  thay heading cũ khi `tabsOn && !collapsed`; right-click menu root chỉ gắn ở tab Spaces.
- Rail (<160 px): không vẽ tab bar; cả 2 block `weight: 1` chia chiều cao, vẽ như chế độ list.
- Mod `mark-agents-unread` tách `sortButton()` khỏi heading để dùng chung cho cả heading (list) và tab bar.

### 4.2 Kiểm tra

- `sidebar-tabs.test.mjs`: thêm test `pick()` (ghi shared + resize active trước), `keep()` (resize sau draw,
  không chạy khi `checking()`, không thêm bước khi đã vừa), và rời `tabs` sang `list`/`spaces` (reset đúng
  `spaces`/`agents`, không đụng `agents` của `spaces`).
- Smoke stub `/tmp/smoke-spaces.mjs`, `/tmp/smoke-agents.mjs` (không commit): xác nhận tab bar render,
  đủ 2 tab + badge/tooltip, click tab ghi `sidebar.tab`, tab kia trả element rỗng, narrow <240 và rail
  <160 không có tab bar.
- `python3 docs/check-shared.py`: OK. `node --check`: OK. `herdr-app check` 3 mod: pass.
- 3 mod: **155/155** test pass. Full mod suite: **1008 test → 987 pass, 2 fail có sẵn (`machine-stats`),
  19 skipped**. `node --test test/mods.test.ts` (root CLI): **31/31 pass**.
- `git diff --check` và kiểm UTF-8/CRLF các file đã sửa: sạch.
- Chưa click thử UI thật vì không có cửa sổ Herdr đang chạy: cần kiểm trong cửa sổ sống khi có
  (xem mục 6 và mục 8 của research doc).
- Docs/NOTICE đã cập nhật: `herdapp/NOTICE`, `herdapp/AGENTS.md`,
  `herdapp/docs/{spaces-sidebar,unread-agents}.md`,
  `herdapp/docs/agents/{spaces-sidebar,agents-unread}.md`.


## 5. Đợt 2b/2c — làm hết các mục còn lại (2026-12-23)

Theo yêu cầu "làm hết các mục", đã triển khai toàn bộ ứng viên đợt 2b/2c còn lại của research doc
(mục 10); S3/A4 multi-select và S6 dirty được làm tiếp ở mục 6, còn S7–S11/A2/U3/U4 ở trạng thái
chưa làm/không làm theo khuyến nghị:

### 5.1 Chức năng

- **A6 — chip lọc trạng thái** (`mark-agents-unread/status-filter.js`, `main.js`,
  `status-filter.test.mjs`): shared `agents.filter.status`; All/Needs you/Done/Working/Idle + count lấy
  trên list đã lọc query trước khi lọc status; click chip active/All để xoá; lọc trước grouping; ẩn ở
  rail <160 px và sidebar <240 px; empty state/heading count theo list đã lọc. Chưa áp dụng khi Agents
  **Under their spaces** (spaces-sidebar vẽ agent).
- **A7 + B3 — Agent names + Glint** (`agent-row.js` shared, `glint.js` shared mới,
  `herdgate-settings/main.js`, test `agent-row.test.mjs`, `settings.test.mjs`): `agents.name_by` = `tab`
  (mặc định) | `title` (live title hợp lệ thắng tên tab, fallback tab); `agents.glint` = true (mặc định
  tắt) vẽ highlight chạy bằng `.loop("left", ...)` trên tên agent `working`; settings có 2 hàng mới;
  thêm NOTICE adam MIT + kanso Apache-2.0, `LICENSE.adam` ở cả 2 mod; `glint.js` identical 2 mod, khai
  báo `check-shared.py`.
- **S2 — next/prev space theo thứ tự đang vẽ** (`spaces-sidebar/main.js` `drawOrderOf()`/`stepSpace()`,
  `mod.json` palette, `ordering.test.mjs`): dùng `visibleOrder` (bỏ folder gập/space filter, worktree sau
  main, theo máy), cuộn vòng; active bị ẩn → đầu/cuối; list rỗng do filter → không làm gì; không bind
  phím mới, không đè `space.next/prev` của Herdr.
- **S5 — New conversation…** (`spaces-sidebar/menu.js`, `space-menu.test.mjs`): menu space mở popup
  `conversation`; cache shared `new-menu.agents` + `knownAgents({ on })`; agent đã cài chạy
  `run("tab.new", { space, folder, argv: agent.run })`; agent chưa cài hiện tối đa 2 dòng disabled; lỗi
  có thông báo riêng.
- **A3 — Grouped by main space** (`spaces-sidebar/main.js` `publishParents()`,
  `mark-agents-unread/grouping.js`, `main.js`): shared `agents.spaceParents`; sort `parent` gom worktree
  về main space (hoặc repo folder khi main đóng); query/label/hide-names dùng alias cho `repo-<key>`.
- **U7 — Space tabs** (`spaces-sidebar/space-tabs.js`, `space-tabs.test.mjs`, `main.js`,
  `layouts/herdgate-mods.json` option `space_tabs`): `off` mặc định | `tabs` | `terminals`; row tab click
  `space.select` + `tab.select`, row terminal click `pane.focus`, highlight tab/pane focus; bỏ pane
  mod/agent; khi **Under their spaces** bỏ tab row đã có agent row; bọc `underRow()` giữ drag/drop/reveal;
  không vẽ ở rail; hide-names dùng `alias`.
- **B2 — Machine connection menu** (`spaces-sidebar/menu.js`, `main.js`, `space-menu.test.mjs`,
  `machine-actions.test.mjs`): header máy right-click có Connect/Remove from the sidebar (khi đã
  disconnect), Reconnect/Connect rebuilt, Disconnect… (chỉ target thường), Update hc there, Forget…;
  Disconnect/Forget bắt buộc bấm xác nhận lần 2 (`confirm`); popup chỉ để request shared
  `spaces-sidebar.machine-ask`; sidebar chạy `hc` qua terminal ẩn (`hc run --json --bg`, wait, get, read;
  còn `live` → `terminal.peek` + notify), nhớ `{ target, session, via }` trong localStorage
  `machines.disconnected`, restore nếu rm fail, một action/máy (`machineBusy` trên header),
  `refreshMachines()` dọn record khi máy trở lại. Không chép mã falconherd (không LICENSE), chỉ theo
  hướng tương tác/dạng lệnh, ghi NOTICE.
- **Docs**: `NOTICE`, `herdapp/AGENTS.md`, `herdapp/docs/{spaces-sidebar,unread-agents,herdgate-settings}.md`,
  `herdapp/docs/agents/{spaces-sidebar,agents-unread,herdgate-settings}.md`, research doc mục 10 và file này.

### 5.2 Kiểm tra

- `python3 docs/check-shared.py`: OK; `node --check` các file JS: OK; `herdr-app check` 3 mod: pass.
- 3 mod: **169/169** test pass (thêm `status-filter.test.mjs`, `space-tabs.test.mjs`,
  `space-menu.test.mjs`, `machine-actions.test.mjs`, mở rộng `agent-row`, `ordering`, `grouping`,
  `settings`).
- Full mod suite: **1022 test → 1001 pass, 2 fail có sẵn (`machine-stats`), 19 skipped**;
  `test/mods.test.ts` root: **31/31 pass**. `machine-stats/layout.test.mjs` cập nhật danh sách option
  Look có thêm `space_tabs`.
- Smoke stub `/tmp/smoke-spaces.mjs`, `/tmp/smoke-agents.mjs` (không commit): pass, xác nhận space tabs
  (`space-tab-*`/`space-pane-*`), status chip đổi/bỏ lọc, sort parent (`repo-*`), machine connect/drop.
- `git diff --check` + UTF-8/CRLF: sạch.
- Chưa click thử UI thật vì không có cửa sổ Herdr; chưa chạy `hc machine` thật (chỉ stub `hc`).
- Chưa làm ở đợt này: S3/A4 multi-select (làm ở mục 6); S6 dirty (làm ở mục 6); S7 favicon,
  S8 space_focus (chưa có API 0.1.21), S9 glob folder, S10 issues/stars, S11 handoff/session,
  A2 metadata ngoài, U3 footer/panel, U4 i18n.


## 6. Đợt 2d — S3/A4 multi-select và S6 dirty status (2026-12-23)

Theo yêu cầu "làm tiếp các mục chưa làm", làm nốt hai mục còn khả thi của research doc (mục 11):

### 6.1 Chức năng

- **Shared `multi-select.js`** (copy y hệt 2 mod, thêm `docs/check-shared.py`): `multi(e)` nhận
  Shift / Cmd-Meta / Ctrl; `pickSelection()` chọn dải theo `order` hoặc toggle một dòng và trả
  `{ selected, anchor }` mới; `pruneSelection()` bỏ id đã đóng. Test `multi-select.test.mjs`.
- **A4 — multi-select agent** (`mark-agents-unread/{main.js,agent-row.js,agent-menu.js,agent-pins.js}`):
  `this.selected`/`selectionAnchor`/`visibleOrder`; click thường xoá chọn + `pane.focus`, click có
  modifier gọi `pickAgent()` (cả rail); row shared nhận `selected`/`onClick` và tô `t.selected`.
  Chuột phải row đang chọn (>1) mở `openAgentMenu(..., selection)`; `bulkRows()` chỉ hiện hành động
  áp dụng được: Mark N as read, Mark N idle as unread, Pin N, Unpin N, Close N idle agent(s) (bỏ agent
  pinned; close cần bấm lần 2 qua `AgentMenu.armed`/"Click again"). `agent-pins.js` thêm
  `setPinned()` ghi một lần shared `agents.pendingPins`. Test `agent-menu.test.mjs`, `pins.test.mjs`.
- **S3 — multi-select space** (`spaces-sidebar/{main.js,menu.js}`): `pickSpace()` + highlight picked,
  mouse-down modifier không bắt đầu kéo, plain click xoá chọn rồi `space.select`; chuột phải row đang
  chọn (>1) mở `menu("selection", { ids })`: Move to top level (nếu cần), folder của (các) máy trong
  selection (chỉ move space cùng máy; label kèm máy khi trộn máy), quick Color/Icon áp cho tất cả,
  Close N spaces… mở `confirm` target `{ kind: "close-spaces", ids }` chỉ chạy `space.close` sau bấm
  lần 2. Test `space-menu.test.mjs`.
- **S6 — Dirty status** (`spaces-sidebar/dirty.js`, `main.js`, `herdgate-settings/main.js`):
  shared `herdgate.features.space_dirty` mặc định tắt (`=== true` mới bật); Herdgate Settings →
  Features thêm **Dirty status in Spaces** (available khi có `spaces-sidebar`), test
  `settings.test.mjs`. Khi bật, `check()` chạy `git status --porcelain` tối đa 60 s/lần/place
  (`DIRTY_EVERY`), lưu `git[key].dirty`; tắt thì không quét worktree. `gitTail()` vẽ `●` màu
  `ansi3` (`dirty-<space>`) + tooltip `N uncommitted file(s)`; `due()` làm mới theo nhịp 60 s khi
  window active; prune `dirtyAt` theo place. Test `dirty.test.mjs` (helper + `check()` off/throttle).

### 6.2 Docs, giấy phép, kiểm chứng

- `NOTICE` ghi multi-select + dirty theo mô thức herdr-over9k (MIT, `LICENSE.over9k` đã có ở 2 mod);
  `AGENTS.md` thêm `multi-select.js` vào danh sách shared; cập nhật
  `docs/agents/{spaces-sidebar,agents-unread,herdgate-settings}.md`,
  `docs/{spaces-sidebar,unread-agents,herdgate-settings}.md`, research doc mục 11.
- Kiểm chứng cuối (chạy sau lần sửa cuối):
  - `cd herdapp && python3 docs/check-shared.py` → OK.
  - `node --check` toàn bộ file JS đã sửa → OK.
  - `herdr-app check packages/{spaces-sidebar,mark-agents-unread,herdgate-settings,machine-stats}/mods/*` → pass.
  - 3 mod test (spaces-sidebar, mark-agents-unread, herdgate-settings): **181/181 pass** (thêm
    `multi-select.test.mjs`, `agent-menu.test.mjs`, `dirty.test.mjs`, mở rộng `pins.test.mjs`,
    `space-menu.test.mjs`, `settings.test.mjs`).
  - Full mod suite: **1037 test → 1016 pass, 2 fail có sẵn (`machine-stats`), 19 skipped**;
    `node --test test/mods.test.ts` (root CLI): **31/31 pass**; `machine-stats/layout.test.mjs`
    3/3 pass. Smoke `/tmp/smoke-spaces.mjs`, `/tmp/smoke-agents.mjs` pass; `git diff --check` sạch;
    UTF-8/BOM/CRLF sạch trên các file đã sửa.
  - Chưa click UI thật (không có cửa sổ Herdr), chưa chạy `git status` thật qua UI (chỉ stub `exec`).
