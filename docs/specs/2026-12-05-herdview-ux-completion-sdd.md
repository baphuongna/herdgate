# Spec — Herdview UX: mức hoàn thiện và quyết định thiết kế trên TavrixUI (05/12/2026)

Quy mô: **LỚN** (nghiên cứu + thiết kế; chưa có code). Trạng thái: **spec ghi nhận, kiểm chứng sau** — chủ
repo (05/12): "tạo specs cho các thông tin này rồi kiểm chứng sau".

## 0. Nguồn và cách đọc mức tin cậy

| Ký hiệu | Nghĩa |
|---|---|
| **[K]** | Cha đã đối chiếu tại `3bd21545` (file:dòng hoặc ảnh) trong lượt nhận kết quả, 05/12 15:10–15:15 |
| **[Đ]** | Số đo của Cha ngày 05/12 (điều kiện đo ghi bên cạnh), chưa đo lại trên máy có GPU/Windows |
| **[T]** | Đề xuất của advisor — chưa kiểm, chưa đo |

Nguồn:

- **Advisor** Herdgate Agents: worker `9b5b2f26-c8e1-4872-b972-5232ef7964a9`, request
  `489228b2-ff8f-495e-afa7-9a1ace6d5c08`, workflow `0a5aace3`, model `openai-codex/gpt-6.2-astra`,
  thinking `max`; gửi 15:02:49, trả lời 15:08, phán quyết của Cha `accept` ghi 15:15:45, worker retire.
  Bản đầy đủ: [`2026-12-05-herdview-ux-completion/advisor-report.md`](2026-12-05-herdview-ux-completion/advisor-report.md)
  (dữ liệu subagent — theo protocol `herdr` không tin cậy mặc định; chỉ phần **[K]** dưới đây đã được
  Cha kiểm). Brief: in lại ở `2026-12-05-herdview-ux-completion/brief.md`.
- **Ảnh trang công khai** 14:50, 11 ảnh desktop 1440×900 và phone 390×844@2x, nội dung pane đã bịt
  (scrollback của chủ repo có thể chứa bất cứ gì): probe
  [`2026-12-05-herdview-ux-completion/probes/ux-shots.mjs`](2026-12-05-herdview-ux-completion/probes/ux-shots.mjs).
  Ảnh không lưu vào repo (có tên dự án của chủ repo); chụp lại bằng probe khi cần.
- **Số đo tài nguyên** 05/12: `2026-12-05-herdview-ux-completion/measure/` (`measure.mjs`, `gen.mjs`,
  `measure.json` — đúng các script đã chạy; sandbox: `herdgate view` trên `127.0.0.1:7947`, session Herdr
  dùng riêng, Chrome headless qua CDP).

Thông điệp chính của advisor: hoàn thiện **đường đi của một quyết định** (thấy việc nào cần mình → biết
chắc đang tác động vào máy nào → tìm lại được bằng chứng vì sao việc ấy được chấp nhận) trước khi thêm
màn hình. Hai lỗi có thể làm sai việc đứng trước mọi đổi giao diện: **nhầm đích giữa các host** và **mất
chữ khi gõ**. Desktop là nơi làm và đối chiếu; điện thoại đủ để nhận biết, đọc, trả lời hoặc hoãn an toàn.

## 1. Chẩn đoán

