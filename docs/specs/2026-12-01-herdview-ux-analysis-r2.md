# Herdview UI/UX — phân tích vòng 2 (sau UX1/2/3/7, Explorer E1/E2, TabLayout v2, native control)

| | |
|---|---|
| **Base đo** | `herdview` `4e01ae14` (= bản public `index-DizJ5MAy.js`), build **operator** (đúng thứ người vận hành thấy), fixture 11 pane / 3 space / 6 tab, Herdr giả + hc giả |
| **Cách đo** | Firefox 152 (WebDriver BiDi) qua `herdview/test/ui/firefox.mjs`: đọc DOM **và lần này có nhìn ảnh** (21 ảnh trong `shots/r2/`), 1440×900 và 390×740, dark, thêm light và `vi` |
| **So với** | [`2026-12-01-herdview-ux-redesign-sdd.md`](./2026-12-01-herdview-ux-redesign-sdd.md) (audit vòng 1 trên `a998a110`, 10 tệ nhất, lát UX1–UX9) và [Explorer redesign](./2026-12-01-herdview-explorer-redesign.md) |
| **Mục đích** | Chốt "terminal đã tạm ổn" rồi nhìn lại **cả app**: cái gì đã đúng phải giữ, cái gì vẫn hỏng tính theo "dùng được trên điện thoại không", và xếp lát tiếp theo |
| **Số liệu** | `measurements-r2.json` (vòng lặp màn hình chính), `measurements-r2-probe2.json` (focus, Esc, view, explorer), `measurements-r2-probe3.json` (timeline cuộn, scrollbar, nền menu); script trong `probes/` |

---

## 0. Đọc trong 1 phút

**Đã đúng (giữ nguyên):** contrast 0 lỗi ở dark/light/`vi`; chrome desktop 387 → **134 px** (43% → 14,9%), terminal vẽ 682/682 px; dock 270/524 → **28 px**; Settings là dialog 900×685, không còn full-screen; Esc đóng cả 3 overlay đo được và **trả focus về đúng nút đã mở**; peek là portal, cây không dịch; Agents 786 → **137 từ**, hàng 28/44 px; `overflow-x: clip`; không còn nhãn uppercase; focus ring đủ ở mọi stop khi dùng bàn phím; Explorer sheet trên điện thoại hàng 42 px, focus vào ô tìm.

**Vẫn hỏng (P0, theo thứ tự):**
1. **Mirror trên điện thoại mở ở ĐẦU màn hình** (`scrollTop = 0` suốt 5,5 s), chỉ thấy 296/756 px (17/44 dòng) — prompt sống của agent nằm dưới, phải gõ mới xuống cuối. Đây là lý do "cảm giác terminal đứng yên" ở scope đọc / host không có native.
2. **Mọi dropdown/popover trong suốt 65%** đè lên terminal (menu ⋯, menu hàng Explorer, Reading tools, mép palette): chữ terminal xuyên qua chữ menu. Gốc: vendor `ui-dmc`/`ui-popc` lấy surface từ `--aui-overlay`, mà Herdview dùng token đó làm **backdrop** 0,65. Sửa một dòng token.
3. **Chrome pane trên điện thoại 194 px trước terminal** (header 44 + tab strip 40 + dải toolbar 110) và **khối soạn 226 px** đè dưới, trong đó **hai hàng phím tắt chồng nhau** (66 px) và một **thanh cuộn trắng** dưới hàng phím. Terminal chỉ còn 40% màn (mục tiêu ≥ 45%).

**Điểm cần quyết (P1):** cỡ chữ 11 px chiếm **79%** lá chữ desktop (sàn thành chuẩn); tab strip 40 px với 8 nút ◁▷✕+ luôn hiện; pill trạng thái trong header trùng thanh trạng thái; "Needs you · 3" chưa dịch; i18n rò cả hai chiều; Attach hiện đoạn giải thích kỹ thuật **bị cắt ngang**; mirror fit có sàn **7 px** (tab 240 cột → 7 px); Machines không với tới trên điện thoại.

