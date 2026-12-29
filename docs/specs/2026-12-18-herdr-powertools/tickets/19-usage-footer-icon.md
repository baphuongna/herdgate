# 19 — Agent Usage: bỏ widget chiếm chỗ ở sidebar, thay bằng 1 icon ở footer + popup nhỏ

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md).

## Báo cáo lỗi (chủ máy, 2026-12-25)

> *"thiết kế lại usage nhé, khá lộn xộn và chiếm không gian, còn UI ở sidebar thì chuyển xuống 1 icon
> trong footer, click vào thì popup nhỏ, click vào popup thì mở cái lớn giống như hiện tại"*

## Nguyên nhân

- `usage-side` (62 px, cao 84 với 3 row, 144 px với 6) nằm giữa `sidebar-top` và Spaces: chiếm chỗ
  danh sách, nhồi 4 việc vào một khối (row + bar + %, footer forecast đổi theo hover, dot "N agent
  đang chạy", nút refresh), click anywhere mở thẳng dashboard 1280 px.
- Header dashboard dồn 6 nút chữ (`Set up Claude`, `Settings`, `Hide names`, `updated …`, `R`, `✕`)
  vào một hàng.

## Cách sửa

### Layout + CLI

- `layouts/herdgate-mods.json`: bỏ `usage-side`; `sidebar-footer` (32 px) thành hàng `sidebar-foot`
  gồm `sidebar-footer` (weight 1, `side-names` `{part:"foot"}`) + `usage-foot` (34 px,
  `agent-usage` `{role:"foot"}`).
- `mods.manifest.json`: `layoutFallback["sidebar-foot"]` = footer của Herdr với `usage-foot`
  `hidden`; `layoutRetired["usage-side"] = "agent-usage"`.
- `bin/mods.mjs` `deriveLayout()`: một node bao quanh block khác (`sidebar-foot`, row không có
  `content.mod`) cũng được thêm vào home khi **một block bên trong** hiện mod của package đang
  install/update (`shows()`), không chỉ node có `content.mod` trực tiếp.
- `hide-names/feature-blocks.js`: `agent_usage` quản `usage-foot` thay `usage-side`.

### `agent-usage`

- `glance.js`: bỏ `side()`, `rail()`, `fitBlock()`, `scrollRows()`, `heightFor`, `hoverAgent`,
  `usage-side.autoHeight`. Thêm `worst()` (agent tệ nhất: fresh trước stale, `out/over` → `tight` →
  `ok` → `none`, rồi `order`), `foot()` (icon 24 px + dot 7 px màu level, hairline trên như footer
  cạnh nó; `on_mouse_down` để có `e.position`), `popup(at)` (mở phía trên icon, rộng 300, cao theo
  số row `48 + 62n + 40` ≤ 440), `popupView()` (mỗi window 1 row từ `limitRows()`: icon, tên, %,
  bar 4 px + tick even-pace, `words · resets …` / `Awaiting reading` / `read … ago`; footer
  forecast + working + refresh; nút "Open dashboard ↗"), `open()` (dashboard trước, đóng popup sau
  — đóng trước thì view chết trước khi `run()` tới), `fitFoot()` (hỏi `layout()` ≤ 1 lần/s: sidebar
  < 160 px → `usage-foot` 0 px, ngược lại 34 px; size người dùng đặt không đụng).
- `main.js`: `role:"foot"` → Glance + `listenFor(cx,"popup")` (`herdr-app do agent-usage.popup`);
  `role:"popup"` → `popupView()` vẽ từ `Glance` của icon (`compactRows()`), tự mở poll nếu layout
  không có icon. Header dashboard: 1 hàng icon (`usage-setup-claude` khi chưa có reading, ⚙, `H`,
  ⟳ + tuổi, ✕), mỗi icon có tooltip; `cx?.stop_propagation()` để stub test không cần `cx`.

## Kiểm chứng

- `node --test` toàn bộ `agent-usage/*.test.mjs`: pass (glance 18/18, switches 23/23, pi-quota
  7/7, simple-mode 5/5); `test/mods.test.ts` 34/34 (test mới: home từ bản cũ mất `usage-side`, có
  `sidebar-foot` khi `update agent-usage`); `feature-blocks.test.mjs` 5/5; `check-shared.py
  --sync-usage` exit 0; `herdr-app check` agent-usage + hide-names pass; `npm run check` pass.
- Trên Herdr 0.1.21 thật (Xvfb `:99`, `HERDR_APP_HOME=/tmp/hg-foot/home`, HOME cô lập có quota file
  giả): icon Codex + dot đỏ ở footer cạnh ⚙, hairline liền; click mở popup trên icon với 8 row
  (Claude week/5h, Pi·demo, Codex·Pi·demo, Zai·Pi…), cuộn; Esc và click ngoài đóng; click row mở
  dashboard và đóng popup; rail 44 px → icon về 0 px, mở rộng 268 → về 34 px; dashboard header 1
  hàng. `herdr-app do agent-usage.popup` mở từ shell.
- Lỗi gặp và sửa trong lúc làm: `setShared` rơi khỏi import (unhandled rejection trong `readAgy`);
  `ClickEvent` không có `position` → dùng `on_mouse_down`; popup `at` sát đáy cửa sổ bị vẽ ra
  ngoài → mở phía trên theo chiều cao dự kiến; `shortWhen(undefined)` do widget rows không có
  `resets` → popup dùng `limitRows()`; `closeOverlay` trước `mod.open` nuốt lệnh mở dashboard.

## Sau đó: zone một của dashboard (cùng ngày)

Câu hỏi tiếp theo của chủ máy: *"đã thiết lại phần quota ở cả popup chính của mod chưa"* — phần quota
bên trong dashboard lúc đó vẫn là bản cũ, và nó là chỗ lộn xộn nhất.

- `main.js` zone một (`rulers()`): bỏ dải verdict lớn (`headline()`) và dải chart tuần 260 px
  (`charts()`, `column()`, `week()`, `chartShapes()`, `switcher()`, `focused()`, `ticks()`), bỏ trục
  ngày/giờ dưới mỗi thanh. Thay bằng **lưới thẻ limit** cùng ngôn ngữ với popup: `card()` (stripe màu
  level, icon, tên, `%`, thanh 12 px có segment dự án + hatch dự đoán + vạch even-pace, `words ·
  resets · tuổi reading`), `rulerRows()` (xếp theo `byDanger`, 3/2/1 cột theo `columns()`,
  `CARD_MIN` 340), `quotaRow()` (dòng "Awaiting reading"), `limitNote()`.
- Thẻ tuần/tháng có `trend()` + `trendShapes()` + `scales()` ở phải (124 × 62 px): band dự án, even
  pace, projection nét đứt, burst nét chấm, vùng khô hatch, dot ở reading (pulse khi agent đang
  chạy), hairline + số giờ khi hover → **mọi tuần thấy cùng lúc**, không còn 1 chart + tab.
- **Burning now** (`burningNow()`, `burners()`, `perHour()`, `burning()`, `burnLines()`) gộp thành
  một dải chung dưới thẻ, mỗi agent một cột, thay vì lặp dưới từng chart.
- `fit()` tính `limitsH = rows·CELL_H + gaps + waiting` từ `rulerRows()`; `render()` gọi
  `this.rulers(t)` rồi zone hai như cũ (thân zone hai không đụng).

### Lỗi tìm thấy khi xem ảnh thật (và đã sửa)

1. **`this.bars = {}` đè method `bars(t, rv)`** — cache độ rộng thanh của thẻ (zone một) trùng tên
   với method vẽ thanh của zone hai, nên `middle()` gọi `this.bars(...)` → *"not a function"*, cả
   dashboard không re-render được. Đổi cache thành `this.barW`. Đây là lỗi mà test và `herdr-app
   check` không bắt được: không test nào có reading thật để vẽ thẻ.
2. **`popupView()` gắn sai ngoặc** — `.when(!x.reset, …)` của `%` nằm ngoài `h_flex` nên `%` xuống
   dòng riêng, mỗi row cao 89 px thay vì 62 → popup cao `48 + 62n + 40` cắt mất row cuối. Đưa
   `.when(…)` vào trong `h_flex` cùng title.
3. **Footer popup nằm trong vùng scroll** (`body.child(foot)`) nên bị đẩy khỏi tầm nhìn khi nhiều
   row. Tách ra: `.child(body).child(foot)`.

### Kiểm chứng zone một

- 3 test mới trong `subscriptions.test.mjs`: thẻ xếp theo `byDanger` và ngưỡng cột (1116 px → 3,
  752 px → 2, 751 px → 1); một thẻ tuần vẽ đúng `%`, words, `resets`, và xin shape `trend|…`; dải
  Burning now (chưa có collector / không có gì trong giờ / nhiều agent).
- `subscriptions.test.mjs` 35/35; toàn bộ `agent-usage/*.test.mjs` fail=0; `test/mods.test.ts`
  34/34; `check-shared.py --sync-usage` exit 0; `herdr-app check` agent-usage + hide-names pass;
  `npm run check` pass.
- Ảnh thật trên Xvfb `:99` (`/tmp/hg-foot/home`): 7 thẻ, hàng 3/3/1, sparkline ở thẻ tuần, dải
  Burning now, không banner lỗi; popup 6 row đủ footer.

## Lỗi trùng footer sau khi nâng cấp (chủ máy báo, 2026-12-25)

> *"bị duplicate UI ở top right sidebar"* (ảnh: hai hàng `This computer + ⚙ + icon usage`)

- Nguyên nhân: `deriveLayout()` thêm subtree `sidebar-foot` (bên trong có `sidebar-footer`) nhưng
  `sidebar-footer` cũ nằm phẳng ở cấp `sidebar` (layout bản cũ) không thuộc `layoutRetired` nên
  không bị dọn → hai node cùng id `sidebar-footer` trong một layout. Herdr key `.state` theo id
  nên vẽ cả hai hàng.
- Sửa: sau khi thêm một container của bundle, `deriveLayout()` dọn các block cùng cấp có id trùng với
  block nằm bên trong container vừa thêm (`change: "moved"`), báo
  `put inside the row that replaced it (one block, one id): hide-names → sidebar-footer`.
- Test `test/mods.test.ts`: bỏ assert cũ ("the old footer's block … stays" — chính là bug), thêm
  assert: mọi id trong layout là duy nhất, `sidebar-footer` chỉ còn trong `sidebar-foot`, và báo cáo
  có dòng `put inside`. 34/34 pass; `npm run check` pass; `herdr-app check` pass.
- Tái hiện trên scratch home copy từ home thật: trước fix dups = `{sidebar-footer: 2}`, sau fix
  dups = none; chạy lần hai idempotent (không in gì).

## Lỗi icon vẫn trên top sau khi update riêng agent-usage (chủ máy báo, 2026-12-28)

> *"vẫn lỗi UI, vẫn hiển thị lên top right sidebar chứ không phải lên footer của right sidebar,
> và giờ ở footer các tính năng cũng không dùng được nữa"* (Windows, `herdgate mods` mới update
> mỗi `agent-usage` từ layout bản 0.23)