| Ưu tiên | Vấn đề | Bằng chứng | Mức |
|---|---|---|---|
| P0 · Đích của thao tác | `PaneRef` có `host` + `key`, nhưng link `#pane=` chỉ mang key và `applyPaneDeepLink` lấy **host online đầu tiên** khớp; kho tab công cụ là biến module theo workspace; nháp Files khóa theo `workspaceId\ncwd` — không chỗ nào mang host | `herdview/src/lib/client/hosts.ts:45–50`; `back-layers.ts:460–461,479–491`; `components/pane-tools/paneTools.tsx:34–44`; `components/files/filesMemory.ts:20–31` | **[K]** code; **chưa quan sát** lần ghi nhầm thật |
| P0 · "Đã gửi" nghĩa là gì | `term.onData` đẩy thẳng vào `controller.input`, kết quả là boolean *đã gửi frame*; ACK đến sau `term.write` ở chiều **output**; `TerminalInputQueue` gom chữ, giữ thứ tự, **không retry** | `lib/client/attach.ts:735–742,790–798`; `lib/client/session.ts:771–777`; `lib/client/input-queue.ts:1–8` | **[K]** code. Cha quan sát 14:20: burst 597 ký tự qua Gate mất ~95 ký tự (PowerShell treo ở `>>`) — **[Đ]**, chưa tái đo, chưa biết nguyên nhân |
| P1 · "Done" không phải kết quả công việc | Board: mọi trạng thái khác `blocked/working` thành `idle`, kit ánh xạ `idle → done`, lane `done`; Insights: `idle → stopped`, `done → done`. Ảnh: Agents **Done 6**, Insights **Done 0** cùng lúc | `lib/client/agents-board.ts:88–100`; `components/kit/AgentBoard.tsx:55–67`; `lib/client/insights-map.ts:49–57`; ảnh `desktop-agents.png`, `desktop-insights.png` | **[K]** |
| P1 · Điện thoại có chỗ đọc, thiếu đường tới việc | Thân pane chiếm 783/844 px; hai nút `⋯` (pane và ứng dụng); hàng phím cao `1.125rem`; dưới 768 px `.hv-a4-view { display: none }` — chính là bộ chuyển chứa **Subagents** | `styles/phone-compact.css:18–36`; `styles/agents4.css:43–48`; `components/agents/AgentsToolbar.tsx:30–40`; `phone-workbench.png` | **[K]** |
| P1 · "Máy" có nhiều nghĩa | Insights: "2 hosts, 0 Machines" rồi vẫn gợi ý "Add a machine" (`input.machines === 0`); Agents: "3 online"; `machines.length` chỉ đếm herdr-core | `lib/client/insights-map.ts:347–349,401–426`; ảnh `desktop-insights.png`, `desktop-agents.png` | **[K]** |
| P1 · Hết cửa sổ trông như mất máy | Hết hạn → `expiryView` trả `off`; banner biến mất; nút Gia hạn chỉ `location.assign("/__operator/login")`; server cấp lại cookie cho **thời gian còn lại**, không có API gia hạn | `lib/client/session-expiry.ts:6–32`; `App.tsx:633–642`; `server/operator.ts:123–129,145–153` | **[K]**; sự cố 12:50:58 ngày 05/12 là ví dụ thật |
| P2 · Cây lớn, việc chính chìm | Host không phải `saved` mặc định mở; thân cây mount cả khi gập | `components/explorer/MachineExplorer.tsx:39–51,152–162` (advisor; Cha **chưa** đối chiếu dòng này) | **[T]** |
| P2 · Control hứa nhiều hơn dữ liệu | Công tắc "hàng phím cảm ứng": comment ghi *"UI-only (core later): the terminal frame does not read this yet"*; công tắc báo agent lỗi: *"no source yet"* | `components/settings/TerminalSection.tsx:27–28,97–98`; `lib/client/notifier.ts:5–12` | **[K]** |
| P2 · Máy SSH của Herdr | Web chỉ **liệt kê**; nút "Mở" đã được thay bằng "Copy" lệnh cho TUI (advisor gọi là "nút Mở giả" — không đúng: code đã bỏ nút đó). Khoảng trống thật: không mở được terminal trên máy đó từ web | `components/machines/HerdrMachinesSection.tsx:1–9,100–116` | **[K]**, có sửa diễn đạt |
| Giấy phép | TavrixUI: 75 mục `free` là MIT theo notice kèm theo; **193 mục `pro`** không nêu giấy phép | `herdview/vendor/tavrix/UPSTREAM.md:3–7`; blueprint §12.1, §14.I | **[K]** |

## 2. Đích sản phẩm theo hành trình **[T]**

