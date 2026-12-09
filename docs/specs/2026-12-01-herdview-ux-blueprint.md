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

- [x] Mọi nút icon có `aria-label`; mọi `section` có tên vùng; tab strip `role="tablist"`, tab `role="tab"`, `aria-selected`.
  → 09/12: xong — 90 file `.tsx` có `aria-label`; `TabStrip.tsx` tablist/tab/`aria-selected`; 45 suite UI kiểm (`2026-12-09-herdview-spec-audit.md`).
- [x] Đích chạm ≥ 44 px khi `pointer: coarse` (hàng 40 + gap 4); đo lại "46/46 < 44" → 0.
  → 09/12: xong — `fit-firefox.mjs:353/:557` + K1 `rowFaces` (`test/ui/firefox.mjs`, kit + s4-agents 44×44).
- [x] Mở overlay: focus vào phần tử tương tác đầu tiên (ô tìm / nút chính), Esc đóng và trả focus (đo bằng Tab walk thật, không chuột).
  → 09/12: xong — `fit-firefox.mjs:446/:456` (mở/Esc/trả focus), 28 suite kiểm focus.
- [x] Chữ ≥ 11 px mọi viewport ≥ 360×640; ≥ 12 px cho hàng chính; không dựa màu duy nhất (glyph + chữ).
  → 09/12: xong — `fit-firefox.mjs` assert chữ UI < 11 px ở **mọi** case (12/12 = 0); lưới terminal theo sàn `FONT_MIN_BY_SCREEN` (S4-fit, `read-options.ts:115`).
- [x] `prefers-reduced-motion`: không animate sheet/toast.
  → 09/12: xong — `test/ui/s8-shell-firefox.mjs` (D11).
- [x] Landscape phone và 360×640: band gộp, keybar 36, không cuộn ngang trang.
  → 09/12: xong — case 844×390 / 640×360 / 360×640 ở `fit-firefox.mjs:140`; `ux-frame-firefox.mjs:487`.
- [x] Toaster/announce: `aria-live="polite"`, lỗi `assertive`.
  → 09/12: xong — `kit/Toaster.tsx:78` polite, `ErrorBoundary.tsx:58` assertive.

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

Đợt 3 (03/12) — view **Insights** (`#/insights`, Ctrl/⌘+4, palette "Go to Insights"), chỉ FE:
- **Overview**: đếm pane/máy, "đổi gì từ lúc mở", checklist thiết lập + bước tiếp theo, "Cần bạn" (DecisionInbox, mở pane thật), danh sách pane (12 đầu, "Show all"), thời gian theo trạng thái (đồng hồ của trang), recap, monitor một pane.
- **Activity**: sự kiện backend trong phiên (lọc theo ngày, phân trang), findings (lỗi restore, pane chờ, notice).
- **Notes**: ghi chú theo pane, đánh giá pane xong, reaction notice, giờ digest hằng ngày (toast), bản status update để copy — tất cả lưu pref trên máy này.
- **Lab**: 122 card dữ liệu mẫu, gắn nhãn "Sample data", nạp khi cuộn tới; build operator bỏ tab này.
- Không giả hành động backend: không undo, không approve, "Send email" chỉ copy, pairing luôn báo chưa hỗ trợ.
- Catalog: 185/186 mục có mã nguồn đã dùng; `billing-schedule` hỏng; 81 mục screens/blocks/illustrations/motion là file rỗng trong book.

Đợt 4 (03/12) — sidebar Spaces đọc được (vẫn là TreeView của book, chỉ đổi nội dung các slot):
- Tên pane qua `lib/client/pane-label.ts` (hàm thuần, có test): prompt shell `user@host: ~/a/b` → `b` + dòng phụ `~/a`; đường dẫn file chạy → tên chương trình (`powershell`) + cwd; tiêu đề chỉ là số hay id (`1`, `wG:p1`) → agent, rồi thư mục cwd, rồi "Shell N". Tiêu đề thô nằm ở hover.
- Dòng pane: glyph trạng thái (shell trơn là icon terminal, agent là icon robot, thay dấu "·") · tên · dòng phụ mờ (tab khi Space có nhiều tab, thư mục) · nhãn "Cần bạn" + nền vàng nhạt khi pane chờ.
- Dòng Space: ô số như herdr (số Herdr báo, thiếu thì theo thứ tự) mang màu trạng thái to nhất — xám rảnh, viền xanh "thở" đang chạy, vàng đặc có pane chờ; tên đậm; số pane đang chờ; số pane luôn hiện.
- Hàng máy: tên ngắn ("Local host", địa chỉ ở hover), tóm tắt "N spaces · M panes" (co trước tên máy); máy fleet trống chỉ ghi "No terminals"/"Offline" trên hàng, không thêm dòng ghi chú. Dòng đang mở có vạch màu bên trái.
- Terminal herdr-core lẻ trên host Herdr có tiêu đề nhóm "Terminals · N", tách khỏi các Space.
- Danh sách terminal fleet và space last-known dùng cùng tên/dòng phụ. Sheet "Switch pane" trên điện thoại chưa đổi (thuộc phone chrome đã đóng băng).

Đợt 4b–4c (03/12) — màn Agents và Machines:
- Agents chỉ liệt kê **agent thật**, không phải pane, Space hay shell (`lib/client/agent-roster.ts`, có test). Một terminal là agent khi backend nói vậy: Herdr có mục trong `snapshot.agents[]` (`meta.agentName`); herdr-core có `status.app`, hoặc `argv` đang chạy một chương trình agent đã biết (`pi`, `claude`, `codex`…, kể cả `node …/claude/cli.js`). Hàng đang re-check hoặc báo trạng thái chỉ agent có (`blocked`/`working`/`done`) vẫn giữ (`isAgentRow`). Công tắc "hiện shell" của bản trước đã bỏ.
- Thẻ agent nói **agent nào, chạy ở đâu, đang làm gì**. Tên là "chương trình · dự án" (`pi · Ecom`). Dự án lấy theo thứ tự: tên người đặt, thư mục cwd, tab có tên, rồi Space. Dòng mô tả (`cardLineOf`) = câu hỏi / việc đang làm (tiêu đề terminal, bỏ prompt, đường dẫn và tiêu đề chỉ lặp tên) — rồi "Máy › Space · đường dẫn". Kit chỉ hiện `where` khi mở rộng thẻ, nên nơi chạy phải nằm trong dòng mô tả.
- Machines: bảng 3 cột thẳng lại — `<td>` không còn `display:flex` (flex chuyển vào div con), trước đó trình duyệt gộp ô làm danh sách pane tràn sang cột Status. Cột Panes (`machines/PaneSummary.tsx`): "N panes · M đang chờ", 5 pane đầu (pane chờ lên trước) với tên đọc được + space/thư mục, rồi link "+N pane khác" sang trang máy. Hai nhóm lựa chọn (lọc pane, runtime mặc định) chung một dòng, câu giải thích chuyển vào tooltip.
- Machines là **host đăng ký trên herdgate**, không phải "Herdr TUI qua bridge" (`lib/client/gateRoster.ts` + `components/machines/useGateRoster.ts`, có test). Với mỗi Gate có device đã lưu, trang dò bằng một device: mở socket, gửi hello, đọc `hello.agents` (mọi host của tài khoản, kèm online), rồi đóng. Dò lúc mở màn, mỗi 60 giây (Gate chỉ đẩy presence của room mình), và khi bấm "Kiểm tra lại". `hostRows(… gate)`: hàng đã lưu lấy tên host và online/offline từ Gate, kèm "trình duyệt này: act/read"; host Gate liệt kê mà trình duyệt chưa có device là hàng `gate` ("Chưa ghép ở trình duyệt này", nút Ghép). Herdr TUI và herdr-core là backend trong host đang mở; bridge local chỉ là đường kết nối. Dò lỗi thì không thêm hàng nào, chỉ một dòng lý do. Chưa có device nào thì một dòng mời ghép.
- Còn thiếu: version của host (Gate không gửi `hostInfo` trong hello của device, chỉ có trong `/v1/admin/overview`); bridge local chưa biết mình là room nào trên Gate.

Đợt 4d (03/12) — Machines dùng chung danh sách máy với sidebar:
- Bảng Machines vẽ đúng `buildMachineNodes` của sidebar (`lib/client/machines-table.ts`, có test): mỗi máy một hàng cùng kiểu — host Herdr đang kết nối, từng máy herdr-core, host đã lưu — rồi các host chỉ Gate liệt kê (hàng `gate`). Trước đây host đang mở là một hàng gom mọi pane của session, còn máy herdr-core nằm trong khối "herdr-core machines" gập riêng; nhìn như hai loại máy khác nhau.
- `hostRows` chỉ còn là nguồn tên herdgate, presence Gate và cache cho hàng host. Key hàng host giữ key cũ, nên thứ tự và ẩn đã lưu vẫn áp dụng; máy herdr-core dùng id node (`fleet:…`). Host đang kết nối không ẩn được.
- Dòng phụ: backend · đường nối · phiên bản · quy mô (`Herdr TUI + herdr-core · local bridge · 3 space · 6 pane`, `herdr-core · ssh://… · hc 0.1.21 · 8 pane`). Cột Panes chỉ có pane của chính máy đó (`nodePaneKeys`). Tình trạng: host theo inventory session / presence Gate, máy herdr-core theo trạng thái hc báo.
- Khối gập "herdr-core machines" bỏ khỏi màn Machines. Thao tác của nó vào menu ⋯ từng hàng như sidebar: Mở chi tiết · Kết nối ngay / Thử lại · Đổi tên · Sao chép địa chỉ · Ẩn · Xoá (đỏ, cuối, MachineDialog xác nhận). "Thêm máy SSH" là một nút dưới bảng, chỉ hiện khi herdr-core đang online. Trang chi tiết host vẫn mở được hộp thoại fleet cũ.

Đợt 5 (03/12) — **Subagents**: xem và điều khiển worker Herdgate Agents (plugin `dev.herdgate.agents`):
- Herdgate Agents là kiểu subagent: một pane Pi mở worker (advisor / committee / handoff) trong pane riêng; worker chỉ trả lời pane cha. Màn Agents có thêm chế độ thứ ba **Subagents** cạnh Board/List (cùng pref `s9.agents.view`). Ở chế độ này bộ lọc và ô tìm của bảng ẩn đi.
- Dữ liệu đi qua backend tui: 4 lệnh đọc (`agents.list|report|history|read`) và 5 lệnh ghi (`agents.send|interrupt|hold|unhold|close`). Lệnh ghi cần scope act, giống mọi lệnh ghi khác (`lib/protocol/subagents.ts`, nằm trong `TUI_READ_METHODS`/`TUI_WRITE_METHODS`). Adapter (`adapter/subagents.ts`) tìm plugin bằng `herdr plugin list --json` (plugin phải đang bật). Sau đó nó nạp chính `control.mjs`/`state.mjs` của plugin đã cài, không scope, giống panel của plugin. Mỗi lần chỉ chạy một lệnh, và store luôn được đóng. Tham số được kiểm ở biên: id là hex, brief ≤ 12 KiB, `yes` phải đúng `true`, hold chỉ nhận manual / next-result / until.
- Bản ghi plugin chỉ ra thiết bị qua danh sách trắng (`toSubagent*`), nên cwd, đường dẫn worktree, transcript và text lỗi gốc không bao giờ rời máy. Mọi chuỗi đều bị bỏ ký tự điều khiển và bidi. Thiết bị đọc lại **đúng dạng đã lọc** bằng `readSubagent*`. Lỗi đã gặp: chạy lại bộ lọc thô ở thiết bị làm mất pane cha, model và câu trả lời. Test khứ hồi giữ hai nửa này khớp nhau. Lỗi trả về: `subagents_unavailable` (không có socket, plugin hoặc state) thì màn hiện "chưa có"; `subagents_refused` mang câu của plugin.
- Cây: dùng nguyên `agent-tree` của book qua recipe `kit/SubagentTree.tsx`, một cây cho mỗi pane cha. Workflow có từ 2 worker trở lên thì có nút nhóm (Committee). `lib/client/subagents.ts` là phần thuần và có test. Trạng thái được ánh xạ: closed → stopped; launch_failed/exited/gone → failed; blocked hoặc có attention → waiting; working → running; starting → queued; xong mà có lỗi → failed. Nút nhóm lấy trạng thái cần người nhất. Chữ trạng thái của vendor được thay bằng `t()` qua biến CSS, như AgentBoard. Dòng tóm tắt và tiền của vendor bị ẩn vì plugin không tính tiền; view tự viết tóm tắt.
- Chi tiết (`agents/SubagentDetail.tsx`): aside trên màn rộng, Sheet trên điện thoại. Panel có: câu trả lời (hoặc tiến độ khi Pi dừng giữa chừng), model, nhánh/worktree, giữ, giao, verdict, lịch sử 12 mốc, và đọc màn pane. Nút chỉ hiện khi hợp trạng thái (`subagentAbilities`): gửi follow-up khi worker sẵn sàng (có tuỳ chọn thay brief); ngắt khi đang chạy; Hold (đến khi nhả / tới câu trả lời kế / 1 giờ) và Unhold; Close qua ConfirmDialog, có ô "đóng cả khi đang bận". "Mở pane" chuyển tới terminal `tui:<paneId>` của worker. Thiết bị chỉ đọc thì thấy ghi chú thay cho nút. Danh sách tự làm mới mỗi 5 giây khi tab đang hiện, và ngay sau mỗi thao tác.
- Còn thiếu: chưa thử với plugin thật trên host Herdr (máy dev là Windows); chưa đẩy sự kiện, vẫn đang poll; tạo worker mới vẫn làm từ Pi.