- Nguyên nhân: `deriveLayout()` thêm `sidebar-foot` vào `sidebar` theo **index của bundle** (2:
  top, lists, foot). Layout bản cũ có `usage-side` ở index 1 nên hàng mới rơi vào index 2 =
  **giữa `usage-side` và `sidebar-lists`**. Sau đó `usage-side` mới bị retire → hàng foot dời lên
  index 1, **trên Spaces**, đúng như ảnh. Footer biến mất khỏi đáy nên "không dùng được".
- Sửa: (1) retire **trước** khi thêm; (2) vị trí chèn tính theo sibling thực tế của home (sau block
  đứng trước nó trong bundle, trước block đứng sau nó trong bundle), không dùng index cứng; (3) sau
  khi thêm một subtree, đăng ký **toàn bộ** subtree vào `nodes` để mod tiếp theo của cùng package
  không thêm lại block đã có (thấy `usage-foot` ×2 khi sửa bước 1).
- Test `test/mods.test.ts`: assert thứ tự con của `sidebar` = bundle, `sidebar-foot` đứng sau
  `sidebar-lists`, `usage-foot` đúng 1 lần. Code cũ fail 33/34, code mới 34/34.
- Tái hiện 4 case trên scratch home (`/tmp/hg-lone`, layout copy từ backup trước update):
  update riêng agent-usage / rồi update all / update all từ đầu / chạy lại — tất cả ra
  `[top, lists, foot, machine-stats]`, foot = `[sidebar-footer, usage-foot]`.