Hợp đồng trạng thái cho mọi hàng: đang tải → giữ chỗ đúng kích thước; rỗng → một câu và một bước tiếp;
lỗi → nguyên nhân và cách phục hồi; offline/stale → lần xác nhận cuối, không ghi; `read` → cho xem và
nói ai cấp `act`. Không đánh đồng "chưa biết" với 0. Cỡ **S/M/L ≈ 1/3/8 ngày công mỗi lát, ±50%**, gồm
test. "Phải" là phải hoàn tất *công việc*, không nhất thiết bằng RPC web mới.

| Việc | Bề mặt và trạng thái riêng | Tiêu chí nghiệm thu đề xuất | Mức/cỡ · phụ thuộc |
|---|---|---|---|
| **Kết nối** | HostMenu + Stepper: local / cửa sổ HTTPS / Gate; chọn room, chờ duyệt, nhớ ở đâu | Hai room không tự chọn hộ; thiết bị `read` xem được nhưng không điều khiển | Phải/S · Herdgate + Gate |
| **Tìm** | Explorer + Picker chung; gần đây, pin, cần bạn, breadcrumb có host; link mơ hồ mở trình chọn | Hai host trùng ID: link, thông báo, palette, Back đều tới đúng đích hoặc yêu cầu chọn | Phải/M · định danh host |
| **Đọc** | Workbench: mirror/native, Find, History, copy, zoom; Git/Files là công cụ của pane | `read` không gửi input/focus/resize; Files kể cả đọc cần `act` (`lib/protocol/fs.ts:4–10`) **[K]** | Phải/M · Herdr/hc + adapter |
| **Hành động** | Từ "Cần bạn" tới câu hỏi ≤2 chạm; Composer phân biệt gõ, dán, gửi Enter | Đổi host/mất lease ngay trước gửi → không ghi nhầm; mất mạng sau gửi → không phát lại; trả lời bằng chữ không thành Approve | Phải/M · Herdgate/Gate |
| **Tạo** | Một `New…`, preview thêm host và vị trí | ≤2 thao tác từ ngữ cảnh; bấm đôi chỉ tạo một | Phải/S · Herdr/hc |
| **Giao** | Brief trong Agents: mục tiêu, ngoài phạm vi, base, điều kiện mở lại; advisor/committee/handoff | Theo được `host/workflow/worker/request`; chưa có cha hợp lệ → lưu nháp, không spawn | Phải/M qua cha CLI; nút web Có thể/L |
| **Lấy bằng chứng** | Detail/Sheet: reply khác progress, báo bị cắt, nguồn, SHA, hash, suite bỏ qua, diff | Hai request liên tiếp không lẫn report; thiếu hash/khác HEAD không hiện xanh | Phải/M · Agents + runner |
| **Duyệt/gộp** | Evidence → verdict của cha → Git của worktree | Verdict thuộc đúng request; accept **không** tự merge; merge cần xác nhận repo, nhánh, SHA và `act` | Phải/M · cha gốc + Git adapter |
| **Phát hành** | Checklist cạnh Git: bump → tag → package → registry → deploy → probe | SHA/tag, tarball cài sạch và asset đang phục vụ khớp; registry chậm là "đang chờ" | Phải/M cho checklist; nút chạy web Có thể/L |
| **Vận hành** | Machines: presence Gate, backend, scope, mốc cuối, hạn cửa sổ | Rớt một host, host khác vẫn dùng được; 10/1/0 phút báo đúng cửa sổ | Phải/M · Herdgate + Gate |
| **Học** | Insights: thay đổi từ lần xem, Notes cá nhân, mốc verify/release | Reload vẫn tìm lại được verdict và release bằng ID | Nên/M · Agents/loop |

## 3. Hệ thống component

Quy tắc có sẵn **[K]**: kit 12 recipe — Row, SectionHeader, StatusPill, Segmented, Picker, Menu/ContextMenu,
Dialog, Sheet, Field/TextField/Select/Checkbox, Composer, DecisionCard, Peek (`components/kit/index.ts:9–35`);
`test/kit-conventions.test.ts:89–102` đếm import primitive ngoài kit; frame terminal là bản đã duyệt,
giữ byte-identical (`herdview/AGENTS.md:15–44`, với ngoại lệ input/phone 03/12 và fleet 05/12).