---

## 1. Trước → sau (cùng khoá đo, cùng fixture)

| Gate | Trước (`a998a110`) | Now (`4e01ae14`) | Kết luận |
|---|---|---|---|
| G73 terminal điện thoại | vẽ **0** px | **292–296 px** / 740 (≈ 40%) | cải thiện lớn, **chưa đạt 45%**; xem P0-1, P0-3 |
| G73 dock | 270 (desk) / 524 (phone) | **28 / 28** | đạt |
| G39b header | 50 | **44** | đạt |
| G39b tab strip | 40 | 40 | **chưa** (UX5) |
| G39b status line | 27, không có trên phone | **22** + chip 20 px trên phone | đạt |
| G63 middle dot | 4 trong status, "Needs you · 3" | status vẫn `·`, "Needs you · 3", thêm "1 · pane 8" | **chưa**, và Explorer thêm dấu chấm theo ngữ pháp Herdr (cần quyết) |
| G67 uppercase | 5 nhãn | 0 | đạt |
| G34 overflow-x | visible | **clip** | đạt |
| G26a focus ring | 8 không ring | **0** thiếu khi dùng bàn phím | đạt (probe vòng 1 báo 5 là dương tính giả: focus bằng chuột không kích `:focus-visible`) |
| G39b target 44 px phone | — | **25/30** stop < 44 (desktop được miễn) | chưa; 3 nút icon **không có tên** |
| G40 contrast | 0 lỗi | **0** (dark 6,09 · light/`vi` 5,25) | giữ |
| G48 fonts | 0 face nạp | **0** | chưa quyết (ship face hay bỏ tên) |
| Peek | −249 px viewport | **0** dịch, portal 333×206 | đạt |
| Settings | full screen 1440×900 | dialog **900×685**; phone dialog 358×592 giữa màn | desk đạt; phone **chưa là sheet** (UX6) |
| Agents | 786 từ, hàng 66–104 | **137 từ**, hàng **28 / 44** | đạt (UX7) |
| Machines | 565 từ, thẻ 168–196 | 569 từ, thẻ **112–140** | **chưa** (UX7b) |
| Palette | 560×600, 33 hàng | 560×600, **31 hàng 2 dòng**, 309 từ; phone 20 hàng, 220 từ | tạm; meta "Local host · 127.0.0.1:…" là nhiễu |
| New terminal | 400×594, 583 từ | 400×594, **587 từ**, `<select>` 32 px | chưa |
| Cỡ chữ desktop | 11 px: 36 lá | **11 px: 104/132 lá** | **lùi**: sàn 11 px thành mặc định |
| Chrome tổng | 387 px (43%) / phone 880 (119%) | **134 px (14,9%) / 398 px (53,8%)** (chưa kể dải toolbar 110 px trên phone → 508 px, 69%) | desk đạt; phone 2/3 màn không phải terminal |

---

## 2. P0 — hỏng "dùng được trên điện thoại"

### P0-1 · Mirror mở ở đầu màn hình, không ở cuối sống

- **Đo:** `.hv-term-scroll` `scrollTop 0` tại 0, 4, 12, 25, 40, 55 s sau khi vẽ (`measurements-r2-probe3.json`), `clientHeight 296`, `scrollHeight 756`; dòng cuối **không** nhìn thấy. Chỉ khi xterm được focus (Tap hay gõ) nó mới nhảy xuống 460. Ảnh `mobile-01-rest.png` (đầu) so với `mobile-11-statuschip.png` (sau khi chạm).
- **Ai bị:** mọi scope `read` (mật khẩu review), host chưa bật `HERDVIEW_HERDR_BIN`, hc live trên phone. Native không bị vì lưới fit đúng hộp.
- **Vì sao quan trọng:** agent chờ ở **dòng cuối** (câu hỏi, `❯` prompt). Màn hình đầu là output cũ; người dùng phải biết mình phải cuộn — không có gợi ý nào. Đây đúng loại lỗi "terminal đứng yên" mà người vận hành phàn nàn.
- **Sửa:** trong `TuiTerminalView`/`attach.ts` (nhánh mirror): sau lần viết frame đầu và **mỗi frame sau đó khi người dùng chưa cuộn lên** (`viewportY === baseY` trước khi viết), `scrollToBottom()`; khi đang ở History giữ vị trí. Test: `ux-terminal-firefox` mở trang 390×740, đợi 2 s, assert dòng cuối nằm trong hộp.