## Lỗi mồ côi: remove rồi install lại vẫn vẽ rows trên top (chủ máy báo, 2026-12-28, Windows)

> Cùng ảnh báo lỗi lần thứ hai. TUI Windows cho thấy chuỗi thật: `r` (remove agent-usage) rồi `i`
> (install lại) trên `herdgate mods` 0.24.11.

- Nguyên nhân: vòng đầu của `deriveLayout()` chỉ duyệt **node có trong bundle** (`ctx.references`).
  `usage-side` không còn trong bundle (đã retire) nên khi **remove** mod, block này không bị ẩn hay
  bỏ — mồ côi với `content.mod: agent-usage`, vẫn 62 px trên Spaces. Install lại → code 0.24.11
  chèn `sidebar-foot` ở index bundle (2) trong khi `usage-side` còn ở index 1 → foot rơi giữa, rồi
  retire `usage-side` → **foot trên lists**. Đó là ảnh: icon trên top, không có footer đáy.
- Sửa: block trong `layoutRetired` mà mod không còn installed bị retire **ngay trong vòng đầu**, bất
  kể lệnh đang thao tác package nào (`change: "retired"`, báo `take out of the layout`).
- Test `test/mods.test.ts` (mới): remove → dry-run và thật đều báo take out `usage-side`, không còn
  `sidebar-foot`; install lại → thứ tự sidebar = bundle, id duy nhất. Code cũ 34/35, code mới 35/35.