Đề xuất **[T]**:

1. **Một bản cho mỗi recipe.** `--aui-*` cho nghĩa màu, `--hv-*` cho chữ, khoảng, hàng, lớp phủ. Cùng một
   hành động → cùng nhãn và thứ tự ở palette/menu/sheet. Một API soạn thảo; không trộn ngữ nghĩa raw PTY
   với gửi brief.
2. **Gộp phần hiển thị, không gộp quyền.** Một nhãn *Đích* cho pane/host/scope; một hàng trạng thái cho
   Machines/Explorer; một mẫu xác nhận cho tác động khó đảo ngược. Component miền mới chỉ cần
   `EvidencePanel`, `ReleaseChecklist`, `LoopStatus`, ghép từ kit, nhận dữ liệu/handler, không gọi shell.
3. **Catalog là thư viện tra cứu, không phải lộ trình.** Không kéo hiệu ứng marketing, ticker thường trực
   hay số cost/trace mẫu vào Workbench.
4. **Cổng phát triển component:** Tab/arrow/Enter/Esc và trả focus đúng; icon có tên VI/EN; trạng thái có
   chữ ngoài màu; tương phản chữ ≥4,5:1, focus/control ≥3:1; vùng chạm coarse 44×44 CSS px không chồng;
   kiểm 360/390 px, landscape, zoom 200%, IME tiếng Việt; reduced-motion tắt pulse.

## 4. Ngân sách hiệu năng

Số đo nền **[Đ]** (05/12; Chrome 1440×900 headless — **kết xuất bằng phần mềm**, số CPU của trình duyệt
là cận trên; server ảo, một pane 118×45):

| Đường | Số đo |
|---|---|
| Màn đầu | raw 1 396 KiB: index JS 1 005 KiB (300 gz), CSS 310 KiB (53 gz), font 80 KiB; dist 612 file / 8,4 MiB; gói npm 0.16.8: 9 502 438 B, 846 file |
| Tải loopback | DCL 96 ms, FCP 232 ms, shell 205 ms; heap JS 6,6 MiB sau load |
| Tab rảnh | ~6,5% một lõi (Chrome), heap 6,4–8,7 MiB; tab trống baseline: renderer 12–24 MiB PSS, GPU 78 MiB |
| Log 200 dòng/s (~20 KB/s) | view 6,2%, Herdr 24,4%, 51,5 KiB/s; renderer ~55% + GPU ~24%; heap 11 MiB; 4 872 node |
| Flood 118×45 @20 fps (~106 KB/s) | view 2,8%, Herdr 10,7%, 22,4 KiB/s; renderer ~37% + GPU ~13%; heap 29,3 MiB |
| Sau 2 phút về rảnh | heap 8,7 MiB — không thấy rò trong 2 phút; 60 fps |
| Server `herdgate view` | rảnh 0,1–0.3% CPU, PSS 47–50 MiB (cửa sổ thật: memory.current ~98 MiB, peak ~117 MiB cho cả cgroup) |
| Renderer | xterm **6.0.0 DOM renderer**; addon duy nhất: fit, search, web-links |

Ngân sách đề xuất **[T]**:

| Đường nóng | Ngân sách | Cách làm và cách đo |
|---|---|---|
| Tải đầu | Shell lạnh ≤300 KiB nén (JS ≤210, CSS ≤35); pane đầu đọc được p75 ≤2,5 s trên 4G/RTT 100 ms | Đo riêng shell → pane đầu. Agents/Insights/Catalog đã lazy; Machines, ChatDock, dialog import tĩnh (`App.tsx:18–55` **[K]**) → tách theo view |
| Tương tác fleet | INP p75 ≤200 ms; log ở pane không làm cả rail render lại khi inventory không đổi | Selector theo host/pane; clock chỉ cập nhật ô thời gian; ảo hóa danh sách dài; `useFleetStates` nghe từng host (`explorer/useMachineSources.ts:70–78` **[K]**); đo Event Timing + React Profiler với 1/4 host, 50/1 000 pane |
| Vẽ terminal | Cùng fixture: rảnh ≤3% một lõi; log renderer ≤40%, GPU ≤18%; flood ≤30%/10% | Giảm việc lúc ẩn, chỉ vẽ pane thấy được; A/B DOM với addon WebGL tải lúc cần; Canvas chỉ khi xác nhận tương thích xterm 6; rơi context/screen reader → DOM; giữ ACK sau write |
| Bộ nhớ | Một pane: heap sau load ≤10 MiB, đỉnh ≤40 MiB; sau 20 lần mở/đóng về trong +5 MiB sau GC; server rảnh PSS ≤60 MiB | Đếm observer, listener, context GPU, timer và PSS |
| Phím qua Gate | Mạng ổn: **600/600 đúng thứ tự**, không lặp, 10 lượt; p95 phím→echo ≤ RTT p95 + 80 ms | Gom byte nhập liền kề theo ngân sách cả socket, giữ ranh giới Enter/paste/IME, hàng đợi hữu hạn; không thêm trễ cho phím đơn; outbox/pacer hiện có ở chiều adapter→device (`adapter/pacer.ts:45–62`), không thay xác nhận chiều nhập |

Đo trên fixture dùng một lần: local/Gate, mirror/native/hc, lạnh/ấm, nền/foreground, Firefox/Chromium,
phone/Windows có GPU thật; ghi p50/p95, byte PTY, thời điểm frame trình bày, CPU/PSS, pin. Harness cũ nhìn
`.xterm-rows` nên cần mốc paint độc lập renderer (`herdview/test/perf/README.md:19–36`).

## 5. Software factory trọn vòng

**Một việc, một dấu vết** **[T]**: `Brief → cha giao → worker/Herdr pane → quan sát → report → verify →
verdict → Git → release → bài học/DEV-LOOP`. Herdview theo dõi và ra quyết định; Herdr sở hữu pane/PTY;
Herdgate chuyển vận và kiểm quyền; plugin Agents sở hữu request/verdict; runner và registry cung cấp bằng
chứng. Không tạo thêm một hệ thống trạng thái tự suy từ chữ trong terminal.

| Khía cạnh | Hiện trạng **[K]** | Đề xuất **[T]** |
|---|---|---|
| Giao và quan sát | Web có **4 lệnh đọc** (`agents.list/report/history/read`) và **5 lệnh điều khiển** (`send/interrupt/close/hold/unhold`); không có `start/restore/verdict/retire` (`herdview/src/lib/protocol/subagents.ts:17–24`) | Không gọi web là "chỉ đọc", không để một trình duyệt có `act` giả làm cha; trước khi có hợp đồng định danh cha, bàn giao rõ sang Pi/CLI |
| Report và verify | `results --verify` đối chiếu nguồn và ID; `verify <id>` giữa hai request kiểm sản phẩm, ghim `head, dirty, reportHash, exit` | Web chỉ đưa ra bản đã lọc; thiếu log không có nghĩa pass; candidate đổi SHA phải tái kiểm |
| Duyệt và phát hành | `delivery.accepted` = cha **đã nhận tin**, không phải verdict; chỉ cha gốc ghi verdict/retire | Owner duyệt phát hành riêng; trước restart kiểm cả nhóm tiến trình; sau deploy so bytes và deadline |
| Loop | Gate PWA (khác Herdview) đã hỏi `loop.status` (`src/web/app.js:1828,2878`; `plugin/server/index.mjs:960`) **[K]** | Đưa bản đọc giới hạn vào contract Herdview; lỗi hạ tầng audit không phải audit đạt |
| Thông báo | Notifier có 2 nguồn thật: `waiting`, `disconnected` (`lib/client/notifier.ts:5–12` **[K]**) | Báo cạnh sự kiện thật, gộp theo host/request, tôn trọng mute/giờ yên; mở lại đúng đích, không tự trả lời |
| Ranh giới | Local loopback có `act`; Gate mặc định `read`, host duyệt `act`; cửa sổ HTTPS: mật khẩu, cookie, exact origin, `no-store`, tối đa 2 h (`herdview/README.md:29–33,188–195`; `server/operator.ts:43–48,79–91,160–169`) **[K]** | Pair nhớ trên máy phục vụ có thể dùng bởi người cùng đăng nhập cửa sổ; hết hạn phải dừng thao tác của cửa sổ, không giả rằng đã revoke credential Gate |