### P0-2 · Dropdown và popover trong suốt 65% đè lên terminal

- **Đo:** `.ui-dmc__panel` computed `background rgba(8,6,4,0.65)`; `elementsFromPoint` qua một item menu thấy `xterm-screen` ngay dưới panel. Ảnh `mobile-08-menu.png` ("Refresh backends" xuyên qua "ok 1 - envelope round-trips"), `desktop-06-reading.png` (Reading tools không đọc được "Fold", "Line-height").
- **Gốc:** `vendor/confluence/.../dropdown-menu/index.css:3` và `popover/index.css:3`: `--ui-dmc-surface: var(--aui-overlay, …)`. Confluence định nghĩa `--aui-overlay` là **surface nâng cao (đặc)**; Herdview (`styles.css:22`) dùng `--aui-overlay` làm **backdrop modal 0,65** → mọi menu/popover kế thừa độ trong suốt đó. `styles.css:119` đã ghi chú dự định tách `--aui-scrim`.
- **Sửa (UX1 follow-up, một lát nhỏ):** `--aui-overlay` → màu surface đặc (`--aui-paper-2`/`--aui-rail`), thêm `--aui-scrim` cho backdrop (§3.5 SDD), mọi `background: var(--aui-overlay)` của backdrop đổi sang `--aui-scrim`. Kiểm: 0 panel có alpha < 1 (`getComputedStyle(panel).backgroundColor`).

### P0-3 · Chrome pane trên điện thoại: 194 px trước, 226 px sau

- **Đo (390×740):** header 44 · tab strip 40 · dải toolbar **110** (breadcrumb 34 + "Viewport | History | Live | Fold" 38 + hàng icon 38) → terminal bắt đầu y=194; hộp terminal 296 px; từ y=486: hàng chế độ "Agent (pi) | Shell Text" 36 · **hai hàng phím** (Enter/Esc/Tab/↑/↓/Ctrl+C/⋯ 36 px; Esc/Tab/Ctrl/Enter/←/↑/⇄/→/↓ 30 px) · textarea 60 · dock 28. Ảnh `mobile-01-rest.png`, `crop-composer.png`.
- **Thanh cuộn trắng:** `.hv-keybar__row` `scrollWidth 574 > clientWidth 198`, `scrollbar-width: thin`, màu auto → 2 px trắng dưới 5 phím đầu (đúng lỗi SDD G39b "scroll row with no affordance", giờ còn hiện scrollbar).
- **Vì sao quan trọng:** 26% màn hình là chrome trước khi thấy một dòng terminal; 30% là khối soạn; terminal 40%. Mục tiêu SDD: chrome 72 px, composer 32 → 60, terminal ≥ 45%.
- **Sửa (UX3b + UX5 gộp):**
  1. Tab strip **28 px**; ◁ ▷ ✕ + vào menu tab (chạm = chọn, giữ = menu), bỏ 8 nút 24 px.
  2. Dải toolbar trên phone **một hàng 44 px**: breadcrumb + "Viewport ▾" (History/Live/Fold vào menu) + ⋯ (Reading/Find/Copy/Re-read/Keyboard/Hide bar). Mục tiêu dải ≤ 44.
  3. **Một** hàng phím: hàng "Enter Esc Tab ↑ ↓ Ctrl+C ⋯" của composer và KeyBar `s3` là hai khái niệm trùng — giữ KeyBar (có pref) và đưa "Ctrl+C", "⋯" vào cuối nó; ẩn scrollbar (`scrollbar-width: none` + edge fade).
  4. Composer 32 px rest → 60 px khi focus (2 dòng), hàng chế độ "Agent (pi) | Shell Text" thành chip trong placeholder/menu.
  Test: `ux-terminal-firefox.mjs` đo terminal ≥ 45% × 740 với composer + keybar mở; 1 hàng phím; 0 scrollbar trong `.hv-keybar__row`.

