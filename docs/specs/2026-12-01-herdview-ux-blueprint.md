# Herdview — Blueprint UX vòng 3: đánh giá tổng thể, hệ thống component, lưới chuẩn, tính năng sâu

- Ngày 2026-12-01 (21:00 +07) · đo trên build `4e01ae14` (đang deploy công khai) · nhánh `herdview` = `6457d5b4`.
- Yêu cầu gốc: *"đào kỹ, tôi muốn ra toàn bộ, UI/UX chứ không phải chỉ 1 vài bug"* và *"cực kỳ mỏng và kém hiệu quả… component khớp nhau, lưới gọn
  đơn giản, dùng hết bộ component đã có"*.
- Văn bản này là **đánh giá toàn app** (kiến trúc thông tin, mọi bề mặt, copy, trạng thái, tương tác) **+ thiết kế hệ thống** (kit, lưới) **+ lộ
  trình**. Nó *không lặp* danh sách P0/P1 của [`2026-12-01-herdview-ux-analysis-r2.md`](2026-12-01-herdview-ux-analysis-r2.md) mà gộp chúng vào
  một bức tranh duy nhất. Số liệu mới có prefix **[r3]**, số liệu cũ có **[r2]**, điều đọc được trong code có **[code]**.
- Ảnh mockup đích: [`2026-12-01-herdview-ux-redesign/shots/r3/mock-desktop-1440.png`](2026-12-01-herdview-ux-redesign/shots/r3/mock-desktop-1440.png),
  [`mock-phone-390.png`](2026-12-01-herdview-ux-redesign/shots/r3/mock-phone-390.png) (nguồn HTML ở `2026-12-01-herdview-ux-redesign/mock/`).

---

## 0. Tóm tắt một trang

**Kết luận.** Herdview đã vượt bước "không dùng được": terminal native ổn, chrome desktop 134 px, Esc/focus đúng, 0 lỗi tương phản, 0 lỗi focus
ring [r2]. Nhưng nó vẫn là **một chồng lát cắt**, chưa phải **một sản phẩm**: 45 file component (10.296 dòng TSX) tự chế mỗi loại bề mặt 2–3 lần
(ba picker, hai composer, hai keybar, hai thanh tab, bốn loại cột/empty state); 125 khoá i18n đối với **511 chuỗi viết cứng (437 unique)**; kho
component vendored có 268 mục mà app **chỉ import 24, toàn primitive, 0 component miền**; không có lưới — mọi chiều cao là số literal (40/37/110/
226) và chữ 11 px chiếm 79% lá chữ desktop [r2]. Người vận hành làm việc việc chính — *"trả lời agent đang chờ"* — mất **5 chạm / 3,4 s trên
điện thoại** [r3], và trước khi gõ được một ký tự phải nhìn qua **508 px chrome (69% màn hình)** [r2].

**Điểm chủ quan, bằng chứng khách quan** (thang 10):

| Trục | Điểm | Bằng chứng chính | Việc quyết định (mục) |
|---|---|---|---|
| Depth (tính năng đủ sâu cho công việc) | **4** | Reply = sheet + chip; Agents = danh sách + giải thích 137 từ; Machines = bảng phẳng; không có "away summary", không toast lỗi, create tách 3 luồng | §8 |
| Efficiency (số chạm/thời gian) | **5** | F1 phone 5 chạm 3,4 s; F4 Machines chỉ đến bằng palette 5 chạm; palette 53–77 dòng khi mở | §4, §8.6 |
| Coherence (component khớp nhau) | **3** | 3 picker, 2 composer, 2 keybar, 2 tab strip, 4 empty state; menu ⋯ 10 mục lẫn "terminal/pane/Herdr pane" | §3, §5, §6 |
| Mobile | **3** | chrome 508/740 px; 46/46 đích chạm < 44 px; keybar tràn (574 > 198 px); Machines không có đường vào | §7, §10 |
| Accessibility | **7** | 0 ring thiếu khi Tab thật; Esc + trả focus đúng 3 overlay; còn: 3 nút không `aria-label`, 3 nhãn composer trùng, đích chạm nhỏ | §10 |
| Feedback / trạng thái | **5** | có Skeleton/Empty/Thinking loader; thiếu: lỗi chỉ `announce` sr-only, không toast, không "while you were away", không cảnh báo hết hạn phiên xem | §8.8 |
| Copy / i18n | **4** | 511 chuỗi cứng; "Needs you · 3" không dịch; VI trong EN ở `ChatDock.tsx:442`, `NewSession.tsx:120`, `CommandMenu.tsx:311`; 3 ngữ pháp nhãn | §9 |
| Visual / lưới | **5** | token đúng (palette, radius, z) nhưng không có thang khoảng cách nào được dùng đều; chiều cao literal; 11 px là mặc định | §7 |

**Năm nguyên nhân gốc** (chi tiết §3): R1 *từng lát tự chế một bề mặt riêng* → không có kit; R2 *ba ngữ pháp nhãn* (Herdr / Ovis / SDD) cho cùng
một vật; R3 *tính năng cắt theo lát, không theo công việc* (side-by-side cũ + TabLayout, 2 composer); R4 *kho component có sẵn không được dùng
vào phần miền*; R5 *không có lưới* → số literal và 11 px thành chuẩn.

**Quyết định chặn, cần người dùng duyệt trước khi làm** (§12):