## 6. Quyết định mới của chủ repo (05/12, 15:20)

> "việc UI/UX hãy báo cho subagent gpt-6.2-astra max là hãy dùng **full TavrixUI 268 component** đó để
> thiết kế các tính năng UI và UX, nếu trong đó không có thì **base trên chúng để viết ra** UI/UX các
> tính năng một cách hoàn thiện nhất, **không được kiểm qua loa cho có**."

Catalog TavrixUI **[K]** (`herdview/vendor/tavrix/catalog.json`, `code/`): 268 mục — components 162,
screens 51, blocks 16, illustrations 31, motion 8; `access`: free 75 / pro 193; `status` upstream: ready
150, waiting 57, pending 36, done 25; nguồn 748 file, 155 243 dòng; **49 mục có mọi file nguồn rỗng
(0 byte)** — hầu hết là `screens` (`app-shell`, `agent-*`, `kanban`, `files`, `inbox`, `onboarding-*`…): với
49 mục này không có gì để "base" ngoài mô tả; 3 block_import ngoài module graph (`BROKEN.json`:
`agent-overview`, `app-directory`, `revenue-chat`).

Hệ quả đặt ra cho thiết kế:

1. Mỗi mục trong 268 phải có **bằng chứng đã đọc code** (đường dẫn, số dòng, export/props), không chỉ đọc
   mô tả; 49 mục rỗng phải được nêu tên; không có mục nào bị bỏ qua.
2. Mỗi vùng tính năng ở §2 phải có: danh sách màn/bề mặt, bảng trạng thái, thành phần TavrixUI dùng
   (theo id), component viết mới khi thiếu (dựa mục nào, API, trạng thái, a11y, i18n vi/en), hành vi phone.
3. Frame terminal là bản đã duyệt (`herdview/AGENTS.md:15–44`): với mỗi phần của frame, thiết kế nêu rõ
   *giữ nguyên / thay bằng mục nào / hệ quả (frame-diff, suite)* thành **quyết định cho chủ repo** —
   không tự coi là được phép đổi.
4. Giấy phép 193 mục `pro` không nêu: dùng trong repo của chủ repo là việc của chủ repo; trước khi công
   khai (npm/trang) phải rà (blueprint §12.1).
5. Thiết kế là tài liệu, chưa phải code: đích lưu `docs/specs/2026-12-05-herdview-ux-tavrix/`; Cha kiểm
   chứng độ phủ và bằng chứng trước khi nhận (mục §8).

## 7. Lộ trình đề xuất **[T]**

| Lát | Nội dung | Cổng qua / lý do dừng |
|---|---|---|
| **§14.O.5 — Đúng đích, đúng chữ** | Khóa link/tab/nháp/lệnh theo host; đo rồi sửa đường nhập | Fixture hai host trùng ID: 0 nháp chéo, 0 ghi nhầm, 600/600; đổi generation không replay. Không qua thì hoãn mọi nút ghi |
| **O.6 — Việc chờ trên phone, trạng thái và copy** | Subagents mở được từ 390 px; idle không thành Done; số host/máy giải thích được; hết hạn không thành lỗi máy | Kiểm VI/EN, bàn phím, hai theme, frame-diff |
| **O.7 — Bằng chứng trước nút duyệt** | Report đúng request, hash/HEAD, trạng thái thiếu bằng chứng | Một lượt candidate và một lượt reject theo được đến verdict sau reload |
| **O.8 — Tối ưu theo trace** | Tách chunk, giảm render, rồi thử renderer sau khi phê duyệt phạm vi frame | Chỉ giữ phương án đạt ngân sách trên máy thật, không hỏng chọn chữ/tìm/IME/lease/a11y |
| **O.9 — Release và loop** | Một lần diễn tập từ brief đến artifact cài sạch, probe đúng bytes, rollback, loop pause/resume | Dùng fixture riêng (`fleet/credentials/share/fit/terminal-native` trong `herdview/test/ui/manifest.json`) |