---

## 3. P1 — làm app "đọc như máy sinh" hoặc mất thông tin

### P1-1 · Sàn 11 px thành chuẩn (desktop)
- **Đo:** 132 lá chữ: **11 px 104** · 12 px 8 · 13 px 19 · 14 px 1. Trước: 11 px 36. Ảnh `desktop-01-rest.png`: pill header, tab, breadcrumb, hàng icon, status, dock, hint — tất cả 11 px.
- **Hướng:** 12 px cho **hàng chính** (tab, breadcrumb, pill, dock, Explorer row đã 13 ✔), 11 px chỉ cho meta (đường dẫn phụ, hint, chú thích). `--hv-text-label` 11,5 → 12; kiểm lại `s8-shell` "≥ 11" vẫn giữ.

### P1-2 · Tab strip (UX5 chưa làm)
- 40 px; mỗi tab có ◁ ▷ ✕ luôn hiện, "+" sau mỗi tab; trên phone 2 tab = 8 nút 24 px, chiếm 60% bề rộng dải; "● 1 2 ◁ ▷ ✕ | pi 2 ◁ ▷ ✕ +" đọc như "1 2 pi 2". Ba nút icon **không có `aria-label`** (Tab walk: `BUTTON` × 3).
- **Hướng:** 28 px, số tab + nhãn + glyph trạng thái; hành động vào menu (chạm giữ / chuột phải); `aria-label` cho mọi nút icon.

### P1-3 · Header: pill trạng thái trùng, "Needs you · 3" chưa dịch, status vẫn dùng `·`
- Desktop header: `online · Interactive · tui · hc · Needs you · 3` (5 pill) **và** status bar: `Herdr session › sample-app › pane 1 · interactive · current · 3 waiting` — cùng thông tin hai lần, hai ngữ pháp. `vi` vẫn "Needs you · 3" (`vi-mobile.png`).
- **Hướng:** header chỉ giữ **một** chip hành động "3 đang chờ" (nút, mở Agents) + chip offline khi cần; "interactive/current/tui/hc" sống ở status bar dạng cột hairline, không dấu chấm (G63, §2.3 SDD); i18n cho header.

### P1-4 · Explorer: "···" luôn hiện ở 16 hàng; glyph không có chú giải
- Ảnh `desktop-01-rest.png`: 16 nút "···" thường trực → mắt đọc cạnh phải trước cả tên pane. Bốn trạng thái glyph (● vàng, ● xanh, ○, chấm nhỏ) không có `title`/legend; `·` trong "1 · pane 8" là ngữ pháp Herdr (tab số · pane) — **cân nhắc giữ** nhưng thống nhất: hoặc dùng "1 pane 8" như Herdr TUI, hoặc "1 · pane 8" ở **mọi** nơi (palette, picker đang dùng "·" cho host:port — khác nghĩa).
- **Hướng:** "···" chỉ hiện khi hover/focus/long-press (đã có `.ui-tvc__row:focus-within .hv-x-more` ở `s5.css:165`, mở rộng cho hover); `title` cho glyph + một dòng chú giải trong header rail khi hover glyph.

