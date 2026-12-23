# 16 — Herdgate Status: panel cạnh Files/Git, bỏ card chiếm chỗ ở sidebar

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md).

## Báo cáo lỗi (chủ máy, 2026-12-23)

> *"check thử mod herdgate-status, nó không hoạt động được"*
>
> *"UI của nó nên giống mod Git (Git panel) — hiện tại khá chiếm diện tích của phần space"*

## Nguyên nhân — tái hiện trên home thử + Herdr 0.1.21 (Xvfb `:99`)

1. **"Không hoạt động được"**: `herdgate agents ls --owner --json` chạy được từ môi trường của app
   (4 worker đang mở, cả 4 là `launch_failed` + `attention: parent_gone` từ 28/11–16/12), nên mod
   không lỗi mà đứng mãi ở trạng thái "cần người": `Need you 4`, `!4` trên status bar. Những nhu cầu
   chỉ còn là "mất cha" (cha không đọc kết quả nữa) không bao giờ hết hạn → máy chạy Herdgate một
   tháng nói "need you 28" mãi.
2. **Card `herdgate-side`** (62 px, cao tới 84 khi có 3 dòng) nằm giữa `sidebar-top` và
   `sidebar-lists` trong sidebar 268 px, chiếm chỗ của danh sách Spaces.

## Cách sửa

### `shape.js` — "missed"

- Một nhu cầu **chỉ** do mất cha (`attention === "parent_gone"` hoặc `request.delivery.waiting`) sau
  `FRESH_FOR = 24 h` (tính từ `statusSince ?? createdAt`) thành **missed**: section riêng giữa Done
  và Other, word `missed`, summary `N missed` (không còn "need you"), status bar không đếm.
- Pane `blocked` và `worktree kept` **không bao giờ** hết hạn.
- `band`/`word`/`sections`/`summary` nhận `now`; bỏ `meter()`, `level()`, `summary().live` (cả ba chỉ
  phục vụ card sidebar). `shape.test.mjs`: 21 test.

### `herdgate-status`: panel + status bar, bỏ dialog & card

- `panel.js` — panel trong cột side panel cạnh Files/Git/Database/Search (`panel-body` → block
  `herdgate-workers`, props `{ role: "panel" }`), cùng ngữ pháp với Git panel: header 38 px (gate,
  `Workers`, summary), hàng 32 px (finder + `All | Needs you | Working`), danh sách, footer 28 px.
  Mỗi dòng 2 dòng chữ: nhãn, word, tuổi; rồi phase, held, return pending, worktree kept, model.
  **`v_virtual_list`** (như danh sách commit của Git panel) — 324 record không dựng 324 hàng mỗi
  khung hình; hàng không mang handler, click qua `on_item_click`, chuột phải qua
  `on_item_secondary_click`. Done/Missed/Closed gập sẵn. Chỉ đọc khi `place()?.shown` và cửa sổ hiện.
- `menu.js` — menu chuột phải (`openOverlay` popup của chính mod): **Read Report in a Pane**,
  **Trace in a Pane**, **Copy Worker ID**. Worker không có request thì báo ở footer (như Enter).
- `place.js` — tìm block `{ role: "panel" }` trong `layout()`; `show()` = `layout.select` stack +
  `layout.show` các block ẩn phía trên (đúng hai lệnh nút toolbar của `tabs-names` chạy).
- `statusbar.js` — click gọi `show()`; nghe command `herdgate-status.workers` (`nextCommand()` →
  `"workers"`) để mở panel. `main.js`: `{ role: "side" }` → `Retired` (vẽ rỗng); `{ menu }` → `Menu`;
  `{ part: "status" }` → `StatusBar`; còn lại → `Panel`. Xóa `dialog.js`, `side.js`.
- `mod.json` + `keys.json` / `keys.windows.json`: palette **Herdgate Workers** và `cmd-shift-g` /
  `alt-shift-g` → `herdgate-status.workers` (bỏ overlay dialog).
- `herdapp/layouts/herdgate-mods.json`: bỏ `herdgate-side`, thêm `herdgate-workers` cuối `panel-body`.
- `herdapp/packages/hide-names/mods/tabs-names/panels.js`: nút **Workers** (icon `herdgate.svg`, 86 px).

### `bin/mods.mjs` — home cũ tự sang layout/mới

- `mods.manifest.json`: `layoutRetired: { "herdgate-side": "herdgate-status" }`; package
  `herdgate-status` có `keysRenamed` (`mod.open:herdgate-status` trên `cmd-shift-g`/`alt-shift-g`).