Đợt 6 (03/12) — **Git của pane**: không có màn hay route riêng. Trong Workbench, menu ⋯ của một pane có mục **Git…**. Mục này mở **tab Git** ở cuối hàng tab của workspace (không phải popup), hiện Git ở worktree chứa thư mục của pane. Chỉ bản thiết bị có, vì endpoint operator không mở `git.*`:
- Backend: adapter herdview chạy git trên host (`adapter/git.ts`, `git-run.ts`, `git-parse.ts`), đi qua backend tui với tiền tố `git.*` (`lib/protocol/git.ts`). Lệnh đọc: status, diff, log, show, branches, stashes, remotes, prList. Lệnh ghi nằm trong `TUI_WRITE_METHODS` nên cần scope act: stage/unstage/discard, commit (có amend), mergeAbort, checkout, branchCreate/Delete, merge, stashPush/Apply/Pop/Drop, fetch/pull/push, prCreate (qua `gh`), worktreeRemove. Tạo worktree vẫn đi qua `worktree.create` của Herdr.
- Quyền: `path` chỉ hợp lệ khi trùng một worktree trong `worktree.list` của Herdr (`git_forbidden` nếu không). Runner không dùng shell, file luôn sau `--`, bỏ mọi biến `GIT_*`, đặt `GIT_TERMINAL_PROMPT=0`; lệnh đọc thêm `core.hooksPath=` và `core.fsmonitor=false`; message commit đi qua stdin; credential trong URL/lỗi bị che. Lệnh mạng có timeout 120 s, lệnh khác ngắn hơn. Danh sách worktree dùng để kiểm quyền được cache 3 s. Lỗi trả về: `git_unavailable` (không có git), `git_tool_missing` (thiếu `gh`), `git_timeout`, `git_failed` (kèm câu của git đã che), `invalid_params`.
- Tab Git (từ đợt 7 là một "công cụ pane", dùng chung với Files: `lib/client/pane-tabs.ts` thuần, có test; `components/pane-tools/paneTools.tsx` là kho dùng chung + mục menu + thân tab; `styles/pane-tools.css`): mỗi workspace tối đa một tab Git, gắn với `cwd` của pane đã mở. Mục menu chỉ hiện cho pane Herdr TUI có `cwd` và `workspaceId`, và không có ở bản operator (`VITE_HERDVIEW_OPERATOR`). Tab nằm sau các tab Herdr trong `TabStrip`; khi được chọn, thân pane phủ Git lên trên, terminal vẫn gắn bên dưới (không mất kết nối). "Đang chọn" gắn với pane lúc bấm: bấm một tab Herdr hoặc chọn pane khác thì terminal quay lại, tab Git vẫn ở đó để bấm lại; ✕ đóng tab. Điện thoại ẩn hàng tab (khung phone giữ nguyên) nên thân tab có thanh riêng "Về terminal" + ✕, màn rộng ẩn thanh này. Không có mount nào trong App. `TerminalPane` chỉ thêm import, một dòng `usePaneToolShown`, một dòng `...paneToolItems(terminal, title)` trong menu và một dòng phủ `PaneToolBody`; khung pane giữ nguyên. Worktree được chọn bằng `repoForCwd`: so theo từng đoạn thư mục và lấy worktree sâu nhất; đường dẫn Windows được so không phân biệt `\`/`/` và hoa thường. Thư mục không nằm trong worktree nào thì tab nói rõ, không đoán repo. Phần nặng (`PaneGit` → `GitView`) tải lười khi tab mở lần đầu.
- UI (`components/git/*`): mở ở worktree của pane; đổi sang worktree khác (ô chọn, tab Worktrees) chỉ có hiệu lực trong lần mở đó, dòng nhánh có ↑/↓, nút làm mới, 5 tab qua Segmented: **Changes** (cây Staged/Changes/Conflicts bằng `TreeView` của book, diff bằng `CodeBlock` language diff; stage/unstage/discard từng file hoặc tất cả, banner đang merge + Abort, ô commit + amend), **History** (50 commit/trang tới 200, `git show` của commit chọn), **Branches** (Local/Remote, switch/merge/delete có xác nhận và force, tạo nhánh, stash), **Remote** (upstream, fetch prune, pull rebase hoặc ff-only, push/publish, force-with-lease có xác nhận, danh sách và tạo PR qua `gh`), **Worktrees** (các worktree cùng repo, xoá worktree liên kết, tạo mới qua Herdr). `lib/client/git.ts` là phần thuần có test. Status poll 10 s; mỗi thao tác ghi làm mới mọi truy vấn của repo. Thiết bị chỉ đọc thấy ghi chú thay cho nút.
- Lỗi đã gặp: đổi file trong Changes từng vẽ diff cũ dưới tên file mới trong lúc tải. `useGitQuery` nay gắn kết quả với khoá `[path, method, params]`; đọc lại cùng khoá thì giữ dữ liệu cũ, đổi khoá thì hiện trạng thái tải.
- Đã thử trên repo thật (server giả + adapter thật): stage → commit, history/show, tạo/switch/merge/xoá nhánh, stash pop, push lên remote bare, xoá worktree liên kết; menu ⋯ → Git… trên pane trong repo và pane ngoài repo; tab Git: mở, về terminal qua tab Herdr, bấm lại tab Git, ✕ đóng; điện thoại 375 px: thanh "Về terminal" hiện, không tràn ngang.
- Còn thiếu: chưa thử trên host Herdr thật; diff chưa tô theo từ và chưa stage từng hunk; PR chỉ hỗ trợ GitHub (`gh`); chưa có rebase tương tác, cherry-pick, tag.

Đợt 7 (03/12) — **Files của pane**: cùng kiểu với Git. Menu ⋯ của pane có thêm mục **Files…**, mở **tab Files** ở cuối hàng tab (sau tab Git nếu có): cây thư mục của worktree bên trái, editor bên phải. Chỉ bản thiết bị có.
- Công cụ pane: kho tab tổng quát hoá thành `PANE_TOOLS = git | files` (`pane-tabs.ts`). Mỗi workspace có tối đa một tab mỗi loại, thứ tự luôn Git rồi Files. Mỗi tab gắn với `cwd` của pane lúc mở. "Đang chọn" vẫn gắn với pane. `TabStrip` vẽ cả hai tab qua `PaneToolTabs`. `TerminalPane` vẫn chỉ có 4 dòng thêm như đợt 6, chỉ đổi tên.
- Backend: `adapter/fs.ts` đi qua backend tui với tiền tố `fs.*` (`lib/protocol/fs.ts`):
  - `fs.list {dir}`: thư mục trước, sắp theo tên có số; ẩn `.git`; tối đa 2000 mục, quá thì có `truncated`.
  - `fs.read {file}`: trả `{text, size, mtimeMs}`; tối đa 1 MiB; có byte NUL hoặc không phải UTF-8 là `fs_binary`; giữ BOM.
  - `fs.write {file, text, baseMtimeMs, force}`:
    - Có `baseMtimeMs`: file đã đổi trên host thì trả `fs_conflict`. Nếu `force`, ghi đè.
    - Không có `baseMtimeMs`: là tạo file mới. Tên đã có thì trả `fs_exists`, không bao giờ đè file cũ.
- Quyền:
  - `path` phải là một worktree trong `worktree.list` (cache 3 s, như Git).
  - `dir`/`file` là đường dẫn tương đối, không có `..`, không đụng `.git`.
  - Gốc và đích đều được realpath, nên symlink trỏ ra ngoài worktree bị chặn (`fs_forbidden`).
  - Cả ba lệnh, kể cả đọc, nằm trong `TUI_WRITE_METHODS` (cần scope act), vì worktree có thể chứa bí mật. Thiết bị chỉ đọc thấy ghi chú.
  - Endpoint operator: 03/12 **mở** `fs.*` (cùng quyết định với `git.*`, `agents.*`, `worktree.*` — xem §14.E); trước đó không mở.
  - Lỗi: `fs_not_found`, `fs_not_file`, `fs_too_large`, `fs_binary`, `fs_conflict`, `fs_exists`, `fs_forbidden`, `fs_failed` (chỉ log mã errno).
- UI (`components/files/*`; tải lười `PaneFiles` → `FilesView`):
  - Cây dùng `TreeView` của book; tải lười từng thư mục khi mở rộng; mở sẵn tới thư mục của pane.
  - Nút tạo file mới trong thư mục đang chọn (kiểm tra tên trước) và nút tải lại cây.
  - Editor là textarea có cột số dòng cuộn theo, không dùng dependency mới:
    - Tab chèn thụt lề theo file (tab, hoặc 2 dấu cách); Ctrl/⌘+S lưu; Esc rời ô.
    - Thanh trên có: đường dẫn, nhãn "Chưa lưu", số dòng · CRLF/LF, nút đọc lại, nút Lưu.
  - Giữ kiểu xuống dòng: file CRLF được đổi sang LF khi mở và đổi lại khi lưu (`lib/client/files.ts`, có test).
  - Hỏi trước mọi việc làm mất chỗ sửa dở: mở file khác, đọc lại, về cây, ✕ đóng tab.
  - Lưu bị đụng (`fs_conflict`) thì hiện hộp "Tệp đã đổi trên host": Huỷ (mặc định) hoặc Ghi đè.
  - Trạng thái (thư mục mở, file, chỗ sửa dở) nằm trong `filesMemory`, nên về terminal rồi quay lại tab vẫn còn; đóng tab thì xoá.
  - Điện thoại (≤ 720 px) chỉ một cột: cây, hoặc editor có nút "Mọi tệp".
- Đã thử (server giả + adapter thật, repo git thật):
  - menu ⋯ → Files…, cây mở sẵn `src/`;
  - sửa file CRLF, Tab, Ctrl+S, kiểm byte trên đĩa vẫn là CRLF;
  - đổi file trên đĩa rồi lưu: hiện hộp conflict;
  - mở file khác khi chưa lưu: hiện hộp hỏi bỏ;
  - về terminal rồi quay lại tab Files;
  - tạo `notes.md`;
  - điện thoại 375 px: cây ↔ editor, không tràn ngang.
  - Test: `fs-adapter` (symlink bỏ qua trên Windows), `files-model`, `pane-tabs`.
- Còn thiếu:
  - chưa thử trên host Herdr thật;
  - chưa có tô màu cú pháp, tìm/thay, đổi tên, xoá, tạo thư mục;
  - chưa có tự lưu;
  - file > 1 MiB hoặc nhị phân chỉ báo lỗi, không mở.

Phần còn lại: spec đầy đủ ở §14.

---

## 14. Spec phần còn lại (2026-12-03)

Bản redesign vòng 4 đã vào nhánh `herdview` (commit `9d656c0d`). Mục này là spec cho mọi việc còn lại, chia ba nhóm:

- **A**: phía UI, làm được ngay.
- **B**: cần core/backend.
- **C**: kiểm thử và phát hành.

Mỗi việc ghi:

- **Mục tiêu**
- **Hiện trạng**: đo trên code ngày 03/12.
- **Thiết kế**
- **File**: các file sẽ sửa.
- **Xong khi**: tiêu chí nghiệm thu.

Ràng buộc chung:

- Không sửa terminal frame:
  - `TerminalPane.tsx`
  - `components/terminal/*`
  - `styles/terminal-frame.css`
  - `styles/phone-compact.css`
  - `lib/client/{attach,session}.ts`
  - rule `.hv-key` trong s3.css
- Việc nào buộc phải đụng frame thì đánh dấu **[cần chủ dự án duyệt]**.
- Không thêm npm dep mới.
- Component Pro chỉ được import trong `components/kit/`.
- Mọi chữ hiển thị phải đi qua `t()` và có đủ EN + VI.

### 14.0 Cách đã thiết kế lại (vòng 4, nhìn lại)

Mục này ghi lại cách vòng 4 được dựng, để ai làm tiếp vẫn giữ đúng hướng.

**1. Nguyên tắc nền.**
- **Terminal frame là ranh giới cứng.** Mọi thay đổi chỉ nằm ở phần vỏ bao quanh (shell, Explorer, Settings, Agents, Machines), không đụng vào phần vẽ và nhập liệu của terminal.
- **Dùng thẳng component Confluence Free và Pro, không dựng lại.** Mỗi component vendor được bọc đúng một lần thành một "kit recipe" trong `src/components/kit/`:
  - Màn hình chỉ import từ `@/components/kit`, không bao giờ gọi vendor trực tiếp.
  - Component Pro chỉ được import trong `kit/`; `test/kit-conventions.test.ts` kiểm luật này.
  - Recipe nhận dữ liệu theo kiểu của herdview và tự map sang kiểu của vendor, ví dụ `toAgentTask`. Nhờ vậy, khi vendor đổi, chỉ phải sửa một file.
  - Danh sách recipe nằm trong `kit/README.md`:
    - 13–19: Settings, Switch, ToggleGroup, NumberField, TagField, Choice, Empty có hình
    - 20 / 20b: AgentBoard / SelectableAgentBoard
    - 21: HostMenu
    - và các recipe khác: ConfirmDialog, FilterMenu, Notices.
- **Logic thuần tách khỏi React.** Mỗi màn có một module trong `lib/client/` không đụng DOM, nên `node:test` chạy trực tiếp được:
  - `route.ts`, `explorer-model.ts`, `agents-board.ts`, `settings-data.ts`, `notifier.ts`
  - Component chỉ lo đọc state và vẽ.
- **Dựng UI trước, làm core sau.** Chủ dự án chốt hướng này. Phần nào chưa có dữ liệu thật:
  - vẫn có UI đầy đủ, chỉ lưu pref;
  - được ghi `// UI-only (core later)` trong code;
  - được liệt kê ở §13.9 và nhóm 14.B.
- **Chỉ báo sự thật đã được xác nhận.** Trạng thái chỉ lấy từ snapshot đang current. Nguồn đang kiểm tra lại thì giữ giá trị cũ. Không bao giờ suy đoán từ text trong terminal. Không có cách xử lý thật thì không hiện nút: ví dụ AgentBoard ẩn Approve/Reject bằng `data-answers="none"`.

**2. Kiến trúc thông tin.**
- **Bốn view cấp cao**, mỗi view có route hash riêng (`lib/client/route.ts`): Workbench `#/w`, Agents `#/agents`, Machines `#/machines[/<id>]`, Catalog `#/catalog`.
  - Back, refresh và link chia sẻ đều quay về đúng chỗ.
  - App đẩy route bằng `history.pushState`, và nghe `hashchange` để cập nhật lại view.
  - Link cũ không bị gãy: `#pane=` và `#settings/<mục>` vẫn do `back-layers.ts` xử lý. `parseRoute` trả `null` cho các link đó nên view hiện tại được giữ nguyên.
- **Explorer theo cây Máy → Space → Tab → Pane** (`explorer-model.ts`, `components/explorer/*`):
  - Có ba loại máy: host đang kết nối, máy hc trong fleet, và host đã lưu. Host đã lưu thu gọn mặc định và hiện dữ liệu lần cuối.
  - Mỗi máy có trang chi tiết `machines/MachinePage.tsx` (`#/machines/<id>`).
  - Chuyển sang host khác phải xác nhận trước.
  - `WorkspaceTree` cũ được nhúng vào làm phần thân của máy đang kết nối (prop `embedded`).
- **Header gọn lại thành HostMenu** (kit 21: Free `profile-menu` trong `popover`):
  - Chấm trạng thái kết nối kèm tên host.
  - Menu gồm: Kết nối, Máy, Cài đặt, Chẩn đoán, Hướng dẫn, Đăng xuất (operator).
  - Trên phone chỉ còn chấm trạng thái.
- **Một bộ breakpoint dùng chung** (`breakpoints.ts`):
  - Phone ≤560px, khớp với `use-phone.ts` của frame.
  - Compact <768px: Explorer chuyển thành dialog, nút đổi view chui vào menu ⋯.
  - Wide ≥1024px: panel phụ nằm cạnh nội dung.

**3. Settings: một trang, mục bên trái, nội dung bên phải; trên phone dùng sheet.**
- **Tám mục.** Mỗi mục là một file trong `components/settings/`; `SettingsView.tsx` chỉ còn khung và thanh điều hướng.
  - Chung: ngôn ngữ, theme, phong cách màu (`s9.style`: Confluence gốc — mặc định — hoặc Herdview amber; `data-style` trên `<html>`, token trong `styles.css` + `styles/themes.css`), màu nhấn, cỡ, mật độ
  - Terminal
  - Thông báo
  - Máy & kết nối
  - Bàn phím
  - Trả lời nhanh
  - Dữ liệu: xuất, nhập, reset, xoá cache
  - Giới thiệu
- **Tìm kiếm** theo `SECTION_META.keywords`, có từ khoá cả hai ngôn ngữ. Palette dùng chung dữ liệu này cho nhóm "Cài đặt".
- **Mọi lựa chọn lưu qua `prefs.ts`.**
  - Key theo namespace: `s8.*` là có từ trước, `s9.*` là mới ở vòng 4.
  - Import chỉ nhận đúng định dạng `herdview.prefs/1`, key phải khớp `IMPORTABLE_KEY`, file ≤512KB, và giá trị phải là kiểu đơn giản.
- **Link cũ có alias**: `language→appearance`, `keybar→shortcuts`, `devices→machines`, `setup→about`.

**4. Agents: một board thay cho danh sách tab.**
- **Ba làn: Cần bạn / Đang chạy / Xong**, dựng từ Pro `agent-inbox` qua kit 20/20b.
  - `agents-board.ts` quyết định làn, thứ tự và dòng mô tả của mỗi card.
- **Thanh công cụ:**
  - FilterMenu lọc theo trạng thái và máy (`s9.agents.filter`).
  - Ô tìm kiếm.
  - Chuyển Board/List (`s9.agents.view`).
- **Panel chi tiết**: nằm bên cạnh khi màn rộng, thành Sheet trên phone.
  - Trả lời nhanh bằng DecisionCard, gửi thật vào pane qua `sendPromptOrText`.
  - Có nút Mở pane và biên nhận đã xem (`useSeenReceipts`).

**5. Thông báo.**
- **Trong app**: dùng kit `Notices`.
- **Toàn app**: `notifier.ts` (thuần) quyết định *khi nào* báo, `useNotifier.ts` quyết định *báo thế nào*.
  - Báo khi một pane bắt đầu chờ bạn và khi mất kết nối.
  - Theo các pref `s9.notify.*`, giờ yên lặng và danh sách pane bị mute.
  - Không chime khi đang ở view Agents, vì view đó đã tự chime.
  - Thông báo hệ điều hành chỉ hiện khi tab bị ẩn.
- **Thao tác nguy hiểm** hỏi lại bằng `ConfirmDialog`, không dùng `window.confirm`.

**6. Cách làm việc.**
- **Chia theo màn.** Shell do một người làm. Ba màn Explorer, Settings, Agents được ba subagent dựng song song, mỗi subagent chỉ sửa file của màn mình.
- **i18n.** Mỗi màn có tiền tố khoá riêng trong `i18n.ts` (`shell4.`, `explorer4.`, `set4.`, `agents4.`) để tránh ghi đè lẫn nhau. Mọi khoá đều có EN và VI.
- **CSS.** Mỗi màn có một file riêng (`explorer4.css`, `settings4.css`, `agents4.css`). Rule chung của kit để trong `kit.css`.
- **Kiểm chứng mỗi đợt:**
  - typecheck;
  - `npm test`: 510/536 pass, 25 fail là lỗi môi trường socket/lease đã có từ trước;
  - build và thử trên server giả `127.0.0.1:7480`, kiểm tra DOM qua trình duyệt trong app;
  - suite Firefox đã sửa theo DOM mới nhưng chưa chạy (xem C1).

### 14.A — UI

#### A1. DialogHost: mỗi dialog toàn cục chỉ mount một chỗ

**Mục tiêu.** Diagnostics, Connection và New terminal mỗi thứ chỉ có một bản. Mọi nơi muốn mở chúng đều gọi qua một API chung.

**Hiện trạng.**
- `App.tsx` mount `ConnectionDialog`, `NewTerminalDialog`, `DiagnosticsDialog`.
- `MachinesView.tsx` mount thêm một `ConnectionDialog pairFirst`.
- `settings/AboutSection.tsx` mount thêm một `DiagnosticsDialog` khi không được truyền `onOpenDiagnostics`.
- Hệ quả: hai bản có thể cùng mở, focus và lớp Back có thể chồng nhau.

**Thiết kế.**
- Thêm `src/components/DialogHost.tsx` (context + provider):
  - `type GlobalDialog = { kind: "connection"; pairFirst?: boolean } | { kind: "diagnostics" } | { kind: "newTerminal"; terminalKind?: NewTermKind }`
  - `useDialogs(): { open(d: GlobalDialog): void; close(): void; current: GlobalDialog | null }`
- Tại một thời điểm chỉ mở một dialog. Gọi `open` khi đang có dialog khác thì dialog mới thay dialog cũ, không chồng lên: đóng dialog cũ, chờ animation exit xong rồi mới mở (giống cơ chế `followUp` trong CommandPalette).
- Provider bọc nội dung `App`. Ba dialog chỉ render bên trong provider.
- `MachinesView`, `AboutSection`, `CommandPalette` và các mục HostMenu đều gọi `useDialogs().open(...)`. Bỏ các state `connectionOpen`, `diagnosticsOpen`, `newTermOpen` khỏi App.
- Chế độ operator vẫn không có ConnectionDialog: `open({kind:"connection"})` chuyển sang view Machines.

**File.** `DialogHost.tsx` (mới), `App.tsx`, `MachinesView.tsx`, `settings/AboutSection.tsx`, `CommandPalette.tsx`.

**Xong khi.**
- DOM không bao giờ có hai `[role=dialog]` cùng tên.
- Back đóng đúng một lớp.
- Có `test/dialog-host.test.ts` (SSR, theo kiểu kit-recipes): gọi `open` hai lần liên tiếp thì chỉ render dialog sau.

#### A2. Suite Firefox còn bấm nút bánh răng ở khổ 390px

**Hiện trạng.**
- `phone-compact.css` (frozen) ẩn `[data-testid=s8-settings-open]` khi ≤560px. Từ vòng 4, trên phone Settings mở qua HostMenu.
- Ba suite vẫn bấm nút này ở khổ 390px:
  - `ux-frame-firefox.mjs` (~308: kiểm target ≥44px; ~362: click)
  - `fit-firefox.mjs` (~376)
  - `s0-quick-wins-firefox.mjs` (~258, ~286, ~326)

**Thiết kế.**
- Ở frame phone, thay bước bấm bánh răng bằng: mở `[data-testid=hv-host-menu] .hv-host-menu__trigger`, rồi chọn mục có tên `t("nav.settings")`.
- Phép đo target ≥44px chuyển sang trigger của HostMenu và các mục trong profile-menu.
- Frame rộng giữ nguyên.
- Không sửa `phone-compact.css`.

**File.** Ba suite trên.

**Xong khi.** Cả ba qua `node --check`, mọi selector đều có trong `src/`, và chạy xanh khi có Firefox (xem C1).

#### A3. Dịch chữ cứng trong Pro `agent-inbox`

**Hiện trạng.**
- Vendor in sẵn tiếng Anh: tên làn ("Needs you", "Running", "Done"), "Nothing here", chữ trạng thái có "·" (vi phạm G63: không dùng chấm giữa), dòng `.ui-aic__sr`.
- `AgentBoard` (kit 20) không có chỗ truyền nhãn vào.

**Thiết kế.**
1. Đọc API của `vendor/confluence/code/components/agent-inbox`. Nếu có prop `labels`, `strings` hoặc render-prop cho làn, trạng thái rỗng và chữ trạng thái: kit 20 nhận thêm `labels?: Partial<AgentBoardLabels>`, và AgentsView truyền các chuỗi đã qua `t()`.
2. Nếu vendor không có prop đó thì **không sửa vendor**. Làm trong kit:
   - Làn và trạng thái rỗng: ẩn tiêu đề của vendor bằng kit.css. Kit tự vẽ tiêu đề làn (`agents4.lane.*`) đặt lên trên bằng grid, số đếm tính từ `items`.
   - Chữ trạng thái: ẩn `.ui-aic__state-word`, thay bằng `<span>` của kit (`agents4.state.*`). Không dùng "·"; dùng khoảng cách hoặc pill.
   - Dòng sr: kit thêm một vùng `aria-live` riêng với câu đã dịch; dòng của vendor đặt `aria-hidden`.

**File.** `kit/AgentBoard.tsx`, `styles/kit.css`, `i18n.ts`, `AgentsView.tsx`, `test/kit-recipes-r4.test.ts`.

**Xong khi.**
- Ở chế độ `vi`, trang `#/agents` không còn chuỗi tiếng Anh nào của vendor.
- Không còn ký tự "·".
- Có test SSR kiểm tra nhãn tiếng Việt.

#### A4. Hàng máy trên màn cảm ứng

**Hiện trạng.** RowActions của hàng máy (Machines view, `s4-machines`) chỉ hiện khi `:hover`. Trên màn cảm ứng không cách nào bấm tới.

**Thiết kế.**
- Với `@media (hover: none), (pointer: coarse)`: RowActions luôn hiện, gom thành một nút ⋯ cao 44px (kit `Row` / `RowActions` đã có sẵn menu).
- Trên màn có hover, giữ hành vi cũ và thêm `:focus-within` để dùng được bằng bàn phím.

**File.** `MachinesView.tsx` (nếu phải đổi kiểu RowActions), `styles/explorer4.css` hoặc `kit.css` (nếu là rule chung của `Row`).

**Xong khi.**
- Ở pointer coarse (profile Firefox `pointer: "coarse"`), mỗi hàng có một nút ⋯ ≥44px nhìn thấy được.
- Tab vào hàng thì actions hiện ra.

#### A5. Hàng đang kiểm tra lại không bị tính là "đang chờ"

**Hiện trạng.** `boardStateOf(state, rechecking)` trả `"waiting"` khi `rechecking`. Card vì thế rơi vào làn Cần bạn, làm lệch số đếm "N need you" và roster.

**Thiết kế.**
- Thêm `BoardState = "rechecking"`.
- Card giữ làn theo trạng thái đã biết gần nhất (lưu ở agent-clock), kèm pill "Đang kiểm tra lại" (`agents4.rechecking`), và không được tính vào làn Cần bạn.
- Bộ lọc trạng thái có thêm lựa chọn "Đang kiểm tra lại".
- `toAgentTask` map `rechecking` sang status của trạng thái đã biết. Nếu chưa biết gì thì map sang `"running"`.

**File.** `lib/client/agents-board.ts`, `kit/AgentBoard.tsx`, `AgentsView.tsx`, `test/agents-board.test.ts`, `i18n.ts`.

**Xong khi.** Có test:
- Pane đi từ `blocked` sang rechecking vẫn ở làn cũ, số đếm "need you" không đổi.
- Pane chưa từng có trạng thái mà đang re-check thì vào làn Running.

#### A6. Kiểm tương phản của board vendor

**Hiện trạng.** Chữ phụ của `agent-inbox` (`--aui-muted` trên nền card) có thể dưới 4.5:1 ở theme sáng.

**Thiết kế.** Đo bằng audit tương phản có sẵn trong `ux-views-firefox.mjs`. Nếu thiếu thì ghi đè token trong kit.css, chỉ trong phạm vi `.hv-agent-board`. Không sửa vendor.

**Xong khi.** Chữ thường đạt ≥4.5:1 ở cả hai theme.

### 14.B — Cần core/backend

Nguyên tắc: UI đã có và pref đã được lưu. Core chỉ cần cung cấp dữ liệu hoặc hành vi, rồi bỏ ghi chú `// UI-only (core later)` tương ứng.

#### B1. Báo khi agent lỗi (`s9.notify.error`)

**Hiện trạng.**
- `Status.state` chỉ có `working | idle | blocked | done | unknown`.
- hc có `exit_code` trên terminal (trong `hc-api.generated.ts`), nhưng model chưa đọc.

**Thiết kế.**
- **Adapter/model:**
  - `Terminal` thêm `exitCode?: number | null`, đọc từ hc.
  - Herdr TUI: nếu `agent_status` có giá trị lỗi thì map sang; nếu không thì chỉ dùng hc.
- **Notifier:**
  - `notifier.ts` thêm kind `"error"`.
  - Cạnh kích hoạt: `exitCode` chuyển từ null hoặc 0 sang khác 0, và chỉ khi nguồn đang current.
  - `deliverable` lọc theo `prefs.error`.
- **UI:**
  - `agents-board` map sang `BoardState "error"` (kit đã có, nằm ở làn Cần bạn).
  - Bỏ dòng gợi ý "Có hiệu lực khi…" trong Settings.

**Xong khi.**
- Có test `watchStep` cho cạnh lỗi.
- Một terminal hc thoát với mã 1 thì card lên làn Cần bạn và có thông báo (nếu đã bật).

#### B2. Hàng phím cảm ứng (`s9.terminal.touchKeys`) [cần chủ dự án duyệt]

**Hiện trạng.**
- Switch đã có trong Settings → Terminal.
- Hàng phím nằm ở `components/terminal/KeyBar.tsx`, thuộc frame frozen.

**Thiết kế.** `KeyBar` đọc pref; nếu `false` thì không render. Chỉ là một dòng `getPref`, layout không đổi khi pref bật.

**Xong khi.**
- Tắt switch thì hàng phím biến mất ngay; bật lại thì trở về như cũ.
- Chỉ làm khi chủ dự án cho sửa `KeyBar.tsx`. Nếu không được, bỏ switch này khỏi Settings.

#### B3. Máy mặc định (`s9.machines.default`)

**Thiết kế.**
- Lúc khởi động, nếu `session` chưa có URL và pref khác `""`: mở host đã lưu có key khớp, dùng `rememberOpenedHost` + `cloudOpener` giống palette E03.
- Pref bằng `""`: giữ hành vi cũ (mở máy dùng gần nhất).
- Host trong pref đã bị xoá: bỏ qua và xoá pref.

**File.** `App.tsx` hoặc hook mới `useStartupHost.ts`, `lib/client/machines.ts`.

**Xong khi.** Có test thuần cho hàm chọn host lúc khởi động, đủ ba trường hợp: có pref, không có pref, pref trỏ tới host đã xoá.

#### B4. Tự kết nối lại (`s9.machines.autoReconnect`)

**Hiện trạng.** `transport.ts` và `cloudTransport.ts` luôn thử lại, backoff 500ms·2ⁿ, tối đa 30s.

**Thiết kế.**
- Cả hai transport nhận thêm option `shouldRetry(): boolean`. Session truyền vào `() => getPref(autoReconnect, true)`.
- Khi `false`: sau khi rớt kết nối thì chuyển sang `offline` và không đặt timer. Banner offline có nút "Kết nối lại".
- Nếu nơi tạo transport nằm trong `lib/client/session.ts` (frozen) thì **[cần chủ dự án duyệt]**.

**Xong khi.** Có test transport với socket giả: khi `shouldRetry=false` thì không có lần kết nối thứ hai.

#### B5. Thử lại khi kết nối cloud tạm mất

**Thiết kế.**
- Explorer và MachinePage hiện trạng thái `reconnecting` của host cloud, kèm số lần thử, thời điểm thử tiếp, và nút "Thử ngay".
- Cần `cloudTransport` báo ra `nextRetryAt`, qua `detail` hoặc một field state mới.

**Xong khi.**
- Rút mạng thì hàng máy hiện "Đang thử lại (lần 3, sau 4 giây)".
- Bấm "Thử ngay" thì kết nối ngay.

#### B6. Dữ liệu lần cuối của bridge cục bộ

**Hiện trạng.** Host cloud có cache trong `s6.cachedHosts`. Bridge cục bộ (`127.0.0.1`) khi offline thì Explorer trống trơn.

**Thiết kế.** Mỗi khi nhận một snapshot current, ghi tóm tắt (tên space, số pane, trạng thái agent) vào `s6.cachedHosts` dưới key của host cục bộ. `explorer-model` đã hỗ trợ sẵn nhánh cached.

**Xong khi.** Tắt bridge thì Explorer hiện cây mờ kèm dòng "Báo lần cuối lúc HH:MM".

#### B7. Lịch sử đầy đủ của agent

**Hiện trạng.** Panel chi tiết chỉ thấy các lần đổi trạng thái kể từ lúc mở trang (agent-clock).

**Thiết kế.**
- **Core:** hc lưu một ring buffer N=50 sự kiện trạng thái cho mỗi terminal, trả qua `terminal.get` dưới dạng `history: {state, at}[]`.
- **UI:** `AgentDetail` ghép lịch sử từ core với lịch sử của phiên hiện tại, bỏ trùng theo `at`.

**Xong khi.** Tải lại trang vẫn thấy các lần đổi trạng thái trước đó.

#### B8. Approve/Reject thật

**Thiết kế.**
- **Core:** thêm RPC `terminal.answer {terminal, decision: "approve"|"reject"}`.
  - Chỉ hợp lệ khi pane đang `blocked` và có lựa chọn kèm theo.
  - Cần scope `act`.
- **UI:**
  - `AgentsView` truyền `onApprove` / `onReject` vào board; khi đó `data-answers` tự được bỏ.
  - Hỏi lại bằng `ConfirmDialog` trước khi gửi.
  - Báo kết quả bằng toast. Nếu lỗi, card giữ nguyên trạng thái.
- Không bao giờ suy ra quyết định từ text trong terminal.

**Xong khi.** Có test adapter cho `terminal.answer`: từ chối khi pane không blocked, từ chối khi scope là read.

### 14.C — Kiểm thử và phát hành

- **C1. Chạy suite Firefox.**
  - Cài Firefox hoặc đặt `FIREFOX_BIN`.
  - Chạy `node test/ui/<suite>.mjs <build>` trên build mới.
  - Thứ tự:
    1. Sáu suite đã sửa: `s4-agents`, `ux-views`, `s8-shell`, `ux-overlay`, `roster`, `keybindings`.
    2. Ba suite ở A2.
- **C2. Kiểm tra bằng mắt.**
  - Khổ màn: 375, 768, 1024, 1440.
  - Hai theme, hai ngôn ngữ.
  - Các trang: `#/w`, `#/agents`, `#/machines`, `#/machines/<id>`, `#settings/*`.
- **C3. Phát hành.** Merge vào `herdview`. Không merge vào `main`.

Thứ tự làm đề xuất:
- Nhóm A và C: A2 → A5 → A4 → A1 → A3 → A6 → C1/C2.
- Nhóm B đi theo tiến độ của core, ưu tiên B1 và B8.

### 14.D — Nhật ký làm nhóm A và C1 (03/12, nhánh `hv/blueprint-a`, gốc `4444b839`)

Mỗi mục một commit, kiểm chứng ghi trong thông điệp commit. Suite đỏ so với baseline (`/tmp/hv-bpa/r-base/logs`) trước khi quy kết; suite đã sửa phải xanh trên build mới.

| Mục | Commit | Tôi đã làm | Bằng chứng |
|---|---|---|---|
| A5 | `7052cf5f` | `agent-clock.ts` giữ `confirmedState`; `boardStateOf` trả `rechecking` khi nguồn đang kiểm tra lại, `laneOf(state, knownState)` giữ làn cũ; `AgentBoard` hiện chữ *Đang kiểm tra lại*, bộ lọc có mục riêng | unit xanh, tsc sạch |
| A3 | `d10fe10e` | `boardWords(t)` đẩy chữ của kit vào `--hv-aic-*`; `kit.css` thay chữ vendor qua `::after` theo `aria-label`/`data-status` của làn. Không đụng `vendor/`. Chữ cho screen reader vẫn là tiếng Anh cho tới khi vendor có prop nhãn | `kit-recipes-r4` 15/15 |
| Sửa lỗi lộ ra khi sửa suite | `f19918e4` | (1) `s5.css` gập band ở mọi khung cao < 500 px — từ hồi tool gộp vào header; từ 12/03 slot đó chỉ có trên phone, nên khung ngắn-rộng (844×390) vẽ band 37 px trong hộp 0 px và bị pane che: giờ chỉ gập khi `height < 500 and width < 768`. (2) `TabStrip` trả focus về ⋯ trước khi mở ConfirmDialog (dialog trả focus về opener, mà dòng menu đã biến mất) | `ux-frame`, `fit` xanh |
| A2, C1 | `cbf48e59` | Suite Firefox theo chrome 12/03 (`ba5eeaaf`): phone mở Settings qua HostMenu (`SETTINGS_DOOR`, `openSettings`), `pane-actions` testid thay bằng tên truy cập (`PANE_TOOLS`), `typeText`; `ux-frame` viết lại; `fit` có ngân sách band, cổng 45 % cho khung ngắn, `KNOWN_COARSE`; `s0` mở prompt bar qua menu pane; HostMenu trigger ≥ 44 px khi coarse | `ux-frame`, `fit`, `s0-quick-wins` xanh; report `68e3b5a0…` |
| A4 | `01703cfa`, `01ed12a6` | Hành động hàng máy hiện luôn khi `(pointer: coarse)` hoặc `data-touch="1"`; bản sửa second chuyển từ `(hover: none)` sang `(pointer: coarse)` vì Firefox không gắn chuột cũng báo không hover mà vẫn là phiên chuột+bàn phím (kit suite đo được) | `s6-machines` (390×740 coarse) và `kit` xanh |
| A6 | `7bd6ef0e` | `.hv-s4 .ui-fmc__group-count` dùng `--aui-muted` (tầng *faint* của vendor đo 2.87:1 trên dark); nút Clear all đang disabled miễn theo WCAG 1.4.3; s4-agents có cổng `contrast()` | `s4-agents` xanh; `ux-views` qua được bước tương phản, dừng ở bước 11 px có từ baseline |
| A1 | `42662971` | `DialogHost.tsx`: store + provider, một dialog một lúc (`open` khi đang có dialog khác thì đóng cái cũ, chờ exit, rồi mở cái mới); App bỏ 4 state; MachinesView, About, palette, HostMenu đều gọi host; operator mở *connection* thì sang Machines. Kèm một lỗi thứ hai lộ ra khi `ux-overlay` chạy hết nửa phone: mọi cửa mở Settings bằng cách ghi `#settings` vào thanh địa chỉ tạo thêm một entry lịch sử *dưới* entry của layer, nên Escape (đóng qua layer) rơi về `#settings` và mở lại trang vừa đóng; giờ các cửa đó mở qua route của `BackLayers`. Connection dialog mount theo lần mở nên nhớ làn của kết nối trước và điền Gate của phiên đang sống (Forget của máy đã lưu hiện lại không cần gõ) | `dialog-host.test` 7/7; `ux-overlay` xanh; report `393f102b…` |
| Ổn định test | `dc32d125` | s6c chờ cả nhật ký RPC của hc giả lẫn DOM | 2/2 |
| Sửa A3 | `740aecff` | `boardWords` phát chữ dạng *CSS string token* (có ngoặc kép): chữ trần làm `content: var(…)` vô hiệu lúc compute → `content: none` → **tất cả tên làn biến mất** sau `d10fe10e` (unit chỉ so chữ, không suite nào nhìn tên làn; `ux-views` bắt được dạng "size 0" khi đã qua bước tương phản). Audit của `ux-views` đo `::after` ở chỗ chữ được vẽ | `ux-views` xanh (đỏ ở baseline); kit-recipes-r4 15/15 |
| C2 — Empty có hình | `f95980b2` | Nhìn ở 375 và 1440: Empty có hình của kit (recipe 12) đưa ảnh 224×168 vào ô icon 42 px của vendor (`6badcb12`) → ảnh tràn ra đè lên câu chữ, ô icon thành ô vuông đen. Ô lớn bằng ảnh, bỏ nền ô; preview kit có biến thể có hình; kit-firefox đo ở cả hai khung | kit xanh |
| C2 — Bộ lọc Agents | `15bc6f2a` | Thanh công cụ Agents có ~230 px (desktop) / ~360 px (phone) khoảng trống phía trên board và **bộ lọc không dùng được**: card `filter-menu` của vendor là cột 240–400 px, đặt inline trong hàng flex có `min-width: 0` nên tính ra 0 px rộng × 285 px cao (377 px trên phone); `s4-agents` vẫn xanh vì bấm qua DOM. Recipe 18 giờ là một trigger "Lọc" (số bộ lọc đang chọn) + card trong Popover của vendor (top layer, đóng bằng Esc/bấm ngoài/rời focus, focus về trigger). Sau khi sửa: toolbar 285 → 58 px (desktop), 419 → 58 px (phone) | s4-agents, kit xanh |

**Còn đỏ, đã đỏ ở baseline, chưa sửa (cùng bước thất bại ở cả hai build):** `catalog-preview` (nosource), `decision-card` (reply chip enabled), `feedback` (cửa pane tools), `guide` (Done opens the Tips sheet), `new-dialog` (inline error names what failed), `palette` (">" shows actions and views), `s2-reading` (History tab names the chosen count), `s5-workbench` (band names the focused pane), `s7-chat` (split pane's menu), `s7b-composer` (mention row follows the caret), `s8-shell` (no paired device in an isolated profile), `ux-chat-sheet` (row 28 px, got 32), `workbench` (Open Waiting pane). Đây là backlog của C1, không phải hồi quy. (`ux-views` đã xanh sau A6 + sửa A3.)

**C2 — kiểm bằng mắt (03/12).** Chụp bằng fixture giả (tui + hc có máy) ở 375×740 (con trỏ coarse), 768, 1024, 1440; tối/en và sáng/vi; `#/w`, `#/agents`, `#/machines`, `#/machines/fleet:<id>`, `#/machines/<không có>`, `#settings`. Đã nhìn: 18 ảnh. Thấy và sửa ở trên (Empty có hình; bộ lọc Agents). Thấy, có từ baseline, chưa sửa: chip thông báo "Waiting pi-worker is waiting" chỉ có tiếng Anh (chuỗi từ model, nhóm B); hàng thẻ thống kê Machines trên phone cuộn ngang theo thiết kế (3 × 168 px trong 359 px) nhưng không có gợi ý cuộn; vùng dưới xterm khi screen ngắn hơn hộp lấy nền trang (chỉ thấy ở theme sáng, fixture không fit đủ dòng — suite `fit` với fixture theo lease vẽ đầy). Artifact của Firefox headless: với preset `pointer: coarse` ở khổ phone, ảnh chụp có 10 px trắng bên phải ở mọi trang (DOM: `innerWidth` = `clientWidth` = 375, không overflow, `overflow: hidden` không đổi gì; preset fine cùng khổ và coarse ở 1024/1440 không có) — đã có trong ảnh của suite `fit` từ trước; cần nhìn lại trên máy thật.

**Còn ngỏ:** S0 mirror scroll-to-bottom (cổng `S0_SCROLL_GATE=1`, chờ chủ dự án); `KNOWN_COARSE` trong `fit-firefox.mjs`; A4 ghi chú thiết kế: gom hành động hàng vào một menu ⋯ trên màn cảm ứng; C2 kiểm bằng mắt (375/768/1024/1440, hai theme, hai ngôn ngữ) chưa làm.

### 14.E — Endpoint operator mở Git / Files / Subagents / worktree (03/12, quyết định của chủ repo)

Sự cố: 10 commit đợt 3–7 (`40442534`…`f613a77b`) lên `herdview` và được deploy lên herdview.phuongnb.io.vn, nhưng `METHODS` trong `server/operator.ts` vẫn là danh sách ngày 01/12 — đo trên cửa sổ public: **27/52 method frontend gọi trả `operator_method_denied`** (cả `agents.*`, `git.*`, `fs.*`, `worktree.list`), chế độ Subagents hiện câu chữ thô của endpoint, còn Git/Files bị ẩn ở build operator (`paneTools.tsx`). Chủ repo chọn **mở** (phương án B) thay vì ẩn cho nhất quán.

| Mục | Tôi đã làm | Bằng chứng |
|---|---|---|
| Mở method | `METHODS.tui` thêm `worktree.list/create/open`, `agent.get`, `agent.start`, cả `agents.*` (4 đọc + 5 điều khiển), cả `git.*` (đọc + ghi, kể cả `fetch/pull/push`, `gh prs`), `fs.*` (3, adapter đã giới hạn trong worktree); `METHODS.hc` thêm `machine.list` (MachineDetail). Vẫn từ chối: `machine.exec`, `terminal.run`/`file.*` chỉ định máy khác, `layout.apply`, `server.reload_agent_manifests`, mọi tên không có trong danh sách. | `operator.test` 7/7: các method mới tới backend; test mới **giữ danh sách chính xác**: mọi method protocol định nghĩa hoặc được phép, hoặc được nêu tên là từ chối — thêm method mới là test đỏ cho tới khi quyết định |
| Build operator | `paneTools.tsx` bỏ cổng `VITE_HERDVIEW_OPERATOR` → Git/Files hiện ở bản operator; `useSubagents` coi `operator_method_denied` là "unavailable" (không bao giờ hiện câu của endpoint) | `tsc` sạch; `npm test` herdview |
| Probe public sau deploy | `agents.*`, `git.*`, `fs.*`, `worktree.list` không còn `operator_method_denied` | xem commit |

**Suites sau 10 commit đợt 3–7 (đo trên `d01cc990`, cây sạch):** 6 suite từng xanh ở `347b5b5a` đỏ — `kit`, `s4-agents`, `s6-machines` (đỏ sẵn), `ux-frame`, `ux-views`, `ux-overlay` (chập chờn), thêm `fit`, `s0-quick-wins`, `s6c-machines`. Đã sửa và xanh lại 6: `ux-frame`, `ux-views` (chrome one-row: `.hv-pane-header` 37 px nowrap, status bar gập mặc định 20 px, prompt bar là dòng của ⋯ "Show/Hide prompt bar"; Machines: `data-kind` là `herdr`/`fleet`/`gate` + `data-health`, subtitle ô tên dùng " · " theo thiết kế mới — G63 chỉ đo cột Status), `kit`, `s0-quick-wins`, `s4-agents` (đợt 4c: fixture phải khai `snapshot.agents[]`/`status.app`, tiêu đề thẻ "pi · tên"), `ux-overlay`. **Lỗi thật thấy qua suite:** (1) màu signal sáng của style confluence: `--aui-info/success/warning/danger` chỉ 4.08–4.57:1 trên trang sáng và 3.7–4.2:1 trên nền `-soft` → hạ còn `#005fb8/#166f41/#954d00/#b52f0a` (≥ 4.5:1 ở cả ba nền); (2) audit tương phản của kit/ux-views bỏ qua nền bán trong suốt (`rgba(255,255,255,.9)` của primary mới) → giờ composite alpha. **Còn đỏ, chưa sửa:** `s6-machines`, `s6c-machines` (bảng Machines/sidebar mới: không còn `data-kind="active"|"saved"` và badge `[data-path]` — cần bản đồ DOM mới). `fit` xanh lại (worker W1, `dfb0c644`): dòng prompt bar trong ⋯ là `menuitemradio`; ở 844×390 fixture có band toolbar riêng ("Reading tools", "Find in pane") còn header có ⋯ `Terminal actions`. **Nợ mới ghi nhận:** `KNOWN_COARSE` (số đích chạm < 44 px dưới con trỏ coarse, vẫn được đếm là miss) tăng 56→61 / 107→110 / 127→131 ở 844×390 / 1024×768 / 1440×900 — do header pane một hàng của `b79f0c1c` thêm nút (Details, split, ⋯) chưa có sàn 44 px dưới coarse; cần đưa nút header vào quy tắc sàn chạm (việc cho chủ dự án).

### 14.F — 18 suite đỏ còn lại: 6 worker handoff, cha kiểm từng candidate (04/12)

Full verify tại `61331acf`: 31 suite, 9 xanh, **18 đỏ**. Giao cho 6 worker Herdgate Agents (cùng checkout, brief `/tmp/hv-briefs/w0-common.md`: đo trước khi sửa, không xoá assertion — thay bằng assertion tương đương trên chrome mới kèm lý do, chỉ sửa file suite được giao, không commit); Pi cha xem diff, build lại từ checkout, chạy lại rồi mới commit từng lát và retire worker. Kết quả tại **`140abd8b`, cây sạch: 28 pass / 0 fail / 3 skipped (`terminal-real`, `terminal-native`, `terminal-pi` cần Herdr thật — có sẵn)**, 266 s.

| Lát | Commit | Suite | Lỗi thật đã sửa (đo trước/sau) | Premise đã re-ground |
|---|---|---|---|---|
| W1 `dfb0c644` | `e970d45e` | `fit` | — | prompt bar là `menuitemradio` của ⋯; 844×390 mirror có band toolbar riêng |
| W2 `3f2370c9` | `9dfd35c8` | `s6-machines`, `s6c-machines`, `palette` | palette không tìm được host đang kết nối theo tên bảng Machines (bảng dùng Gate roster từ đợt 4c, palette thì không): `Synthetic TUI` → `[]`. Palette giờ đọc `gateRosterStore` (hook `useGateRoster` ghi kết quả dò) — **không dò riêng**: palette luôn mounted, dò mỗi phút từ mọi phiên là sai, và làm `palette` đỏ vì console error WS tới Gate fixture | hàng `data-kind`/`data-health`, menu Hide, cache-after-stop theo presence của Gate; đọc card + hàng trong một browser task (hai task đua nhau) |
| W3 `93c42339` | `668aea98` | `terminal-find`, `terminal-input`, `s2-reading`, `s5-workbench` | — | History/Keyboard/prompt bar qua ⋯; đếm ở radio "History (N)"; fixture fallback 120 cột (snapshot không có bề rộng); pinch > 11 px theo font mặc định phone (trước > 13); tab strip phone 0 px; focus về "Pane tools" sau Escape |
| W5 `5f410005` | `93e1a4d0` | `s8-shell`, `guide`, `workbench`, `ux-chat-sheet` | badge Space `.hv-x-space` chữ 10 px < sàn 11 px → 11 px, ô vẫn 16×16 (chữ đo 4.75×14) | signal mặc định là cặp trung tính của style Confluence (`40442534`), cặp amber thuộc style Herdview; Done mở Tips; dock phone chiếm 0 px, nút header 32 px "Open session" |
| W6 `58c391fd` | `47284fe0` | `catalog`, `new-dialog`, `palette`, `s3-input` | — | New ở menu Herdview (tab strip phone ẩn); lỗi backend giữ câu công khai của bridge ("the detail is in the herdview log"), không lộ chữ fixture. **Dropped:** inline nêu mã `backend_error`/`tui` — client chỉ nhận `message` (`session.ts`), mã/backend nằm trong log cục bộ theo thiết kế `#publicError`; `auto` gửi thẳng `pane.send_text` trên phone (`ba5eeaaf`), draft kiểm ở `line` |
| W4 `10981625` | `140abd8b` | `feedback`, `s7-chat`, `s7b-composer`, `decision-card` | (1) `data-composer-pane` và `ViewportDecisionCard` mất từ `9bbbf128` (consumer `ChatDock`/`AgentsView` còn) → khôi phục; card 84 px trong 29–33 ms, một chip = một `pane.send_input`, mirror + native; (2) wizard "Choose an agent…" dismiss dialog chứa nó → mở mà không dismiss; (3) S3c: hành vi thất bại không còn toast Retry, Copy ID không còn ok toast → split thất bại là một toast Retry (gửi lại split, dedup 10 s, ~8 s), copy là toast 3 s; rename giữ lỗi inline (S2e); (4) toast phone chồng composer mở ~17 px → shell publish `--hv-bottom-stack` (một ResizeObserver trên composer/keybar), toaster compact dùng `max(gutter cũ, đo)`: 146 px mở / 116 px đóng, desktop 26 px không đổi | fixture native của `decision-card` nhận cả `observe` lẫn `control` (adapter mở session bằng `terminal session observe`); nhãn composer "Prompt or command" (cứng, không có key i18n); ngưỡng card 200 ms giữ, lấy min của 3 phép đo |

**Nợ ghi nhận (chưa sửa):** `KNOWN_COARSE` (14.E); `guide` một lần đỏ vì ServiceWorker báo "unexpected error" khi chặn `icon-192.png` trong khung phone (race khi cài worker — xanh 4/5 lần, chưa tái lập được); nhãn composer cứng tiếng Anh; mutation observer trong `App.tsx` chạy trên mọi mutation DOM của shell — chưa đo chi phí trên terminal nhiều output; native card chưa kiểm với Herdr thật; `P8` (Herdr 0.9.5 không báo composer state); 2 unit test cần `herdr-core` sống (#143, #402).

### 14.G — TavrixUI ghi đè Confluence UI, CSP của Gateway, nợ §14.F và `--thinking` của CLI (04/12)

| Việc | Commit | Kết quả | Bằng chứng |
|---|---|---|---|
| Vendor TavrixUI | `b912192d` | TavrixUI `76878b70` là **cùng bộ catalog** với `cavaldos/confluenceUI 8dc811ad` (268 id, cùng cờ access). Chủ repo chọn *overwrite*: 75 item free của `vendor/confluence` đè byte-for-byte (40 sửa / 109 thêm / 0 còn lại / 0 xoá), 193 pro giữ nguyên, `vendor/tavrix` gỡ, `fetch-confluence.mjs` idempotent, `catalog-vite.ts` nhận demo export named/default | preview ok 125→172, unavailable 61→14, error 9→0 (268 mục, Firefox); runner 10/10 |
| CSP Gateway | `a1c7457d` | 5 item app import (popover, hover-card, icon-button, form-field, otp-input) của TavrixUI giữ rule trong `<style href precedence>` (React 19) với `index.css` chỉ là comment → dưới `style-src 'self'` của Gateway (`src/cloud/static.ts`) mất toàn bộ rule; suite `cloud` đỏ (D1 phát hiện khi full verify; lần kiểm 10 suite trước commit thiếu `cloud`). Sửa ở build: plugin pre-transform chuyển style hoisted thành chunk CSS (`/@hv-vendor-style/…`), file vendor vẫn giống byte upstream; 3 item Catalog-only nội suy lúc runtime được bỏ lại và gọi tên trong test | `cloud` + 8 suite xanh; `catalog-imports.test.ts` duyệt 23 file |
| Nợ §14.F (D1, GLM-5.4 max) | `b8a06a87` | header coarse 44 px (row 53, fine 37 giữ), `KNOWN_COARSE` 61/22/110/131 → 58/12/107/128; SW không intercept favicon (guide 4/50 → 0/30, 5/5 xanh); composer 62 key i18n en+vi; MutationObserver đo 0.17–0.34 ms/frame → không sửa | full verify 28/0/3 |
| CLI `--thinking` | `681463f1` | `handoff --thinking` bị bỏ qua (start() không nhận) → mọi worker chạy `high` dù cha gọi `max`; sửa + test | `agents-plugin.test.ts` 86/86 |

**Còn lại:** notice chips tiếng Anh (inventory ở báo cáo D1); `verify.mjs --real` hỏng (`fn().catch` trên fixture đồng bộ) + 3 suite `--real` premise cũ (composer đóng mặc định trên phone, Explorer theo workspace); EN composer vẫn "Prompt or command" (§9.1); chưa xem bằng mắt 40 file component app import sau đè; thiết bị thật.

### 14.H — Vòng 5 (04/12): i18n notice/composer, `verify --real` xanh, `herdgate view`, ảnh TavrixUI hoàn chỉnh và đổi tên thành `tavrix`

| Việc | Commit | Kết quả | Bằng chứng |
|---|---|---|---|
| R1 — notice, chip, composer đọc từ điển (§9.1) | `1bf6aeed` | `ALERT_WORD_KEY` chỉ còn khoá ("Needs you"/"Done"/"Pane ended"); `session.ts` dịch lúc push (`currentLang()/translate()`, theo tiền lệ `notify.ts`); composer dùng `composer.write` ("Write to {pane}…"/"Soạn cho {pane}…"), "Prompt or command"/"Terminal input"/"Waiting" không còn là nhãn; 8 suite pin lại (decision-card thêm `oldLabels == 0`) | tsc 0; npm test 733/735; runner 10/10 |
| R2 + R2b — `verify.mjs --real` | `fa23988b` | Runner truyền `herdr`/`herdr-core` tên trần → `#hasNativeTerminal()` (`accessSync`) false → app mở mirror, 3 suite thật đỏ ngay bước đầu (cha tái hiện 4/4 đỏ); sửa runner: resolve đường dẫn tuyệt đối, tự tìm pi-tui dist mới nhất, fixture foreground + `finally`, `HOME` = scratch, teardown chỉ signal PID mang marker đúng scratch rồi quét lại trước khi xoá; 3 suite re-ground trên Herdr 0.9.5 (workspace riêng, `stty size` PTY là bất biến của lease: observe giữ 39 hàng, control theo khung 47×57) | `verify-runner.test.ts` 15/15 (có suite giả exit 23); cha chạy 3/3 xanh ×3 không cần env, 0 tiến trình sót; dọn 101 tiến trình sót của các lần chạy cũ theo PID |
| R3 — so ảnh trước/sau khi đè TavrixUI | — | `063a3b99` vs `559c07ea`, 1440×900 + 390×740, 8 biến thể × 150 cặp crop: 0 vùng lệch ở workbench/menu/Settings/Agents/Explorer/decision-card; new-dialog lệch ~1,5 px do upstream đổi prefix `ui-fldc__`→`ui-fld__` (có chủ đích); **không có lỗi app**. Nợ ghi nhận: đua font xterm headless (`.xterm-rows` 576 vs 587 px giữa các lần chụp cùng build) | `/tmp/r3/REPORT.md` |
| V1 — "Herdview chạy như app" + `herdgate view` | `29420115` | Chọn PWA trên trình duyệt sẵn có (Firefox: SW, cache 9/9 asset `shell.json`, `offline.html` khi server dừng; Chrome `--app=` standalone); `file://` không chạy được (SW/CORS/WS); chưa cần Tauri/Electron. `herdgate view [--no-open] [--port] [--foreground|--background]`, `status|stop|log`: bridge loopback dùng chung core, không pairing, mặc định 7474, `stop` theo UUID trong thư mục state riêng. npm hiện không ship dist web (4,7 MB, build 5,7 s, +1,71 MB nén nếu ship kèm bridge runtime) | `test/view-command.test.ts` 5/5; SDD `docs/specs/2026-12-04-herdview-as-app-sdd.md` |
| `view` full quyền (quyết định chủ repo) | `217cc5b6` | Bỏ `--scope`: scope luôn `act`, port 7474, bận thì báo lỗi (giữ origin PWA); nửa `read` của ca socket thay bằng kiểm `act` mặc định (`read` của bridge vẫn có test ở `core.test.ts`, `cloud-gateway.test.ts`) | 5/5 |
| T3 — ảnh TavrixUI hoàn chỉnh | `c95e4391` | Trong 193 mục nhãn Pro: TavrixUI có source 144 (ảnh cũ 111: 66 trùng, 45 mới hơn, **33 thay placeholder 0 byte**: 2 screens, 14 blocks, 13 illustrations, 4 motion), 49 không có source ở upstream nào. Tool mirror mọi thư mục upstream có file; `catalog.json` lấy `status` TavrixUI cho cả 268; `BROKEN.json` (revenue-chat = chunk bundle demo, app-directory/agent-overview = shim, model-menu = CSS nội suy) nằm trong ảnh, không vào bundle; app sửa `OnboardingForm` → `onComplete` (API `StepperForm` mới) | `diff -rq` rỗng, 755/755 hash, tool idempotent; preview ok 172→191, unavailable 95→72, BROKEN 1→5, 0 console error; web dist 5,85→7,22 MB, operator 2,44→2,43 MB; `catalog` + `cloud` xanh |
| T4 — thư viện là TavrixUI (quyết định chủ repo) | `62d6a69b` | `vendor/confluence` → `vendor/tavrix`, `fetch-tavrix.mjs`, alias `@tavrix/*` (78 file), library "TavrixUI", colour style + key i18n `set4.style.tavrix` (giá trị lưu cũ `"confluence"` vẫn ra đúng style), bỏ mọi đoạn về ảnh `confluenceUI 8dc811ad` và Affect UI như một nguồn; **giữ** `AFFECTUI-LICENSE.txt`/`INTER-LICENSE.txt`/`inter.woff2` byte-identical (file của chính TavrixUI, 69/75 file free trỏ tới notice theo tên, MIT buộc giữ) | `git grep -il confluence` 123→12 (test prefs + 11 hồ sơ lịch sử); ảnh vẫn khớp clone; tsc 0; npm test 737/739 (2 fixture cần herdr-core); **runner 28/0/3 + 3 suite thật 3/3** |

**Phép đo license, ghi để chủ repo nắm:** chỉ 75 item Free có MIT (notice TavrixUI phát hành kèm); repo TavrixUI không có LICENSE; 193 mục nhãn Pro là "local demos/reconstructions — not the upstream Pro source", không nêu giấy phép. App đang dùng thật 110 mục nhãn Pro (Agents view: `AgentPanels`, `AgentBoard`, `SubagentTree`; kit shelf) — ship dist trong npm / bản công khai mang phần này là quyết định của chủ repo.

**Còn lại:** notice đã push giữ ngôn ngữ cũ khi đổi ngôn ngữ trực tiếp; nút "Prompt bar" của PaneToolbar chưa §9.1; `KNOWN_COARSE` còn 58/12/107/128 (ngoài header); 2 unit test cần `herdr-core` sống (`hc-backend-robust`, `s6-rpc-count`); native decision card chưa kiểm với Herdr thật; thiết bị thật; S2 (npm ship dist) chờ quyết định phạm vi Pro; `S0_SCROLL_GATE=1` chờ chủ repo.

### 14.I — Bỏ nhãn Pro trên mục TavrixUI (04/12, quyết định chủ repo: "trên TavrixUI đang để free")

| Việc | Commit | Kết quả | Bằng chứng |
|---|---|---|---|
| Tìm nguồn nhãn | — | Badge `pro`/`free` ở card + inspector, ô lọc "Access or usage" (All/Free/Pro/In use) và dòng license đều in `access` chép nguyên từ `public/catalog/components.json` của TavrixUI — pin `76878b70`: 193 pro / 75 free; head `8ea9350e` (07:22 UTC cùng ngày): 194 / 75, **0 mục đổi**. Còn **trang công khai TavrixUI không bao giờ in "Pro"**: badge mỗi mục là trạng thái workflow, `done` hiện "Free" (`catalog-status.tsx`; `.status-overrides.json` ở head = 269/269 `done` → mọi mục "Free"); trang chủ ghi "Sponsor" cho nhóm còn lại; tab Code mở với mọi mục có source; chỉ route registry `/r/*.json` giới hạn ở 75 mục `free`; chữ "Pro" chỉ có ở `/manager` (công cụ nội bộ) | `curl` `https://tavrixui.vercel.app/components/ai-answer` (mục `access: pro`): 269 badge "Reviewed and ready to use · Free", 0 "Pro"; `git grep` tại pin và head trong `~/.cache/herdview-vendor/tavrix/repo` |
| Bỏ nhãn trong app | `1bf9632e` | `ScopeFilter = "all" \| "used"`, bỏ `CatalogAccess` + `CatalogItem.access` (tsc chặn mọi dùng lại); filter còn "Usage: All items / In use (N)"; license "MIT (75 items) · 193 items with no license stated"; `UPSTREAM.md` + `fetch-tavrix.mjs` (bộ sinh) đổi thành "items flagged `pro`" và ghi rõ trang upstream hiện gì; manifest sinh lại (754/755 hash giữ nguyên, byte code vendor không đổi); comment/README/test gọi "items TavrixUI flags `pro`". `catalog.json` **giữ** `access` làm provenance — cổng `kit-conventions` (mục `pro` chỉ được import trong `kit/`) vẫn cần khoá đó | tsc 0; `npm test` 745/747 (2 fixture `herdr-core` đã biết); `verify --only catalog,ux-views` 2/2 — `catalog-firefox` asserted select Usage đúng `[all, used]`, đọc được ≥32 badge card + badge inspector và không cái nào là "pro"/"free" |

**Giữ nguyên, ghi để chủ repo nắm:** phép đo license ở §14.H không đổi — TavrixUI không nêu giấy phép cho 193 mục này và registry của nó chỉ gắn notice MIT cho 75 mục `free`; bỏ nhãn là cách trình bày theo trang của TavrixUI, không phải xác nhận MIT.

### 14.J — Một Herdview đầy đủ, tên miền chỉ là đường vào (04/12, quyết định chủ repo)

- **Một build, không có bản rút gọn.** Bỏ `VITE_HERDVIEW_OPERATOR`. `herdgate view` và listener qua HTTPS dùng cùng frontend và bridge `act`: Workbench, Explorer, Agents, Machines, Settings, Insights/Lab, Catalog/Source (khi có cây vendor), kết nối/ghép thiết bị, PWA. Không lọc lại method theo hostname; quy tắc protocol/core và scope `read` của thiết bị qua Gate không đổi.
- **Giữ lớp truy cập, không cắt tính năng.** Không trỏ tunnel thẳng vào cổng local không mật khẩu. Mật khẩu, cookie, kiểm tra origin, đăng xuất và hạn phiên ≤ 2 h vẫn thuộc đường HTTPS. App phát hiện phiên trên origin lúc chạy. Cùng manifest và service worker; shell local vẫn cache, nội dung `no-store` sau cổng đăng nhập không được lưu cache.
- **Nghiệm thu.** Một lượt `verify --real`: **32/32**, kể cả 3 suite Herdr/hc/Pi thật (fixture riêng; runner chạy nối tiếp để không tranh focus/PTY). `share-firefox.mjs` qua hai origin kiểm HTML trùng byte, điều hướng, demo/Source không nhãn Pro, Lab, Catalog 390 px, ghép Gate thật trong fixture qua WSS, PWA và đăng xuất. Fake backend nhận đủ **114 RPC** của contract `act` sau login; method lạ vẫn bị core từ chối. `npm pack` trong thư mục thử: dist trùng byte với build kiểm tra, `view-command` **10/10** gồm gói npm và layout per-user. Tsc xanh; Herdview unit **746/748**, hai lỗi `hc-backend-robust` và `s6-rpc-count` tái hiện trên baseline `2ca7c7a8` trong cùng môi trường. Không đổi vendor hay chính sách đóng gói Source. Chưa phát hành hoặc triển khai tên miền.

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
| vendor | tavrix 268 (75 free / 193 pro-labeled: 144 có source, 49 placeholder); app import 75 free + 110 pro-labeled; 8 thư viện khác 0 import | code (14.H) |

### 14.K — Máy SSH của Herdr TUI trên màn Machines (04/12, chủ repo: "Herdr TUI đang có machine Laptop sao trên web lại không thấy")

- **Hai hệ thống "machine".** Fleet của herdr-core (`machine.list` của hc) là các hàng `fleet` trong bảng; Herdr TUI tự quản một danh sách SSH khác (`herdr machine list`, lưu ở `~/.local/state/herdr/client`). Socket API của Herdr (protocol 22, 102 method) không mở danh sách này; chỉ lệnh CLI có. Herdview chỉ đọc nguồn thứ nhất nên không thấy `laptop`.
- **Làm gì.** Thêm một lệnh đọc `server.machines` trên backend `tui` (namespace của adapter, như `server.agent_manifests`): adapter chạy đúng hai lệnh read-only mà TUI dùng — `herdr machine list --json` và `herdr machine status --json` (`status` không bao giờ hỏi mật khẩu) — và trả một danh sách đã ghép. Màn Machines vẽ chúng ở một khối riêng dưới bảng, với **đúng lời của Herdr** cho từng máy (`reachable` / `unreachable` / `error` / `disabled`) và nút copy `herdr --machine <label>`. Không shell, có timeout và trần output, bỏ `HERDR_SESSION`, lỗi thô chỉ vào log host.
- **Chỉ liệt kê, không mở.** Đo trên `laptop` (Herdr server thật, 45 pane): mỗi lệnh `herdr --machine` mất **0,9–2,1 s** kể cả khi Herdr đã giữ sẵn ControlMaster — chi phí cố định của mỗi lần chạy CLI (kiểm tra tương thích, discovery, một vòng qua Gate), không phải chi phí dựng hầm. Gõ phím theo mô hình này không dùng được. Mục tiêu đi qua `herdgate` forced-command (không có shell từ xa), và tài liệu "Connecting machines" của Herdr 0.9.5 không có giao thức dòng lệnh dài hạn cho bên thứ ba. Mở terminal trên máy đó vẫn là việc của Herdr TUI.
- **Phát hiện khi nghiệm thu.** Unit systemd không có `SSH_AUTH_SOCK` thì Herdr trả `status: "error"` ("remote platform detection failed: Connection closed by UNKNOWN port 65535"). Giữ nguyên là lời của Herdr, giải thích trên hàng; service chỉ kế thừa agent từ môi trường của lần `systemctl --user restart`. (Chiều 04/12 cùng lời đó có nguyên nhân khác — xem §14.L: không đoán.)
- **Bằng chứng.** `test/herdr-machines.test.ts` 13/13 (gồm live test với Herdr của chủ repo, chỉ đọc); suite `herdr-machines` (Firefox) 4 hàng, không lẫn vào bảng, refresh, lỗi được nói ra không lộ path; herdview unit 757/760 (2 lỗi hc-live có sẵn); verify-public 12/12; trên tên miền: `laptop herdgate-laptop reachable`. Commit `31159720`.

### 14.L — Vì sao chủ repo không thấy mục đó trên web (04/12, chủ repo: "tôi không hề thấy cái bạn mô tả, trong tab machines cũng không hề thấy")

- **Nguyên nhân 1 — operator kiểm máy bằng Node 18.** Unit systemd kế thừa PATH của manager: `node` là `/usr/bin/node` 18.19.1. `herdr machine status` mở ssh qua ProxyCommand `herdgate-via.mjs --tunnel`, cần Node ≥ 22 (WebSocket toàn cục) → `WebSocket is not defined` (exit 2) → ssh "Connection closed by UNKNOWN port 65535" → `status: "error"` sau 209 ms. Khi thì "reachable" chỉ vì Herdr mượn được một mux ssh ai đó đã mở bằng Node 22 (mux tự hết sau ~10 phút). Sửa: `operator-run.sh` đặt thư mục Node ≥ 22 của checkout lên đầu `PATH` cho mọi tiến trình con; chứng minh bằng chuỗi tiến trình `ssh ← herdr ← node(server) ← run.sh ← systemd` chạy Node 22, không có mux sẵn.
- **Nguyên nhân 2 — adapter vứt lời của Herdr.** `herdr machine status --json` in JSON rồi exit khác 0; adapter chỉ đọc stdout khi exit 0 → UI "not checked". Sửa: giữ `error.stdout`, UI "check failed — <lời Herdr>".
- **Nguyên nhân 3 — mục chỉ được vẽ khi backend `tui` đã online.** Trên tên miền phiên mất 3–20 s để online; trong lúc đó mục không tồn tại, trong khi phần khác của màn Machines đã vẽ xong. Đo ở 390 px (`diag-phone-domain.mjs`, bản 21:45): 3,9 s chọn Machines, "Connecting…", **không có mục**; 9,0 s "Reading…"; 14,0 s có hàng; một lần khác hello mất hơn 20 s. Sửa: mục **luôn có mặt và nói đang chờ gì** (`src/lib/client/herdr-machines-state.ts`, hàm thuần): "Waiting for the bridge to connect…" / "Needs the Herdr TUI backend, which is not connected." / "Reading…" / "N saved."; chỉ ẩn khi bridge đã trả lời và Herdr không có máy.
- **Đo lại sau sửa** (deploy 21:59, cùng script). 390 px: 5,0 s chọn Machines → mục có ngay "Waiting for the bridge to connect…"; 8,0 s "Reading…"; 19,6 s `laptop herdgate-laptop reachable` (mux ssh mới lập mất ~9 s). 1440 px: 3,6 / 6,6 / 11,1 s (mux còn ấm, đọc 4,5 s). verify-public 12/12; bundle tên miền trùng byte dist.
- **Vẫn còn.** Lần đọc đầu khi chưa có mux mất 7,3 s và 11,6 s (2 lần đo) trên trần adapter 12 s và trần RPC client 15 s — sát trần; nếu trần thì mục nói "Could not read Herdr's machines: …" và Refresh (mux đã ấm) thành công. Nâng trần là việc riêng, chờ duyệt. Bỏ câu đoán "the bridge runs without your ssh-agent". Hướng (a) bridge dài hơi tới laptop đóng sau khi đo: ~0,6 s/lần gọi trên kết nối giữ sẵn, bridge thoát (code 0) sau 1–2 reply. Commit `6584d548`, `1637d747`.

### 14.M — Web ≡ Herdr trên một máy khác: publisher của plugin trả lời Herdview (04/12, chủ repo: "tôi muốn thao tác web thế nào thì herdr cũng phải được như vậy, chứ không phải 2 cái độc lập")

- **Yêu cầu.** Một Herdr, hai mặt tiền: web là client của Herdr server ở máy đó — mở/đóng/gõ ở đâu thì bên kia thấy y như vậy. Mục "chỉ xem" (§14.K) và một shell riêng trên laptop đều là "2 cái độc lập" → loại.
- **Đo trước khi sửa (22:31–22:38, tên miền thật).** Pair từ trang thật vào room `PhuongNB-Laptop-TUI` với `act`: laptop duyệt sau 1–2 s (Gate log `paired to r_5a22e50b (act)`), rồi trang báo "The host did not answer with a Herdview adapter hello". Room do **publisher của plugin** phục vụ (`plugin/server/index.mjs`; host version 0.16.2 theo roster của Gate), chỉ trả lời `payload.op`; adapter Herdview chỉ có ở host CLI độc lập (`HERDGATE_HOST_ADAPTER=herdview`) và chưa từng chạy trên một máy thứ hai — bằng chứng "proved" 17:37 chỉ pair với Gate giả + backend giả (`pair-domain.mjs`). `d_39752695 (laptop-tui, act)` là *thiết bị* mà tunnel ssh của Herdr dùng, không phải "host online". Hai pairing tạm của em tạo đã thu hồi (`revoked by owner`).
- **Đã loại bằng đo.** API socket của Herdr 0.9.5 đóng mỗi kết nối sau một request và reset nếu gửi request trên kết nối đã `events.subscribe` (đo tại chỗ, server local) → `remote-api-bridge` không mang được phiên gõ phím; `remote-client-bridge` chỉ là ống trơ tới socket client, giao thức client (protocol 22) không có source 0.9.5.
- **Làm gì.** `plugin/server/herdview-relay.mjs`: frame có `payload.hv` đi tới `HerdviewAdapter` (cùng core với `herdgate view`), trả lời trên cùng socket, scope theo room, `findHerdr` của `herdgate view` cho terminal live; runtime biên dịch trước (`dist/view-runtime`, gói npm) rồi source (checkout); `HERDGATE_HERDVIEW=0` tắt; thiếu runtime hay cấu hình sai → một dòng log và relay `null`, publisher vẫn chạy. `tsconfig.view.json` biên dịch `src/host/herdview.ts` vào view runtime. Hello của host mang capability `herdview`.
- **Bằng chứng.** `test/herdview-relay.test.ts` 6/6 (nhận diện frame; adapter thật trả hello với scope của room; null có log khi off / sai danh sách backend / thiếu runtime; publisher thật + Gate giả: `hello.ask` → `hello` cạnh các trả lời `op` cũ; `=0` thì không capability, không trả lời). Gói npm cài vào prefix sạch: "adapter ready from the compiled runtime"; backend `tui` tới Herdr máy này: hello `tui online, nativeTerminal true`, `session.snapshot` 7 workspace / 7 tab / 8 pane. **Gate thật + trang thật** (23:13–23:18; room tạm `herdview-relay-probe` do publisher đã cài phục vụ, xoá bằng `/v1/room/remove`): pair `act` được duyệt; Workbench "Cloud host · 7 spaces · 8 panes"; **New… → Create Tab từ web → 9 pane (`tab.create`), Close tab → 8 (`tab.close`)**; log publisher ghi đủ `hello.ask, subscribe, session.snapshot, server.machines, pane.read×N, tab.create, tab.close`. Ảnh `/tmp/hv-domain-shots/real-gate/`.
- **0.16.5 trên laptop (23:47–23:51, sau `herdgate update` của chủ repo).** Roster của Gate: host `PHUONGNB-LAPTOP-TUI` version **0.16.5**, connected. Trang thật pair `act` vào room laptop (duyệt sau ~4 s): "Paired as Herdview browser", `hc: offline, tui: online`, "Adapter ready"; hàng Machines `Herdr TUI · act · 41 spaces · 46 panes · ● Online`; Workbench đọc được cây space và nội dung pane live của laptop — **lần đầu pipe Windows và `findHerdr` chạy thật**. Chỉ đọc: chưa tạo/gõ trên laptop (không tự làm trên máy của chủ repo). Ba pairing tạm thu hồi sau đo (`/v1/device/revoke` 200 ×3, roster về 6 thiết bị cũ).
- **Còn lại.** (1) Lần nối đầu sau pair: trang đứng "Authenticating device with the Gate…" đúng 10 s rồi mới "waiting for the Herdview adapter…" → Online sau ~12–17 s; tái hiện 3/3 lần trên laptop, xảy ra trước khi adapter tham gia, chưa chẩn đoán (phía trang/Gate). (2) Thao tác `act` từ web trên laptop chưa chạy (trên máy chủ Gate thì `tab.create`/`tab.close` đã chứng minh ở mục Bằng chứng). (3) Registry npm hiện bản mới chậm 4,5–9 phút sau khi `npm publish` báo thành công. Commits `49224fde`, `9db52a8a`.

### 14.N — Qua Cloud Gate, terminal frame không vừa: trang làm rơi `nativeTerminal` (05/12)

- **Triệu chứng (chủ repo):** "khi kết nối xong thì vấn đề resize của terminal frame lại lỗi trở lại".
- **Đo (00:20–00:25, trang thật, cùng Herdr, cùng một tab tạo rồi đóng, ba cỡ cửa sổ):**

  | | Local bridge | Cloud Gate (publisher 0.16.5) |
  |---|---|---|
  | View | native (XtermView) | **mirror** (TuiTerminalView) |
  | hello mà `TerminalPane` nhận | `tui: online, nativeTerminal: true` | `tui: online` — **mất `nativeTerminal`** |
  | 1440×900 | vừa khung (−18, −15), font 13 px | vừa khung nhưng **font 7 px** |
  | 1024×768 | vừa khung (−14, −23), font 12 px | **tràn 221 px ngang, 171 px dọc** |
  | 390×844 | vừa khung (−14, −13), font 11 px | **tràn 2325 px dọc** |
  | frame tới publisher | — | `rpc ×96`, **không có frame `attach.*` nào** |

- **Nguyên nhân.** `adapterHello()` ở `herdview/src/lib/client/cloudProtocol.ts` dựng lại mỗi backend thành `{backend, online, detail}` nên bỏ rơi `nativeTerminal`; `TerminalPane`, `TabLayout` và `Session.attach` đều thử dấu đó. Local bridge không đi qua bộ phân tích này nên chỉ phiên Cloud bị đổ về mirror. Sự cố có từ trước relay 0.16.5: đường Cloud mới chỉ được thử với fixture.
- **Sửa (`fb35a04b`).** Giữ `nativeTerminal` khi nó đúng là `true`; test đỏ→xanh (`cloud-fake.test.ts`). Kiểm chứng: server cục bộ chạy build mới pair qua Gate thật vào room tạm → native, vừa khung ở cả ba cỡ, publisher ghi `attach.open ×11, attach.resize ×14`. Triển khai trang công khai 00:31:52 → đo lại trên trang đó: y hệt. **Laptop (Windows, 0.16.5)**, pair chỉ-đọc: hello `hc offline (no socket found), tui online, nativeTerminal: true`; pane mở native "Live · size from Herdr" (quan sát, không đổi cỡ pane), 1440×900 và 390×844 vừa khung, font 13/11 px.
- **Còn lại.** (1) Mirror vẫn là đường dự phòng khi host không có `nativeTerminal` (scope read, không có binary herdr) và ở cỡ nhỏ nó bị cắt như bảng trên — nợ cũ, chưa sửa. (2) Ô "Host room" của hộp thoại pair tự chọn ô đầu theo bảng chữ cái (`bom-Inspiron-7559`) → chủ repo pair nhầm room máy chủ; room đó do publisher **0.15.2-hotfix** (01/12) phục vụ, không có relay → "disconnected". Bẫy mặc định chưa sửa; ba unit trên máy chủ (Gate, `herdgate-home-tui`, `herdgate-mobile-tui-control`) vẫn 0.15.2-hotfix. (3) Khi một host Cloud đang mở, máy local không có hàng riêng trong Machines (`hostRows` vẽ active + saved; local chỉ tồn tại với tư cách "active") — chủ repo: "local là luôn luôn có". Chưa sửa. (4) Sự cố của phiên: để biết pane nào do probe tạo, agent đọc nội dung hai pane và một trong hai là shell của chủ repo vừa in token tài khoản — token hiện trong phiên của agent; khuyến nghị xoay token.

### 14.O — Fleet: máy này và mọi máy đã pair kết nối cùng lúc (05/12, chủ repo: "cả local và pair cùng kết nối", "làm trọn cả 2 giai đoạn, tận dụng các component có sẵn để có ui/ux tốt nhất")

- **Quyết định.** Bỏ luật "mỗi lần một máy" (§13.9, Đợt 4): bridge cục bộ và mọi host đã pair cùng kết nối, mỗi host một session riêng; mọi bề mặt vẽ cả fleet. Làm trọn cả hai giai đoạn trong một đợt (Đợt 5), dùng lại kit có sẵn (HostMenu, Segmented, Row, StatCard, Popover).
- **Đo trước khi làm.** Cả app treo vào một singleton `export const session = new Session()` (`session.ts`): 38 file / 46 chỗ dùng `session`/`useSession()`, 7 file import thẳng; `Session` dựng quanh một kết nối (`#transport`, `#connection`, `#generation`, `#pending`, sách ghi refresh); `machines.ts` ghi cứng "one host is active at a time — Herdview never merges a fleet"; khoá pane (`wR:p1`) chỉ duy nhất *trong một host*; không có host menu trong `WorkspaceTree.tsx`; 7 nơi gọi `session.connect()`.
- **Kiến trúc (`src/lib/client/hosts.ts`, `fleet-boot.ts`, `host-identity.ts`).** `HostSession extends Session` (thêm `id`, `kind`, `drafts` riêng, `prefs` namespaced theo host, `identity`/`name`/`address`, `show()`, `sideBySide()`, `adopt()`); `Hosts` là registry (`start`, `syncSaved`, `openCloud`, `remove/pause/retry`, `setActive`, `setSecondary`, `resolve(PaneRef)`, `adoptRoster`); hook `HostProvider`/`useHost`/`useSession`/`useHosts`/`useHostState`/`useSecondary`/`useHostPref`: `useHost()` trả host *đang xem* nên 38 file giữ nguyên dạng gọi; ngoài `HostProvider` nó là một facade (Proxy) đi theo host trên màn hình để callback đã capture không bị ghim vào host cũ. `fleet-boot.ts` là nơi duy nhất nạp secret (`cloudOpener` lúc connect); `hosts.ts` không biết credential hay transport nên node:test chạy được với fake. Lớp `Session` trong `session.ts` không đổi một byte — chỉ bỏ singleton.
- **Luật hiển thị.** Nhớ host đang xem (`s5.lastHost`); không nhớ → máy cục bộ; host **đầu tiên online** lên màn hình nếu host đang xem chưa từng online và người dùng chưa chọn (điện thoại không có bridge); chọn của người dùng là sau cùng. Host có tên riêng: `roomName` lưu lúc pair (`CloudDevice`, `SavedHost`); entry cũ lấy tên từ roster.
- **Roster từ hello của fleet.** Gate trả `agents[]` (mọi host của tài khoản, kèm online) trong hello của device; `cloudOpener` đăng nó vào `rosterStore`, `useGateRoster` chỉ còn dò Gate không có device đang sống — đo trong probe đầu: một socket thứ hai cùng device làm Gate thay thế kết nối của fleet ("Reconnecting… 1006").
- **Bề mặt.** Workbench: HostMenu (desktop: tên host; phone: dot) liệt kê mọi host với "On screen"/"Needs you N", detail "2/3 hosts online", chọn → đổi host không nối lại; Explorer: cây từng host, host trên màn hình đánh dấu (`data-on-screen`); split chooser: "On <host>…" mở pane host khác cạnh pane chính, mỗi frame đọc/resize/gõ qua session của mình; Agents: Segmented "Host" (tabs, count), đổi host không sinh "Pane ended", dismissed/muted theo host; Machines: `fleetRows` một hàng + một dòng kết nối mỗi host, host đã nối không vẽ lại như "saved"; header "Needs you" đếm cả fleet; notifier theo host (tên host trong thông báo OS khi >1 host); Settings → Machines dùng cùng hàng, Forget với mọi host cloud.
- **Bẫy đã gặp khi làm.** (1) `syncSaved` xóa pairing không "remember" (không có record để quên) → cờ `fromSaved`, chỉ host mở từ record bị Forget đưa ra; (2) cache khoá theo handle session (`worktreeCache`, `workbench-reads`) hai khoá cho một host (facade vs. host thật) → `realHost()`; (3) pair không remember bị xóa ngay sau `setActive` ghi pref → như (1); (4) host bị Gate từ chối dứt khoát lúc *boot* không tự forget (chỉ mở bằng tay mới forget) — record giữ để chủ repo quyết; (5) cache `s6.cachedHosts` không có `workspaces` làm Explorer sập (lỗi tiềm ẩn từ trước) → đọc thiếu = rỗng.
- **Bằng chứng.** `test/hosts.test.ts` 12/12 (boot cả ba host cùng lúc; `?offline`; đổi host không đụng kết nối; split hai host; prefs/drafts riêng; sync thêm/bớt/pause/retry; pairing tạm; host đầu tiên online lên màn hình; tên từ `roomName`/roster; hook theo `HostProvider`). Unit 777: 774 pass, 2 cần herdr-core sống, 1 skip. `test/ui/fleet-firefox.mjs` (desktop + phone) xanh. `npm run verify` **31 pass, 0 fail** (3 real bỏ qua). Frame-diff với `dist/` (build 0.16.5 đã triển khai): **identical** ở 1440×900 fine, 1024×768 coarse, 390×740 coarse, 640×360 coarse, 844×390 coarse (harness: `.hv-pane-toolbar` từ 03/12 chỉ là phần tử phone → điều kiện chờ đổi sang `.xterm-rows`,toolbar khi ≤560).
- **Còn lại (ngay sau đợt đầu; xem §14.O.1 để biết gì đã đóng).** (1) Ô "Host room" của hộp thoại pair vẫn tự chọn ô đầu (§14.N). (2) Agents vẫn vẽ một host mỗi lần (chưa gộp board); presence của room chưa pair chỉ tính tới lúc hello (dò 60 s chỉ với Gate không có host sống). (3) Không có bridge → dòng máy cục bộ "Connecting…" vô hạn (transport retry cũ). (4) Bản dịch VI của chuỗi mới cần chủ repo đọc lại. (5) Chưa deploy.

### 14.O.1 — Hoàn thiện fleet (05/12, chủ repo: "làm tiếp cho hoàn thiện", commit `94076378`)

- **Agents là board của cả fleet.** Switch mở ở "All hosts" (mang tổng "Needs you" của fleet): mọi hàng agent của mọi host đang nối trên một board, card ghi tên host ("Second TUI › Herdr session › fleet-api"), bộ lọc Machine liệt kê "Host › Machine". Dựng như board của từng host tự dựng (roster của host đó, dấu "handled" của host đó, clock giữ riêng mỗi host — một bước mỗi state object nên không đếm hai lần, khoảng không xem không cộng). Gấp card → mở board của host đó với detail; action trên card → mở pane ở host đó. Chips/note là của một host → ẩn ở board fleet; "Machines n online" đếm fleet. Trên cây Subagents (một host) switch bỏ "All hosts" và đọc host đang bind. Host đang chọn bị xoá khỏi fleet → rơi về host trên màn hình.
- **Đo ở phone trước khi sửa.** 390 px: switch 4 lựa chọn tràn 187 px ngoài khung. Sửa: switch chiếm hàng riêng, control của vendor cuộn ngang trong hộp (hộp được thu nhỏ — flex item giữ độ rộng nội dung nếu không cho `min-width: 0`), đệm 4 px cho vòng âm của vendor; menu tuỳ chọn về cuối hàng.
- **Ô "Host room" không tự chọn.** Danh sách theo bảng chữ cái, ô đầu từng là chính máy Gate. >1 room: không chọn gì, "Choose a host…", "Pair device" chờ, dòng dẫn "{n} hosts are on this account. Pick the one you mean — the list is alphabetical, not yours."; đúng 1 room thì chọn luôn.
- **Hết "Reconnecting…" vô hạn (`HOST_QUIET_MS` = 45 s).** Transport không bỏ cuộc host không trả lời — giữ nguyên. Nhưng dòng đã "Reconnecting…" một phút là ồn, không phải tin: trên điện thoại host cục bộ không có bridge để chờ. `HostSession.state` là state các bề mặt vẽ: sau 45 s trong một streak host đọc `offline`, dòng ghi "No local bridge answered at … — still trying. Start 'herdgate view' on this machine, or pair a host."; transport không bị đụng, host tự quay lại, Retry bắt đầu streak mới; logic của `Session` đọc state sống. Đo trên khung phone không bridge: "Reconnecting… 1006" ở 2,5 s → "Offline · Retry", dot header xám ở 48 s.
- **Bẫy.** (1) Store chỉ đọc lại khi transport nói (retry tối đa 30 s/lần) → ngưỡng 45 s không có sự kiện → host tự báo listener một lần khi tới lúc (`listen` của HostSession gộp listener của session và của riêng nó). (2) `address` đọc `this.state` → đệ quy vô hạn đúng lúc dựng bản drawn (bản drawn gọi `#quietDetail` → `address` → `state`); unit test bắt; `address` đọc `super.state`. (3) Bản sao drawn phải ổn định theo `Object.is` cho cùng state sống, mới theo mỗi state sống mới.
- **Phần còn lại theo fleet.** Insights ghi tên host mà số liệu thuộc về ("Your panes at a glance on Second TUI") — view này đọc một session, chưa gộp fleet. Report chẩn đoán có mục "Fleet (n)": kind + thứ tự, online/scope/backends/panes mỗi host, không tên, không địa chỉ. Away summary theo dõi từng host, dòng ghi "(host)", notice "host: …" — chỉ khi >1 host. VI: "Connected" bị dịch "Đang kết nối" → "Đã kết nối"; "On screen" → "Đang xem"; dùng "host" nhất quán.
- **Bằng chứng.** Unit 781: 778 pass, 2 cần herdr-core sống (như cũ), 1 skip; `hosts.test.ts` 13/13 (luật 45 s với đồng hồ tiêm: transport không đụng, một snapshot mỗi state sống, quay lại ngay khi có hello, streak mới trẻ lại). `fleet-firefox` (desktop + phone) thêm: placeholder và nút chờ, board fleet có card hai host, switch vẽ một host, card mở board host đó kèm detail, phone switch vừa khung và cuộn. `npm run verify` **31 pass, 0 fail** ×2 (trước và sau luật 45 s). Frame-diff với `dist/` (0.16.5 đã deploy): **identical** 5 cỡ.
- **Còn lại.** (1) Presence của room chưa pair chỉ tính tới lúc hello (dò 60 s chỉ với Gate không có host sống). (2) Insights chưa gộp fleet (mới ghi tên host). (3) Mục "Herdr TUI machines" gỡ khi chủ repo nói. (4) Chưa deploy / chưa push / chưa bump npm — theo yêu cầu. (5) Token tài khoản nên xoay; ba unit trên máy chủ vẫn 0.15.2-hotfix.

### 14.O.2 — Presence trên chính socket của fleet; Insights của cả fleet; deploy + 0.16.6; Gate thật lên 0.16.6 (05/12, chủ repo: "làm 1,2,3", "chạy lại với gate mới", commit `7559d8dd`)

- **Đo trước.** (2) Hai mục "còn lại" của §14.O.1: room chưa pair chỉ hiện đúng tới lúc hello — `useGateRoster` dò lại mỗi 60 s nhưng chỉ với Gate *không* có device sống, vì với Gate đang phục vụ fleet một socket thứ hai cùng device làm Gate thay thế kết nối (đo ở §14.O: "Reconnecting… 1006"). Room lên mạng sau khi trang mở đọc "offline" tới khi tải lại. (3) `useInsights` đọc `useSession()`: Insights chỉ biết host trên màn hình, "Needs you" của host kia không có mặt ở đâu ngoài header.
- **(2) Gate đẩy roster.** `pushPresence` — một điểm vào, gọi khi agent vào/ra/đổi presence, room được duyệt/đổi tên/xoá — giờ gửi `{ t: "roster", agents }` tới mọi socket device của tài khoản: cùng danh sách hello mang, theo scope của device. Snapshot, không `seq`, không có gì để resume; nó nói với device của tài khoản những gì hello của nó đã nói. `cloudTransport` đọc `roster` trên chính socket nó giữ và đăng lại `rosterStore`; `useGateRoster` chỉ còn dò Gate không có device. Gate cũ không gửi gì → trang rơi về hello như trước (0.16.6 mở được Gate 0.16.5 và ngược lại).
- **(3) Insights của cả fleet.** `useInsights` gộp mọi host đã xác nhận: counter, "Needs you", "Every pane", chia thời gian, recap — tất cả host. Pane của host ở ghế *n* mang khoá gộp `n:<khoá của nó>` (event, machine tương tự) qua module thuần `insights-merge.ts` (node:test không resolve `@/lib` nên tách khỏi `useInsights`). Clock của trang giữ một hàng cho mỗi khoá gộp, tiến một lần mỗi state object mới của host đó. Ghế cấp một lần cho mỗi host: thứ tự fleet theo màn hình, khoá đi theo nó thì mỗi lần đổi host mọi hàng trẻ lại từ đầu. Chỉ ghi tên host khi >1 host đang nối: "server on Second TUI needs you", chip cạnh tên pane, "Watching pi-worker on Synthetic TUI", heading "Your panes at a glance, 2 hosts"; một host đọc như cũ. "Open pane" mở ở nơi pane sống — Workbench chuyển sang host đó (`openPaneAt`).
- **Bẫy.** Test UI săn card quyết định của vendor (không có id) bằng "phần tử đầu chứa dòng chữ và dưới 50 con cháu": chạy riêng xanh, trong `npm run verify` (các suite chạy song song, máy chậm) list gốc có dưới 50 con cháu → bấm nút của card host kia → 30/31. Sửa: tìm dòng tiêu đề, leo lên card (≥ 2 nút), chọn nút "Open pane"; giới hạn chờ của khối Insights 15 s.
- **Bằng chứng.** `cloud-gateway.test.ts` với Gate loopback thật: device pair một room, hello cho cả hai; room kia lên mạng → roster đẩy lại; room của mình lên → đẩy lại; cả hai xuống → đẩy lại — ≥ 4 tin, đều là snapshot (khoá `agents`, `t`, `v`), tất cả trên một socket fleet mở. `insights-map.test.ts` +2 (16/16). Gateway/pairing gốc 36/36. `fleet-firefox` (desktop): room tạo sau khi tải được liệt kê, host lên → "Online" không tải lại trang, 3 dòng Workbench không đổi; Insights đếm **5 · 1 · 2 · 0**, hai dòng "needs you" ghi host, "Open pane" của ROOM_B chuyển Workbench sang ROOM_B. Unit 784: 781 pass, 2 cần herdr-core sống, 1 skip. `npm run verify` **31 pass, 0 fail**. Frame-diff với `dist/` đã deploy (0.16.5) và với build trước: **identical** 5 cỡ.
- **Deploy (mục 1, theo yêu cầu).** 07:51 `npm run deploy -- --expiry 2h`: unit khởi động lại 07:51:29, bundle `index-CWX_C6ha.js`; `verify-public` OK — bytes khớp dist, `act` hello với stream attach, native terminal, read RPC; cửa sổ tới 09:51:29.
- **Phát hành 0.16.6 (mục 1).** Tag `v0.16.6`, push 6 commit + tag (`99d46559..0a945f49`), npm `+ @bom0792/herdgate@0.16.6`, shasum `26a41f0a…`, 845 file, 9 482 195 B giải nén. Gói cài vào prefix sạch (HOME tạm): `herdgate --version` 0.16.6; `herdgate view --port 0` phục vụ đúng `index-CWX_C6ha.js`; `herdview/dist` trong gói byte-identical với bản đã deploy. Registry hiện bản mới sau **5,5 phút** (07:54:40 → 08:00:14): packument `latest` 0.16.6, tarball tải từ registry cùng byte với bản pack, cài từ registry vào prefix sạch khác: `herdgate --version` 0.16.6, cùng bundle.
- **Gate thật lên 0.16.6 (chủ repo: "chạy lại với gate mới", 08:07).** Đo trước: `herdgate.service` (pid 1279163, chạy từ 01/12 22:41) ghim vào `herdgate-cloud-0.15.2-hotfix-d3f805a9`; hotfix d3f805a9 có trong mọi tag từ v0.15.3 (`git tag --contains`); `git diff d3f805a9 HEAD -- src/cloud` chỉ đúng `gateway.ts` (+32/−5 — chính phần roster): không đổi state, không đổi biến môi trường, không thêm loại tin Gate→agent. Staging bằng `scripts/build-release.sh` (SHA256SUMS ok) → `~/apps/herdgate-gate/herdgate-cloud-0.16.6` (`npm ci --ignore-scripts` + `patch-ssh2`); `runtime/cloud` và `runtime/protocol` trùng byte với gói npm 0.16.6. `cloud-gateway.test.ts` chạy với chính gateway đã biên dịch của thư mục đó (bản copy tạm của fixture trỏ vào `runtime/cloud/gateway.js`, xoá sau): 3/3. Backup bằng `scripts/gate-backup.mjs`: `gate-2026-12-05T01-07-00-176Z`, verify OK (5 mục). Đổi ghim `pin.conf` (bản cũ thành `pin.conf.0-15-2-hotfix.bak`, cách rollback 30 s ghi ngay trong file): restart → `/healthz` sau **0,61 s**; journal "gate started (v0.16.6)" 08:07:28; 3 agent (máy này, home-tui-control, laptop) nối lại trong 2 s; 4 đường ssh-ws (điện thoại, laptop) nối lại trong 7 s (flap 08:07:29–36 giống lần restart 01/12); state trước/sau 5 room, 15 device; 0 restart lại, không dòng lỗi.
- **Bằng chứng trên Gate thật.** (a) Socket: một room tạm, một device tạm pair vào chính nó, một agent trần (không Herdr phía sau): hello roster "probe:off" → agent vào → roster đẩy lại "probe:on" → agent ra → "probe:off"; 2 lần đẩy (không tính hello), cùng một socket, ×2 lần chạy. (b) Trang thật `https://herdview.phuongnb.io.vn` (bundle `index-CWX_C6ha.js`) pair vào room tạm thứ nhất (không nhớ): Machines 8 hàng, room của trang vẽ đúng một hàng; room tạm thứ hai (chưa pair) đọc `gate/offline` → host lên → `gate/online` **không tải lại trang** (một navigation) → host xuống → `gate/offline`; thẻ "Unreachable" theo đúng 3 → 2 → 3. Cả hai room tạm xoá (`/v1/room/remove` 200), state về 5 room / 15 device.
- **Bài học của probe (để không lặp).** (1) `finally` của script probe đọc `let homeRoom` ở ngoài trong khi `const homeRoom` trong `try` che nó → 3 room tạm còn sót trên tài khoản thật (08:11–08:16); phát hiện bằng cách đếm state *sau* probe (8/17 thay vì 5/15) → xoá tay, về 5/15. Trên hạ tầng thật, đếm state sau mỗi lần chạy là bước bắt buộc. (2) Room sót cùng tên làm trang vẽ hai hàng cùng tên (một hàng là room của trang, một hàng là room sót "Not paired here"): tưởng là lỗi trùng hàng; fixture cục bộ với đúng hình dạng thật (4 kịch bản) không tái hiện → nguyên nhân là probe, không phải sản phẩm. (3) Gate giới hạn 10 code pair / 10 phút mỗi client: probe dày đặc tự chặn mình (429) và chặn cả chủ repo cùng IP tới hết cửa sổ.
- **Hai publisher trên máy này lên 0.16.6 (chủ repo: "chạy", rồi chọn (a); 09:12 và 09:17).** Staging `~/apps/herdgate-release/v0.16.6` đúng cách bản hotfix: gói npm 0.16.6 từ registry + `package-lock` của repo, `npm ci --omit=dev --ignore-scripts` + `patch-ssh2` (`plugin/`, `src/`, `bin/`, `scripts/` trùng byte bản cài từ registry). Diff mã hotfix → 0.16.6 của đúng hai unit: `plugin/server/index.mjs` chỉ thêm relay Herdview và bảng dịch probe Herdr mới (mã plugin giống hệt bản 0.16.5 laptop đang chạy); `src/host/mobile-tui.ts` và mọi thứ nó import không đổi một dòng. Smoke với room tạm trên Gate thật (config tạm, không đụng publisher đang chạy): pair → `connected … (room r_261aaf9d, 0 device(s))` sau 0,6 s, `herdview: adapter ready … backends tui; read-only`.
- **Sự cố khi đổi ghim home-tui — lỗi đo của người làm.** Em báo tác động là "3 tiến trình con" vì chỉ đếm tiến trình khớp mẫu (`remote-client-bridge`, `mobile-tui-core`). Systemd kill cả cgroup, và **Herdr server của máy này** (7 spaces, 9 panes) nằm trong cgroup của `herdgate-home-tui.service`: remote client của điện thoại tự start `herdr server` khi không có server, làm con của bridge — bridge là con của publisher. 09:12:19 server chết cùng unit (publisher mới đọc `server_not_running` từ 09:12:20, 22 lần); 09:12:42 điện thoại nối lại, bridge tự start server mới, layout hồi phục: 9 pane (7 bash mới, 2 pi tự resume — kể cả phiên làm việc này). **Mất:** mọi tiến trình đang chạy trong 9 pane lúc 09:12:19 — không liệt kê được, vì không chụp `cgroup.procs` trước khi restart. Với Gate em đo đúng (không có con), với unit này thì không. Publisher 0.16.6: active, nối Gate trong < 1 s (room `r_8bf9e457`, 6 device), đọc Herdr lại từ 09:12:42; relay báo `no herdr executable found` (mirror) — cần `HERDGATE_HERDR_BIN` trong unit để có terminal live.
- **mobile-tui-control (09:17:53).** Lần này liệt kê cả cgroup trước: đúng 3 tiến trình (node chính, `mobile-tui-core --interactive` của điện thoại từ 22:15 hôm trước, 1 `sh`), không có Herdr server; chủ repo chọn (a). Restart → `cloud hello: room r_bd42913c (home-tui-control), 1 device(s)` sau **0,72 s**. Sau cả hai: ba unit `active`, 0 restart, 0 dòng lỗi; `/v1/admin/overview`: `bom-Inspiron-7559` host **0.16.6** (laptop 0.16.5, `home-tui-control` báo `tui-core-pilot` — chuỗi riêng của controller, không đổi); Herdr server mới còn sống; state 5 room / 15 device.
- **Chặn bẫy (chủ repo: "fix cả 2"; 09:25).** Đo trước khi tin: mã Herdr (`server/autodetect.rs: spawn_server_daemon`) start `herdr server` bằng `Command::spawn` + `detach_server_daemon_command` → `setsid()`: server là daemon tách session, chỉ chết khi bị báo trực tiếp (như cgroup kill). Thử trong HOME tạm với socket riêng (`bridge-exp.sh`, không đụng server thật): `remote-client-bridge` thoát → server còn sống, reparent sang 1791. Vậy `KillMode=process` là đủ: systemd chỉ báo dừng tiến trình chính; publisher tự `ssh.closeAll()` (SIGTERM từng bridge) rồi `exit(0)`; server và pane không ai đụng. Drop-in `30-killmode.conf` cho **cả hai** unit (mobile-tui-control để phòng), `31-relay.conf` `HERDGATE_HERDR_BIN=/home/bom/.local/bin/herdr` (relay tìm herdr qua `HERDVIEW_HERDR_BIN`/`HERDGATE_HERDR_BIN`, rồi PATH — PATH của unit user không có `~/.local/bin`). Bằng chứng trên unit thật: liệt kê cả cgroup trước (17 tiến trình) → restart → **13 cùng pid sống tiếp** (Herdr server, 9 pane bash, 2 pi — kể cả phiên làm việc này), chỉ đổi publisher và 2 bridge; điện thoại tự nối lại trong 3 s (2 bridge mới, thấy server đang chạy nên không start cái mới); 0 read failed; relay: `adapter ready … backends hc,tui; live terminal via /home/bom/.local/bin/herdr; act devices may type`. Giá: mỗi lần restart systemd log "remains running after unit stopped" / "Found left-over process … Ignoring" cho từng tiến trình — nhiễu log, không phải lỗi.
- **Còn lại.** (1) Máy khác có fleet sau `herdgate update`. (2) Mục "Herdr TUI machines" gỡ khi chủ repo nói; token tài khoản nên xoay. (3) Ghi chú: mỗi lần roster đổi là một tin nhỏ tới mỗi device của tài khoản — nhiều device, room đổi thường xuyên thì cân nhắc gộp.

---

### 14.O.3 — Pair nhớ trên máy phục vụ trang, không chỉ trong một trình duyệt (05/12, chủ repo: "nó phải ghi nhớ pair vào đâu chứ, không thể để trên web được")

- **Bối cảnh.** Chủ repo mở `herdview.phuongnb.io.vn/#/machines` và không thấy laptop. Đo: pairing "Herdview browser" vào phòng laptop (`d_89cb6bd6`, act) vẫn còn trên Gate, chưa thu hồi, nhưng lần cuối nó nối là 00:31:34 — không có lần nào sau đó, kể cả qua deploy 07:51 và Gate restart 08:07. Bộ thử trên chính trang thật (room tạm, dọn sạch, state 5/15): pair rồi **reload thật** → hai dòng cùng lúc (`Local host`, host đã pair); trình duyệt **chưa pair** → bảng chỉ có `Local host`, thẻ `0 Saved / 0 Unreachable`, laptop chỉ còn ở dòng "Herdr TUI machines". Nghĩa là trang chủ repo đang mở không chạy pairing đã lưu: tab cũ (bundle trước 07:51) hoặc trình duyệt đó không nhớ pairing. Trong lúc đó cửa sổ operator báo "Session ends in 6 min" (hết hạn 09:51:29) — restart 09:47:15 để gia hạn tới 11:47:15 (0,3 s; **tự làm, không theo yêu cầu**, đăng nhập lại bắt buộc vì phiên nằm trong bộ nhớ). Chủ repo trả lời: pair phải được nhớ *ở đâu đó*, không thể để trên web.
- **Đo trước.** Đúng vậy: pairing chỉ nằm trong `localStorage` của một trình duyệt — `herdview.cloud.device.v1:<gate>:<device>`, đúng một storage (`browserCredentialStorage()`) dùng ở 17 chỗ; `herdgate view` và cửa sổ operator không nhớ gì. Trình duyệt khác, profile khác, xoá dữ liệu → pair lại từ đầu. Ô tick còn ghi rõ "Remember device on this browser… Avoid on shared browsers."
- **Thiết kế.** Máy phục vụ trang giữ bộ nhớ, trang lấy từ đó:
  - `herdview/server/device-store.ts`: file `devices.json` trong state dir của `herdgate view` (`~/.local/state/herdgate/view`, Windows `%LOCALAPPDATA%\herdgate\view` — cùng luật `statePaths`), mode 0600, ghi nguyên tử (tmp + fsync + rename), đọc lại trước mỗi lần đổi (hai server một máy chỉ chạm nhau trong một lần ghi), ≤ 64 device, entry ≤ 4 KiB. Server không diễn giải khóa: chỉ kiểm tra hình dạng record, **khóa = (Gate, device) của chính entry**.
  - Route `/herdview/credentials` ngay trên `createBridge` (cả hai frontend): `GET` trả `{entries}` `no-store`; `PUT {key,value}` → 204, `DELETE ?key=` → 204. Loopback: `Host` phải là tên loopback (chống DNS rebinding — đọc không cần Origin), PUT/DELETE đòi `Origin` mà lối upgrade socket đã chấp nhận. Operator: qua lease như mọi thứ khác (401 trước login, 403 sai origin). Không có store (host tĩnh, dev server) → 404/405 như cũ. `sw.js` không chặn route này; dev proxy `/herdview/credentials` → bridge.
  - Trang `src/lib/client/credential-sync.ts`: `adoptMachineCredentials()` lúc boot — 200 JSON → storage hoạt động là **mirror** của máy; record trình duyệt tự nhớ **chuyển sang máy một lần** (không có trên máy → PUT; xoá khỏi localStorage); cái đã Forget ở trình duyệt này không hồi sinh (tombstone `herdview.cloud.device.forgotten.v1`). Ghi: mirror ngay, máy ngay sau; máy từ chối/thất bại → giữ cho phiên trang này, toast một lần (`error.deviceStore`), chế độ `readonly` tới khi có ghi thành công. Tab khác nghe `BroadcastChannel`, tab hiện lại thì đọc lại; đọc lại phát `storage` event để các list đã có tự đọc. 17 chỗ gọi đổi sang `credentialStorage()`.
  - Ô tick nói rõ ai giữ khóa: "Ghi nhớ trên máy này…" / "…trên trình duyệt này" / (readonly) "Máy này hiện không ghi nhớ được pair…". Forget ở chế độ máy là Forget cho mọi trình duyệt.
- **Hệ quả bảo mật (đã nói với chủ repo).** Ai qua được mật khẩu operator và đăng nhập cũng dùng được pairing đã nhớ (act trên laptop) mà không cần pair. Không vượt ranh giới mới — mật khẩu đó đã cho act trên máy này (từ đây ssh tới laptop) — nhưng là quyết định của chủ repo. Tắt bằng `HERDVIEW_DEVICE_STORE=0` (cả `herdgate view` và operator) → trang về chế độ trình duyệt. Khóa không bao giờ vào URL, log, toast (test kiểm tra `s3cret` không xuất hiện trong log/toast).
- **Sửa thêm phát hiện khi viết test UI.** (1) Hộp thoại kết nối: đã xem tab Gate một lần rồi mở lại khi host đang xem là Local → ô Gate nhận URL của **bridge** (`ws://127.0.0.1:…/ws`, vì `activeUrl` là của host active) → list device đã lưu rỗng. Giờ chỉ nhận `activeUrl` khi host active là cloud. (2) Trình duyệt chưa từng gõ Gate: ô Gate điền sẵn Gate duy nhất có device đã lưu (memory của trang), nên thấy "Connect saved device"/"Forget" ngay.
- **Bẫy của harness (đo, không đoán).** Firefox 152 + BiDi: ngay sau khi pair với "ghi nhớ trên máy", một `script.evaluate` đọc trang (`Object.keys(localStorage)`, text hộp thoại, Explorer) lúc thì kết thúc phiên BiDi ("Firefox BiDi disconnected", close 1006 phía trình duyệt; **trang vẫn connected** — bridge không log "left"). Cùng lệnh đọc sau một lần load lại, lệnh tầm thường, hoặc ở chế độ trình duyệt (suite cloud/fleet) không bao giờ gặp. Đã thử: tắt `announce()`, tắt PUT, hoãn PUT 250 ms (chết) / 1500 ms (sống), toast, ép `readonly` — kết luận: chạm vào *thời điểm* pair (đóng socket owner + mở socket device + PUT), không phải lỗi trang. Suite `credentials` vì thế đọc **file phía server** ngay sau pair và chỉ hỏi trình duyệt sau lần load kế tiếp: 4/4 xanh (bản cũ chết ~9/10).
- **Bằng chứng.** Unit 802 (799 pass, 2 cần `herdr-core` sống, 1 skip) — thêm 18: `device-store.test.ts` 7 (vị trí = `statePaths()` mọi nền tảng, kiểm tra entry, file 0600/0700 nguyên tử, ≤64, hai server một file, file hở/quá hạn quyền, thư mục chỉ đọc), `credentials-route.test.ts` 2 (không store → 404/405; Host rebinding 403; Origin thiếu/lạ/`null` 403; PUT/DELETE/400/415/413/405), `operator-credentials.test.ts` 1 (401 trước login, 421 Host, 403 origin, 204, 400, 405, logout → 401), `credential-sync.test.ts` 8 (payload, chuyển record/tombstone, mirror, boot, 404/HTML/lỗi mạng, ghi thất bại → readonly + 1 toast, forget, tab khác + pending). `view-command` 8/8 với runtime biên dịch lại (`dist/view-runtime` cũ thiếu `device-store.js` — installer Windows lấy mọi `.js` dưới `dist/view-runtime`, không cần sửa). `npm run verify --only credentials,cloud,fleet,s6-machines,palette,share,feedback`: **7/7 pass** (credentials 14 s, song song 3); `credentials` một mình 4/4.
- **Deploy + phát hành (chủ repo: "làm 1 và 2"; "3. chấp nhận để vậy — vì sau đó tôi sẽ thêm cloudflare trust one").**
  - *Đọc cgroup trước khi restart (C24).* `herdview-operator.service`: `run.sh`, `cloudflared`, node operator và 3 `herdr terminal session observe` (người xem live terminal qua trang) — không có Herdr server (nó ở cgroup của `herdgate-home-tui`). `node scripts/deploy.mjs --expiry 2h` 10:50:52 → unit lên **10:50:58**, log "pairings remembered in `/home/bom/.local/state/herdgate/view/devices.json`", `verify-public` đủ 12 dòng (hết hạn 12:50:58); `/herdview/credentials` không session → 401. Chủ repo phải đăng nhập lại (session trong bộ nhớ).
  - *Bằng chứng trên trang thật* (`/tmp/hv-rel/machine-remember-proof.mjs <release 0.16.6>`: room tạm + publisher 0.16.6 read-only, gỡ sau). Trình duyệt A pair, tick đọc "Remember on this machine…" → `devices.json` (mode 600) có đúng 1 entry của room tạm sau **0,3 s**; Machines: `Local` + host tạm online + roster Gate 5 phòng (PhuongNB-Laptop-TUI online). Trình duyệt B (profile trống, không pair): lần load đầu thấy host tạm online, hộp thoại có "Connect saved device"; Forget → file 0 entry sau **0,3 s**; A load lại → chỉ còn `Local`, 0 khoá device trong localStorage của A. Gate 5 phòng/15 device trước và sau. Ảnh `/tmp/hv-rel/shots/remember-public-{1-browser-b,2-browser-a-after}.png`.
  - *Phát hành.* `fabd55a6` + tag `v0.16.7` (push 10:57), npm **10:57:30** — shasum `15a8db32…`, **846 file** (845 + `dist/view-runtime/herdview/server/device-store.js`); registry có sau 5,5 phút, `latest`. Clean prefix (`/tmp/hv-rel/smoke-0.16.7.sh`): `herdgate --version` 0.16.7; bundle `index-BE2pjpjn.js` **trùng byte** với bản trang công khai đang phục vụ; `herdgate view` (HOME tạm, port 7997): log và `status` in đường dẫn nhớ; `GET` 200 `{"entries":[]}`; PUT thiếu Origin 403, Origin lạ 403, value là object 400, khoá không phải của entry 400, PUT đúng 204 → file 600, 1 device; DELETE (khoá percent-encoded như trang gửi) 204 → `{"entries":[]}`; `view stop` đóng port, không rơi tiến trình.
  - *Ghi nhận thẳng.* Ba lần chạy proof đầu fail do script (assert đo sai khoá, then sửa; hai lần sửa file xong chạy ngay trong cùng lượt → chạy bản cũ). Mỗi lần fail để lại 1 entry mồ côi trong `devices.json` của máy thật (device của room tạm đã gỡ) → xoay tay về `{version:1, devices:{}}` (store đọc lại file mỗi lần gọi). Một lần gõ nhầm `H=` thay `HOME=` → `herdgate view` chạy 3 giây (11:04:08–11:04:11, port 7996) với state dir thật: chỉ 4 dòng trong `view.log`, không chạm `devices.json`, đã `view stop`. Hành vi sản phẩm nhìn thấy qua đó: entry đã nhớ vẫn nằm lại sau khi room bị gỡ trên Gate (như trước với localStorage) — Forget ở trang là cách dọn; `DELETE` khoá không tồn tại trả 204 (idempotent).
  - *Chưa làm.* Gate và hai publisher thật vẫn 0.16.6 — 0.16.7 chỉ đổi `herdview/` và `src/host/view.mjs` (`git diff v0.16.6 v0.16.7 -- src plugin` đúng 1 file), không cần nâng. Laptop: `herdgate update`. Cloudflare Trust One trước origin (chủ repo).

---

### 14.O.4 — Mọi tiến trình con chạy ngầm trên Windows (05/12, chủ repo: "khi kết nối thì trên laptop lại mở hẳn 3 cửa sổ terminal, tôi muốn chúng phải chạy ngầm")

- **Cơ chế (đo ở đâu có thể, suy ở chỗ không có Windows).** Publisher TUI trên Windows được start `detached` (`publisher-tui-lifecycle.mjs`: `DETACHED_PROCESS` — không có console). Mọi tiến trình console nó sinh ra mà không kèm `windowsHide: true` (`CREATE_NO_WINDOW`) thì Windows cấp một console mới — trên Windows 11 là một cửa sổ Windows Terminal, nằm đó chừng nào tiến trình còn chạy. Trên Linux không có cửa sổ nên không thấy; `herdgate view` chạy trong terminal của người dùng cũng không thấy vì con kế thừa console của cha. Chỉ lộ khi mở host qua publisher chạy ngầm — đúng lúc chủ repo pair laptop qua Gate. **3 cửa sổ = 3 `herdr terminal session observe`**, một cho mỗi tab đang xem: trên máy này, cùng lúc, cgroup của operator giữ đúng 3 observer (`wR:p35`, `wR:p24`, `wR:p1`).
- **Quét mã thay cho đọc tay.** `test/background-windows-hide.test.ts` đọc mọi nguồn trong gói, lấy từng lời gọi `spawn`/`spawnSync`/`exec`/`execFile`/`execSync`/`fork` cùng thân hàm của nó, đòi `windowsHide: true`. Lần chạy đầu: **16 chỗ thiếu** — `herdview/adapter/tui-terminal.ts` (SessionChild: `herdr terminal session observe|control` — thủ phạm), `plugin/server/index.mjs` (hook `serve` ×2, focus pane), `plugin/server/git-safe.mjs`, `plugin/server/pi-wake.mjs`, `plugin/loop/server/index.mjs` (3: lệnh loop, `git log`, deferred-nudge tách riêng), `plugin/mirror/server/index.mjs` (2), `bin/herdgate.mjs` (5: `herdr-app`, `--check`, `ssh-keygen`). Ngoại lệ có lý do: `bin/home-tui.mjs` (systemctl — Linux), `app-mod/herdgate/main.js` (`sh -c` trên Android). Các chỗ còn lại (publisher lifecycle, ssh, mobile-tui-stream, git của agents/loop, `herdr-machines.ts`, `subagents.ts`, `common.mjs`, `view.mjs`, bộ cài Windows) đã có từ trước.
- **Bằng chứng.** Test tĩnh đỏ (16 chỗ) → xanh; `herdview/test/tui-terminal-windows.test.ts`: mở một pane (`observe`) rồi lease (`control`) qua `TuiTerminalControl` với `spawn` được thay — cả hai đúng `windowsHide: true`, không `shell`. Unit gốc trong env sạch: 612 test, 0 fail (publisher, relay, loop, mirror, ssh đều qua); unit herdview 803 (800 pass, 2 cần `herdr-core` sống, 1 skip); typecheck app + view-runtime sạch; bundle trang **không đổi** (`index-BE2pjpjn.js` trùng bản đang phục vụ — đổi ở runtime, không ở trang); UI verify `credentials`, `fleet`, `terminal-native` (fixture herdr thật) đều pass.
- **Chưa đo trên Windows** (máy này không có). Kiểm sau khi laptop lên bản mới: mở host laptop trong Herdview → không cửa sổ mới. Nếu vẫn còn: `Get-CimInstance Win32_Process -Filter "Name='herdr.exe'" | select ProcessId,ParentProcessId,CommandLine` cho biết tiến trình nào.
- **Đo trên Windows (chủ repo chạy, 12:4x).** `Get-CimInstance Win32_Process -Filter "Name='herdr.exe'"`: ba tiến trình `…\HerdrPilot\v0.9.5\herdr.exe terminal session observe wP:p3|wP:p5 --cols 118 --rows 29` và `… terminal session control wP:p1 --cols 118 --rows 60`, **cùng cha PID 20668** với `… remote-client-bridge` — đúng chẩn đoán: con của publisher, một mỗi tab. Hai chi tiết phụ: server trên laptop (PID 10980, `packages\standalone\releases\0.9.5…\herdr.exe server`) có cha khác (15252), không phải do publisher start; laptop có hai bản herdr (standalone và `AppData\Local\HerdrPilot`).
- **Phát hành 0.16.8 (chủ repo: "phát hành"; gói riêng phần windowsHide — việc dọn env đã giao worker `8a5aeb43`, chưa về).** `ee2333a3` + tag `v0.16.8`, npm **12:47:27** — shasum `4a096df8…`, 846 file; registry sau 4,4 phút, `latest`. Publish từ **worktree sạch tại tag** vì cây làm việc đang có thay đổi chưa commit của worker. Clean prefix (`smoke-0.16.8.sh`): `herdgate --version` 0.16.8; `dist/view-runtime/…/tui-terminal.js` có `windowsHide`; plugin + CLI đủ 28 chỗ; bundle trang vẫn `index-BE2pjpjn.js`; `herdgate view` lên, in đường dẫn nhớ, `GET /herdview/credentials` 200, stop sạch. **Lỗi của người làm, đã sửa:** lần đầu tag `v0.16.8` gắn nhầm vào `d8acdf37` (commit sửa chưa bump: lệnh bump bị guard "cây sạch" chặn vì có file của worker, còn phần sau của lệnh vẫn chạy) và đã push; gắn lại vào `ee2333a3` và force-push tag sau đó 40 giây.
- **Chưa làm.** Laptop: `herdgate update` rồi mở host laptop trong Herdview để kiểm (không cửa sổ mới). Server Herdr trên máy này giữ env cũ tới khi được restart (mất pane — chủ repo quyết).
- **Dọn env cho tiến trình con (chủ repo: "làm luôn cái đề xuất, có thể dùng subagent gpt-6.2-sol max để impl") — bàn giao, nghiệm thu, commit `e4b96fce`.** Worker Herdgate Agents `8a5aeb43` (`openai-codex/gpt-6.2-sol`, brief `/tmp/hv-briefs/o4b-herdr-child-env.md`, 12:42:54 → trả lời ~12:58). *Thiết kế chốt trong brief:* **denylist, không allowlist** — server do bridge start phải vẫn trao env của người dùng cho panes (PATH, HOME, `SSH_AUTH_SOCK`, `PYTHONPATH`…); bỏ đúng `HERDGATE_*` (gồm token), ngữ cảnh plugin của Herdr (`HERDR_PLUGIN_*`, `HERDR_ENV`), pane identity của publisher (`HERDR_PANE_ID`, `HERDR_TAB_ID`, `HERDR_WORKSPACE_ID`, `HERDR_BIN_PATH`); so khớp không phân biệt hoa thường. `herdrChildEnv()` ở `plugin/server/common.mjs`; dùng ở `ssh.mjs` `start()` (con là binary Herdr; script `mobile-tui-core` của herdgate giữ nguyên như cũ vì nó đọc `HERDGATE_*`), `mobile-tui-stream.mjs` `openTerminal()`, focus pane ở `index.mjs`.
  - *Bằng chứng (cha tự chạy, env sạch).* Diff đúng 4 file plugin + test; test mới 6 (`herdr-child-env.test.ts`), scan windowsHide giờ đọc cả `spawnImpl`: 7/7; harness ssh/mobile 26/26; typecheck view sạch. Toàn bộ: 618 test, **1 fail `loop.status … capped shape`** (`loop-status-op.test.ts`, timeout 30 s) — **cùng fail y hệt trên base `c8cddf53` chưa vá** (612/1) → do tải máy lúc này (server Herdr 44% CPU, terminal live của chủ repo), không do thay đổi; chạy riêng file đó thì qua. Ghi thành việc tồn: test nhạy với tải.
  - *Proof đầu-cuối với Herdr 0.9.5 thật, HOME + socket tạm (`/tmp/hv-rel/env-leak-proof.mjs`; server thật không bị đụng):* bridge start với env của chính pane này → server nó raise mang **cả 10 biến** publisher/plugin; bridge start qua `herdrChildEnv()` → server **không có biến nào**, `PATH`, `SSH_AUTH_SOCK`, `HERDR_SOCKET_PATH`, `HERDR_SESSION`, `HOME` còn nguyên. Dọn sạch sau đo (0 tiến trình, 0 thư mục).
  - *Ghi nhận về worker:* thinking của worker đổi từ `max` sang `medium` lúc 12:45:18, nguồn "pane" (một phím bấm trong pane worker — chủ repo chưa xác nhận có phải cố ý); worker trả `REOPEN_REQUEST` vì `main` đổi base (hai commit phát hành/docs của cha — không chồng lấn) và vì gate toàn bộ đỏ (đúng là có, nhưng không của nó). Chấp nhận.
  - *Chưa làm.* Phát hành 0.16.9 (chủ repo duyệt; không gấp — server trên laptop không do publisher start). Server Herdr máy này giữ env cũ cho tới khi restart (mất pane — chủ repo quyết). `loop-status-op` dưới tải.
  - *0.16.9 bump theo lời chủ repo ("đã tạm ổn commit and push, bump new version"):* `2e8f8d75`, tag `v0.16.9` đã push; **chưa publish npm** (registry vẫn 0.16.8 — chờ "phát hành"). Bộ test gốc ở commit này, env sạch: 618 / 601 pass / 16 skip / 1 fail (`loop.status`, như trên).
  - *Chủ repo xác nhận 0.16.8 trên laptop thật* (sau `herdgate update`): "3 cửa sổ trên laptop mất rồi"; trang Machines công khai 13:40: `PhuongNB-Laptop-TUI` online qua Gate. Kèm một báo cáo "web mất kết nối với local" — đo ra không phải do update: cửa sổ công khai 2 h mở lúc 10:50:58 **hết hạn đúng hẹn lúc 12:50:58** (`tunnel.log`: graceful shutdown 05:50:58Z; site trả 530), còn 0.16.8 chỉ lên registry ~12:52. Mở lại theo lời chủ repo: 13:39:20 → **hết hạn 15:39:20**, verify-public 12/12, Machines: Local host + laptop online. *Bài học:* hết hạn cửa sổ nên được báo trước cho chủ repo (chủ repo đang dùng), không để trùng thời điểm với một thay đổi khác rồi bị gán nhầm nguyên nhân.

---

### 14.P — Nghiên cứu UI/UX tới mức hoàn thiện và quyết định thiết kế trên TavrixUI (05/12, chủ repo: "giờ đến phân tích UI/UX, giờ vẫn chưa ổn lắm…", rồi "dùng full TavrixUI 268 component đó để thiết kế các tính năng UI và UX, nếu trong đó không có thì base trên chúng để viết ra… không được kiểm qua loa cho có")

- **Spec:** `docs/specs/2026-12-05-herdview-ux-completion-sdd.md` (commit `6ac8717c`) — chẩn đoán, tính năng đích theo hành trình, quy tắc component, ngân sách hiệu năng trên số đo 05/12, vòng software factory, lộ trình 5 lát và **danh sách việc cần kiểm chứng sau** (§8); mọi dòng đánh dấu [K] đã kiểm / [Đ] đo được / [T] đề xuất. Kèm bằng chứng trong `docs/specs/2026-12-05-herdview-ux-completion/`: báo cáo advisor, brief, probe ảnh (nội dung pane bịt), script và JSON đo tài nguyên. Thiết kế TavrixUI ở `docs/specs/2026-12-05-herdview-ux-tavrix/` (README có cổng kiểm từng giai đoạn).
- **Advisor (chủ repo: "gọi subagent gpt-6.2-astra max").** Worker `9b5b2f26`, request `489228b2`, `openai-codex/gpt-6.2-astra` thinking `max`, 15:02:49 → 15:08, 3 419 chữ; brief 6,1 KiB kèm 11 ảnh chụp trang công khai 14:50 với nội dung pane bịt — vì scrollback của chủ repo có thể chứa gì cũng được, và có thật: một pane trên `bom-Inspiron-7559` đang hiện `HERDGATE_ACCOUNT_TOKEN` trong ảnh gốc. Ảnh gốc đã ghi đè bằng bản bịt, không đưa cho worker; chủ repo được báo để quyết xoá scrollback hay rotate. **Cha đối chiếu 15 claim `file:dòng` + 3 ảnh tại `3bd21545` — khớp** (một diễn đạt sai: "nút Mở giả" của máy SSH Herdr đã là nút Copy); verdict `accept` 15:15:45, retire.
- **Chẩn đoán đã kiểm.** P0: link `#pane=`, kho tab công cụ, nháp Files không mang host (`hosts.ts:45–50`, `back-layers.ts:460–491`, `paneTools.tsx:34–44`, `filesMemory.ts:20–31`); "đã gửi" = đã gửi frame, hàng đợi nhập không retry (`attach.ts:735–742,790–798`, `session.ts:771–777`) — Cha thấy burst 597 ký tự qua Gate mất ~95 (chưa tái đo, chưa biết nguyên nhân). P1: board Agents xếp pane `idle` vào **Done**, Insights gọi là **Stopped** → ảnh cùng lúc *Done 6 / Done 0*; phone dưới 768 px `.hv-a4-view` bị ẩn → không có đường vào Subagents; Insights "2 hosts, 0 Machines" vẫn gợi ý "Add a machine"; hết cửa sổ → banner biến mất, "Gia hạn" chỉ đăng nhập lại cho thời gian còn lại. P2: hai công tắc Settings tự ghi "UI-only (core later)"; TavrixUI 75 mục MIT / **193 mục không nêu giấy phép**.
- **Đề xuất của advisor (chưa kiểm, [T] trong spec).** Hoàn thiện *đường đi của một quyết định* trước khi thêm màn hình; 11 vùng tính năng theo hành trình với một hợp đồng trạng thái; ngân sách (shell nén ≤300 KiB, INP p75 ≤200 ms, log 200 dòng/s: renderer ≤40% và GPU ≤18%, gõ qua Gate 600/600 ×10 lượt); vòng `Brief → giao → worker → report → verify → verdict → Git → release → DEV-LOOP`; lát **§14.O.5 đúng đích, đúng chữ** → O.6 phone/trạng thái/copy → O.7 bằng chứng trước nút duyệt → O.8 tối ưu theo trace → O.9 release và loop. Cha đồng ý thứ tự này; thiết kế TavrixUI chạy song song, không thay O.5.
- **Quyết định chủ repo 15:20.** UI/UX được thiết kế trên **đủ 268 mục TavrixUI**; thiếu thì dựa vào chúng để viết mới; "không được kiểm qua loa cho có". Sự thật catalog (Cha đếm tại `catalog.json`): components 162 / screens 51 / blocks 16 / illustrations 31 / motion 8; **49 mục có mọi file nguồn 0 byte** — không có gì để dựa ngoài mô tả; 3 block gãy (`BROKEN.json`) và 2 mục không dựng được ở inspector (`scripts/catalog-vite.ts`); code TavrixUI gần như chỉ phụ thuộc `react`; Herdview không có `motion`/`radix-ui` trong `node_modules`; kit và ~70 file của app đã import `@tavrix/*`.
- **Bàn giao giai đoạn A — kiểm kê 268 mục có bằng chứng code.** Worker handoff `f59aba50` (`openai-codex/gpt-6.2-astra`, `max`), tab `wR:t1E` / pane `wR:p3D`, 15:26:50, `--keep`, không worktree (chủ repo không yêu cầu), chỉ được ghi trong `docs/specs/2026-12-05-herdview-ux-tavrix/`; brief `briefs/A-catalog-audit.md`. Sản phẩm: `01-catalog-audit.md` + `01-catalog-audit.json` + `01-check.mjs` (tự kiểm đủ 268 id, đường dẫn, số dòng khớp `wc -l`, export/props/a11y có thật trong file, 49 mục 0 byte được nêu). **Cổng nhận:** `01-check.mjs` xanh và Cha đọc thử 20 mục ngẫu nhiên so với code; qua mới giao giai đoạn B (thiết kế từng vùng tính năng). Worker không commit; Cha commit sau nghiệm thu.
- **Kết quả giai đoạn A (ghi xong 15:49–15:53; worker dừng 15:55 vì `usage_limit` của provider, không có tin `FINDINGS` cuối) — Cha nghiệm thu 16:05 trên sản phẩm.** `01-catalog-audit.md` (424 KB) + `01-catalog-audit.json` (268 bản ghi) + `01-check.mjs`. Phương pháp: duyệt cú pháp toàn bộ nguồn bằng TypeScript API (export, props, import, a11y, motion, CSS) rồi tự đọc và ghi nhận xét từng mục. Cổng của worker: `PASS 268/268 id; 748 file; 49 mục 0 byte`; đề xuất **dùng 44 / có thể 116 / không 108**; cờ chỉ demo 39, gãy 3, gãy inspector 2. Cổng riêng của Cha: 773 tên export trích kèm dòng đều có ở đúng dòng (0 lệch); 219 mục có nguồn trỏ `file:dòng` hợp lệ; 13 mục đọc đối chiếu code — 13 đúng (ví dụ `agent-inbox`: Approve gọi `apply(task, "running")`, Reject `"failed"` — không phải verdict của cha). Catalog không import package nào ngoài React; 49 `screens` rỗng đều bị loại. File tạm của worker đã dời ra ngoài repo (bản render lại bằng chúng khác văn bản với bản đã nhận).
- **Giai đoạn B (chủ repo: "hãy cho agent đó chạy tiếp session đó").** `resume f59aba50` 16:16:52 cùng phiên và mô hình (`resume` chỉ nhận brief qua `--brief-file` dù help ghi tham số vị trí — lỗi CLI, chưa sửa). **Bản đầu 16:45:** 12 file đủ 10 mục, 115 citation đúng, D01–D13 — nhưng chỉ dùng **17 id TavrixUI** (14 dùng/3 có thể) trong khi bản kiểm kê có 44 + 116; Giao có 29 ứng viên chưa xét, Bằng chứng bỏ 7 mục `dùng`; phán quyết *need evidence*, commit `57521acc` làm mốc; gửi lại cùng phiên (`briefs/B2-widen.md`, 16:49:16). **Bản v2 17:21 — Cha nghiệm thu 17:35, `accept`:** 12 vùng, **32 bề mặt** × 6 lớp, **13 component mới** (TargetLabel, StructuredDecision, InputReceipt, HandoffLanes, EvidencePanel, RunTimeline, RunMetrics, ReviewQueue, ReleaseChecklist, ReleaseHistory, FleetHealth, LoopStatus, InsightTrends) dựa trên mục chuyên biệt (`agent-findings`, `handoff-swimlanes`, `trace-waterfall`, `review-center`, `critical-path`, `commit-trail`, `agent-loop`, `trend-chart`…) kèm `file:dòng`; **160/160 mục** `dùng`+`có thể` của bản kiểm kê có kết luận theo vùng; **87 id được dùng** (69 có nguồn hiện có, 18 sau contract core; 44 free/43 pro). Cổng của worker `02-check.mjs` PASS B2; cổng riêng của Cha: dựng lại tập ứng viên từ `fit` (khớp 160, lệch 0), 515 citation trong giới hạn, 22 citation đọc đúng. Phát hiện từ code ảnh hưởng thiết kế: `handoff-swimlanes` tự nối với mục trước khi thiếu `after`; `SubagentEvent` không có `requestId`; adapter Git gộp theo **tên nhánh**, không khóa SHA (`herdview/adapter/git.ts:135–136`). **Mô hình đổi trong pane lúc 16:52** từ `gpt-6.2-astra` sang `gpt-6.2-sol` (max) — phần lớn v2 do `gpt-6.2-sol` làm. Worker đóng sau nghiệm thu (`retire` từ chối vì mô hình đã đổi trong pane; `close` được).
- **Cha rà lại toàn bộ theo yêu cầu "verify kỹ specs" (18:35, `2026-12-05-herdview-ux-tavrix/03-parent-review.md`).** Đọc đủ 12 file, đối chiếu ~150/261 khoảng trích và 155/200 dòng rà catalog không tầm thường; script: 171 khoá copy, 40 tên kit, 87 id, ngân sách §8, D01–D13 — không lỗi. Đánh giá: hành vi chắc (read gửi 0, delivery ≠ verify ≠ verdict, read/act/expiry ở mọi bề mặt), hình ảnh mỏng (wireframe 3–4 dòng, chưa mockup), thiếu vùng Thiết lập (P2 "UI-only"). Lỗi của Cha lúc nghiệm thu: README của thư mục thiết kế không được ghi nhận (script ghi lại nội dung cũ) — sửa trong commit này.
- **Phát hiện mới [Đ]:** `herdview/src` import 161 component Tavrix — 51 free, **110 pro** (`kit/insights/shelf.ts` nạp demo qua dynamic import; `App.tsx:394` có view Catalog; `InsightsView.tsx:33` có tab Lab); dist của cửa sổ công khai có 603 asset gồm cả chunk demo pro; chưa đo khách công khai có mở được không. Ngoài ra: `NewTerminalDialog.tsx:184–187` Enter lúc IME composing sẽ tạo; `AgentsView.tsx:381` chip trả lời gửi thẳng vào pane; merge theo tên nhánh là rủi ro hiện hữu.
- **D01–D13 đã chốt (05/12 19:57–20:11, `2026-12-05-herdview-ux-tavrix/04-decisions.md`).** Cha phân tích từng quyết định (vấn đề đo trong code, lựa chọn, chi phí) rồi chủ repo chọn: D01 (a), D02 (a), D03 bỏ, D04 (a), D05 (a), D06 (a), D07 (c — giữ nguyên, rủi ro ghi nhận), D08 (a), D09 (a), D10 (a), D11 (a), D12 (a), D13 (a). Phát hiện kèm: local và laptop trùng 2 pane id (`w8:p1`, `wR:p1`); nút Merge ở Branches một chạm, không xác nhận, không ff-only, không SHA; New… tạo khi Enter lúc IME composing; 110 mục pro = 36 header MIT + 54 reconstructed + 20 không header; gói npm public không kèm notice MIT. Tổng ước tính ~35–40 ngày công (core ~25).
- **O.5a phần D01 xong (05/12 22:50, `915eb038`; worker `195bb365` glm-5.4 max, Cha kiểm lại trong checkout):** link `#host=<vân tay 12 hex>&pane=<tên>`, bộ tra thuần (chỉ mở khi chắc một host, không bao giờ "host đầu tiên"), trình chọn, URL mang host, `Notification.tag` mang host; sửa kèm treo trang của `applyPaneDeepLink` và văng boot với `#pane=%E0`. Bằng chứng: 823 test (2 fail có sẵn ở HEAD), suite `deeplink` mới + `fleet`/`workbench`/`s8-shell` pass, frame-diff identical 8 cỡ.
- **O.5a xong (05/12 23:25, `915eb038` + `7249d590`):** thêm vào phần D01 ở trên — `git.merge` bắt buộc hai SHA, kiểm và gộp trong một lệnh shell ở host, mặc định ff-only, nút Merge qua ConfirmDialog (D11); Enter không tạo lúc IME compose; hết hạn khoá cửa sổ, bỏ "Gia hạn" (D06). Cha kiểm: herdview 827/824 (2 fail có sẵn), gốc 618/602/0, probe guard qua adapter thật, 5 suite Firefox + frame-diff 4 cỡ. Còn lại của O.5: O.5b.
- **O.5b 2/3 xong (06/12 00:05 → 01:35):** O5b-1 `1e419e0b` (tab Git/Files và nháp Files theo host, New… kiểm đích trước khi gửi, xác nhận nhớ pairing/Quên, chip Agents chèn nháp); O5b-2 `070e78c8` (một từ vựng 5 làn cho mọi bề mặt, mẫu số được đếm không bao giờ thành 0, `loop.status` đọc riêng không log thô + thẻ LoopStatus, kho ghi chú có trần 200 và cửa sổ chia sẻ chỉ RAM); O5b-2b `27c29094` (ghi chú **mặc định lưu** trong app cá nhân — mục Ghi chú của D13 sửa sau khi thấy opt-in tắt mặc định làm dữ liệu cũ bị ẩn; tắt phải xác nhận và xoá kho; nháp được mang vào prefs khi đổi nhà). Bằng chứng mỗi commit ở `04-decisions.md` §O5b; frame-diff vẫn identical 8 cỡ so với 0.16.5. **O5b-3 xong `445b5e54` (06/12 ~07:50; worker bị cắt bởi lỗi billing zai 02:08, mở lại cùng phiên):** nhãn frame qua `t()` (Anh giữ từng byte), ô phím phone 44×44 (hàng phím 21 → 47 px, thân pane −26 px; ở 390 px nhìn thấy 6 phím trọn thay 8), header phone 44 px + pill "● act"/"● read", Subagents vào menu ⋯, Explorer/New… thành sheet, chip trả lời mở composer. frame-diff so với 0.16.5: desktop fine identical, khác đúng hàng phím ở cỡ touch/phone (ngoại lệ D02 ghi ở `herdview/AGENTS.md`). Flake `s5-workbench` đã truy ra và sửa trong suite (`c3b8b3f5`: có sẵn từ trước — click rơi vào cửa sổ `busy` ~45 ms của Explorer sau một write; fixture ép chậm 250 ms: cũ 15/15 fail, sửa 15/15 pass; verify đầy đủ 34/0). **Bump 0.16.10 (`41efa12a`, tag `v0.16.10`, push 42 commit + tag); published npm 06/12 08:48 — tarball dựng từ tag, 850 file, shasum `0a93861b…`, cài prefix sạch từ registry identical; chưa mở cửa sổ công khai, chưa update máy nào**; baseline frame-diff mới `/tmp/hv-baseline-0.16.10/package/herdview/dist` dựng từ tag.
- **Thứ tự hiện thực [T] (`04-decisions.md` §Tổng hợp):** O.5a đúng đích (D01 link/resolver/Back/thông báo, D06, guard gộp + xác nhận nút Merge, Enter-IME ở New…, fixture hai host) → O.5b (khoá tool/nháp/pin/New…, D02 E1, D05 từ vựng, D04 phone, D08, chip chèn nháp, LoopSnapshot + ghi chú) → O.7 bằng chứng (D10, HandoffEvent) → O.8 (HealthSample, ngân sách §4) → O.9 (DiffProof, ReviewSummary, D12, chỉ mục + MetricSeries, DecisionRecord, D02 E3). **Chưa làm:** hiện thực chưa bắt đầu; hai điểm phụ đã chốt 20:52 (link dùng vân tay host — D01; Đích trên phone vào chip header — D04), D02 E1+E3 cùng làm trong O.5b (20:58) — không còn điểm chờ; chưa kiểm runtime/Firefox/frame-diff/a11y/hiệu năng. Toàn bộ §8 của spec (kiểm chứng sau). 0.16.9 vẫn chưa phát hành. Cửa sổ công khai đã hết hạn 15:39:20.
- **O.7 bắt đầu (06/12 09:45, chủ repo: "2"):** hợp đồng lõi `2026-12-05-herdview-ux-tavrix/O7-evidence-core.md` (RequestTree, VerifyProof 5 trạng thái `unbound/dry_run/failed/partial/verified`, RunUsage/RunEvent, HandoffEvent). Đo lại D10: runner **đã** ghi head/dirty/at (§1 của D10 sai); plugin tin `report.hash` không tính lại; callback không mang verify chạy sau câu trả lời. **O7-1 xong `3e663dc0`** (worker `643e15f3` glm-5.4 max): runner thêm `skipKind`/`worktree`/`runner`/`finishedAt`, `verify <id> --attach <dir>` gắn lần chạy ở thư mục cha vào request (hash tự tính lại), RequestTree đọc trước prompt và một lần lúc cuối, protocol có chặn biên; Cha kiểm trên bản sao registry thật, sửa 2 lỗi (tree không đọc bù cho request cũ; `history` không transcript). Kèm `7279b420`: `deploy` thoát 0 mà không verify (timer unref'd) — sửa + test. Có hiệu lực trên máy sau `herdgate agents install`. **O7-2 xong `b3fec557`** (cùng worker): `run-trace.mjs` đọc đoạn request qua cùng cổng với outcome scan, RunUsage/RunEvent, `trace` CLI, `agents.timeline`, `report.usage`; Cha đối chiếu từng số với script độc lập trên transcript thật. **O7-3 xong `4341d2b7`** (cùng worker): `handoffs.mjs` thuần ghép cạnh cha ⇄ worker từ dữ liệu có (không bịa giờ, không chữ), `handoffs` trên `history` JSON/văn bản/`--since`, web biên; Cha đối chiếu với script độc lập trên bản sao registry thật 173/173. Bundle mới cài 11:56 (= `6ad0299f`) rồi 12:47 (= `ce525c49`, gồm O7-3). **O7-4a xong `db94c85b`** (cùng worker): panel Subagents thuộc về MỘT request — bộ chọn request, `agents.report {id, requestId}`, bỏ kết quả muộn, `EvidencePanel` + `RunMetrics` theo hợp đồng §2–§3, suite Firefox `evidence` mới; Cha đối chiếu số thật với CLI, tự sửa lỗi hàng Model/Nhánh của request cũ (red → green + mutant). → **O7-4b xong `711a1cb3`** (cùng worker, lần gửi 1 `7ebbe0bd` dừng vì billing của provider sau 41 giây, gửi tiếp `4e3dd377`): RunTimeline (`agents.timeline`, đọc lười, "Thêm" theo con trỏ, không vẽ 0, trần 500) + HandoffLanes (`history.handoffs`, lane Cha | worker | nhận bàn giao, cờ không giờ, takeover lạ = chưa đối chiếu) sau chỉ số trong panel, phone 3 tab; Cha đối chiếu dữ liệu thật (200/247 mốc, 29 cạnh = ước độc lập), tự sửa 5 lỗi (con trỏ không thuộc request → treo/mất trang đầu; "Thêm" thất bại im lặng; lý do dừng trang sau bị nuốt; trần 500; chiều takeover) red → green + mutant. Kế tiếp O.8.
- **O.8 bắt đầu (06/12 16:17, chủ repo: "làm tiếp 0.8"):** đo trước — 0 đồng hồ đo độ trễ trong `server/`/`adapter/`/`src/lib/client/`, không nguồn quota cấp host, refresh không định kỳ → O8-0 hợp đồng lõi `2026-12-05-herdview-ux-tavrix/O8-health-core.md` (`6755ace9`): `HealthSample` (`source`, `subject` = host | gate + backend + họ lệnh, `probeKind` đóng 4 giá trị `rpc`/`backend.status`/`gate.hello`/`device.rpc`, cửa sổ 60 s, p50 khi n ≥ 5, p95 khi n ≥ 20, `null` ≠ 0 ≠ unlimited), `health.ask` (read, mọi scope, không chạm backend) + `hello.health`, không polling/socket mới; `O8-plan.md`. O8-1 core `07918839`: adapter tự đo round trip backend, trình duyệt tự đo `device.rpc`/`gate.hello`; Cha tự sửa 5 lỗi red → green + mutant (khoá im hai cửa sổ vẫn báo n=0; biên giới tin `host`/`gate` trên dây; mẫu hàng đợi mang percentile; `queue.kind` không đóng; thiếu test dấu hello Gate sống); node 961/964, 4 suite Firefox + frame-diff 5/5 sạch. Chưa có UI. Kế tiếp O8-2 `FleetHealth`.
- **O8-2 (06/12 18:11, `894c1052`):** `FleetHealth` trong trang máy — thiết kế Vận hành §3.3/§5: lớp Gate → adapter → backend, mỗi lớp một mốc (không lớp nào suy từ lớp khác); bảng chữ chỉ mẫu của đúng host: p50/p95 chỉ khi có, `n = 0` không thành hàng, mẫu cũ giữ `observedAt`, hàng đợi là dòng riêng nói loại và trần, "Chưa có nguồn quota" (không "vô hạn"); đọc đúng host một lần khi mount và khi bấm "Kiểm tra lại", không polling; suite `fleet-health` (A rớt giữ mốc cũ, B còn với p95 ≥ 20 mẫu). Cha: node 975/978, 5/5 Firefox, mutant 6 lỗi bị giết; DEV-LOOP lưu 4 dòng O7-3…O7-4b sang `LOG-2026-12.md`. Kế tiếp O8-3a → O8-3.
- **O8-3a (06/12 21:25, `6732738a`):** harness hiệu năng đo được H (phím→echo p50 11 / p95 24 ms), burst 600 ký tự, G qua Gate loopback, driver trong repo. Phát hiện [Đ]: đường hc-live mất nhập khi >120 frame/s (bridge `disconnect(1008, "rate")`) → burst H 0/10, V/G 10/10; việc cho O8-3. Tải đầu: entry JS 331 124 B gz (+54 % so với ngân sách 210 KiB).
- **O8-3b (06/12 21:45, `d61beb8c`):** gom `attach.input` theo microtask ở `session.ts` (không timer; xả trước mọi khung khác; ≤ 64 KiB; stream chết → bỏ + `onInputDropped`). Cha đo lại: H burst 600 ký tự 0/10 → **10/10**, echo p50 11 / p95 22 ms không đổi, frame-diff 5/5 identical, verify 4/4, node 985 = 982 / 2 cũ / 1 skip; mutant 7/8 giết. O8-3 còn: INP, heap, burst qua Gate thật, tải đầu (O8-3c).
- **O8-3c (07/12 01:40, `05f80000`):** từ điển tiếng Việt ra chunk (`i18n.vi.ts`, `tsc` vẫn bắt thiếu khoá; `main.tsx` đợi chunk trước render đầu) + lazy `MachinesView` — entry JS **331 609 → 291 357 B gz** (−12,1 %; ngân sách 210 KiB còn 76 317 B), CSS 55 786 → 55 220; Cha đo: unit 992 = 989 / 2 cũ / 1 skip, frame-diff 5/5, verify 11/11, màn hình đầu đúng ngôn ngữ 20/20 (mutant "render ngay" bị probe bắt), V p50 40 → 40 ms, mutant 11/12; Cha sửa: nút đổi ngôn ngữ báo khi chunk không tải được. Giá: VI lạnh thêm một request tuần tự (FCP +23…+42 ms loopback) → đề xuất O8-3d modulepreload. O8-3 còn: INP, heap, burst qua Gate thật.
- **O8-3d (07/12 05:03, `299d3619`):** `herdview/lang-boot.ts` (module ngoài, không import app) xin chunk VI song song entry khi thiết bị yêu cầu tiếng Việt; `vite.config.ts`: input đặt tên + hook trỏ thẻ vào chunk (lỗi build khi thiếu) + precache import tĩnh. Đo Cha (n=11 cặp): loopback −7/0 ms (không hiện); **profil 40 ms/yêu cầu + 20 Mbps: VI −82/−66 ms median cặp (11/0), EN +8/+3**; entry 290 527 B gz (+ `lang-boot` 350, helper 914); unit 998 = nền + 6; verify 12/12; frame 5/5; mutant 7/8 + guard build. Luật giữ sửa: thay đổi phụ thuộc mạng xét trên profil có độ trễ (C37).
- **O.9 bắt đầu (07/12 09:25, chủ repo: "làm tiếp 0.8 và 0.9"):** `O9-plan.md` 7 lát (D11 còn C1/C2, D12, D13 còn chỉ mục mốc + MetricSeries, D09 còn DecisionRecord); hợp đồng `O9-review-core.md` (§1 ghim worktree của request theo nhánh duy nhất trong inventory — web không có cwd của worker; §2 `git.diffRange`; §4 ReviewSummary — đo trên máy: 246 report, 46 verdict). Hai worker cũ bị retire khi hết hold 08:43; hai handoff mới cùng `glm-5.4` max chết 429 (zai 1302) lúc 09:32–09:34 → resume cùng phiên, chính sách `--on-error`.
- **O9-1 (07/12 10:47, `b6e21568`):** DiffProof — `git.diffRange { path, baseSha, candidateSha }`: một `rev-parse` resolve cả hai (thiếu/lệch → `git_failed`), một `diff` cap 256 KiB, kết quả echo SHA đã resolve; web chỉ vẽ khi echo đúng cặp đã ghim; `diffProofTarget` ghim worktree theo nhánh của request (0/≥ 2 hàng → không mở, không đoán). Sheet lazy từ EvidencePanel, đóng khi đổi request. Cha đo: unit 1024 = 1021/2 cũ/1, `verify evidence,ux-frame,fit` 3/3, mutant 6/6.
- **O8-3e (07/12 11:08, `b471d1cc`, chỉ harness):** `gate-rtt.mjs` (gateRtt = starttransfer − pretransfer của GET `/healthz`: p50 161 / p95 251 ms), `rtt-relay.mjs` (relay userland mỗi hướng giữ X ms), `--relay-ms` trước `cloud.base` của G, pha `sparse` + `paste` trên H. Đo: burst 600/600 × 10 ở X ∈ {0, 81, 100, 126}; echo G ≈ 4X + 35 ms (một phím của view native đi 4 lần một chiều WS: input →, sự kiện pane ←, `pane.read` →, trả lời ←; `session.ts:557`, `input-queue.ts:55`) → ngân sách "p95 ≤ RTT + 80" lệch cấu trúc khi X > 22; H thưa 14–15/22–23 ms, dán 30/30 ≈ 40 ms. Cha chạy lại selftest, RTT, G X=0, H: khớp (riêng p95 X=0 phụ thuộc mẫu ngoại lai ~+140 ms: 138 ↔ 53). Chờ chủ repo quyết hướng cho phím qua Gate.
- **O9-2 (07/12 13:35, `4d854704`):** ReviewSummary/ReviewQueue (D11-C1) — `reviewIndexOf` thuần trong `review-index.mjs` (whitelist hàng, con trỏ `<startedAt>:<requestId>`, limit 1..200, `skipped` đếm, live đè file), `control.reviewIndex()` đọc mọi report + registry, CLI `agents review`, RPC đọc `agents.review`, mục `ReviewQueueSection` dưới bảng Agents (lazy, 50 hàng/trang, More theo con trỏ, lọc cục bộ; chọn hàng → sheet đúng request bằng hai id, dùng lại EvidencePanel + DiffProof; không nút phán quyết). Cha đo: unit 1037 = 1034/2 cũ/1, `verify review-queue,evidence,s4-agents,ux-frame,fit` 5/5, mutant 15/16 chết (sống 1 tương đương), thêm assertion không-poll 5,5 s.
- **O8-3f (07/12 21:45, `2ffca677`, chỉ harness):** lane Chrome qua CDP (`chrome.mjs`) + `fleet-inp.mjs` (INP: mẫu = max `duration` cùng `interactionId`; fleet tổng hợp 4×250 qua Gate loopback), `heap.mjs` (heap/peak/20 chu kỳ/PSS cùng pid với cmdline), `render.mjs` (CPU renderer/GPU, tải do lane tự đẩy), `serve-build.mjs` (bridge sản phẩm phục vụ đúng `<build-dir>`, chứng minh bằng sha qua HTTP), `gates.mjs` + `gate-mutants.mjs` (cổng xác thực exit 3, 27 mutant). Đo: gõ p75 72 / pane 184 / host 160 / W→M 128 (đạt); **M→W ≈ 600 ms ở 4×250 (lệch +400)**; heap 5,8 / Δ 1,5 MiB (đạt); PSS 60,5–71 (lệch); rảnh 6,3–7,5 % (lệch, headless); log/flood đạt. Bốn lần nghiệm thu: mẫu `keyup` sai → `keydown`; heap/render đo nhầm `herdview/dist` của checkout; lane exit 0 dù số vô nghĩa (6/7 mutant sống) → cổng.

- **O11-1 (08/12 00:09, `8b7162ae`):** cửa sổ operator resident — chọn bằng `HERDVIEW_OPERATOR_RESIDENT=1` (cùng `EXPIRES_AT` là lỗi), phiên kết thúc bởi idle 12 h hoặc tuổi 30 d (LRU 8, cookie 30 d), `/__operator/session` nói `resident` thay hạn; bounded ≤ 2 h giữ nguyên; `deploy.mjs --resident` ghi drop-in `Restart=always` từ checkout ghim ngoài `/tmp`, không sửa unit gốc; rủi ro ghi ở `DEPLOY.md` "Resident window". Cha đo trên clone: unit 1051 = 1048/2 cũ/1 skip, `operator-main` chạy thật, mutant 16/16 + 11/11. Service bật 08/12 00:17 (`Restart=always`, ghim `8b7162ae`); hostname công khai nay còn Cloudflare Access ở trước — chân Access → origin chưa kiểm từ máy này.

- **O9-3 (08/12 00:33, `101a7193`):** `herdgate release` ghi chứng từ phát hành trên host phát hành — một file 0600 mỗi release (`rel_<commit7>_<version>`), sáu bước bump/tag/package/registry/deploy/probe với expected/observed/facts có giới hạn (không đường dẫn, không secret), `pending`/`skipped` là trạng thái nhất đẳng có lý do, "đang phục vụ, đã kiểm" chỉ khi bước 1–4 + ba suite pass và deploy được owner duyệt có probe pass sau đó; không lệnh nào publish/deploy/restart/đổi pin. Cha đo trên clone 17/17 + 5/5, `npm test` 772 = 756/0/16, chạy thật chỉ đọc 0.16.11, mutant 20/21 + 25/25.

- **O10-1 (08/12 01:37, `48849dcf`):** Explorer mỗi máy tối đa 10 Space, sắp ghim → đang hoạt động (`working`/`blocked`) → khóa `state_change_seq` giảm (chỉ so trong một session vì snapshot Herdr 0.9.5 không có mốc thời gian) → thứ tự đã lưu → `number`; phần còn lại sau nút More/Less (không lưu, `aria-expanded`, cạnh cây ARIA); cửa sổ lấy trước C16/D16; Space nền không gom vào nhóm repo. Cha đo trên clone: unit 1075 = 1072/2 cũ/1 skip, 12 suite pass, mutant 24/25 + 15/16. Chưa: máy thật > 10 Space, `LastKnownSpaces` (chờ chủ repo).
- **O11-2 (08/12, `76207400`):** smoke qua Cloudflare Access — creds chỉ từ env, không in; Access 3xx không token = exit 2 "blocked" ≠ fail 1; `run.sh` từ chối checkout ≠ `share/pinned`, pin di chuyển được báo chứ không chặn. Clone `deploy.test` 19/19, unit 1084 = 1081/2 cũ/1, mutant Cha 9/9 + worker 12/12. Chưa hiệu lực trên máy (pin `8b7162ae` cũ hơn — cần `deploy --resident` + restart, lời chủ repo).
- **D1 (08/12, `facd9941`):** hai fail cũ của `herdview-unit` là assert lỗi thời → sửa test, không đổi sản phẩm; unit 1085 = 1084/0/1. Còn lệch: `HcBackend.subscribe` trả `HcError` trần trong khi `rpc`/`openAttach` bọc `AdapterError` (`hc-backend.ts:117,146,241`) — brief riêng → **B2 xong `502ebbda`**.
- **O8-3g (08/12, `8132a027`, chỉ harness):** `heap.mjs --package <tgz>` (tự chặn exit 3) — PSS packaged **36,6–41,4 MiB** so với source 60,9–68,0 → ngân sách ≤ 60 chỉ áp dụng cho đơn vị packaged (C37); `render.mjs --attach <port>` qua CDP; `gate-mutants` 33/33. GPU thật: số đầu tiên từ máy chủ repo.
- **O12-1 (08/12, `968f2e7a`, chỉ thiết kế):** Herdr 0.9.5 không có mốc "khung đã xử lý phím" (`pane.read.revision` luôn 0), socket trả theo lưới 100 ms → echo cục bộ chỉ là đoán kiểu mosh; G p95 438 ms so với ngân sách 242.
- **A1 (08/12, `7d45c9da`, plugin 0.12.1):** `agents forget <id>|--dead` — cha tự dọn hàng chờ chết; chỉ ghi `retirement {reason:"forgotten"}`, từ chối worker còn sống chưa phán quyết. Cha chạy thật: 13 hàng gỡ, `results` 0 chờ.
- **O12-2 (08/12, `146b9de0`):** echo cục bộ ở view TUI, **mặc định TẮT**; ký tự hiện p95 13–18 ms (trước 223–475), dự đoán sai 0; giới hạn: chương trình ngừng echo giữa chừng lộ ≤ 2 ký tự → chờ chủ repo quyết bật.
- **D2 (08/12 08:38, `801db0c7` + `85ef006e`):** cổng `--suites` chạy trong clone chia sẻ của commit (`HEAD`, cây sạch, không `worktree`) — chạy thật trên `7d98c58a`: `verify-full` 36/0/3 exit 0, 4 fail còn lại là test đã sửa trên `main`; root 779 = 763/0/16; mutant 8/8. Cổng lộ `roster`/`review-queue` cũ từ O9-2 → `verify-full` ở HEAD 38/0/3. Chưa: 2 collector song song, `approve` bản ghi thật.
- **Dọn tồn đọng (08/12 09:16–09:42, lời chủ repo):** O11-2 có hiệu lực trên máy (`deploy --resident --sha 9e5b3539`, pin `8b7162ae → 9e5b3539`); hai `verify` chung checkout không chặn nhau **`5c1a111b`** (khoá Vite 8 theo `--out`, mutant 5/5); bản ghi thật 0.16.11 có ba suite thật (vẫn chưa đạt — đúng), không `approve` (lệnh không kiểm điều kiện — [T] siết); gửi B2 `fa23a92a` + O9-4 `a2814f19`.
- **B2 (08/12 09:55, `502ebbda`):** `HcBackend.subscribe` từ chối bằng `AdapterError(code = HcError.kind, message)` như `rpc`/`openAttach` (`hc-backend.ts:115,125,283`) — `core.ts:426` mới cho mã + thông điệp tới thiết bị. Test 7 → 9 (core-level qua `HerdviewCore` thật; Cha +test `rpc`), unit 1107 = 1106/0/1, mutant Cha 6/6.
- **O9-4 (08/12 11:47, `a67b6307`):** `release.read`/`release.list` do adapter trả lời trên host (`tui-backend.ts:227`), kho = thư mục `release-proof.mjs` ghi; protocol thuần `release.ts` (whitelist đường dẫn, trạng thái thuần từ bản ghi, `verified-serving` cần `ownerApproval` + `probe` pass + bước probe sau deploy); `ReleaseHistory` trong tab History (không tab thứ 6) + sheet `ReleaseChecklist`; 49 khoá i18n × 2. Clone: unit 1137 = 1136/0/1, full `verify` 39/0/3 ×2, mutant Cha unit 22/22 + suite 4/4. Cha thêm: chỉ mở file thường (FIFO treo bridge — C44), kho tự từ chối lệnh lạ.
- **O9-5 (08/12 14:15, `c7e13d0c`):** `milestone.list` do adapter trả lời trên host (`tui-backend.ts:249`, trước mọi `#connect()`); nguồn Agents = `plugin/agents/server/milestone-index.mjs` (thuần, `control.mjs:2136 milestoneIndex()` chung `gatherReports()` với `reviewIndex`) + kho phát hành qua reader O9-4; protocol thuần `protocol/milestones.ts`: 7 kind, `at` chỉ từ thời khắc đã ghi (thiếu → đếm `skipped`), `hostId` = sha256(env → machine-id → hostname)[:16], keyset `<at-ms>:<id>` không "unknown cursor", limit 1..200, 12 khoá; plugin 0.13.0; không UI (O9-6). Clone: unit 1161 = 1160/0/1, root 789 = 773/0/16, full `verify` 39/0/3 ×2, mutant Cha 20/20; probe thật 355 dòng / 2 trang. Cha bắt lỗi thật: con trỏ thiếu `@` của `deployId` CLI → phân trang dừng im lặng ở dòng deploy (C45); + `DEPLOY_ID`, `sourceRef` đường dẫn → `null`, bundle cũ là lỗi của `milestone.list` (Q16 sống).
- **O9-6a (08/12 15:55, `eb2eb927`):** `metric.series { from, to, zone }` do adapter trả lời trên host, cùng backend với `milestone.list` (`tui-backend.ts:251`), đếm chính các dòng mốc trong cùng một lần gom; protocol thuần `protocol/series.ts`: 8 số liệu cố định (`verify.verified/failed/partial`, `verdict.accept/reject/open`, `release.recorded/probed`), ngày theo `zone` phút (không DST), `null` ≠ 0 (`coveredFrom` từng nguồn, kho `missing`), `complete:false` = "≥ n", ≤ 92 ngày, không cursor [T khác D13], thiết bị đọc lại `toSeriesPage`. Clone: unit 1191 = 1190/0/1, root 789 = 773/0/16, full `verify` 39/0/3 ×2, mutant Cha 24/24; probe thật 12 ngày 0 sai lệch. Không UI (O9-6b); lượt cuối của worker là lượt gõ tay → không callback → brief A2 `2026-12-08-agents-queue/pane-turn.md` (plugin nhận nuôi lượt gõ tay thành request `source: "pane"`).
- **O9-6b (08/12 17:35, `159e4f10`):** §14.P "Học" — tab Insights › Trends: `useMetricSeries` đọc `metric.series` **một RPC mỗi lần đọc** (mount/đổi kỳ/host/kiểm lại; `zone` của trình duyệt, không xác định được thì không gọi; `toSeriesPage` fail-closed; answer sai cửa sổ → lỗi; offline giữ bản đã đọc; `load` theo key → không khung hình bảng cũ); `<table>` ngày-hàng mới nhất trước, ô "0"/"≥ n"/"–" + chữ đọc được, chú giải `skipped`/`coveredFrom`, StatCard tổng + "n ngày có số" + Sparkline `aria-hidden`; Pane = năm làn + bảng theo host + mẫu trong phiên ≤ 60 (đổi tập host → rỗng). Luật mới: tiện ích CSS dùng chung nằm ở stylesheet toàn cục (`.hv-sr-only`), khối cuộn chứa phần tử tuyệt đối phải `position: relative`; assertion chữ chỉ-dành-trình-đọc đo hình học. Suite `insights-trends` (desktop + phone). Unit 1214 = 1213/0/1, full `verify` 40/0/0/3. Timeline mốc §3.1 = O9-6c.
- **A2 xong `a69c1bcf` (08/12 18:25), plugin 0.13.1:** lượt gõ tay trong pane worker được nhận nuôi thành request `source: "pane"` khi request cũ không sống, agent đã thấy làm việc, user row cuối ≠ prompt cũ; bằng chứng dựng ngược từ chính row (`adoptPrompt`, ≤ 8 MiB, tự kiểm gate) → `outcome` → `recordReturn` → inbox Pi cha → callback đủ requestId/report/transcript; không policy, không tree; `warning: "pane_turn_untracked"` thay cho im lặng. Bộ gốc 817 = 801/0/16; mutant Cha 20/27. Chưa cài (chờ lời chủ repo); timeline mốc §3.1 = O9-6c.
- **O9-6c (08/12 22:00, `c19ee714`):** §14.P "Học" — tab Insights › Milestones: dây mốc từ `milestone.list` 50 dòng/lần theo con trỏ keyset, **một RPC mỗi thao tác** (mount / tải thêm mang `nextCursor` qua decoder thật / kiểm lại thay dây), lọc nhóm là cục bộ trong số dòng đã tải và nói rõ "trong N dòng đã tải"; khử trùng `hostId + id`; trang invalid giữ dây + con trỏ trang tốt và báo `invalid` ≠ rỗng; bấm dòng mở **đúng** bản ghi của dòng (release → `ReleaseChecklist`, request → `ReviewRequestSheet` → `agents.report`, thiếu id → "nguồn không truy xuất được"); mốc không mang giao/kiểm/phán quyết nên sheet mở từ mốc in một dòng note thay ba dữ kiện; offline giữ dây, 0 RPC. Hành động dòng dùng `RowAction` của kit (C48).
- **A3 `289b7908` (08/12 20:05):** `release approve` chỉ ghi khi bump/tag/package/registry (proof mới nhất không-suite) pass và suite (mới nhất mỗi tên, ≥ 1 tên) pass; từ chối trước `save`, nêu từng lý do, không cờ bỏ qua.

## Phụ lục B — Ghi chú probe r3
- `probes/r3-probe4.mjs <operator-dist>` (tự chứa: head + fixture + body). `FLOWS_ONLY=1` bỏ ma trận viewport. Luôn đặt
  `HV_ROOT=/home/bom/source/herdgate/herdview`.
- Sửa cho vòng sau: testid `s8-settings`; selector find; thêm probe slash-menu trong pane hc riêng (lần 3 chưa đo được vì fixture không có
  `s7b-templates`); đo mockup bằng cùng harness (`mock/*.html` qua `http.server` loopback).