### P1-5 · i18n rò hai chiều
- `en` có tiếng Việt cứng trong component: `ChatDock.tsx:442` "Phiên mới", `NewSession.tsx:120` "Phiên mới", `CommandMenu.tsx:311` "Cho phép mọi đường dẫn" + các đoạn ghi chú attach (`desktop-12-chat-sheet.png`: một section lẫn en/vi).
- `vi` còn tiếng Anh: header "Needs you · 3", placeholder "Prompt pi on wR:p1…", "Shell Text", "Agent (pi)", "Viewport/History (600)/Live/Fold", "Hide bar", "Prompt bar".
- **Hướng (UX9):** đưa 7 chuỗi trên vào `i18n.ts` (`Record<MessageKey,string>` đã chặn nửa dịch), sửa 3 chuỗi vi cứng; test `i18n.test.ts` quét `src/components` tìm ký tự không ASCII ngoài `i18n.ts`.

### P1-6 · Chat sheet: Attach giải thích kỹ thuật, bị cắt ngang; "Waiting yes"
- `desktop-12-chat-sheet.png`: với pane Herdr (không attach được) vẫn hiện "Attach — Attaching is herd-core's terminal.put; a Herdr TUI pane has no such method." + đoạn vi 2 dòng **chạy mất ngoài mép panel** (không wrap) + checkbox + "more". Phone: 2 dòng.
- Dòng collapsed đọc **"Waiting  yes"** (chip trạng thái + chip trả lời nhanh đầu tiên không ngữ cảnh).
- **Hướng:** khi `!availability.ok` chỉ một dòng "Không đính kèm được với pane Herdr" (11 px, muted) và không có nút; wrap mọi `hv-s7-note`; collapsed row: "Waiting · trả lời: yes" hoặc chỉ chip trạng thái + "Trả lời…".

### P1-7 · Mirror fit có sàn 7 px
- Đo: tab 160 cột (2×80) ở 1440 → **11 px** (`terminal:desktop:xtermFont`). Số học từ `attach.ts:178 MIN_FONT = 7` (ô ký tự ≈ 7,8 px ở 13 px): tab 240 cột (2×120, hình dạng TUI thật của người vận hành — hai controller native đang chạy trên máy thật là 138×83 và 129×83) → ≈ 7,5 px, không đọc được; phone không fit, cuộn ngang 384 > 367.
- **Hướng:** sàn fit **10–11 px**; khi không vừa thì (a) tự **zoom pane đang focus** (chỉ vẽ pane đó, các pane khác thành tab dải), hoặc (b) cuộn ngang có fade. Giữ "Fold". Quyết định sản phẩm, không phải CSS.

### P1-8 · Overlay: focus vào ×, Settings lặp mục lục, phone chưa là sheet
- Focus khi mở: Settings → **"Close"**, sheet → **"Close the reply sheet"**, palette → ô tìm ✔. SDD §2.6: focus vào phần tử tương tác đầu tiên.
- Settings desktop: cột mục lục (10 mục) **và** pane "All settings" liệt kê lại **cùng 10 mục** (`desktop-15-settings.png`); cột mục lục 190 px làm nhãn wrap 2 dòng; placeholder tìm bị cắt. Phone: dialog giữa màn 358×592 thay vì sheet đáy.
- **Hướng (UX6):** mở Settings → focus ô tìm; "All settings" pane mặc định mở mục **đầu tiên** (Appearance) thay vì lặp mục lục; phone dùng sheet.

### P1-9 · IA: Machines không với tới trên điện thoại; Agents/Machines còn "giải thích mình"
- Menu compact không có "Machines" (`App.tsx:159 viewItems` chỉ Workbench/Agents/Catalog); ⌘3 không có trên phone → Machines chỉ qua palette.
- Agents desktop (`desktop-v-agents.png`): 3 câu miễn phí methodology trên một màn; hàng rộng 1000 px, chữ chỉ ở hai đầu; glyph "?" cho trạng thái unknown; nút **Open** vàng lặp mỗi row cạnh chip "Waiting". Machines vẫn thẻ 112–140 px.
- **Hướng:** thêm Machines vào `viewItems` (operator không Catalog → có chỗ); Agents: một dòng "Chỉ từ snapshot đã xác nhận" trong `title`/tooltip; "Open" thành ghost, hover mới đậm; Machines bảng 3 cột (UX7b).