- `discover()` giữ `places` (cha + vị trí của node trong bundle) và `retired`; `deriveLayout()` — chỉ
  cho gói đang cài/cập nhật — **thêm** block bundle có mà bản home thiếu đúng vị trí bundle
  (`added`) và **gỡ** block đã nghỉ khi nội dung vẫn là mod đó (`retired`; block người dùng đổi sang
  mod khác thì giữ).
- `mergeKeys()`: binding còn giữ action cũ của chính gói đó thì theo gói (`moved`, in "follows its
  package"); binding người dùng đặt khác thì giữ (`kept`). `mods.d.mts` cập nhật.

## Kiểm chứng

- `test/mods.test.ts`: **31 test** (trước 29) — thêm "a block a later release added…", "a binding an
  earlier release of a package wrote follows the package…"; sửa 2 assertion cũ theo layout mới.
  `npx tsc --noEmit` sạch; `panels.test.mjs` 5/5; `shape.test.mjs` 21/21; `wire.test.mjs` 8/8;
  `docs/check-shared.py` sạch; `herdr-app check` pass trên bản cài trong home thử.
- Home thử `/tmp/hg-mods-probe/w1` (Herdr 0.1.21, Xvfb `:99`), `herdgate mods update hide-names
  herdgate-status`: dry-run và thật đều in `add to the layout: … → herdgate-workers`, `take out of
  the layout … → herdgate-side`, `keys.json: 1 follows its package (cmd-shift-g … → herdgate-status.workers)`;
  lần chạy lại không còn gì để nói.
- Trên app (Xvfb): nút **Workers** mở panel `246 done · 28 missed · 50 closed`; Missed mở ra 28 dòng;
  lọc `advisor` → Done 45 / Missed 3 / Closed 5; mũi tên chọn dòng khi con trỏ còn trong ô lọc; Enter
  và menu chuột phải mở report pane (`herdgate agents report …`, chờ Enter); **Needs you** hiện
  empty state; Esc xóa lọc; click block gate trên status bar mở lại panel sau khi nút toolbar ẩn nó.
  Sidebar không còn card, danh sách Spaces rộng ra.

## Trên home thật (23/12, 14:04, Herdr 0.1.21, `~/.config/herdr-app`, bản mã `2b9138ae` xuất từ `git archive`)

Backup trước: `~/.local/state/herdgate/mods-test-20261223/status-panel-before.tgz` (layout, `.state`,
`keys.json`, `shared.json`, hai mod) + `sha256sum` vào `/tmp/hg-real-before.sha`.

- `node /tmp/hg-verify-16/bin/herdgate.mjs mods update herdgate-status hide-names --no-check`:
  `add to the layout: herdgate-status → herdgate-workers`, `take out of the layout … → herdgate-side`,
  `keys.json: 1 follows its package (cmd-shift-g in "global": mod.open:herdgate-status → herdgate-status.workers)`,
  và `cleanLegacy` gỡ panel cũ `herdgate` khỏi `workspace.panels` trong `shared.json` (khoá người dùng
  đặt giữ nguyên: `['files', 'changes', 'search']`).
- App đang chạy: `layout herdgate-mods`, `errors: []`. Nút **Workers** trên tab row mở panel
  (`Workers 246 done · 28 missed · 50 closed`); Missed mở 28 dòng; chuột phải hiện menu; Esc đóng.
  `layouts/.state/herdgate-mods.json`: `panel.hidden = false`, `panel-body.active = herdgate-workers`.
- Sự cố trong lượt: `restart.sh` của home thử dùng `pkill -f` theo đường dẫn binary nên đã tắt luôn
  app thật trên `:20`; đã khởi động lại app thật (DISPLAY=:20, env TUI đã bỏ) và sửa `restart.sh`
  để chỉ tắt app có `HERDR_APP_HOME` của home thử.

## Ghi chú

- Bảng `keysRenamed` / `layoutRetired` là của bản release trước (`mod.open:herdgate-status`,
  `herdgate-side`); release sau đổi command/layout nữa thì thêm vào đây.
- Gói `hide-names` cũng phải được cập nhật cùng `herdgate-status` thì nút **Workers** trên toolbar
  mới có (`panels.js` nằm trong gói `hide-names`).
- Trong home không có space nào đang mở, `terminal.open` trả `no pane to split` (toast của app).
- Chưa thử: worker đang chạy giữa lượt, phím Windows.