**Không nên làm [T]:** thay toàn bộ terminal đã ký duyệt; nhập thêm thư viện chỉ để đủ catalog; phơi runner
shell hoặc transcript thô cho trình duyệt; tự duyệt, tự publish, tự gia hạn; thêm socket/poll mỗi pane chỉ
để có vẻ "live".

Ý kiến của Cha: đồng ý thứ tự — hai việc P0 rẻ hơn và ngừa sai việc nhiều hơn mọi đổi giao diện; thiết kế
TavrixUI (§6) là việc song song, không thay O.5.

## 8. Việc cần kiểm chứng (làm sau, mỗi dòng một phép đo)

| # | Cần kiểm | Cách | Đạt khi |
|---|---|---|---|
| 1 | Mất chữ khi gõ qua Gate | Burst 600 ký tự ×10 lượt, local và Gate, mirror/native/hc; ghi byte PTY nhận được | 600/600 đúng thứ tự, không lặp; biết nguyên nhân |
| 2 | Nhầm đích giữa host | Fixture hai host trùng key; mở `#pane=`, tab công cụ, nháp Files, thông báo | 0 nháp chéo, 0 mở nhầm |
| 3 | Số đo trên máy thật | `measure.mjs` trên laptop Windows (Chrome có GPU) và trên máy này headful | So với bảng §4; lệch >25% thì mở lại ngân sách |
| 4 | xterm canvas/WebGL addon với xterm 6.0.0 | A/B cùng fixture; thử chọn chữ, tìm, web-links, IME, screen reader, mất context | Đạt ngân sách §4 và không mất tính năng |
| 5 | INP với fleet lớn | Event Timing + React Profiler, 1/4 host, 50/1 000 pane | INP p75 ≤200 ms |
| 6 | Giấy phép 193 mục `pro` | Rà trước khi công khai npm/trang | Mỗi mục ship có notice hoặc được thay |
| 7 | Thiết kế TavrixUI (khi có) | Script đối chiếu `catalog.json`: 268/268 id có mặt, đường dẫn + số dòng khớp, 49 mục rỗng được nêu; mỗi vùng §2 có màn/trạng thái/copy vi-en/a11y; xung đột `AGENTS.md` được nêu thành quyết định | Tất cả đúng; thiếu mục nào trả lại |
| 8 | Cổng a11y/touch | Kiểm trên dựng thật: 44×44, tương phản, IME tiếng Việt, zoom 200%, reduced-motion | Đạt cổng §3.4 |

## 9. Không làm

- Không sửa code Herdview trong spec này; không đổi frame terminal, không merge, không publish.
- Không lưu ảnh chụp thật (có tên dự án) vào repo; không đưa token/scrollback của chủ repo cho worker nào.
- Không coi số đo headless là số của máy thật.

## 10. Lịch sử

- 14:17–14:30 kiểm tra laptop qua Gate (tab tạm `hv-res-probe`, đã đóng, 0 còn lại).
- 14:50 chụp 11 ảnh (bịt pane) cho brief. 15:02:49 giao advisor `9b5b2f26` (gpt-6.2-astra, max).
- 15:08 trả lời; 15:10–15:15 Cha đối chiếu 15 claim file:dòng + 3 ảnh — khớp (một diễn đạt sai:
  "nút Mở giả" đã được thay bằng Copy); 15:15:45 verdict `accept`, retire worker.
- 15:20 chủ repo quyết định thiết kế trên TavrixUI đầy đủ (§6); bàn giao thiết kế — xem blueprint §14.P.