### P1-10 · New terminal: mặc định sai với operator Herdr, "Agent…", chú thích dài
- `mobile-18-newterminal.png`: "Create a: **herd-core terminal**" mặc định (operator chủ yếu Herdr), nút "Agent…" đọc như bị cắt, 3 dòng giải thích "Herdr 0.9.5 and herd-core expose no folder listing…", `<select>` 32 px, chip "app-1…app-8" cao 20 px (touch).
- **Hướng:** mặc định theo backend có sẵn (Herdr pane/space khi `tui` online); "Agent…" → "Chọn agent…"; chú thích vào `title`; field 44 px ở 390.

### P1-11 · Palette/picker/sheet: meta "Local host · 127.0.0.1:41543 · …"
- 31 hàng × 2 dòng (52 px), 309 từ; mỗi hàng in host:port của bridge loopback — vô nghĩa với operator một máy — và đường dẫn bị "…". Phone 20 hàng, 220 từ, mép dưới sheet xuyên chữ terminal (P0-2).
- **Hướng:** dòng phụ = `space › tab › agent` (+ cwd khi có chỗ); bỏ host:port khi chỉ một backend; hàng 32 px một dòng, meta vào `title`.

---

## 4. P2 — hoàn thiện

- **Fonts:** `document.fonts.size === 0` vẫn đúng; token gọi Inter/JetBrains Mono nhưng không ship. Quyết định: ship 2 face (subset latin + viet, ~60 KB) **hoặc** bỏ tên khỏi token. Ảnh so sánh `desktop-01-rest.png` với mock `mock-workbench-1440.png` cho thấy khác biệt lớn ở cảm giác "được thiết kế".
- **Reading tools** 280×324, hàng 12 px, 6 nhóm — reflex (SDD §1.3).
- **"waiting 0s"** chip trong Agents và sheet; "Ready  Nothing is waiting on this pane." khi pane `working` đọc lệch trạng thái (working ≠ ready).
- **Keybar nhãn 12,5 px** ✔; Esc/Enter chưa sticky.
- **Light theme** sạch (`light-desktop.png`); terminal giữ tối ✔.
- **Divider/resize** không đo lại ở vòng này (đã nghiệm thu ở lát trước); không thấy hồi quy trong ảnh.
- **Tab walk desktop:** 40 lần Tab đều ở "Terminal input" — xterm nuốt Tab theo thiết kế terminal, nhưng cần một lối ra rõ ràng (Shift+Tab hoặc ⌘K) và ghi trong bảng phím (UX8). Phone: 9 lần Tab cuối cùng đứng yên ở "Terminal input" — textarea soạn nuốt Tab (chèn ký tự) thay vì nhảy; nên để Tab trong composer chuyển focus, chỉ Ctrl+Tab/⌘↵ là phím của pane.

---

## 5. Lat cắt đề xuất (r2-A … r2-F), theo giá trị/độ khó