| # | Quyết định | Vì sao chặn |
|---|---|---|
| **C1** | **Gỡ 193 component "Pro" của Confluence khỏi nhánh công khai** (hoặc làm repo riêng tư) — **đã duyệt, đã làm 21:25** (§12.1) | `origin/herdview` (GitHub `baphuongna/herdgate`, **PUBLIC**) chứa 452 file `herdview/vendor/confluence/`, trong đó `UPSTREAM.md` ghi rõ 193 mục Pro *"carry no license… personal use only… not redistributed"`. Bản deploy công khai **không** chứa chúng (đã kiểm: build operator 8 asset, 0 hit). Xem §12.1 |
| C2 | Design system = **Confluence Free (75, MIT) làm nền + kit 12 recipe tự viết**; mượn *pattern* của component Pro (Agent Inbox, Running Now, Away Summary…) nhưng **không import** | C1; và để "component khớp nhau" cần một lớp kit duy nhất, không import thẳng 24 thứ ở 212 chỗ |
| C3 | Shell chuẩn: tab strip **28**, band **40** (desktop) / **36** (phone), status **22**, composer **32**, keybar **44 một hàng**, header **một pill** | Đổi chiều cao là đổi mọi ảnh chụp/test; cần duyệt một lần |
| C4 | **Một picker** (thay 3) và palette ≤ 20 dòng khi mở; "Split with pane N" ×12 ra khỏi palette | Palette hiện 53–77 dòng [r3] |
| C5 | Agents = **Agent Inbox** (hàng mở ra, Approve/Reject/Open), bỏ phần tự giải thích | 137 từ giải thích, không có hành động theo hàng |
| C6 | Sàn chữ terminal **11 px** + tự zoom pane focus; ship font (~60 KB) hay bỏ tên font | 7,7 px ở 1024×768 [r3], `MIN_FONT = 7` [code] |

**Lộ trình** (§11): S0 chặn (C1 + r2-A, ½ ngày) → **S1 Kit & lưới** (3–4 ngày) → S2 IA & copy (2 ngày) → S3 Depth (4–5 ngày) → S4 Fit & touch
(1–2 ngày) → S5 resize-release (Herdr observe + lease, rời rạc) → S6 Explorer E3/E4 + r2-D/E/F.

---

## 1. Phương pháp, bằng chứng, giới hạn

| Nguồn | Cách lấy | Dùng ở |
|---|---|---|
| **[r3] probe4** `probes/r3-probe4.mjs` → `measurements-r3.json` | Firefox headless, build operator, fixture 11 pane/3 workspace/6 tab; ma trận viewport 7 cỡ (1920×1080 → 360×640) + luồng phone 390×740 + desktop 1440×900: F1 reply, F2 switch, F4 machines, F6 new space, F8 find, settings, palette, menu ⋯; đếm RPC ghi qua bao `tui.rpc` (kết quả: **0 ghi** trong mọi luồng chỉ đọc) | §2, §4, §7, §8 |
| **[r2]** `measurements-r2{,-probe2,-probe3}.json`, 21 ảnh | đã mô tả ở r2 và `HOW-MEASURED.md` | mọi mục có tag [r2] |
| **[code] kho đọc** | 45 file TSX / 10.296 dòng; `src/` 20.311 dòng TS+TSX; CSS 3.474 dòng; `i18n.ts` 125 khoá; extractor chuỗi → `strings-r3.txt` 511/437 | §3, §6, §9 |
| **[code] vendor** | `vendor/confluence/catalog.json` (268: free 75 / pro 193; done 24 / ready 162 / waiting 82); `catalogs.json` 8 thư viện khác | §6 |
| **[r3] mockup** | `mock/desktop.html`, `mock/phone.html` vẽ bằng token của `styles.css`, chụp 1440×900 / 390×740 | §5, §7 |

**Giới hạn, nói trước để không đọc sai:**

- Hai "lỗi" trong `measurements-r3.json` **là lỗi probe, không phải lỗi app**: `phone:settings-inventory:error` dùng testid
  `s8-settings-layer` không tồn tại (thật ra là `s8-settings`); `desktop:F8-find:error` truyền object vào `querySelectorAll`. Settings trên phone
  **có mở** (r2: dialog 358×592). Cả hai sẽ sửa trong probe vòng sau.
- `phone:F6:plus = null` là quan sát thật: trong Explorer gọn, nút "+" chỉ render khi `mode === "sessions" && tuiOnline &&
  inventory.tui === "current"` (`WorkspaceTree.tsx:838–846`); ở mode Panes mặc định không có điểm vào "New space".
- Fixture tổng hợp, headless Firefox, không native control trong fixture; số chạm đo bằng probe có `sleep`, chỉ so **số chạm** và **thứ tự**,
  thời gian chỉ để so sánh tương đối.

---

## 2. Chấm điểm chi tiết tám trục

### 2.1 Depth — 4/10
- Reply [r3]: picker → chọn pane → hàng dock → chip → Send; **5 chạm**, bản chất là "mở sheet rồi tick chip". Không có **decision card** (câu
  hỏi + 2–3 đáp án ngay trên composer), không có "approve/reject" theo hàng agent, không có tóm tắt khi quay lại.
- Agents [r2]: sau UX7 còn 137 từ giải thích; mỗi hàng không mở ra bước cuối, không có hành động theo hàng.
- Machines: một bảng phẳng; không có thẻ số (connected / saved / unreachable), không có stepper ghép thiết bị (pairing đã có ở `cloudPairing.ts`
  nhưng nằm trong Settings › Paired devices).
- Create [code]: 3 luồng riêng — NewTerminalDialog (hc/tui), Explorer "New space" (`creation.kind = "tui-ws"`), tab strip "+". Copy, vị trí, kích
  thước khác nhau.
- Thiếu hoàn toàn: toast lỗi có thể nhìn (hiện chỉ `announce` sr-only), "While you were away", cảnh báo phiên xem công khai sắp hết hạn (2 h).

### 2.2 Efficiency — 5/10
- F2 switch 2 chạm phone / 1 chạm desktop ✔. F8 find 3 chạm, "1/9" ✔ [r3].
- Palette [r3]: **53 dòng (phone) / 77 dòng (desktop)** khi mở, trộn "Current pane / Needs you / Panes (11) / hc target / Split with pane N (×12) /
  Actions (4)". Không ai lướt 77 dòng để tìm "Open diagnostics".
- Menu ⋯ của pane [r3]: 10 mục, hai mục đầu cao 49 px (nhãn dài "Copy working directory /home/demo/projects/app-1"), không nhóm, "Split Herdr pane
  right/down" là thuật ngữ nội bộ.
- Machines trên phone: chỉ qua palette (5 chạm) vì `viewItems` không có Machines khi compact [code `App.tsx`].

### 2.3 Coherence — 3/10 (trục tệ nhất, và là gốc của "mỏng")
Bảng "một vật, nhiều bản" [code]:

| Vật | Số bản | Ở đâu | Hệ quả |
|---|---|---|---|
| Picker chọn pane | 3 | `WorkspaceTree` (rail), picker gọn trong dialog, "Attach" trong ChatDock | 3 giao diện, 3 cách tìm, 3 trạng thái rỗng |
| Composer / ô gõ | 2 ngữ pháp | "Terminal input" (xterm) + "Prompt or command" (ChatDock) — cùng label "Terminal input" cho cả hai ô [r3 `afterChip`] | Người dùng không biết ô nào gửi đi đâu |
| Keybar | 2 hàng chồng | [r2] `scrollWidth 574 > clientWidth 198` | 66 px màn hình + scrollbar trắng |
| Tab strip | 2 | side-by-side cũ (TabLayout) + `TabStrip.tsx` (S5) | Hai ngữ pháp tab (pane-as-tab vs tab Herdr) |
| Empty state | 4 kiểu | Explorer, Agents, Machines, palette — mỗi nơi một câu, một bố cục | — |
| Nhãn cùng một vật | 3 ngữ pháp | "terminal" / "pane" / "Herdr pane" / "wR:p1"; "Needs you" / "Waiting" / "Alerts" / "Inbox" | Copy không thể dịch nhất quán |

### 2.4 Mobile — 3/10
- Chrome trước terminal 194 px, sau terminal 226 px → terminal 296/740 px (40%) [r2]; mockup đích: trước 108 px, sau 184 px (+107 khi có
  decision card) → terminal **444 px (60%)**.
- **46/46 đích chạm đang hiện đều < 44 px** ở 390×740 [r3 ma trận viewport]: tab 40 px cao nhưng rộng ~60, icon 24–28, chip 28, hàng dock 32.
- Landscape phone (844×390): terminal chỉ còn ~150 px sau chrome [r3]; cần chế độ "compact" (band gộp vào header, keybar 36).

### 2.5 Accessibility — 7/10
- Đúng: Tab walk thật 0 ring thiếu; Esc + trả focus cho 3 overlay; `aria-live` cho announce; dialog có tiêu đề.
- Còn: 3 nút icon không `aria-label` [r2]; hai ô composer cùng label; `<section>` Explorer không có tên vùng; tab strip không `role="tablist"`;
  đích chạm; chữ 7,7 px ở 1024×768 là lỗi đọc được, không chỉ là thẩm mỹ.

### 2.6 Feedback / trạng thái — 5/10
- Có: Skeleton (4 chỗ), EmptyState (7), Thinking loader (3), `announce()` sr-only, badge trạng thái.
- Thiếu: **toast** cho lỗi (copy thất bại, hc offline, ghép thiết bị), **trạng thái "đang gửi"** trên Send, **"While you were away"** khi quay lại
  sau > 5 phút có sự kiện chờ, **hết hạn phiên xem** (operator 2 h) không báo trước, **hàng agent đang chạy** không có spinner theo hàng.

### 2.7 Copy / i18n — 4/10
- 125 khoá EN/VI chỉ phủ S8 (Settings) **theo thiết kế**; phần còn lại 511 chuỗi cứng. Ba chuỗi VI trong bản EN [code].
- "Needs you · 3" không dịch; dùng "·" làm dấu phân tách trong nhãn (r2); meta palette in `host:port · ws · tab · wR:p2 · /path` [r3].

### 2.8 Visual / lưới — 5/10
- Token đúng và đã có thang (`--hv-row 26/40`, `--hv-tabs 28`, `--hv-keybar 44`, `--hv-composer 32`, `--hv-text-*`) [code `styles.css:70–92`]
  **nhưng** `--hv-tabs 28` chưa được dùng (tab strip vẫn 40 [r2]), `--hv-keybar 44` bị 2 hàng 66 px vượt, 11 px = 104/132 lá chữ desktop [r2].
- Nghĩa là: **thang đã có, lưới chưa có** — không có quy tắc "hàng nào dùng thang nào", nên mỗi file tự chọn số.

---

## 3. Năm nguyên nhân gốc

**R1 — Từng lát tự chế một bề mặt riêng.** Mỗi slice (S2…S8b, UX1…UX7) thêm một bề mặt đúng cho mục đích của nó, dùng primitive (button 39, badge
38, dialog 28) ghép thủ công. Không có lớp "recipe" ở giữa primitive và màn hình, nên cùng một vật có 2–4 bản (§2.3). 10 file lớn nhất =
4.915 dòng, trong đó `WorkspaceTree.tsx` 1.160 dòng gộp tree + filter + menu + peek + creation + compact.

**R2 — Ba ngữ pháp nhãn.** Herdr gọi *session › workspace › tab › pane*; Ovis gọi *terminal/tab*; SDD gọi *pane/target*. UI hiện lấy cả ba:
"Rename terminal…", "Split Herdr pane right", "Copy terminal ID wR:p1", tab strip "● 1 2 pi 2" (số tab, chữ pane). Không thể dịch một từ mà
app dùng ba từ.

**R3 — Tính năng cắt theo lát, không theo công việc.** "Reply" là một sheet, "decision" là chip trong sheet, "approve" là nút trong Agents view,
"away summary" không có ở đâu — bốn mặt của cùng một công việc *xử lý agent đang chờ*. Tương tự "create" có 3 cửa. Side-by-side cũ vẫn sống cạnh
TabLayout. Người dùng phải *biết cấu trúc repo* để tìm tính năng.

**R4 — Kho component không được dùng vào phần miền.** App import 24 component, **tất cả Free, tất cả primitive** (§6.2); 0 component miền
(agent-inbox, decision-inbox, running-now, away-summary, stat-card, setup-guide, toaster, command-menu, filter-menu, stepper-form, data-table —
đều có trong vendor). Lý do chính đáng: 10/11 mục đó là "Pro" không licence (C1) — nhưng *pattern* của chúng thì lấy được.

**R5 — Không có lưới.** Thang token có, quy tắc không. Chiều cao từng banda là literal: tab strip 40 [r2], band desktop 37, band phone 110, composer
226, dock 28, dialog Settings 900×685, dialog phone 358×592 (không phải sheet). 11 px thành mặc định vì "≥ 11" là quy tắc duy nhất từng được
đặt (`s8-shell`), nên mọi thứ xuống đúng sàn.

---

## 4. Bản đồ công việc người vận hành — hôm nay và đích

Sáu công việc thật (rút từ 2 ngày quan sát + fixture): *đọc pane*, *gõ lệnh*, **trả lời agent đang chờ**, *chuyển pane*, *tìm pane*, *tạo/thu dọn
pane*, *nối máy*. Bảng: cách làm hôm nay (đo) → điểm gãy → đích.

| Công việc | Hôm nay (đo) | Điểm gãy | Đích (recipe/component) | Chạm |
|---|---|---|---|---|
| Trả lời agent đang chờ | phone 5 chạm 3,4 s: picker → pi-worker → dock row → chip → Send [r3] | phải biết pane nào chờ; sheet che toàn màn; không có đáp án nhanh trên composer | **Decision card** hiện ngay trên composer khi pane focus đang chờ (câu hỏi + 2–3 đáp án + "Mở phiên"); pill "3 đang chờ" ở header là đường vào nhanh | **1–2** |
| Chuyển pane | 2 chạm (phone) / 1 (desktop) [r3] | picker khác explorer | **Một picker** (Command Menu pattern) dùng cho cả rail, phone, Attach; tab strip 28 | 1–2 ✔ |
| Tìm pane / lệnh | palette 53–77 dòng [r3] | trộn pane + split + action | Palette ≤ 20 dòng: *Needs you* (nếu có) → *Panes* (8, meta = `ws › tab › pane`) → *Actions* (≤ 8); "Split with…" chuyển sang band ⋯ | 3 |
| Đọc / gõ | terminal 40% màn hình phone [r2]; chữ 7,7 px @1024 | band 110, keybar 2 hàng, composer 226 | band 36 một hàng, keybar 44 một hàng, composer 32, sàn chữ 11 + auto-zoom | 0 (mặc định đúng) |
| Tạo / thu dọn | "+" chỉ ở Explorer mode Sessions [r3]; 3 dialog | không có cửa tạo trên phone; copy khác nhau | **"New…"** một dialog (Space / Tab / Pane / Terminal hc) mở từ rail "+", tab strip "+", band ⋯, palette, empty state; "Close" luôn cuối, màu đỏ | 2 |
| Nối máy / ghép thiết bị | Machines chỉ qua palette trên phone (5 chạm) [r3] | không có trong nav phone; pairing nằm trong Settings | Machines vào nav phone; **Stat cards** (3) + bảng (desktop) / hàng (phone) + **Stepper** ghép thiết bị | 2 |

---

## 5. Kiến trúc thông tin & điều hướng

### 5.1 Một ngữ pháp: Space → Tab → Pane (Herdr) — vòng 4 thêm tầng gốc **Machine** (§13.3)
Bảng thuật ngữ (chi tiết §9.1): **Space** (workspace Herdr) › **Tab** › **Pane** (một terminal). Từ "terminal" chỉ dùng cho *loại đối tượng* ("New
terminal" = pane chạy hc); "target" không bao giờ hiện ra UI; mã `wR:p2` chỉ trong "Copy pane ID".

### 5.2 Shell chuẩn (ảnh mockup r3)

| Banda | Desktop 1440 | Phone 390 | Phone landscape 844×390 | Nội dung — **một việc mỗi banda** |
|---|---|---|---|---|
| Header | 44 | 44 | 44 | brand · view segmented (Workbench/Agents/Machines) · **một pill "3 đang chờ"** · ⌘K · ⋯. Phone: picker pane (tên pane + space) · pill · ⋯ |
| Rail (Explorer) | 248 (⌘B ẩn/hiện) | — (picker) | — (picker) | lọc · tree Space/Tab/Pane, hàng 26 px, hành động hiện khi hover, glyph 10 px: chờ (vàng) / đang chạy (xanh) / rảnh (rỗng) / mất (mờ) |
| Tab strip | **28** | **28** | 28 | tab = "● 1 main" (số tab + tên pane focus), dấu chờ trên tab, "+", ⋯. Bỏ ◁▷✕ luôn hiện (vào menu tab) |
| Band (toolbar pane) | **40** một hàng | **36** một hàng | 0 (gộp vào header ⋯) | breadcrumb `space › tab › pane` · segmented Viewport/History/Live · size 80×44 · Aa ⌕ ⧉ ⋯ (phone chỉ breadcrumb + Aa ⌕ ⋯) |
| Terminal | 1fr | 1fr | 1fr | một pane focus viền 1 px primary; grid 1/2/4 |
| Decision card | tự động, chỉ khi pane chờ | tự động | — | "pi-worker đang chờ · 4 phút" · câu hỏi · 1/2/3 đáp án · "Mở phiên" |
| Composer | **32** mỗi pane | **32** | 32 | `❯ Soạn cho {pane}…` · ⌘↵ · Gửi (phone: Gửi primary) |
| Keybar | — | **44 một hàng** | 36 | Esc Tab Ctrl ← ↑ ↓ → PgUp … Enter (sticky phải), fade, không scrollbar |
| Status | **22** | — | — | hairline: `Herdr session › space › pane` · Interactive · Current · "3 đang chờ" |

Đo trên mockup [r3]: desktop terminal **732/900 px (81%)** (hiện 73–81% [r2] — desktop không mất gì, chỉ *gộp*); phone terminal **444/740 (60%)**
khi có decision card, 551 (74%) khi không — so với hiện tại 296 (40%) [r2].

### 5.3 Chuyển view
Desktop: segmented 3 mục ở header; phím 1/2/3 như nay. Phone: **Machines phải có mặt** (menu ⋯ hoặc segmented cuộn ngang). Catalog chỉ dev
(`OPERATOR` ẩn — giữ).

### 5.4 Thang bề mặt (khi nào dùng cái nào)

| Bề mặt | Dùng khi | Kích thước | Z |
|---|---|---|---|
| Popover / Hover card | xem trước không rời ngữ cảnh (peek ✔) | ≤ 320 | 100 |
| Dropdown / Context menu | hành động trên một đối tượng; động từ, nhóm bằng Separator, nguy hiểm cuối | 205–280 | 100 |
| Dialog | tác vụ có biểu mẫu / xác nhận; ladder **400** (confirm) · **560** (form) · **900** (settings); header 44, footer 52, nút chính bên phải | — | 400 |
| Sheet (phone) | mọi dialog ở ≤ 560 px; `70dvh`, grab handle, header 44, Esc/⌘ | — | 400 |
| Toast | kết quả không chặn (đã copy, lỗi hc, ghép xong) + Undo | 320 | 500 |

**P0-2 (surface 65% trong suốt)** phải sửa trước khi làm bất kỳ recipe nào: vendor `dropdown-menu/index.css:3` và `popover/index.css:3` lấy
`--ui-dmc-surface: var(--aui-overlay…)` trong khi `styles.css:22` đặt `--aui-overlay` làm **backdrop** 65%. Sửa: surface đặc, thêm `--aui-scrim`
cho backdrop (đã ghi chú ở `styles.css:119`). Đây là r2-A.

---

## 6. Hệ thống component "khớp nhau"

### 6.1 Nguyên tắc: 12 recipe, mỗi loại một bản
Kit = `src/components/kit/*` (**mỗi recipe một file, bọc Confluence Free, không logic miền**). Màn hình chỉ được ghép recipe, không ghép
primitive trực tiếp (test `conventions` cấm import `@confluence/components/button` ngoài `kit/` — trừ `workbench` legacy cho đến khi S6 gỡ).

| # | Recipe | Nền (Confluence **Free**) | Dùng ở (thay thế bản tự chế) |
|---|---|---|---|
| 1 | **Row** 26/40: glyph 10 · label · meta · actions-on-hover · pinned | `tree-view` (Explorer) / `button` | Explorer, Agents, Machines, palette, Settings index |
| 2 | **Section header** 11 px muted + count | `separator` | mọi danh sách |
| 3 | **Status pill** 28, một per header | `badge` | header pill, dock chip, tab dot |
| 4 | **Segmented** | `segmented-control` ✔ (đã dùng 11) | view switch, Viewport/History/Live, Agents filter |
| 5 | **Picker** = Command Menu pattern: input + nhóm + meta `ws › tab › pane` | `dialog` + `command` tự viết theo pattern `command-menu` | rail compact, phone picker, Attach |
| 6 | **Menu** | `dropdown-menu` / `context-menu` ✔ | tab ⋯, pane ⋯, rail ⋯, header ⋯ |
| 7 | **Dialog** ladder 400/560/900 | `dialog` ✔ + `form-field`, `select`, `tag-input`, `text-field` | New…, Connection, Diagnostics, Settings |
| 8 | **Sheet** phone | `dialog` + CSS `hv-sheet` | mọi dialog ≤ 560 px |
| 9 | **Peek** | `hover-card` ✔, `popover` ✔ | giữ |
| 10 | **Composer** 32 | `text-area`, `kbd` ✔ | TerminalComposer + ChatDock → **một** component |
| 11 | **Decision card** | `badge` + `button` theo pattern `decision-inbox` (Free) | thay chip trong sheet |
| 12 | **Feedback**: `Toaster`, `Skeleton` ✔, `EmptyState` ✔ (một câu + một action), `ErrorState` (3 dòng), `Spinner` ✔ | `empty-state`, `skeleton`, `spinner`, `kbd`; toaster tự viết theo pattern `toaster` | toàn app |

### 6.2 Bề mặt hiện tại → đích

| Bề mặt (file) | Hiện | Đích |
|---|---|---|
| `WorkspaceTree.tsx` 1.160 | tree + filter + menu + peek + create + compact | `TreeRow` + `FilterMenu` pattern (filter-menu, Free) + menu; tách `useExplorerTree` (hook) ra khỏi render; compact = Picker |
| `TerminalComposer.tsx` 580 + `ChatDock.tsx` 473 | hai composer, hai label | một `Composer` (recipe 10) + `DecisionCard` (11); ChatDock chỉ còn lịch sử/trạng thái |
| `KeyBar.tsx` 150 | 2 hàng, tràn | 1 hàng, `Kbd`, sticky Enter, `overflow:hidden` + fade |
| `TabStrip.tsx` 186 + `TabLayout.tsx` 114 | hai ngữ pháp tab | một `TabStrip` 28 + menu tab; TabLayout legacy gỡ ở S6 |
| `PaneToolbar.tsx` 159 | 3 hàng ở phone | 1 hàng 40/36; History/Live/Fold vào segmented/menu |
| `CommandPalette.tsx` 292 + picker | 53–77 dòng | Picker (recipe 5), ≤ 20 dòng, meta ngắn |
| `SettingsView.tsx` 735 | index + "All settings" lặp 10 mục; phone dialog | một mục/lần (mặc định Appearance), phone = Sheet, thêm mục **Key bindings** |
| `AgentsView.tsx` 526 | danh sách + giải thích | Agent Inbox pattern (C5) |
| `MachinesView.tsx` 310 | bảng | 3 `StatCard` + `DataTable` pattern (desktop) / Row (phone) + `Stepper` pairing |
| `NewTerminalDialog` 248 / New space / tab "+" | 3 cửa | một "New…" (recipe 7) |
| `CommandMenu.tsx` 347 | slash menu (chưa đo được lần thứ 3) | giữ, đưa vào Composer; đo riêng trước khi tin |

### 6.3 Import hiện nay [code] — để thấy độ mỏng
24 component distinct / 212 import: button 39, badge 38, dialog 28, text-field 16, icon-button 16, segmented-control 11, dropdown-menu 7,
empty-state 7, tooltip 7, kbd 5, resizable 4, scroll-area 4, switch 4, skeleton 4, text-area 3, thinking-loader 3, code-block 2, breadcrumb 2,
hover-card 2, card 2, popover 2, select 2, context-menu 2, tree-view 2. **Chưa dùng dù Free:** `filter-menu`, `decision-inbox`,
`notification-stack`, `tips-panel`, `setup-guide` (có `SetupGuide.tsx` tự chế), `form-field`, `tag-input`, `profile-menu`, `toggle-group`,
`checkbox`, `avatar`, `code-block` (2). **Pattern Pro (không import, tự viết):** `agent-inbox`, `running-now`, `away-summary`, `agent-recap`,
`agent-time-split`, `stat-card`, `toaster`, `command-menu`, `stepper-form`, `data-table`.

### 6.4 Không dùng, có chủ đích
`aceternity`, `magicui`, `reactbits`, `motion-primitives`, `cult-ui`, `animate-ui` (0 import hôm nay, **giữ 0**): đây là lớp hiệu ứng/marketing
(aurora, spotlight, marquee, text animate); một workbench terminal cần tĩnh, đo được, 60 fps khi cuộn. 21st.dev/libraries.dev không có item.
"Dùng hết bộ component" đúng nghĩa là **dùng đúng 12 recipe phủ 100% bề mặt**, không phải import nhiều tên.

---

## 7. Lưới & layout chuẩn

### 7.1 Shell grid
- Desktop ≥ 1024: `grid-template-columns: 248px minmax(0,1fr)`; rows `44 / 28 / 40 / 1fr / 22`. Rail ẩn khi < 1024 (⌘B bật tắt).
- Phone dọc (< 560): một cột `minmax(0,1fr)` (mockup r3 vướng đúng lỗi này: cột auto phình 414 > 390 — mọi grid một cột phải `minmax(0,1fr)`).
- Phone landscape (< 500 cao): header 44 / tabs 28 / 1fr / composer 32 / keybar 36; band gộp vào header ⋯.

### 7.2 Thang (đã có trong `styles.css`, cần **dùng**)
- Khoảng cách 2 · 4 · 8 · 12 · 16 · 24 · 40. Hàng 26 (desktop) / 40 (touch, ≥ 560 vẫn 40 nếu pointer:coarse). Đích chạm ≥ 44 (coarse) / ≥ 28 (fine).
- Chữ: 11 (meta) · 12 (hàng chính: tab, breadcrumb, pill, dock — hiện 11) · 13 (body, Explorer row ✔) · 15 (tiêu đề dialog) · 20 (số StatCard).
  Terminal: sàn **11 px** (C6), tự zoom pane focus khi không vừa.
- Radius 6/8/12 ✔. Z ladder ✔. Border 1 px `--aui-border`, focus 1 px primary + 1 px offset.

### 7.3 Quy tắc mỗi loại màn hình
- **List** = Section header + Row ×N + Empty (một câu + một action) + Skeleton cùng kích thước Row. Không giải thích trên đầu list (Agents
  137 từ → 0; Machines câu "One host is connected at a time…" → để vào StatCard subtitle).
- **Form** = Form Field 1 cột ở 390, 2 cột ở ≥ 560; nhãn trên ô; trợ giúp dòng thứ hai; footer nút phụ trái / chính phải.
- **Table** = 3 cột (tên · trạng thái · số phải), không viền dọc; ≥ 560 mới dùng table, dưới đó là Row.
- **Dialog** = header 44 (tiêu đề + ✕) / body 16 px pad / footer 52; **Sheet** = 70dvh.
- **Band** = một hàng, cao cố định theo §5.2; không bao giờ wrap; tràn → menu.

### 7.4 Quy đổi hiện trạng → chuẩn

| Đo | Hiện | Chuẩn | Ghi chú |
|---|---|---|---|
| Tab strip | 40 [r2] | 28 | `--hv-tabs` đã định nghĩa, chưa dùng |
| Band desktop / phone | 37 / 110 [r2] | 40 / 36 | phone gộp 3 hàng → 1 |
| Composer phone | 226 [r2] | 32 (+107 decision card khi cần) | Keybar tách khỏi composer |
| Keybar | 2 hàng 66, scrollbar [r2] | 44, 1 hàng, không scrollbar | |
| Pill header | 5 pill + status trùng [r2] | 1 pill "N đang chờ" | trạng thái khác xuống status 22 |
| Explorer row | 28 | 26 (fine) / 40 (coarse) | |
| Chữ hàng chính | 11 (104/132) [r2] | 12 | |
| Đích chạm phone | 46/46 < 44 [r3] | 0 < 44 | |
| Palette khi mở | 53 / 77 dòng [r3] | ≤ 20 | |
| Dialog Settings | 900×685 / phone 358×592 [r2] | 900 / sheet 70dvh | |
| Terminal phone | 296 px (40%) [r2] | 444–551 (60–74%) [r3 mock] | |

---

## 8. Tính năng: từ mỏng → sâu (10 vùng)

Mỗi vùng: **Hiện trạng (đo)** · **Vấn đề** · **Đích** · **Copy** · **Tiêu chí nghiệm thu**.

### 8.1 Terminal pane (đọc / gõ / tìm / lịch sử / fold / fit)
- Hiện: native control ✔, History/Live/Fold ✔, find 3 chạm "1/9" ✔ [r3]; chữ 11 px @1440, **7,7 px @1024×768** [r3]; `MIN_FONT = 7` [code]; mirror
  phone mở ở **đầu** scroll (0 trong 5,5 s, chỉ 296/756 px thấy) [r2 P0-1]; band phone 3 hàng.
- Đích: band 1 hàng (§5.2); sàn 11 px + auto-zoom pane focus; mirror cuộn xuống cuối khi mở và khi có frame mới nếu đang ở cuối; Page Up/Down
  giữ nguyên (capture-phase ✔); "Back to live" chỉ thoát History ✔.
- Copy: "Viewport / History / Live"; "Find 1/9 · Enter · Esc"; "80×44" tabular.
- Tiêu chí: chữ ≥ 11 px ở mọi viewport ≥ 360×640; terminal ≥ 60% chiều cao phone; mirror `scrollTop` = max trong 300 ms sau attach.

### 8.2 Explorer (Space → Tab → Pane)
- Hiện: 1.160 dòng; hàng 28; filter chỉ ở mode Sessions; "+" chỉ mode Sessions [r3]; peek ✔; pull-to-refresh ✔.
- Đích: Row recipe (26/40) cho cả 3 mode; `FilterMenu` (chờ / đang chạy / rảnh / chỉ có cảnh báo) ở mọi mode; "+" luôn hiện (disabled với tooltip
  lý do); empty state một câu + "New space"; compact = Picker.
- Copy: "Lọc pane…" (placeholder), "New space", "4/11 đang làm" (footer).
- Tiêu chí: 3 mode dùng chung một Row; không có hàng nào cao ≠ 26/40.

### 8.3 Reply / Decision
- Hiện: sheet toàn màn + chip "yes"; 5 chạm [r3]; `ChatDock.tsx:442` chuỗi VI.
- Đích: **Decision card** trên composer (câu hỏi + đáp án 1/2/3 + "Mở phiên"); sheet chỉ để đọc lịch sử; Send có trạng thái "đang gửi → đã gửi"
  (toast + Undo); một Composer.
- Tiêu chí: F1 phone ≤ 2 chạm khi pane đang chờ là pane focus; ≤ 3 khi phải chuyển pane.

### 8.4 Agents / Needs you
- Hiện: 137 từ giải thích [r2]; hàng không mở; "Needs you · 3" không dịch.
- Đích: **Agent Inbox** pattern — filter tab (All / Needs you / Running / Done), hàng mở ra "last steps" + Approve / Reject / Retry / Open; pill
  header cùng số với tab filter; Empty: "Không agent nào đang chờ bạn".
- Tiêu chí: 0 đoạn giải thích; mỗi hàng có ≥ 1 hành động; pill = số hàng "Needs you".

### 8.5 Machines / Hosts
- Hiện: bảng; nav phone không có [r3]; pairing ẩn trong Settings › Paired devices.
- Đích: 3 StatCard (Connected / Saved / Unreachable, mỗi card một action) + bảng desktop / Row phone; **Stepper** "Pair a device" (3 bước) mở từ
  StatCard và từ header ⋯; Machines vào nav phone.
- Tiêu chí: F4 phone ≤ 2 chạm; pairing ≤ 3 bước có tiến trình.

### 8.6 Palette & picker
- Hiện: 53/77 dòng [r3]; meta `Local host · 127.0.0.1:46353 · sample-app · 1 · wR:p2 · /home/demo/…`; "Split with pane N" ×12.
- Đích: Command Menu pattern; nhóm *Needs you* → *Panes* (≤ 8, fuzzy, meta `sample-app › 1 › pane 2`) → *Actions* (≤ 8, động từ) → *Views*;
  gõ `>` = chỉ action, `#` = chỉ pane; **một Picker** cho mọi nơi.
- Tiêu chí: mở palette ≤ 20 dòng; chọn pane ≤ 3 phím; không có `host:port` hay `wR:` trong UI (trừ "Copy pane ID").

### 8.7 Settings
- Hiện: 10 mục; index + "All settings" lặp; phone dialog; 11 khoá prefs literal + hằng số; không có trang phím tắt.
- Đích: một mục/lần (mặc định Appearance); phone Sheet; thêm mục **Key bindings** (danh sách `Kbd` + hành động, tìm được); "Search settings" ✔ giữ.
- Tiêu chí: 0 lặp mục; phone mở ≤ 700 ms là sheet; mọi phím tắt trong app có mặt ở trang Key bindings.

### 8.8 Phản hồi & thông báo
- Hiện: announce sr-only; không toast; không away summary; không báo hết hạn phiên xem.
- Đích: Toaster (thành công 3 s, lỗi 8 s + action); **Away summary** khi quay lại sau > 5 phút và có ≥ 1 sự kiện chờ ("Trong lúc bạn vắng: pi-worker
  chờ 4 phút, build xong"); **hết hạn phiên xem** (operator): banner 10 phút trước + "Gia hạn"; spinner theo hàng agent đang chạy.
- Tiêu chí: mọi lỗi có toast; away summary ≤ 3 dòng, đóng được.

### 8.9 Create (New space / tab / pane / terminal hc)
- Hiện: 3 cửa, 3 dialog; phone không có "+" ở mode Panes [r3]; New terminal mặc định hc (r2).
- Đích: một "New…" dialog ladder 560: loại (Segmented: Space · Tab · Pane · Terminal) → trường theo loại (Select/Tag Input/Form Field) → preview
  đường dẫn; mặc định theo ngữ cảnh (đang ở Herdr → Pane); mở từ rail "+", tab "+", band ⋯, palette, empty state.
- Tiêu chí: tạo pane mới phone ≤ 3 chạm từ bất kỳ đâu; cùng một dialog cho 4 loại.

### 8.10 First run / Help / Diagnostics
- Hiện: `SetupGuide.tsx` tự chế (102 dòng) trong Settings; Diagnostics dialog 112 dòng; Tips không có.
- Đích: Setup Guide pattern (tiến trình + nhóm việc) mở lần đầu và từ header ⋯; Tips panel 6 mẹo (mỗi mẹo một action) sau khi xong guide;
  Diagnostics giữ, thêm "Copy report" và expiry.
- Tiêu chí: lần đầu mở có guide; "Copy report" gồm build, backend, expiry.

---

## 9. Copy & i18n

### 9.1 Thuật ngữ — một từ cho một vật

| Vật | EN | VI | Cấm dùng |
|---|---|---|---|
| workspace Herdr | Space | Space | workspace, session |
| tab Herdr | Tab | Tab | — |
| terminal trong tab | Pane | Pane | terminal (trừ "New terminal" = loại), target, wR:p2 |
| trạng thái chờ người dùng | Needs you | Cần bạn | Waiting, Alerts, Inbox (như nhãn) |
| đang chạy | Running | Đang chạy | working, busy |
| ô soạn | Composer / "Write to {pane}…" | "Soạn cho {pane}…" | Prompt bar, Prompt or command, Terminal input (cho ô chat) |
| lịch sử | History | Lịch sử | scrollback |
| ghép thiết bị | Pair a device | Ghép thiết bị | pairing credential |

### 9.2 Quy tắc
Sentence case; menu động từ trước ("Split right", "Rename…", "Close pane"); không "·" trong nhãn (dùng khoảng trắng + số: "Cần bạn 3"); không
đường dẫn máy trong nhãn (chỉ ở hàng thứ hai, truncate giữa); ellipsis chỉ khi mở dialog; mục nguy hiểm cuối, đỏ, có xác nhận khi mất dữ liệu.

### 9.3 Hai mươi chuỗi sửa ngay (S2)

| Hiện | Thành |
|---|---|
| "Needs you · 3" | `t("nav.needsYou", { n })` → "Cần bạn 3" |
| "Copy terminal ID wR:p1" | "Copy pane ID" |
| "Copy working directory /home/demo/projects/app-1" | "Copy path" (path ở hàng thứ hai) |
| "Split Herdr pane right" / "down" | "Split right" / "Split down" |
| "Rename terminal…" | "Rename…" |
| "Mute alerts on this device" | "Mute this pane here" |
| "Refresh snapshot" | "Refresh" |
| "Go to Machines · hosts and connection" | "Machines" |
| meta palette "Local host · 127.0.0.1:46353 · sample-app · 1 · wR:p2 · /home/demo/…" | "sample-app › 1 › pane 2" |
| "hc target" / "tui" (tag) | ẩn; hoặc "Herdr" / "hc" |
| "Phiên mới" (`NewSession.tsx:120`, VI trong EN) | `t("session.new")` |
| "Cho phép mọi đường dẫn" (`CommandMenu.tsx:311`) | `t("attach.allowAllPaths")` |
| `ChatDock.tsx:442` (VI trong EN) | khoá i18n |
| "Prompt or command" + "Terminal input" (hai ô cùng lúc) | một Composer, một label "Soạn cho {pane}" |
| "One host is connected at a time. Saved hosts show what this browser…" | subtitle StatCard: "Một máy đang kết nối" |
| "What the pane reports" (dock) | "Pane này báo gì" → bỏ, dùng Decision card |
| "Nothing is waiting on this pane." | "Pane này không chờ bạn" ✔ (đã có VI) |
| "Interactive" / "Current" (status) | giữ (thuật ngữ kỹ thuật, có tooltip) |
| tab "● 1 2 pi 2" | "● 1 main" |

### 9.4 Kế hoạch i18n
1. **S2:** đưa 437 chuỗi unique vào `i18n.ts` theo nhóm (`nav.*`, `pane.*`, `explorer.*`, `agents.*`, `machines.*`, `palette.*`, `settings.*` đã có);
   giữ guard `Record<MessageKey, string>`; test mới `i18n-leak.test.ts` quét JSX: chữ có dấu tiếng Việt trong bản EN và chuỗi EN không có `t()`
   ở các nhãn/aria → fail (mở rộng `conventions.test.ts` của Ovis).
2. **S2:** rà VI theo bảng §9.1 (một người, 1 giờ).
3. Sau S2: 100% nhãn đi qua `t()`; `strings-r3.txt` chỉ còn placeholder/path động.

---

## 10. Accessibility & responsive checklist (cửa ngang cho mọi slice)

- [ ] Mọi nút icon có `aria-label`; mọi `section` có tên vùng; tab strip `role="tablist"`, tab `role="tab"`, `aria-selected`.
- [ ] Đích chạm ≥ 44 px khi `pointer: coarse` (hàng 40 + gap 4); đo lại "46/46 < 44" → 0.
- [ ] Mở overlay: focus vào phần tử tương tác đầu tiên (ô tìm / nút chính), Esc đóng và trả focus (đo bằng Tab walk thật, không chuột).
- [ ] Chữ ≥ 11 px mọi viewport ≥ 360×640; ≥ 12 px cho hàng chính; không dựa màu duy nhất (glyph + chữ).
- [ ] `prefers-reduced-motion`: không animate sheet/toast.
- [ ] Landscape phone và 360×640: band gộp, keybar 36, không cuộn ngang trang.
- [ ] Toaster/announce: `aria-live="polite"`, lỗi `assertive`.

---

## 11. Lộ trình (S0 → S6) và cửa ngang

| Slice | Nội dung | Số liệu đích (đo lại trên cùng khoá) | Thử nghiệm |
|---|---|---|---|
| **S0 Chặn** (½ ngày) | C1 (§12.1) + r2-A: surface đặc + `--aui-scrim`; mirror cuộn xuống cuối; ẩn scrollbar keybar; `aria-label` 3 nút; focus ô tìm khi mở Settings | P0-1/P0-2 đóng; `s8-shell`, `terminal-native-firefox` | unit 379, Firefox suites |
| **S1 Kit & lưới** (3–4 ngày) | `kit/*` 12 recipe; Row cho Explorer/Agents/Machines; Menu recipe (pane ⋯ 10 → 7 mục, nhóm); Dialog/Sheet recipe; shell 28/40/36/22; một Composer 32; Keybar 1 hàng 44; một pill | tab 28, band phone 36, composer 32, keybar 44, chrome phone ≤ 184 (+107), chữ hàng chính 12, 46/46 → 0 | `s5-workbench-firefox` cập nhật hình dạng |
| **S2 IA & copy** (2 ngày) | §9 toàn bộ; một Picker; palette ≤ 20 dòng; Machines nav phone; "New…" một dialog; Settings một mục + sheet + Key bindings | palette ≤ 20; F4 phone ≤ 2 chạm; F6 ≤ 3; 0 chuỗi VI trong EN; `t()` 100% nhãn | `i18n-leak.test.ts`, `workbench-firefox` |
| **S3 Depth** (4–5 ngày) | Decision card; Agent Inbox; Toaster + Away summary + expiry banner; Machines StatCard + Stepper; Setup guide + Tips | F1 phone ≤ 2 chạm; Agents 0 từ giải thích; mọi lỗi có toast | `roster-firefox`, `ux-overlay-firefox` |
| **S4 Fit & touch** (1–2 ngày) | sàn 11 px + auto-zoom; 44 px; landscape | chữ ≥ 11 @360×640; 0 < 44 | `terminal-native-firefox` mở rộng ma trận |
| **S5** | resize-release (observe + lease) — rời rạc, theo SDD terminal §5 | — | — |
| **S6** | Explorer E3/E4; gỡ side-by-side legacy; r2-D/E/F | — | — |

Mỗi slice: typecheck → unit → Firefox → **probe r3 trên cùng khoá** (chrome px, chạm, dòng palette, đích < 44, chuỗi cứng) → build web+operator →
deploy → kiểm byte công khai → ghi learning-log. Không slice nào chạm `frontend/ovis/`, vendor inventory, dependency.

---

## 12. Quyết định cần duyệt

### 12.1 C1 — Component "Pro" của Confluence trên repo công khai (chặn, ngoài phạm vi UX nhưng phát hiện trong lúc kiểm kho)
- Sự thật: `herdview/vendor/confluence/UPSTREAM.md`: *"the 193 Pro items are reconstructed from Affect UI's public demo bundles and carry no
  license. They are kept here for personal use only and are not redistributed."* `git ls-tree origin/herdview` có **452** file dưới
  `herdview/vendor/confluence/` (kể cả `code/components/agent-inbox/index.tsx`), vào từ commit `fc68eea2`; `origin/main` có 0. Repo
  `baphuongna/herdgate` là **PUBLIC**. Build operator công khai **không** chứa Pro (8 asset, grep 0 hit; `CatalogView` không build khi
  `OPERATOR`). App chỉ import Free.
- Phương án: **(a) khuyến nghị** — xoá `code/components/<pro>` khỏi lịch sử nhánh `herdview` (`git filter-repo --path-regex` hoặc rebase
  tương tác từ `fc68eea2`), force-push `origin/herdview` (nhánh do tôi tạo hôm nay; `main` không đổi), `.gitignore` thư mục Pro, giữ bản đọc
  ở `~/.cache/herdview-vendor/confluence-pro/` (không build); giữ Free 75 + manifest + `UPSTREAM.md` + 2 licence. **(b)** làm repo riêng tư
  — không đổi code, đổi độ mở. **(c)** giữ nguyên — không khuyến nghị.
- **Đã làm (01/12 21:25 +07, sau khi người dùng duyệt C1):** `herdview` viết lại lịch sử từ `fc68eea2`
  bằng `git filter-branch --index-filter` (144 commit, 17 merge giữ nguyên, 549 commit, subject không
  đổi; đúng 296 file xoá, tất cả trong danh sách Pro; 0 đường dẫn Pro còn lại trong lịch sử); 193 thư
  mục Pro vào `herdview/.gitignore`; `SOURCE-MANIFEST.sha256` sinh lại cho 155 file tracked (bản cũ trừ
  dòng Pro, chỉ khác hash `UPSTREAM.md` vì sửa notice); `UPSTREAM.md` ghi lại việc này; bản đầy đủ
  (7,9 MB) chỉ còn ở `~/.cache/herdview-vendor/confluence-full/`; `refs/backup/herdview-pre-purge`
  (`1723bd17`) giữ lịch sử cũ cục bộ, không push. Force-push có lease lên `origin/herdview`; `main`
  không đổi. Giới hạn: GitHub vẫn có thể giữ object cũ theo SHA cho đến khi GC của họ — không có gì làm
  được từ phía client ngoài việc không tham chiếu nữa.

### 12.2 Các quyết định sản phẩm
**Người dùng duyệt toàn bộ C2–C7 và yêu cầu chạy subagent song song (01/12 21:20 +07).** Phân wave xem §11 và `/tmp/hv-workers.md`.
- **C2** design system: Confluence Free + kit 12 recipe; pattern Pro tự viết (không import). Ảnh hưởng: mọi slice S1+.
- **C3** shell chuẩn §5.2 (28/40/36/22, composer 32, keybar 44 một hàng, một pill). Mockup r3 là hợp đồng hình ảnh.
- **C4** một Picker; palette ≤ 20 dòng; "Split with…" rời palette.
- **C5** Agents = Agent Inbox pattern (thay view hiện tại, giữ dữ liệu/roster).
- **C6** sàn chữ terminal 11 px + auto-zoom pane focus; ship font (≈ 60 KB woff2 Inter + JetBrains Mono subset) hay bỏ tên font khỏi token.
- **C7** (nhỏ) bỏ "Interactive / Current" khỏi status 22 hay giữ với tooltip — đề nghị giữ, tooltip.

---

## 13. Vòng 4 — thiết kế lại toàn bộ (2026-12-03)

- Yêu cầu: *"thiết kế lại toàn bộ herdview một cách hoàn chỉnh hơn, hiện quá chắp vá; tận dụng toàn bộ catalog; các component phải đồng bộ;
  tính năng thực sự có ích, settings chuẩn; tree phải đủ Machines rồi mới đến Space… terminal frame là ổn, đừng động đến nó"*.
- Nhánh làm việc `feat/hv-redesign` (tách từ `herdview` @ `2c3fa221`), chỉ merge về `herdview`.
- **Ngoài phạm vi, cấm sửa**: terminal frame. Gồm `TerminalPane.tsx`, `terminal/*`, `lib/client/{attach,session}.ts`,
  `styles/{terminal-frame,phone-compact}.css`, cùng chrome phone/input đã chốt 03/12: nhập trực tiếp, hàng phím kéo được, header phone một hàng,
  cỡ chữ theo màn hình. Token toàn cục mà frame đọc thì không được đổi giá trị. Nếu một phase cần chạm frame thì dừng lại và hỏi.

### 13.1 Hiện trạng đo lại (audit 03/12, ba hướng: shell/tree, settings/tính năng, catalog)

| Vùng | Vấn đề [code] | Hệ quả |
|---|---|---|
| Tree | Gốc của tree là Space. Không có tầng Machine. Terminal hc có `machineId` nhưng không được nhóm. Host đã lưu và thiết bị chỉ nằm ở MachinesView. `WorkspaceTree.tsx` dài 1190 dòng | Không biết mình đang ở máy nào. Có hai nơi xem máy |
| Shell | View là state React, không có route. Compact hiện tiêu đề "Catalog" cho Machines (`App.tsx:342`). ConnectionDialog mount ×2, NewTerminalDialog ×3, đổi tên tab ×2. TabStrip dùng `window.confirm`, tree lại dùng AlertDialog. Ba breakpoint khác nhau (560/768/1024). Khi offline chỉ còn skeleton | Back/refresh mất vị trí. Hành vi lệch nhau giữa các nơi |
| Settings | "Highlight waiting panes" là control chết. Density chỉ ảnh hưởng chính trang Settings. Mục Key bar và Machines chỉ có nút đóng Settings. Reset chỉ xoá `s8`; Export báo sai. Tuỳ chọn terminal nằm ở 3 nơi. Không dùng kit/Confluence nào (button thô, select native) | Settings "có cho có" |
| Tính năng | Wizard "Agent…" trong NewTerminalDialog tự unmount. Nút SessionRef luôn bị disabled. Agents mở hàng ra thì rỗng. Chime chỉ kêu khi đang mở view Agents. Thông báo chỉ báo kết nối, không có thông báo OS. Chat dock đọc như tài liệu giao thức. Còn nhiều chuỗi tiếng Anh viết cứng (menu app, ConnectionDialog, chat/*, Agents) | Tính năng có nhưng không giúp được việc |
| Catalog | Confluence dùng 28/51 component. Chưa dùng: avatar, change-summary, color-picker, comment-thread, date-picker, decision-inbox, email-draft, filter-menu, message-actions, notification-stack, number-input, otp-input, pagination, profile-menu, progress-tracker, rating, reaction-bar, smart-recommendation, tag-input, time-picker, tips-panel, toggle-group, tool-call-card. Cả `blocks/`, `illustrations/`, `motion/` đều 0. Kit có StatusPill, Composer, DecisionCard, Peek, Spinner, useToast nhưng không dùng | Mỗi màn tự chế menu, dialog, empty, pill, row |
| Token/CSS | Token dùng mà chưa định nghĩa: `--aui-fg`, `--aui-accent`, `--aui-surface-2`, `--aui-fill-2`, `--hv-usable-height`, `--hv-statcard-min`. Có px lệch thang trong s5/s7/s8. CSS chia theo đợt phát hành (s2–s8) thay vì theo component | Lệch màu và khoảng cách giữa các màn |

### 13.2 Nguyên tắc

1. **Một kit, một lần.** Mỗi loại bề mặt có một recipe trong `src/components/kit`, dựng trên Confluence. Màn hình chỉ import từ `kit`; chỉ kit
   import `@confluence/*` (sẽ có lint rule chặn). Recipe bổ sung: `SettingsSection/SettingRow`, `Switch`, `ToggleGroup`, `NumberField`,
   `TagField`, `ConfirmDialog`, `EmptyState` (có illustration), `FilterMenu`, `Notice` (notification-stack), `EntityRow` (avatar + status +
   hành động).
2. **Một ngữ pháp điều hướng: Machine → Space → Tab → Pane** (thay §5.1). Machine là tầng gốc ở mọi nơi: tree, picker, palette, breadcrumb.
3. **Tính năng phải phục vụ một việc**: trả lời agent, chuyển máy/space, tạo terminal, đọc lại. Control nào không đổi hành vi thật thì bỏ.
4. **Không chạm frame.** Shell mới bao quanh `#hv-terminal`; slot header phone (`#hv-landscape-pane-actions`) giữ nguyên hợp đồng.
5. **i18n và a11y là cửa ngang**: không thêm chuỗi viết cứng; mọi control có nhãn; đích chạm ≥ 36 px trên phone.

### 13.3 Kiến trúc thông tin

```
Header: brand · [Workbench | Agents | Machines] · "N đang chờ" · ⌘K · profile-menu (kết nối, theme, ngôn ngữ, Settings, About)
Rail (Explorer):
  ▾ ● gate-01 (đang kết nối)              ← Machine: host Herdr hiện tại
      ▾ Space "api"   ▸ Tab 1 · Tab 2      ← Tab chỉ hiện khi Space có > 1 tab
          ● pane main  ◌ pane logs
  ▾ ● hc fleet · build-box                 ← Machine trong fleet hc (machine.list)
      ● terminal pi-worker · ◌ shell
  ▸ ○ laptop-home (đã lưu · 2 giờ trước)   ← host đã lưu: thu gọn, tóm tắt cache, nút "Kết nối"
  ＋ Thêm máy
```

- **Nguồn dữ liệu**:
  - Host Herdr đang kết nối, lấy từ `hello` + snapshot.
  - Terminal hc nhóm theo `machineId`, kèm `MachineSummary`.
  - Host đã lưu và thiết bị bridge, lấy từ `lib/client/machines.ts` (`hostRows`, `s6.cachedHosts`).
  - Gộp thành một `MachineNode[]` trong `lib/client/explorer-model.ts`. Đây là hàm thuần, có unit test.
- **Một kết nối tại một thời điểm**: bấm một máy khác sẽ mở xác nhận chuyển kết nối; tóm tắt cache giữ dạng *last-known* (hiện mờ, có giờ).
- **Offline** hiện dữ liệu last-known kèm banner "Mất kết nối · thử lại", không chỉ có skeleton.
- **Machines view** trở thành trang chi tiết máy: tình trạng, phiên, thiết bị, hành động. Nó không còn là bảng phẳng thứ hai. Bấm vào máy trên tree sẽ mở trang này.
- **Route hash**: `#/w/<machine>/<space>/<tab>/<pane>`, `#/agents`, `#/machines/<id>`, `#/settings/<section>`. Back, refresh và link chia sẻ được đều giữ đúng vị trí.
- **Breakpoint thống nhất** (một file `lib/client/breakpoints.ts`): phone ≤ 560 (giữ `PHONE_QUERY` của frame), compact < 768, wide ≥ 1024.

### 13.4 Bản đồ catalog → chỗ dùng (mục tiêu: 51/51 có chủ, hoặc ghi rõ lý do bỏ)

| Component Confluence | Dùng ở |
|---|---|
| tree-view, filter-menu, badge, avatar, context-menu | Explorer: Machine/Space/Tab/Pane; lọc "đang chờ / đang chạy / máy" |
| decision-inbox, tool-call-card, message-actions, reaction-bar | Agents = hộp quyết định; kết quả lệnh và tool trong chat dock; hành động theo tin nhắn |
| notification-stack | Toast/thông báo thống nhất (thay `useToast` lẻ); thông báo OS chỉ là bản sao |
| profile-menu | Menu kết nối/tài khoản ở header (thay menu "Herdview" tự chế) |
| tips-panel, progress-tracker | Setup guide và lần chạy đầu; mẹo theo ngữ cảnh |
| empty-state + `illustrations/*` | Mọi trạng thái rỗng: không có máy (`integration-grid`), không có agent (`agent-team`), offline (`frost-cloud`), không tìm thấy (`ghosted-chat`), quá nhiều tab (`tab-overload`) |
| toggle-group, segmented-control, switch, number-input, select, color-picker | Settings (density, theme, cỡ chữ UI, màu nhấn) |
| tag-input | Settings → Quick replies; lọc Agents theo nhãn |
| time-picker | Settings → Notifications → giờ yên lặng |
| change-summary | Trang máy: "thay đổi từ lần kết nối trước" (space/pane mới, pane mất) |
| smart-recommendation | Palette: gợi ý "trả lời pi-worker", "kết nối lại gate-01" |
| comment-thread | Ghi chú theo pane/agent (lưu local) — phase sau, ưu tiên thấp |
| pagination | Agents và lịch sử thông báo khi > 50 dòng |
| `motion/number-ticker`, `shimmer-loader` | Bộ đếm "N đang chờ"; skeleton |
| breadcrumb, kbd, hover-card, popover, tooltip, card, dialog, dropdown-menu, scroll-area, resizable, separator, skeleton, spinner, thinking-loader, code-block, checkbox, form-field, text-field, text-area, button, icon-button | Giữ nguyên vai trò, nhưng chỉ đi qua kit |
| **Không dùng, có chủ đích** | date-picker, email-draft, otp-input, rating: không có việc nào trong herdview cần. `blocks/*` (logo-marquee, testimonial-wall) là component marketing. `motion/grid-background`, `text-reveal` là trang trí. Ghi vào kit/README |

**Bổ sung sau khi Pro về lại (`f2f19d92`)** — phân loại 111 component Pro theo việc dùng được thật:

| Nhóm | Số | Component | Dùng ở herdview |
|---|---|---|---|
| Có API props, khớp dữ liệu herdview | 13 | agent-inbox, decision-card, approval-card, away-summary, agent-recap, command-menu, combobox, integration-settings, integration-picker, comments-panel, agent-trail, agent-tree, data-table | Agents = `agent-inbox` (board/list, Approve/Reject/Open); câu hỏi pane = `decision-card`; "Trong lúc bạn vắng" khi kết nối lại = `away-summary`/`agent-recap`; palette = `command-menu`; chọn máy/space = `combobox`; cấu hình máy trong Settings = `integration-settings`; thêm máy = `integration-picker`; ghi chú pane = `comments-panel`; lịch sử pane = `agent-trail`; trang máy = `agent-tree` (Machine → Space → Pane có trạng thái) |
| Có API, nhưng herdview không có dữ liệu | 52 | token/cost/trace/context/model-*: `context-window`, `cost-waterfall`, `trace-waterfall`, `agent-flame-graph`, `model-router`, `guardrail-funnel`, `judge-bracket`… | Chỉ dùng khi backend có số liệu tương ứng (token, chi phí, trace). Hiện herdview chỉ biết pane/agent/trạng thái, nên các mục này chưa có chỗ dùng; ghi trong kit/README |
| Chỉ là demo cứng, không props (≤ 30 dòng, dữ liệu viết sẵn) | 46 | `running-now`, `toaster`, `setup-guide`, `stat-card`, `permission-request`, `model-picker`, `usage-meter`… | Không nhúng được nguyên trạng (luôn hiện dữ liệu mẫu). Dùng bản Free/kit cùng chức năng (`Toaster`, `Stepper`, `StatCard`) |

### 13.5 Settings chuẩn (một trang, mục trái / nội dung phải; phone dùng sheet)

| Mục | Nội dung | Lưu |
|---|---|---|
| Chung | Ngôn ngữ, theme (sáng/tối/hệ thống), màu nhấn, cỡ chữ UI, **density áp dụng toàn app** | `herdview.pref.*` |
| Terminal | **Một chỗ duy nhất** cho cỡ chữ theo màn hình (đọc/ghi `read-options`, không đổi frame), line height, cuộn, con trỏ, hàng phím trên thiết bị cảm ứng | đã có (`s2.*`) |
| Thông báo | Bật thông báo OS (xin quyền), âm báo toàn cục, loại sự kiện (agent chờ / lỗi / mất kết nối), giờ yên lặng | mới |
| Máy & kết nối | Danh sách máy (host đã lưu + thiết bị gộp), máy mặc định, tự kết nối lại, xoá cache máy | gộp từ MachinesView |
| Bàn phím | Danh sách phím tắt tìm được (`kbd`); sửa thứ tự hàng phím cảm ứng (chỉ dữ liệu, không đổi frame) | mới |
| Trả lời nhanh | Mẫu trả lời (`tag-input`) dùng ở DecisionCard/composer | mới |
| Dữ liệu | Xuất/Nhập JSON mọi `herdview.pref.*`, **Reset tất cả**, xoá cache (có ConfirmDialog) | sửa |
| Giới thiệu | Phiên bản herdview/gate/backend, trạng thái kết nối, mở Diagnostics, link Catalog (dev) | mới |

Gỡ: "Highlight waiting panes" (chết) và các nút stub chỉ đóng Settings.

### 13.6 Tính năng sửa/sâu thêm

- Wizard Agent trong NewTerminalDialog: sửa lỗi tự unmount, gộp ba luồng tạo (space / tab / terminal hc) thành **một dialog "Tạo"** có toggle-group.
- Nút SessionRef bật đúng điều kiện. Chat dock dùng tool-call-card / message-actions; viết lại copy cho người dùng, không phải giao thức.
- Agents: hàng mở ra có nội dung thật (câu hỏi, đáp án, "Mở pane", lịch sử ngắn); lọc bằng filter-menu.
- Âm báo và thông báo OS chạy toàn cục, không phụ thuộc view đang mở; tôn trọng giờ yên lặng.
- Palette: lệnh cho settings, theme, ngôn ngữ, chuyển máy; gợi ý bằng smart-recommendation; vẫn ≤ 20 dòng khi mở (C4).
- Một host dialog: mỗi dialog (Connection, Tạo, Đổi tên, Confirm) mount **một lần** ở `DialogHost`, gọi qua hook.
- Sửa tiêu đề compact; bỏ so sánh side-by-side cũ (`splitKey`) nếu được duyệt (Q3).

### 13.7 Lộ trình

| Phase | Nội dung | Cửa ra (verify) |
|---|---|---|
| **P0 Nền** | Định nghĩa token thiếu, thang rem; recipe kit mới (§13.2); lint chặn import `@confluence` ngoài kit; CSS theo component cho shell (giữ nguyên file frame) | typecheck sạch; unit pass; frame-diff = 0 |
| **P1 Shell** | Route hash; `breakpoints.ts`; `DialogHost`; ConfirmDialog thay `window.confirm`; profile-menu ở header; notification-stack | Back/refresh giữ vị trí; mỗi dialog mount 1 lần |
| **P2 Explorer** | `explorer-model.ts` (Machine→Space→Tab→Pane, test); tách WorkspaceTree thành `explorer/*` (< 400 dòng/file); trang chi tiết máy; offline last-known | Tree hiển thị đủ máy (host + fleet + đã lưu); chuyển máy có xác nhận |
| **P3 Settings** | Dựng lại theo §13.5 bằng kit; density toàn app; xuất/nhập/reset tất cả | 0 control chết; mọi pref đi qua một store |
| **P4 Tính năng** | §13.6 | Wizard tạo agent chạy hết; thông báo OS + giờ yên lặng |
| **P5 Hoàn thiện** | i18n toàn app (vi/en), dọn CSS theo đợt, cập nhật suite Firefox (testid giữ nếu được), tài liệu kit/README, chụp 375/768/1440 sáng/tối | 0 chuỗi cứng mới; suite xanh; ảnh so sánh |

Mỗi phase là một hoặc vài commit trên `feat/hv-redesign`. Mỗi phase build và test riêng, rồi kiểm trong trình duyệt ở 375, 768 và 1440 trước khi sang phase tiếp theo.

### 13.8 Quyết định cần duyệt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| Q1 | Thư viện UI | **Đã chốt 03/12: không thêm deps; dùng thẳng toàn bộ Confluence (Free + Pro), không dựng lại.** Commit `f2f19d92` đã đưa 193 mục Pro trở lại nhánh (C1 đảo ngược). Có mã dùng được: 162 components (51 Free + 111 Pro), 2 blocks, 18 illustrations, 4 motion; 82 mục Pro (51 screens, 14 blocks, 13 illustrations, 4 motion) là file 0 byte ở cả upstream nên không dùng được — màn hình ghép từ components. Bảng §13.4 sẽ mở rộng sang các component Pro (agent-inbox, away-summary, running-now, decision-card, toaster, command-menu, setup-guide, data-table, model-picker…) |
| Q2 | Catalog còn là view cấp cao hay chuyển vào Giới thiệu (dev)? | **Chuyển vào Giới thiệu**: người vận hành không cần |
| Q3 | Gỡ so sánh side-by-side cũ (`splitKey`)? | **Gỡ**: TabLayout của Herdr đã thay thế |
| Q4 | Giữ testid/selector cũ cho suite Firefox, hay viết lại suite? | **Giữ testid** nếu phần tử còn tồn tại; viết lại phần Explorer/Settings |

### 13.9 Trạng thái 03/12 — UI dựng trước, core làm sau

Chủ dự án chốt: phần nào chưa có thì dựng UI chi tiết trước, backend/core làm sau. Chỗ nào UI chưa có dữ liệu thật đều ghi `// UI-only (core later)` trong code.

| Phase | Đã có UI | Chỉ UI (chờ core) |
|---|---|---|
| P1 Shell | Route hash `lib/client/route.ts` (`#/w`, `#/agents`, `#/machines[/<id>]`, `#/catalog`; `#pane=`/`#settings/` giữ nguyên ở back-layers); `breakpoints.ts`; HostMenu (kit 21) ở header; Notices trong hộp Thông báo; ConfirmDialog thay `window.confirm` ở TabStrip; sửa tiêu đề compact | DialogHost (gộp dialog mount nhiều lần) chưa làm |
| P2 Explorer | `explorer-model.ts` (Machine → Space → Tab → Pane, test); `components/explorer/*` (MachineExplorer thay WorkspaceTree ở App, WorkspaceTree nhúng `embedded`); chuyển host đã lưu có xác nhận; trang chi tiết máy `machines/MachinePage.tsx` | Thử lại kết nối cloud tạm; cache last-known cho bridge cục bộ; Làm mới host đã lưu chưa nối; trạng thái thu/mở máy chưa lưu pref |
| P3 Settings | 8 mục §13.5 trong `components/settings/*`, `settings-data.ts` (xuất/nhập/reset, `isQuietNow`), density toàn app, alias link cũ (`language→appearance`, `keybar→shortcuts`, `devices→machines`, `setup→about`) | `s9.notify.error` (chưa backend nào báo agent lỗi), `s9.terminal.touchKeys`, `s9.machines.default`, `s9.machines.autoReconnect` — mới lưu pref, chưa có nơi đọc |
| P4 Agents | Board 3 làn (kit 20b), FilterMenu + tìm kiếm + Board/List (`s9.agents.filter`, `s9.agents.view`), panel chi tiết (side/Sheet) với DecisionCard trả lời thật qua `sendPromptOrText`, Empty có hình | Lịch sử đầy đủ (hiện chỉ đổi trạng thái thấy từ lúc mở trang); Approve/Reject chưa có đường thật nên ẩn |

Đợt 2 (03/12):
- Notifier toàn app: `lib/client/notifier.ts` (thuần, có test) + `components/useNotifier.ts` gắn ở App.
  - Đọc `s9.notify.{os,waiting,disconnected,quiet*}` và `s4.sound`.
  - Báo hai sự kiện có nguồn thật: pane chuyển sang `blocked` và mất kết nối.
  - Snapshot đầu tiên chỉ ghi nhận, không báo; nguồn đang re-check thì không báo; pane đã mute (`s5.muted`) thì không báo; trong giờ yên lặng thì im.
  - Âm báo không phát khi đang ở Agents, vì view này đã tự chime.
  - Thông báo OS chỉ hiện khi tab bị ẩn; bấm vào sẽ mở đúng pane.
- Palette có nhóm "Cài đặt" (chỉ hiện khi đã gõ), mỗi mục §13.5 một dòng; từ khoá có cả hai ngôn ngữ.
- AgentBoard (kit 20) tự ẩn Approve/Reject khi không có handler (`data-answers="none"`, kit.css); bỏ `TimeBadge` cùng CSS thừa.

Còn lại:
- DialogHost.
- Chữ cứng tiếng Anh trong Pro `agent-inbox` ("Needs you", "Nothing here", tên làn) chưa dịch được.
- Suite Firefox đã sửa theo DOM mới nhưng chưa chạy: máy dev chưa có Firefox.

---

## Phụ lục A — Chỉ số bằng chứng (khoá → giá trị)

| Khoá | Giá trị | Nguồn |
|---|---|---|
| `phone:F1` | 5 chạm, 3399 ms, 0 RPC ghi | measurements-r3 |
| `phone:F2` / `desktop:F2` | 2 chạm 1599 ms / 1 chạm 604 ms | r3 |
| `phone:F8` | 3 chạm 973 ms, "1/9" | r3 |
| `phone:F4` | palette, 5 chạm 2786 ms | r3 |
| `phone:F6:plus` | null (chỉ mode Sessions) | r3 + code |
| `phone:palette` / `desktop:palette` | 53 / 77 dòng | r3 |
| `phone:terminalActions` | 10 mục, 2 mục cao 49 px | r3 |
| `desktop:settings` | 10 mục, index + "All settings", 145 từ | r3 |
| viewport matrix | 46/46 đích < 44 px; xterm 11 px @1440, 7,7 px @1024×768 | r3 |
| chrome | desktop 134 px; phone 398 + 110 band = 508 (69%) | r2 |
| composer phone | 226 px; keybar 574 > 198 | r2 |
| chữ desktop | 11 px 104/132 | r2 |
| strings | 511 cứng / 437 unique / 125 khoá | code (strings-r3.txt) |
| components | 45 file 10.296 dòng; import 24 distinct / 212 (all Free) | code |
| vendor | confluence 268 (75 free / 193 pro); 7 thư viện khác 0 import | code |

## Phụ lục B — Ghi chú probe r3
- `probes/r3-probe4.mjs <operator-dist>` (tự chứa: head + fixture + body). `FLOWS_ONLY=1` bỏ ma trận viewport. Luôn đặt
  `HV_ROOT=/home/bom/source/herdgate/herdview`.
- Sửa cho vòng sau: testid `s8-settings`; selector find; thêm probe slash-menu trong pane hc riêng (lần 3 chưa đo được vì fixture không có
  `s7b-templates`); đo mockup bằng cùng harness (`mock/*.html` qua `http.server` loopback).