- Tái hiện **chuỗi Windows đúng** trên app thật: home có mọi mod bản cũ + layout cũ, `herdgate mods`
  TUI thật qua pty: `r`→`↵` (báo `take out … usage-side`), `i`→`↵`; mở `herdr-app`: không còn gì trên
  top, footer đáy = This computer + ⚙ + icon usage; click icon → popup Agent limits.

## Lỗi footer chết khi install agent-usage mà hide-names chưa có (chủ máy báo, 2026-12-28)

> *"khi xóa agent usage + hidden-name … icon setting ở footer không dùng được, footer bị duplicate
> trên dưới"*; *"tôi cần bạn add icon agent usage vào footer mà bạn lại đưa lên đầu"*

- Chuỗi thật: remove `agent-usage` + `hide-names`, rồi install lại `agent-usage` **một mình".
- Nguyên nhân: `sidebar-foot` subtree từ bundle chứa `sidebar-footer` trỏ `side-names` (mod **chưa
  installed**). Vòng "moved" xoá sibling cũ (fallback `sheet-side`, có ⚙) **và** `nodes.delete` id đó →
  node trong subtree mới không còn trong `nodes` → pass reconcile không chạm → layout giữ
  `side-names` không tồn tại: footer vẽ không ⚙, không click; hàng trên cùng nhận widget kia.
- Sửa: (1) pass references tách thành `reconcile(only?)`, chạy **lần nữa** cho các block một package
  vừa mang vào (`brought`) — subtree bundle nói tên mod của package khác, nên content phải settled
  theo installed; (2) vòng "moved" không `nodes.delete` id mà subtree mới đã đăng ký.
- Kết quả chuỗi 6 bước trên home scratch: remove cả hai → fallback `sheet-side`; install
  agent-usage một mình → `[added, moved, fallback]`, footer `sheet-side` + `usage-foot`; install
  hide-names → `restored` cả top/footer; lặp lại → same; remove hide-names một mình → fallback,
  icon vẫn ở footer; update all → replaced, đúng.
- Test `test/mods.test.ts` (mới): 36/36; code cũ 35/36.
- **App thật** (`herdr-app` `:99`, đúng trạng thái đó, qua `herdgate mods` thật): footer đáy = This
  computer + ⚙ + icon usage, không có gì trên top; click ⚙ → `frame-settings`; click icon → popup
  Agent limits.

## Lỗi xoá hết mods vẫn sai sidebar: mất tab Agents (chủ máy báo, 2026-12-28)

> *"xóa hết các mods rồi right sidebar vẫn lỗi"*; *"nó còn bị mất cả tab Agents"*

- Nguyên nhân 1: Herdr lưu node state theo id trong `layouts/.state/<layout>.json` và **áp đè**
  layout. Herdr ghi `agents: {size:{px:0}}` (chế độ tab của layout mods), cùng id cũ
  `usage-side: {px:104}`. Sau khi remove hết, block `agents` fallback về `sheet-side` (weight 1,
  min 90) nhưng state px 0 vẫn thắng → **Agents không vẽ**. Xoá entry `agents` khỏi `.state` →
  Agents hiện lại (đã thử).
- Nguyên nhân 2: TUI `r` từng dòng rồi `↵` (remove hết) không bao giờ bỏ layout file — khác CLI
  `remove` (all) — nên `herdgate-mods.json` + `.state` còn lại mãi.