| Lát | Nội dung | File chính | Test | Độ lớn |
|---|---|---|---|---|
| **r2-A** (quick win, ~nửa ngày) | P0-2 surface đặc + `--aui-scrim`; P0-1 mirror xuống cuối; ẩn scrollbar keybar; `aria-label` 3 nút; focus vào ô tìm/ô đầu khi mở Settings & sheet | `styles.css`, `themes.css`, `attach.ts` (mirror), `TuiTerminalView.tsx`, `s3.css`, `TabStrip.tsx`, `SettingsView.tsx`, `ChatDock.tsx` | `s8-shell-firefox` (0 panel alpha < 1), `ux-terminal-firefox` mới (dòng cuối thấy), `ux-overlay-firefox` (focus đầu) | nhỏ |
| **r2-B** (UX3b + UX5) | P0-3: tab strip 28 + menu tab; dải toolbar 1 hàng 44 trên phone; một hàng phím; composer 32→60 | `TabStrip.tsx`, `PaneToolbar.tsx`, `TerminalComposer.tsx`, `KeyBar.tsx`, `s5.css`, `s3.css` | `ux-terminal-firefox`: terminal ≥ 45% × 740, 1 hàng phím, 0 scrollbar; `s5-workbench-firefox` | trung bình |
| **r2-C** (UX9 + P1-3/5/6) | i18n hai chiều; header 1 chip hành động; status bar hairline không `·`; Attach rút gọn + wrap; collapsed row | `i18n.ts`, `App.tsx` (≤ 2 dòng), `StatusBar.tsx`, `Attach.tsx`, `ChatDock.tsx`, `s7.css` | `i18n.test.ts` quét non-ASCII ngoài i18n; `s7-chat-firefox` | trung bình |
| **r2-D** (Explorer E3/E4 + P1-4) | "···" theo hover/focus; chú giải glyph; E3 dialog hành động, E4 picker `pane.move` | `WorkspaceTree.tsx`, `ExplorerActionDialog.tsx` (mới), `s5.css` | `explorer-firefox` (mở rộng) | trung bình |
| **r2-E** (P1-1 typography + P1-7 fit floor) | 12 px hàng chính; sàn fit 10–11 + auto-zoom pane focus; quyết font | `styles.css`, `attach.ts`, `TabLayout.tsx`, `prefs.ts` (không thêm union) | `s8-shell-firefox` (thang chữ), `ux-terminal-firefox` (tab 240 cột ≥ 10 px) | trung bình, **cần duyệt** |
| **r2-F** (P1-8/9/10/11) | Settings một mục/lần + sheet phone; Machines bảng + vào `viewItems`; Agents bớt tự giải thích; New terminal mặc định Herdr; palette/picker meta gọn | `SettingsView.tsx`, `MachinesView.tsx`, `AgentsView.tsx`, `NewTerminalDialog.tsx`, `CommandPalette.tsx` | `ux-overlay-firefox`, `s6c-machines-firefox`, `roster-firefox` | trung bình–lớn |

Thứ tự: **A → B → C → D → E → F**. A và B gỡ trọn P0; C gỡ "đọc như máy sinh"; D–F là hoàn thiện. Mỗi lát giữ cổng của SDD §4.1 (typecheck 0, unit, build web+operator, Firefox ở 390 và 1440, 0 lỗi contrast mới, số đo trước/sau bằng đúng khoá trong `measurements-r2*.json`).

---

## 6. Những gì vòng này không đo

- Native control (`HERDVIEW_HERDR_BIN`) không chụp ảnh: fixture giả không có; hành vi resize/cuộn đã nghiệm thu ở `terminal-native-firefox.mjs` (xem `2026-12-01-herdview-terminal-native-sdd.md`). Trên máy thật người vận hành đang mở hai controller 138×83 và 129×83 — là cơ sở cho ước lượng P1-7.
- Bàn phím/máy thật (iOS keyboard, safe-area, độ trễ 249 ms) — chỉ đo trên Firefox headless.
- Slash menu (`/`): gõ "/" vào composer của pane (phone) **không** mở menu nào (`s7b-templates`/`[role=option]` = 0); sheet của pane Herdr không có ô "Prompt or command" để thử. Đây là mục "chưa đo" **thứ ba** liên tiếp (S1, SDD §2.5, vòng này) → cần một probe riêng (mở sheet trên pane hc, gõ `/`, đếm mục) trước khi tin rằng menu `/` hoạt động trên đường đi thật.
- Drag divider, IME, find, read-scope không đo lại (đã có suite riêng, không đổi).