- Sửa: `pruneState()` trong `syncLayout` dọn id không còn trong layout và bỏ `size` của block
  đã đổi sang Herdr's own (mod khác bundle); `applySession` khi remove hết (không còn mod nào của
  bundle) thì xoá layout file + `.state` + (khi app đóng) reset `shared.json.layout`, như CLI.
- Test mới (`test/mods.test.ts`): prune state + TUI remove all (38/38; code cũ 36/38).
- **App thật** (`herdr-app` `:99`): install all → app → TUI `r`×19 → `↵` → restart: layout `main`
  của Herdr, có **Agents 1**; case remove một phần (`mark-agents-unread`): `.state` mất `agents`,
  block fallback `sheet-side` weight 1 → restart vẽ Agents.

## Rác còn lại sau remove/update (chưa xoá, có chủ đích)

- `keys.json`: bindings của mod đã gỡ vẫn còn (merge không xoá để không mất phím người dùng).
- `shared.json`: `agent-usage.*`, `herdgate.features`, `quick-actions.*`, `space.*` — prefs giữ để
  cài lại còn lựa chọn.
- `data/<mod>/`: dữ liệu mod (vd lịch sử usage `data/agent-usage/store-*.json`) — không xoá.
- `~/.claude/settings.json` statusLine và `~/.pi/agent/extensions/pi-quotas.js`: remove
  agent-usage **không gỡ** → statusLine trỏ vào `mods/agent-usage/claude-statusline.mjs` đã mất
  (cần dọn khi remove — chưa làm).
- `.bak-herdgate` / `keys.backup.json` — backup vĩnh viễn; remote
  `~/.cache/herdr-agent-usage/collect-*.mjs` hết hạn sau 14 ngày.

## Comments

- 2026-12-25: xong cả hai phần (icon+popup, zone một), chưa commit (chờ chủ máy).

## Gỡ hẳn package hide-names khỏi bộ cài (chủ máy yêu cầu, 2026-12-29)

> *"ý là gỡ khỏi bộ cài luôn"*

- Xoá `herdapp/packages/hide-names` (5 mod: `hide-names`, `side-names`, `tabs-names`,
  `pane-names`, `toast-names`), docs + ảnh của nó, khỏi `mods.manifest.json` (còn **18 package,
  19 mod**), khỏi `herdapp/keys.json` / `keys.windows.json` (4 phím mỗi file), và mục **Tab Bar**
  (Toolbar labels) khỏi `herdgate-settings`.
- `herdgate-mods.json` quay về dùng mod gốc Herdr: `sidebar-top`/`sidebar-footer` → `sheet-side`
  (`part: top/foot`), `tabs` → `sheet-tabs`, pane header → `sheet-pane`, `status` →
  `workspace-status`, bỏ slot `toast` (Herdr's own toast); nhờ vậy **ô "Search or run" trở lại**.
- `manageFeatures` + `feature-blocks.js` (seed `herdgate.features`, show/hide `database`,
  `jira`, `machine-stats`, `usage-foot`) chuyển vào `herdgate-status` (status-row block,
  props `{part:"status", manageFeatures:true}`).
- Home cũ còn layout/keys/mod của hide-names được dọn khi `herdgate mods install/update`:
  `layoutGone.mods` thay thế ref mod đã gỡ trong layout theo node của bundle (và bỏ slot root),
  `keysRemoved` xoá binding cũ, `cleanLegacy()` xoá folder `mods/<id>` của 5 mod đã gỡ.
- Test: `test/mods.test.ts` 39/39 (thêm test migrate layout + keys + folder cũ; cũ 36/38), tsc
  `npm run check` sạch, `check-shared.py` sạch. Lưu ý: 2 test `machine-stats/parse.test.mjs` fail
  sẵn do locale dấu phẩy thập phân của máy (không liên quan).
- **App thật** (`herdr-app` :99, home scratch `/tmp/hg-hnrem`, cài bằng `herdgate mods install`
  thật): có lại ô **Search or run**; footer `This computer ⌄` + ⚙ + icon usage; click ⚙ →
  `frame-settings`; click icon → popup `agent-usage`; `errors: []`; Herdr ghi `.state` cho
  `database`/`jira`/`machine-stats` (feature-blocks đã chạy trong `herdgate-status`).
- Home Linux thật (`~/.config/herdr-app`, backup `/tmp/hg-before-hnrem-migration/`):
  `herdgate mods update` → layout giống bundle, hết ref hide-names, keys cũ đã xoá.
