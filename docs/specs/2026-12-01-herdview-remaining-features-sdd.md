# Herdview — đặc tả các tính năng còn thiếu (sau review roster P1.5)

Parent: [Ovis learning SDD](2026-11-30-herdview-ovis-learning-sdd.md) · Checklist: [`2026-11-30-herdview-ovis-feature-checklist.md`](2026-11-30-herdview-ovis-feature-checklist.md) (244 hàng, bản đồ nguồn kiểm bằng máy trong [`2026-11-30-herdview-ovis-deep-feature-map.md`](2026-11-30-herdview-ovis-deep-feature-map.md)).

Đặc tả này làm ba việc: (1) ghi kết quả **review độc lập** lát cắt roster P1.5 và các fix đã apply; (2) xếp **toàn bộ tính năng còn thiếu** trong phạm vi Herdview web (139 hàng `Chưa`/`Một phần` của checklist + 5 hàng đã có nhưng khác Ovis, không tính `Ngoài`, `Không làm`, `Thay thế`, nhóm K đã bỏ và U unreleased) thành các lát cắt có thứ tự (Phụ lục A gán **từng** hàng, 139/139); (3) ghi rõ **lat cắt đã apply trong lượt này** (S1: fix roster + A13 Find + A14 Jump to bottom) bằng chứng chạy được, và những gì lượt này **chưa** làm.

## 0. Nguyên tắc không đổi

- Một host đang nối cho roster; inventory chỉ đọc; **không thêm RPC** vào operator public ngoài danh sách đã cho phép (`terminal.list`, `session.snapshot`, `doc.get`, `pane.read`, attach hc) trừ khi lát cắt ghi rõ method mới và scope.
- Trust trước UX: không có hàng "waiting" nào được mở khi nguồn chưa `current`; không suy approval/trạng thái từ output (U06); cached rows đọc được nhưng không đếm, không mở.
- Node 22 type stripping: không `enum`/parameter properties ở server/adapter; import `.ts` tương đối. Mọi lát cắt phải có unit test (`herdview/test/*.test.ts`), Firefox test với fixture cô lập (`test/ui/*-firefox.mjs`), typecheck + build web + build operator; không test = không merge.
- `frontend/ovis/` không đổi; dependency mới chỉ khi là addon chính thức của xterm hoặc entry catalog free/MIT (ghi license).
- Thước đo: cùng máy với `https://terminal.phuongnb.io.vn/` chỉ khi so sánh có nghĩa; không đụng `terminal.phuongnb.io.vn`.

## 1. Review roster P1.5 — kết luận và fix (01/12 00:05 +07)

Review đọc đầy đủ `session.ts`, `roster.ts`, `model.ts`, `AgentsView.tsx`, `App.tsx`, `CommandPalette.tsx`, `WorkspaceTree.tsx`, `hc-backend.ts`, `tui-backend.ts`, các test; chạy lại typecheck, `npm test`, build, 4 test Firefox; probe trên `Session` với link giả; bắt event thật từ hc 0.1.21 trên fixture.

| # | Mức | Vấn đề | Bằng chứng | Fix |
|---|---|---|---|---|
| 1 | HIGH | `STRUCTURAL.hc` chỉ khớp `terminal.*`/`status`/`machine.*`; hc thật phát tên trần `labels`, `removed`, `finished`, `turn`, `doc`, `ready` → đổi tên/xoá/kết thúc từ client khác **không** vô hiệu inventory; Needs You giữ pane đã xoá với nhãn current | `hc events --json` trên fixture: `{"type":"labels","terminal":"t5",…}`; Ovis `live.test.ts:156–158` (`removed`, `finished`); probe: sau `removed`/`labels`/`finished` inventory vẫn `current`, `terminal.list` không đọc lại | Regex mới `^(?:terminal\.\|status\|machine\.\|removed$\|labels$\|finished$\|turn$\|doc$\|ready$)`; `size`/`column`/`tab`/`new_tab` vẫn không cấu trúc |
| 2 | MEDIUM | Test Firefox dùng kiểu event không tồn tại (`machine.updated`) nên "hc stale → recovery" đúng vì lý do sai | `roster-firefox.mjs:60` | Dùng shape thật `{type:"labels", terminal, data:{labels}}` |
| 3 | MEDIUM | Mỗi event cấu trúc đổi inventory sang `stale` ngay → mọi hàng Needs You biến mất, summary đổi, `role="status"` đọc lại trong một vòng RPC (13 ms p50 local, hơn qua Cloudflare) | `session.test.ts` "inventory freshness…", `AgentsView.tsx:48–71` | Trạng thái mới **`revalidating`** (đã current, có event, đang đọc lại): giữ hàng đã xác nhận với nhãn *Re-checking*, **không mở, không đếm**; `stale` chỉ khi đọc hỏng/malformed/`subscribe_failed`/`events_lost`/mất kết nối. Vòng fix 2: event rơi **trong** lúc đang đọc cũng cho `revalidating` (đọc thành công = snapshot đã xác nhận, hơi cũ), không `stale` nháy |
| 4 | LOW | "Not current" ở tree và "reported panes" ở Machines dùng sai khi inventory current nhưng máy Offline/unverified | `WorkspaceTree.tsx:210`, `AgentsView.tsx` | Tree: *Re-checking* / *Unavailable*; Machines: `reported` / `last reported` / `cached`, ẩn "Unavailable panes" khi đang re-check |
| 5 | LOW | Bấm *Open pane* bị bỏ qua im lặng khi re-check lúc click thất bại | `App.tsx:306–308` | `session.notify(...)` → thông báo "Pane not confirmed" trong chuông |
| 6 | LOW | Roster thiếu test `pending`/`offline`/`unavailable` | `roster.test.ts` | Thêm 2 test (kèm `recheckingKeys`) |
| 7 | Info | `canAct` khoá cả ghi hc khi chỉ `session.snapshot` TUI thất bại | `session.test.ts` "deadline…" | Giữ nguyên (có chủ đích, đã có test); ghi nhận để không "sửa nhầm" |

Sau fix: `npm test` **137/137**, typecheck sạch, build web + operator, Firefox `roster`, `workbench`, `terminal-input`, `cloud` pass; `roster-firefox.mjs` giờ đi qua event hc thật (labels) → đọc hỏng → `stale` → "Not current" hiện đúng.

## 2. Lát cắt đã apply trong lượt này: S1 = fix roster + A13 Find + A14 Jump to bottom

### 2.1 A13 — Find trong pane (viewport, History 600, scrollback hc sống)

- Thư viện: `@xterm/addon-search@0.16.0` (MIT, addon chính thức của xterm, cùng họ với `addon-fit`/`addon-web-links` đã dùng). `package.json` + lock cập nhật.
- `src/lib/client/find-keys.ts` (không phụ thuộc addon, nằm trong chunk chính): `isFindShortcut` (Mod+F, không Alt), `findLabel` ("1/3", "No matches", "N matches"), `isScrolledUp` (>8 px) và kiểu `TerminalFinder`. `src/lib/client/find.ts` (chỉ chunk lazy `attach.ts` import; addon ≈37 KB không vào chunk chính): `createFinder(searchDriver, host, reveal)` với bước `step()` — addon chỉ re-highlight khi **đổi term** (nó so option *sau khi* lưu) nên đổi case cùng term phải `clearDecorations()` trước — `attachSearch(term, reveal)` (giới hạn highlight 1000 = default addon, vì addon re-highlight ~200 ms sau mỗi lần ghi khi query đang mở), `revealInViewports` (cuộn container trang tới hàng chứa match). xterm cần `allowProposedApi: true` để dùng marker/decoration.
- `src/components/TerminalFindBar.tsx`: thanh tìm trong pane: input (tự động focus, không autocapitalize; Mod+F khi bar đã mở đưa focus về lại query và chọn hết), nhãn kết quả `aria-live`, Previous/Next, **Match case** (pressed), Close; Enter → next, Shift+Enter → previous, Esc → đóng và trả focus cho terminal; IME guard (`isComposing`/229). Finder đổi (stream mở lại dưới bar đang mở) → query chạy lại trên buffer mới, highlight và active match quay lại mà không gõ lại.
- `TerminalPane.tsx`: nút *Find in pane* trên toolbar của cả mirror TUI lẫn hc live; Mod+F bắt ở capture-phase quanh terminal (chặn find của trình duyệt, không chạm vào phím của PTY); mirror bỏ vô hiệu selection khi find đang giữ match hoạt động; **A14**: nút *Jump to bottom* nổi ở góc khi container đang cuộn lên (mirror: cuộn trang, `ResizeObserver` theo kích thước; hc live: `viewportY < baseY`, nghe cả `scroll` của `.xterm-scrollable-element` vì xterm 6 không bắn `onScroll` cho cuộn từ DOM).
- `mountXterm.scrollToBottom()` cuộn ngay rồi kiểm lại trên timer (tối đa 6 lần cách 80 ms, chỉ lặp khi còn cách đáy): xterm đặt `ydisp` ngay nhưng đổi vị trí phần tử cuộn về dòng chỉ sau vòng DOM, và từ gần đầu có thể thiếu 2 dòng (quan sát `166 → 164`). Kiểm trên hc thật: `terminal-real-firefox.mjs` đi `seq 1 150`, Shift+PageUp cuộn lên, Jump về dòng cuối.
- Fit của hc live quan sát **panel cha** thay vì container: scrollbar của xterm làm container lệch 12 px khi cuộn lên, re-fit vì vậy sẽ resize lưới dưới tay người dùng và kích hoạt re-highlight của addon.
- Giới hạn ghi nhận: find là **cục bộ theo client** — nhảy trong find không di chuyển viewport TUI/Herdr app (khác Ovis, phần "viewport chung" của A13); tìm trên mirror là trên snapshot đang có (viewport hoặc 600 dòng), không phải toàn bộ scrollback Herdr.

### 2.2 Bằng chứng (01/12 00:25 +07 lần 1; vòng fix sau review 01:50 +07: `/tmp/hv-fix3-build-last`)

- `npm run typecheck` sạch; `npm test` **140/140** (`find.test.ts` 6: 3 helper + 3 `createFinder` với driver giả; `+1` session "real hc event names…"; `+2` roster; assertion "event trong lúc đang đọc" đổi thành `revalidating`).
- Chunk chính `index-*.js` 448,044 bytes (vòng trước 480,470 vì addon nằm trong chunk chính; addon giờ ở chunk lazy `attach-*.js`).
- Build web và build operator (`VITE_HERDVIEW_OPERATOR=1`) pass.
- `test/ui/terminal-find-firefox.mjs` (mới, pass 3/3 trên hai build sau vòng fix: `/tmp/hv-fix2-build.*` ×2, `/tmp/hv-fix3-build.*` ×1; kết thúc bằng việc rời pane khi bar đang mở không lỗi): mobile 390×740 read scope — Mod+F mở thanh và chiếm focus, "1/2", Enter/Shift+Enter, Match case "1/1" → "x/2", Close → hết decoration, focus về terminal, **Mod+F lần hai khi focus đã về terminal đưa focus lại query**; History 120 dòng — 3 match, Next cuộn trang tới match thứ hai, Previous, Esc; Jump to bottom hiện khi cuộn lên, về đáy thì ẩn, không tràn ngang. Desktop 1280×800 với **hc live** (FakeBackend attach): tìm trong scrollback 200 dòng, xterm cuộn viewport tới match, Jump to bottom về dòng cuối, Next tiến đúng một match (chờ nhãn ổn định 600 ms thay vì trễ cố định), **stream kết thúc → Reopen → query của bar đang mở tự chạy lại (3/3, Next → 1/3 + viewport tới match)**. Không write/resize/focus nào tới backend ở cả hai backend.
- `roster`, `workbench`, `terminal-input`, `cloud` Firefox pass; **`terminal-real-firefox.mjs` trên fixture thật** (Herdr 0.9.5 `hv-e2e` + hc 0.1.21 tại `/tmp/hv-real.mKeVB5`) pass — không hồi quy với lưới thật, readline, bracketed paste, và **Jump to bottom trên 150 dòng scrollback hc thật**.

### 2.3 Checklist sau S1

- **A13** → *Một phần — find cục bộ (viewport, History 600, scrollback hc sống) với Mod+F, đếm, trước/sau, case; chưa đồng bộ viewport với TUI/app.*
- **A14** → *Bỏ có chủ đích (01/12): không còn nút "Jump to bottom"; native cuộn về cuối bằng wheel/vuốt/Page Down như terminal thật, snapshot mode chỉ giữ **Back to live** để rời History (`2026-12-01-herdview-terminal-native-sdd.md` §4.1).*

## 3. Toàn bộ tính năng còn lại và thứ tự lát cắt

Số hàng mỗi lát (tự đếm từ Phụ lục A): S1 (đã apply) 2, S2 Đọc mobile 11, S3 Nhập mobile 19, S4 Agents/Needs You 12, S5 Workbench/layout 25, S6 Nhiều máy 14, S7 Chat (pha sau) 30, S8 Vỏ app 19, S9 Chờ upstream/API 7. Những hàng không nêu tên trong mô tả lát bên dưới được gán ở Phụ lục A kèm ghi chú.

Điểm chung: mỗi lát cắt chỉ bắt đầu khi lát trước có review độc lập và nghiệm thu máy thật (P1.1) đã ghi bằng chứng. "API check" nghĩa là phải đối chiếu `herdr api schema --json` / `hc` 0.1.21 trên fixture **trước** khi viết UI; không hứa trong checklist khi chưa kiểm.

### S2 — Đọc trên mobile (giá trị cao nhất tiếp theo, chỉ đọc)
A05 wrap lưới rộng để đọc trên điện thoại (mirror TUI: fold lưới cố định như `terminalFold` của Ovis — làm ở lớp text/pre, **không** với hc live vì lưới thuộc PTY; key Ovis `terminalMirrorWrap`), A15 đọc toàn bộ output (History 600 → "Recent" lớn hơn, theo `pane.read {source:"recent", lines}` giới hạn phía Herdr), A20 link HTTP(S) (addon web-links đã có: kiểm tra trên touch), A23 screen-reader đọc hàng terminal (xterm a11y tree; nghiệm thu máy thật), A17 touch fling/pacing wheel, A18 pinch đổi font, A19 chọn font/line height (localStorage), A21 đã có polling — ghi nghiệm thu. Nghiệm thu: Firefox mobile + máy thật; không write.

### S3 — Nhập trên mobile (sau P1.1 máy thật)
B01 KeyBar hàng phím nhanh, B02 sửa KeyBar, B03 modifier giữ/khoá, B04 pad mũi tên, B05 bàn phím theo thao tác có chủ đích (có một phần), B06 IME (thêm ca Safari replacement-text, Gboard sau Backspace), B07 nhập nhanh trước khi attach xong (queue đã có — nghiệm thu), B10 input chưa gửi sau đứt kết nối, B11 copy khi buông drag (touch), B12 selection → trích dẫn vào composer, B13 OSC 52 có cổng gesture, B14 paste đường dẫn/file, B15 chế độ che bí mật, B17 ghi shortcut, B19 giữ màn hình sáng (Wake Lock), B21 chế độ nhập Auto. Nghiệm thu: **máy thật** iOS Safari + Android Chrome; không suy từ Firefox synthetic.

### S4 — Agents/Needs You đáng tin hơn
F01 thời gian ở trạng thái, F02 nhóm/sắp theo trạng thái, F03 inbox ưu tiên việc chờ, F28 lọc cảnh báo, F41 read-state/seen (**qua label `herdr.seen`/`herdr.pinned` sau khi kiểm `hc ls --json` trên fixture có label không**), F22 stop/steer theo capability (API check `agent.*`), F20/F21 gửi ở lượt sau/Send now (API check `terminal.send` khi blocked), F40 teammate/child (API check `agents[]` của snapshot). Nguyên tắc: không suy approval từ output (U06).

### S5 — Workbench/layout (chỉ sau API check từng method)
C07 kéo divider (`layout.set_split_ratio` có trong schema — kiểm scope), C08 đổi tên workspace/tab (`workspace.*`/`tab.*` rename), C09 đóng tab/workspace có hỏi, C12 thứ tự tab/overflow, C13/C14/C21 kéo–move/swap/zoom/dời tab (`pane.move`, `tab.move`, zoom: kiểm), C15 khoá/mute pane (local + `herdr.pinned`), C16/C17 worktree theo repo/tạo worktree (`worktree.*`), C18 Resume phiên (API check), C20 NOT RESTORED, C22 mở lại đúng pane mỗi cửa sổ (localStorage), D02 ghim + Lock agent, D03 peek từ sidebar, D13 nhánh git ở hàng workspace (API check metadata), D14 status bar desktop, D16 workspace nền, D17 agent dưới workspace.

### S6 — Nhiều máy / kết nối
E01–E03 roster nhiều PC qua Cloud Gate paired host + palette xuyên PC (một host tại một thời điểm, không gộp fleet — giữ nguyên), E05 Tailscale discovery (ngoài trừ khi Gate cung cấp), E06 máy SSH qua hc (`machine.add`: act, API check, xác nhận host identity), E09 ẩn/sắp máy (local), E11 đường kết nối direct/relay (từ Gate), E13 chuyển runtime (API check; Ovis dùng shim — Herdview giữ hai backend tường minh), E15 đếm RPC theo method (`HERDVIEW_RPC_COUNT`-like ở `adapter/transport.ts`, công cụ đo P0). E10 CPU/RAM/disk: **không có trong `MachineView` của hc 0.1.21** → chỉ khi Gate cung cấp.

### S7 — Chat/transcript (pha sau, cần schema/scope discovery)
F04–F14 (approval card, câu hỏi nhiều bước, transcript, timeline, tìm hội thoại, markdown, ảnh, copy, gộp turn, plan/todo), F16–F19 (slash/@, attach, gợi ý prompt, quick replies), F23–F27, F31/F33 quota, F34 dictation, F35 memory, F36–F39 effort/goal/context ring/lệnh as data. Chỉ làm khi có hợp đồng dữ liệu từ agent (như U06: hook/app-server), không parse output để suy trạng thái.

### S8 — Vỏ app và cài đặt
I01 PWA + Home Screen, I02 service worker cập nhật shell, I03 trang Settings + tìm kiếm, I04 i18n (en/vi trước), I05 theme (cặp sáng/tối, import bảng màu), I06 density/font, D10 error boundary + retry, D11 a11y nâng cao, D12 deep link tới pane, G12 favicon dự án, I13 đo Brotli/code-split (công cụ build).

### S9 — Chờ upstream/API check trước khi xếp (A01, A06, A07, A08, A12, A25, A26)
Không xếp lịch: cần Herdr/hc phát hành stream/con trỏ/thông số viewport thật (A01, A07, A12), quyết định thiết kế bridge (A25), API check (A26), hoặc đo trước (A06); A08 phía server — hỏi upstream. Mỗi hàng có lý do ở Phụ lục A.

### Ngoài phạm vi (không xây, ghi để không nhầm)
Tài khoản/relay/Portal (H01–H10 trừ phần Gate thay thế), files/diff/PR (G01–G11), browser tool (J05/J07), desktop/native (J09, J11, J14, J15), F32 usage account, I09 cập nhật app, E04/E05 kết nối LAN/Tailscale tự mở, J13 ACP keeper ("không tự mở worker").

## 4. Ma trận nghiệm thu chung

| Lát cắt | Unit | Firefox fixture | Fixture thật (`/tmp/hv-real.*`) | Máy thật | Build web/operator |
|---|---|---|---|---|---|
| S1 (xong) | 137/137 | find, roster, workbench, terminal-input, cloud | `terminal-real-firefox.mjs` pass | chưa | pass |
| S2–S8 (xong 01/12 03:50, §7) + S7a (07:45) + fix-r1 (§7.2, `fcbd6b1e`) | 315/315 | 13/13: s2-reading, s3-input, s4-agents, s5-workbench, s6-machines, s7-chat, s8-shell, roster, workbench, terminal-input, terminal-find, cloud (+ catalog qua `vite preview`) | pass trên cùng build | **chưa** (B06 IME Safari/Gboard; A05/A17/A18/A23; F34 mic) | pass (operator: không SW, không `shell.json`) |

## 5. Những gì lượt này không chứng minh

- Find (gõ query, highlight) trên **hc thật** mới kiểm ở mức Jump to bottom (150 dòng scrollback thật); các bước find khác trên hc thật và mọi thứ trên máy thật chưa kiểm; `scrollToBottom` lặp là workaround cho hành vi xterm 6.0.0, cần đo lại khi nâng xterm.
- Revalidating chưa đo tần suất `status`/`turn` event của hc thật để biết nhãn *Re-checking* xuất hiện nhiều cỡ nào; nếu nhiều, cân nhắc giữ nhãn ổn định theo thời gian tối thiểu.
- Review của S1 (fix + A13/A14) là **tự review** — cần người/worker độc lập đọc diff trước khi deploy cửa sổ public; chưa deploy gì.
- Bản đồ nguồn (`ovis-feature-coverage.py`) không đổi vì chỉ sửa cột trạng thái checklist.

## 6. Việc tiếp theo (theo thứ tự)

(Cập nhật 01/12 03:50 sau §7.)

1. ~~Review độc lập nhánh `herdview`~~ — xong (3 vòng, §7.2; `herdview` = `37892a86`). Việc tiếp: **quyết định deploy** cửa sổ public (cần cho phép mới) sau nghiệm thu máy thật (mục 3).
2. S7 chat/transcript: worker **discovery** trước (`herdr api schema --json` + `hc schema --json` + `hc ls --json` trên fixture: có transcript/turn/question/approval không, ở method nào, scope gì) — chỉ viết UI khi có nguồn dữ liệu thật; không bịa state từ output (U06).
3. P1.1 máy thật: B06 (Safari replacement-text, Gboard sau Backspace), A05 fold, A17/A18 touch, A23 screen reader.
4. Quyết định người vận hành cho các hàng cần quyền mới: E06 `hc machine.add` (act + xác nhận host identity), F30 push (VAPID + server, CSP `connect-src`), webhook F29 (CSP operator).
5. S9 giữ chờ upstream; A09–A11 (ảnh, glyph) hoãn.

## 7. Tiến độ áp dụng S2–S8 (01/12 03:50 +07) — nhánh `herdview` = `aceffe81`

Cách làm: mỗi lát một worker (`chiase/deepseek-v4.1-flash`) trong worktree riêng `hv/S{2,3,4,5,6,8}b`, sở hữu file rời nhau (brief "File được sửa", `App.tsx` ≤ 2 dòng/lát, CSS `src/styles/sX.css`, pref namespace `sX.*`); phiên bản đầu (wave 0) bị OOM gián đoạn, WIP được commit và các worker vòng 2 tiếp nối. Người vận hành nghiệm thu **trong worktree của worker** (typecheck, `npm test`, build web (+operator cho S5/S8), Firefox) rồi đọc diff phần nhạy cảm (allow-list operator, OSC 52, focus scope của key bindings, SW/prefs import) trước khi merge. Vòng lặp fix → review của S1 đã đóng trước đó (round 3 sạch).

Bằng chứng chung trên build tích hợp (`/tmp/hv-int3-build-last`): typecheck 0; `npm test` **284/284**; build web + operator exit 0 (operator không có `serviceWorker.register`, không `shell.json`); Firefox **12/12** (`s2-reading`, `s3-input`, `s4-agents`, `s5-workbench`, `s6-machines`, `s8-shell`, `roster`, `workbench`, `terminal-input`, `terminal-find`, `cloud`, `catalog` qua `vite preview :4199`); `terminal-real-firefox.mjs` pass trên fixture `/tmp/hv-real.mKeVB5`.

| Lát | Hàng `Có` | Hàng `Một phần` (còn thiếu gì) | Hoãn/bị chặn (lý do) | Bằng chứng riêng |
|---|---|---|---|---|
| S2b đọc | A05 fold (second xterm, `\x1b[?7h`), A15, A17, A18, A20, A27 | A19 (font cài trên thiết bị), A23 (reader thật) | A09/A10/A11 ảnh + glyph (addon-image, đo máy thật trước) | `s2-reading` 6/6; `historyLinesFor` cap 256 KiB (`src/protocol/envelope.ts`); index chunk 480→448 kB sau khi tách `find-keys.ts` |
| S3b nhập | B01–B04, B07, B10, B11, B13, B15, B16, B19, B21, A24 | B06 (IME tổng hợp; Safari/Gboard máy thật), B14 (picker file), B17 (cảnh báo xung đột OS) | — | `s3-input` 6/6; OSC 52 mặc định *ask*, cap 100 KB, từ chối ký tự điều khiển; key bindings chỉ bật trong terminal/composer |
| S4b agents | F01, F02 (`agent-clock.ts`), F03, F28, F41 (`herdr.seen`, receipt tươi 20 s) | — | F15/F20/F21/F22/F40: schema 0.9.5 không có `agent.stop/steer/interrupt`, task/subagent; webhook F29: CSP `connect-src 'self'` | `s4-agents` + `roster` 0; `terminal.label` chỉ với row `live`, scope act |
| S5b workbench | C07–C09, C11, C14–C17, C20, C22, D13, D14, D15, E17 | C12 (overflow dải tab), C13 (kéo/preview), C21 (sang workspace khác), D02 (sắp trong thẻ) | C04/C05 (`fs.*`), C18 (`session.history`), D03/D05/D16/D17 (chưa xếp) | `s5-workbench` 5/5; allow-list operator mở **chỉ** layout/rename/move/close/tab/`pane.*`/`set_split_ratio`; `worktree.*`, `machine.exec` bị từ chối (có test) |
| S6b máy | E01, E02, E03, B18, E09, D07, E11, E13, E15 | — | E05/E08/E10 (không có RPC discovery/stat), E06 (`hc machine.add` = act, cần người vận hành), A22 (thuộc S2) | `s6-machines` Firefox + 19 unit; đếm RPC in-memory, opt-in `HERDVIEW_RPC_COUNT=1`, timer `unref`; `protocol/hv.ts`/`core.ts`/`server/` không đổi |
| S8b vỏ | I01, I02, I03, I06, I08, D08, D10, D11, D12, G12 | I04 (en/vi; ja/ko/zh), I05 (import bảng màu), I07 (sync đa thiết bị), I13 (Brotli phía server), D04 (kéo divider) | F30 push (cần VAPID + server), E04 LAN (Gate là đường duy nhất), H05 (Gate không phát thiết bị lạ) | `s8-shell` ×8 sạch; bug thật đã sửa: `caches.open().name === undefined` làm SW xoá cache vừa cài; 3 race popstate; inline script bị CSP chặn (đã bỏ); SettingsView tách chunk lazy |
| S7a chat shell (xong 01/12 07:45, `941e8ea6`) | F19 | F34 (mic máy thật), A03 (chưa có chat), F39 (chỉ badge từ `Status`/`turn`; menu `/` không có nguồn), F27 (`server.agent_manifests`; cài thật không có RPC) | 21 hàng blocked theo discovery `/tmp/hv-s7-discovery/report.md` (không có transcript/approval/question/plan/usage/context/model/effort ở Herdr 0.9.5 lẫn hc 0.1.21); S7b (`file.read`/`terminal.put`/`templates.list`) chờ người vận hành | `s7-chat` Firefox: chip chèn draft với **0** `send`; không có nút mic khi không có `SpeechRecognition`; peek 0 resize/focus/input; `server.reload_agent_manifests` bị bridge/operator từ chối (test) |
| S6c máy hc (xong 01/12 11:20, `ce7dde48`) | E06 | E10 (không có CPU/RAM/disk) | — | `s6c-machines` Firefox + 17 unit; identity = host/version/id (hc không có fingerprint); operator +`machine.add\|connect\|rename\|rm`, `machine.exec` vẫn bị từ chối |
| S7b composer (xong 01/12 11:35, `35b34ad9`) | F17 | F16 (không `file.list`), F26 (model = argv), F06 (không transcript) | 21 hàng blocked | `s7b-composer` Firefox + 28 unit; operator +`file.read\|write\|edit`, `templates.list`, `terminal.put`, từ chối `params.on`; `file.write/edit` chưa có UI (chỉ qua dialog — chưa làm) |
| S7 (phần còn lại) | — | — | 21 hàng blocked | — |
| S9 | — | — | 7 hàng chờ upstream | — |

Không chứng minh trong lượt này: mọi thứ trên **máy thật**; ca SW "deploy mới → Update ready" và `beforeinstallprompt` (harness không phát); A16 mouse-report; deploy public (chưa làm, cần cho phép mới).

### 7.1 S7 — kết quả discovery (01/12 06:51, worker chỉ đọc; báo cáo `/tmp/hv-s7-discovery/report.md`, `matrix.json`)

- Schema sống trùng khít ảnh chụp: Herdr 0.9.5 `herdr api schema --json` sha256 `9e2af207…` (102 method, 26 event), hc 0.1.21 `b26260b2…` (32 method). Grep `transcript|approval|todo|usage|quota|cost|effort|model|memory|goal` = **0** trong cả hai; hc `Status{state,kind,msg,progress}` có `kind` = permission/question/auth nhưng không có options/id; tui `agent.read` là đọc màn hình (`ReadSource`), không phải transcript.
- **30 hàng = 2 có nguồn · 7 một phần · 21 blocked.** Ovis lấy dữ liệu S7 từ ngoài Herdr (transcript file riêng, hook approval riêng, store quota của tool, đọc màn hình input) — không có ở Herdview theo U06.
- Đã apply **S7a** (5 hàng, 1 RPC đọc `server.agent_manifests` đi đủ chuỗi). **S7b** chờ quyết định người vận hành (§6.4): `file.read` đọc mọi đường dẫn trên host; `terminal.put` ghi byte vào PTY (act); `templates.list`. 21 hàng cần RPC upstream: `agent.session.read`, `approval.list/settle`, `question.current/answer`, `plan.get`, `usage.get`/`context.get`, `agents.catalog`, `suggestion.current`, `artifact.list`, `btw.open`.

### 7.2 Vòng review → fix sau tích hợp (01/12 07:30–08:30 +07)

Review độc lập vòng 1 (`/tmp/hv-review-int/report.md`, trên `aceffe81`, có probe tái hiện) → **2H/2M/2L**; vòng 2 (`/tmp/hv-review-int2/report.md`, audit mọi đường ghi + diff S7a) → **0H/0M/3L**. Fix-r1 (`hv/fix-r1b` → `fcbd6b1e`, nghiệm thu trong worktree rồi fast-forward):

| # | Mức | Vấn đề | Fix | Bằng chứng |
|---|---|---|---|---|
| 1 | HIGH | `historyLinesFor` tính ngân sách bỏ escape JSON → 6/27 tổ hợp hợp lệ tạo frame > 256 KiB; qua Cloud Gate **đứt socket device** | ngân sách = `MAX_FRAME_BYTES − 512`, mô hình byte JSON tệ nhất theo dòng (`read-options.ts`); **guard adapter** đo 3 dạng frame thật, quá trần trả `rpc.result ok:false code:frame_too_large` (`adapter/core.ts`) | `test/frame-budget.test.ts` (8 cols × 3 asked × 3 dạng dòng ≤ 256 KiB); probe vòng 1: 6/27 → **0/27**; `probe-gate-oversize2 100 2000` không đứt |
| 2 | HIGH | copy-on-release/Ctrl+C copy bị khoá bởi `interactive`/`act` → điện thoại `line` + pane hc không copy được | copy là hành vi cục bộ: `copyOnRelease(term)` không còn `isActive`, Ctrl+C copy chỉ khi có selection, nút **Copy selection** cho pane hc (`XtermView`) | probe 4/4 combos copy; Firefox 390×740 `auto` + ép coarse: copy-on-release + Ctrl+C + nút ở `act`/`read`, mirror + hc, 0 byte gửi |
| 3 | MED | nút Keyboard ở `line` không mở bàn phím (hc focus nothing / tui stdin off) | `line` → focus draft composer (mở prompt bar nếu ẩn); `direct` giữ nguyên | probe 4/4 `focusAfter TEXTAREA`; gõ `z` vào draft, 0 send |
| 4 | MED | scope `read` ẩn Quote/Keyboard/Input settings | bỏ early-return; banner chỉ-đọc + hàng cục bộ vẫn render; Quote disable chỉ khi không có selection | probe: read `quote enabled`, draft `"> …"`, sends=0 |
| 5 | LOW | `attach.ts` import thiếu `.ts` | thêm `.ts`; quét `src/lib`/`test`/`adapter`/`server` = 0 | scan |
| 6 | LOW | 20 `wait(ms)` cứng trong `s3-input`/`s2-reading`/`s8-shell` | thay bằng `until(...)` điều kiện thật; 0 `wait(` còn lại | mỗi script 2 lần đều pass |

Vòng 2 xác nhận (có probe): **40/40 method write** (8 hc + 32 tui) và 4 frame attach đều đi qua một cửa có `canAct` (+ adapter chặn lớp 2); read scope qua tương tác thật trên 10 bề mặt = 33 RPC đọc, **0 write/resize/focus**, 4/4 `attach.open observe:true`; operator giữ mức an toàn sau khi thêm `server.agent_manifests`. 3 LOW còn lại đã sửa ở `hv/fix-r2b` (→ `a282c1ae`): `s6-machines` đợi **DOM** + chốt baseline ngay trước move (nguyên nhân sâu: Firefox đổi thứ tự enumeration key localStorage khi chèn key mới → roster vẽ lại đổi thứ tự giữa chừng; 7/7 pass); `dockedComposerField` scope theo panel của dock (unit + Firefox split-view chứng minh test phân biệt được bản buggy); baseline peek latch theo phiên mở (unit). Thêm: `workbench-firefox.mjs` nâng `until` cho round-trip `Esc → send_keys` từ 500 ms (mặc định `helpers.ts`, flake 1/5 dưới tải) lên 6000 ms. Ma trận sau fix: unit **318/318**, Firefox 13/13 + catalog + fixture thật (`/tmp/hv-int6-build-last`). Review vòng 3 (`/tmp/hv-review-int3/report.md`, chạy lại toàn bộ probe vòng 1–2 trên build tích hợp): **0H/0M/2L** — frame 0/27 over và qua Gate thật không đứt (`cols=100 asked=2000` → 860 dòng, inventory `current`); copy 4/4 combos + hc phone; probe mới: không selection → `\x03` chỉ ở act, có selection → copy + 0 byte mọi scope; Keyboard 4/4; read scope quote + `sends=0`; `frame_too_large` hiện câu đọc được, không retry loop, không stale; Firefox 14/14 (`workbench`/`s6-machines`/`s3-input` ×3 mỗi script); luật 7 = 0 vi phạm/97 file. 2 LOW chỉ về test: 12 `until(...)` mặc định 500 ms cho round-trip, 8 `wait(ms)` cứng chặn assert phủ định → sửa `until` mặc định **6000 ms** + ghi chú `wait` là cửa sổ cho assert phủ định (`37892a86`); 4 script ảnh hưởng ×2 đều pass. **Vòng lặp fix → review đóng: không còn finding nào ở mức H/M; LOW còn lại chỉ là ghi chú test.**

Bài học vòng này: (1) trần frame phải đo trên **frame đã encode**, không phải ước lượng từ `cols` — `ws maxPayload` ở Gate đóng socket khi nhận, nên lỗi là **mất phiên**, không phải một RPC lỗi; (2) hành vi cục bộ (copy, quote, cuộn) không được gắn vào cờ quyền `act`/`interactive`; (3) test UI phải đợi **DOM**, không đợi `localStorage`/`setTimeout`; (4) worker discovery/review thiếu env fixture hoặc neo probe vào worktree của mình → khi nghiệm thu cha cần chạy lại probe với đường dẫn của **worktree ứng viên**.

### 7.3 Cửa sổ operator public đầu tiên (01/12 09:14–09:35 +07, theo yêu cầu "deploy rồi kiểm tra máy thật")

- **Một domain**: `https://herdview.phuongnb.io.vn/` → tunnel Cloudflare riêng **`herdview-operator`** (creds `~/.cloudflared/herdview-operator/tunnel.json`, config `~/.cloudflared/herdview-operator.yml`, `httpHostHeader` = hostname) → `127.0.0.1:7847`. Không đụng `terminal.phuongnb.io.vn` (ttyd, `/etc/cloudflared/config.yml`) và không cần restart tunnel `herdgate` (gate/ssh-tun/bom không gián đoạn; một ingress rule tạm đã được thêm rồi gỡ khỏi `herdgate.yml` — tiến trình đang chạy vẫn còn rule đó trong bộ nhớ tới lần restart kế tiếp, vô hại vì DNS không trỏ về tunnel ấy).
- **Origin**: `systemd --user herdview-operator.service` (chạy theo nhu cầu, `Restart=no`): `~/.local/share/herdview-operator/run.sh` mở **một cửa sổ 2 h** (server từ chối lifetime > 2 h theo thiết kế AGENTS.md), khởi cloudflared tunnel cùng cửa sổ, rồi `node server/operator-main.ts` với `HERDR_SOCKET_PATH=~/.config/herdr/herdr.sock` (Herdr TUI nhà), `HC_SOCKET=/run/user/1000/herdr-core/default.sock` (hc mặc định), origin chính xác `https://herdview.phuongnb.io.vn`, password `~/.config/herdview-operator/password` (0600, base64url 43 ký tự — không in vào log/spec), port 7847. Build operator từ `37892a86` → `~/.local/share/herdview-operator/dist`.
- **DNS**: bản ghi CNAME `herdview.phuongnb.io.vn` đang trỏ sang tunnel **VNC-Tunnel** (tàn dư vòng review trước → 404/1033); đã PATCH qua CF API sang `herdview-operator`. `herdview.phuongnb.io.vn` không nằm trong Hostinger DNS (NS ở Cloudflare).
- **Smoke public** (`~/.local/share/herdview-operator/smoke-public.mjs`): 200 trang login có CSP/HSTS/no-store; path khác không cookie → 401; sai mật khẩu/origin → 403; cookie `__Host-herdview_operator` `Secure; HttpOnly; SameSite=Strict; Max-Age≈2h`; `hello` scope **act**, backends `hc` + `tui` online, 9 pane TUI nhà; `machine.exec`/`layout.apply` → `operator_method_denied`; logout thu hồi socket + asset → 401.
- **Mở lại cửa sổ**: `systemctl --user start herdview-operator.service` (mỗi lần = 2 h mới); xem hạn trong `journalctl --user -u herdview-operator`. Chưa cấu hình Cloudflare Access (người vận hành bật); khi muốn **lưu trú liên tục** cần quyết định bỏ trần 2 h trong `server/operator.ts` (ranh giới AGENTS.md) — chưa làm.
- **Nghiệm thu máy thật (P1.1) đang chờ người vận hành** trên `https://herdview.phuongnb.io.vn/`: B11 copy (copy-on-release, Ctrl+C có selection, nút Copy ở pane hc) ở chế độ `line`; Keyboard mở draft; B06 IME (Safari replacement-text, Gboard sau Backspace); A05 fold + Original width, A15 History 5000 (kiểm `frame_too_large` nếu có), A18 pinch, A23 screen reader (VoiceOver/TalkBack đọc hàng terminal); F34 mic (chỉ act); S7a chip/peek/manifests; SW "Add to Home Screen".

## Phụ lục A — 139 hàng còn thiếu trong phạm vi, gán lát (tự sinh từ checklist; script kiểm 139/139 + 5 "Có")

> Cột *Herdview* dưới đây là **ảnh chụp lúc mở đặc tả (01/12 00:30)**; trạng thái hiện tại của từng hàng nằm ở checklist (`2026-11-30-herdview-ovis-feature-checklist.md`) và §7.

| ID | Herdview | Lát | Tính năng (rút gọn) / ghi chú |
|---|---|---|---|
| A01 | Một phần | S9 Chờ upstream/API | Hiện shell/TUI thật và gửi phím thô cùng pane — *TUI live stream — Herdr 0.9.5 chưa có stream (blocked)* |
| A02 | Chưa | S7 Chat (pha sau) | Đổi Chat ↔ Terminal tuỳ pane; khi chat không dùng được có **Keep Terminal**; lệnh terminal-only gửi  |
| A03 | Chưa | S7 Chat (pha sau) | Peek terminal trên chat rồi quay lại đúng vị trí đọc |
| A05 | Chưa | S2 Đọc mobile | Wrap lưới rộng để đọc trên mobile; bật lại Original width |
| A06 | Chưa | S9 Chờ upstream/API | Vẽ bằng lớp libghostty-vt, fallback xterm khi lớp vẽ không dùng được — *libghostty-vt — cân nhắc sau khi đo xterm DOM trên máy thật* |
| A07 | Một phần | S9 Chờ upstream/API | Vẽ vị trí/con trỏ từ terminal thật — *TUI chưa có vị trí con trỏ thật (hc đã có)* |
| A08 | Một phần | S9 Chờ upstream/API | Ghép redraw đồng bộ của ứng dụng (xterm 6 chờ cả frame, tối đa 1 s, như herdr đánh dấu) để không thấ — *frame-sync redraw — phía server (hỏi upstream, §13 bản đồ sâu)* |
| A09 | Chưa | S2 Đọc mobile | Hiển thị ảnh Kitty trong terminal — *`@xterm/addon-image` chính thức (MIT) — tùy chọn, sau A05* (01/12: bytes ảnh đã qua Gate nguyên vẹn từ 0.15.3, việc còn lại là render — xem `2026-12-01-herdview-images-through-gate.md`) |
| A10 | Chưa | S2 Đọc mobile | Hiển thị ảnh iTerm và Sixel — *như A09* |
| A11 | Chưa có lớp sửa riêng | S2 Đọc mobile | Làm nét box-drawing/block và sửa độ rộng glyph nhiều cell — *tùy chọn, đo trên máy thật* |
| A12 | Có (native) | Native 01/12 | Đồng bộ cuộn lịch sử với Herdr/native client — *wheel/Page qua `attach.scroll`, scrollback thật của Herdr; mirror/`read` vẫn cục bộ* |
| A13 | Một phần | S1 (đã apply) | Find trong lịch sử (Mod+Shift+F), số kết quả, trước/sau, highlight; **nhảy/cuộn trong find di chuyển |
| A14 | Bỏ có chủ đích | 01/12 | Jump to bottom khi đang ở trên lịch sử — *không có nút riêng; cuộn về cuối như terminal thật; snapshot mode chỉ giữ Back to live* |
| A15 | Một phần | S2 Đọc mobile | Đọc toàn bộ output qua chế độ riêng |
| A16 | Một phần | S3 Nhập mobile | Chuyển wheel/drag cho ứng dụng terminal hỗ trợ chuột (giữ Alt để cuộn nhanh hơn bằng trackpad); *native: Herdr tự mã hoá SGR chuột khi app bật mouse reporting*; drag |
| A17 | Chưa | S2 Đọc mobile | Touch fling và pacing wheel trên điện thoại |
| A18 | Chưa | S2 Đọc mobile | Pinch đổi font terminal |
| A19 | Một phần | S2 Đọc mobile | Chọn font terminal, line height và font cài trên thiết bị |
| A20 | Một phần | S2 Đọc mobile | Mở link HTTP(S) trong terminal |
| A22 | Một phần | S6 Nhiều máy | Nhường attach khi rời pane, gắn lại khi cần |
| A23 | Chưa nghiệm thu; Ovis cũng ghi nợ ở một số chế độ | S2 Đọc mobile | Screen-reader đọc hàng terminal và thông báo cập nhật |
| A24 | Chưa | S3 Nhập mobile | Tốc độ wheel 1×–10×, tối đa một wheel report cho mỗi sự kiện wheel |
| A25 | Một phần | S9 Chờ upstream/API | Terminal "mirror" khi herdr không attach được (Windows, PC không có attach): bridge đọc màn hình vài — *mirror cho pane hc không attach được — thiết kế bridge đọc màn hình, chưa có API* |
| A26 | Chưa | S9 Chờ upstream/API | Trả lời query của chương trình (vị trí con trỏ, mode report) từ terminal web vào hc như input tự độn — *trả lời cursor query từ web vào hc — API check `terminal.*` trước* |
| A27 | Chưa | S2 Đọc mobile | Chọn hình dạng con trỏ terminal (block/bar/underline) và có nháy không, cho mọi pane; chương trình t — *hc có cursor thật; TUI chỉ ước lượng* |
| B01 | Một phần | S3 Nhập mobile | Hàng phím nhanh cuộn ngang: Esc, Tab, Ctrl, Enter, mũi tên |
| B02 | Chưa | S3 Nhập mobile | Sửa thứ tự/phím của KeyBar và xem trước |
| B03 | Chưa | S3 Nhập mobile | Modifier giữ một lần hoặc khoá nhiều lần |
| B04 | Chưa | S3 Nhập mobile | Pad mũi tên, giữ để lặp phím di chuyển/sửa |
| B05 | Một phần | S3 Nhập mobile | Mở/ẩn bàn phím điện thoại theo thao tác có chủ ý |
| B06 | Một phần | S3 Nhập mobile | Giữ preedit, phân biệt Enter chốt IME với Enter gửi |
| B07 | Chưa | S3 Nhập mobile | Nhập nhanh trước khi pane mới attach xong |
| B10 | Một phần | S3 Nhập mobile | Trả lại/giữ input chưa gửi, xem lại sau đứt kết nối |
| B11 | Một phần | S3 Nhập mobile | Copy selection khi buông drag (tôn trọng `[ui] copy_on_select` của herdr), Ctrl+C copy thay vì inter |
| B12 | Chưa | S3 Nhập mobile | Đưa đoạn selection vào composer dưới dạng trích dẫn, chưa gửi |
| B13 | Chưa | S3 Nhập mobile | OSC 52 clipboard có cổng gesture |
| B14 | Chưa | S3 Nhập mobile | Paste đường dẫn thư mục hoặc chèn file từ picker |
| B15 | Chưa | S3 Nhập mobile | Chế độ nhập che bí mật trong terminal |
| B16 | Chưa chuyển binding Herdr thành action web riêng | S3 Nhập mobile | Điều hướng bằng prefix/phím Herdr |
| B17 | Một phần | S3 Nhập mobile | Ghi/chỉnh/tắt shortcut và cảnh báo xung đột OS/trình duyệt; mặc định Mod+Shift+K/J/E/B/O/↑↓/PageUp↓/ |
| B18 | Có cho host đang nối; không đa PC | S6 Nhiều máy | Command palette tìm pane (theo PC/workspace/nhánh/tab/tiêu đề/loại agent, Recent nhớ PC), tìm Settin |
| B19 | Chưa | S3 Nhập mobile | Giữ màn hình sáng khi tương tác terminal |
| B21 | Một phần | S3 Nhập mobile | Chọn chế độ nhập terminal: input line hay gõ thẳng, `Auto` theo thiết bị (desktop và phone từ 0.4.9  |
| C04 | Chưa | S5 Workbench/layout | Duyệt/chọn thư mục và tạo thư mục mới trong trình duyệt |
| C05 | Chưa | S5 Workbench/layout | Chọn thư mục gần đây |
| C07 | Một phần | S5 Workbench/layout | Kéo divider để đổi tỉ lệ split trong layout thật |
| C08 | Một phần | S5 Workbench/layout | Đổi tên workspace/tab/pane |
| C09 | Một phần | S5 Workbench/layout | Đóng pane/tab/workspace, hỏi lại theo ngữ cảnh |
| C11 | Chưa | S5 Workbench/layout | Kéo/long-press hoặc phím để sắp lại workspace |
| C12 | Một phần | S5 Workbench/layout | Sắp thứ tự tab, xử lý overflow và cuộn dải tab |
| C13 | Chưa có UI | S5 Workbench/layout | Kéo/move pane, xem preview drop |
| C14 | Chưa có UI tương ứng | S5 Workbench/layout | Swap/zoom pane |
| C15 | Chưa | S5 Workbench/layout | Khoá pane hoặc mute thông báo riêng từng pane |
| C16 | Chưa | S5 Workbench/layout | Nhóm worktree theo repository |
| C17 | Chưa | S5 Workbench/layout | Chọn nhánh và tạo/mở worktree từ UI |
| C18 | Chưa | S5 Workbench/layout | Lịch sử phiên, Resume phiên cũ |
| C19 | Chưa | S4 Agents/Needs You | Thống kê phiên/thời gian turn |
| C20 | Chưa | S5 Workbench/layout | Đánh dấu NOT RESTORED và hiện lý do của herdr cho pane không khôi phục được sau restart |
| C21 | Chưa | S5 Workbench/layout | Di chuyển tab sang workspace khác (`tab/move`, `tab/move-to-workspace`); kéo tab một pane lên hàng w |
| C22 | Chưa | S5 Workbench/layout | Mỗi cửa sổ mở lại đúng pane của nó sau reload; cửa sổ mới mở pane dùng cuối |
| D02 | Chưa có UI chỉnh | S5 Workbench/layout | Ghim workspace/agent vào sidebar (thẻ Pinned, kéo/Alt+↑↓ sắp trong thẻ; **Lock agent** trên agent đã |
| D03 | Chưa | S5 Workbench/layout | Peek pane từ sidebar |
| D04 | Một phần | S8 Vỏ app | Đổi rộng sidebar, chia và thay tỉ lệ vùng PCs/Agents |
| D05 | Một phần | S5 Workbench/layout | Side-by-side và pane canvas theo tab |
| D07 | Một phần | S6 Nhiều máy | Chỉ báo trạng thái nối và đường đi hiện tại |
| D08 | Một phần | S8 Vỏ app | Drawer/sheet mobile, Back theo từng lớp và safe area |
| D10 | Chưa có tương đương | S8 Vỏ app | Trang lỗi render và retry |
| D11 | Một phần | S8 Vỏ app | Contrast/motion/focus/ARIA và thông báo chữ cho screen reader |
| D12 | Chưa | S8 Vỏ app | Deep link tới pane hoặc trang cài đặt cụ thể |
| D13 | Chưa | S5 Workbench/layout | Hàng workspace hiện nhánh git ở dòng hai; worktree treo dưới repo bằng nhánh cây; đọc nhánh theo lô  |
| D14 | Chưa | S5 Workbench/layout | Thanh trạng thái desktop dưới pane: PC › workspace › nhánh, đường kết nối, số phiên chờ; PC load có  |
| D15 | Chưa | S5 Workbench/layout | Quan hệ với cửa sổ herdr TUI: Separate / Use alongside / Follow its focus — *API check follow-focus của cửa sổ TUI* |
| D16 | Chưa | S5 Workbench/layout | Tách "workspaces nền" (tool đánh dấu `role=background`) ra khỏi danh sách thường trên thiết bị này |
| D17 | Một phần | S5 Workbench/layout | Hiện agent dưới workspace tương ứng trong danh sách PCs (cây agent trong sidebar) |
| E01 | Một phần | S6 Nhiều máy | Roster nhiều PC và workspace từ các PC đang nối |
| E02 | Một phần | S6 Nhiều máy | Trạng thái máy online/offline và thao tác kiểm lại |
| E03 | Chưa | S6 Nhiều máy | Chọn đúng pane/workspace xuyên PC từ palette, có Recent |
| E04 | Một phần | S8 Vỏ app | Thêm/kết nối PC có địa chỉ trực tiếp qua LAN/HTTPS |
| E05 | Chưa có discovery riêng | S6 Nhiều máy | Tìm PC trên Tailscale và kết nối đường trực tiếp |
| E06 | Chưa | S6 Nhiều máy | Cấu hình/thêm máy SSH và xác nhận host identity |
| E08 | Một phần | S6 Nhiều máy | Chọn phiên Herdr tìm thấy trên máy hoặc **Start a new herdr here**; tìm hc theo `OVIS_HC_BIN` → thư  |
| E09 | Chưa | S6 Nhiều máy | Ẩn/hiện và sắp máy ở sidebar |
| E10 | Chưa | S6 Nhiều máy | CPU/RAM/disk của PC được chọn trong status bar, đọc mỗi 5 s khi trang hiển thị; **machine hc không h |
| E11 | Một phần | S6 Nhiều máy | Cho biết PC đang nối bằng direct, relay hoặc đường khác |
| E13 | Chưa | S6 Nhiều máy | Chuyển runtime Herdr ↔ herdr-core (một server một runtime, confirm "Show herdr TUI's terminals?") ho |
| E15 | Một phần | S6 Nhiều máy | Health/diagnostics/connection trace; `HERDR_RPC_COUNT=1` ghi số RPC tới herdr theo method khi server |
| E17 | Một phần | S5 Workbench/layout | Gate thao tác theo runtime: trên hc không có rename/move/split/zoom/resize/worktree; layout ghi thàn — *API check từng method rồi mới đủ danh sách* |
| F01 | Một phần | S4 Agents/Needs You | Roster agent với trạng thái chạy/chờ/xong/sẵn sàng; chỉ báo trạng thái Classic/Dots/Symbols; `herdr. |
| F02 | Một phần | S4 Agents/Needs You | Hiện thời gian ở trạng thái, nhóm/sắp agent theo trạng thái hoặc hoạt động |
| F03 | Một phần | S4 Agents/Needs You | Inbox đa pane, ưu tiên việc đang chờ |
| F04 | Chưa | S7 Chat (pha sau) | Hiện approval có lựa chọn và kiểm nó còn hiện hành trước khi trả lời |
| F05 | Chưa có hợp đồng card | S7 Chat (pha sau) | Câu hỏi một/nhiều bước, chọn plan và trả lời từ card |
| F06 | Chưa | S7 Chat (pha sau) | Đọc transcript gốc theo agent và quay về terminal nếu không hỗ trợ; bảng **Supported agents** 20 dòn |
| F07 | Chưa | S7 Chat (pha sau) | Timeline chat và giữ vị trí cuộn khi đọc lại |
| F08 | Chưa | S7 Chat (pha sau) | Tìm hội thoại cũ (kể cả trang trước, mới nhất trước, không highlight, bỏ tool output/thinking), mở đ |
| F09 | Chưa | S7 Chat (pha sau) | Minimap nhảy giữa các lượt đã gửi |
| F10 | Chưa có renderer chat | S7 Chat (pha sau) | Markdown, code/table, KaTeX, Mermaid và outline |
| F11 | Chưa | S7 Chat (pha sau) | Mở ảnh trong chat/tool row: zoom, pan, copy, download |
| F12 | Chưa | S7 Chat (pha sau) | Copy câu trả lời dưới dạng Markdown/plain text |
| F13 | Chưa | S7 Chat (pha sau) | Gộp lệnh, edit, tool output và progress thành block theo turn |
| F14 | Chưa | S7 Chat (pha sau) | Plan/todo có tiến độ theo bước |
| F15 | Chưa trong Herdview | S4 Agents/Needs You | Xem background task/subagent và kết quả khi kết thúc — *API check vòng đời task/subagent (`agents[]` của snapshot) trước* |
| F16 | Một phần | S7 Chat (pha sau) | Composer có slash-command/skills và `@` file mention; đính kèm theo đường dẫn tới 32 MB; draft theo  |
| F17 | Chưa | S7 Chat (pha sau) | Đính kèm file hoặc ảnh trong composer |
| F18 | Chưa | S7 Chat (pha sau) | Accept gợi ý prompt vào draft, không gửi tự động |
| F19 | Chưa | S7 Chat (pha sau) | Quick replies cấu hình theo thiết bị |
| F20 | Chưa cho chat | S4 Agents/Needs You | Bubble chờ xác nhận sau Send, không lẫn với text đã vào transcript |
| F21 | Chưa | S4 Agents/Needs You | Gửi ở turn sau, Send now hoặc Discard, không gửi trùng |
| F22 | Một phần | S4 Agents/Needs You | Stop/steer agent đang chạy theo capability |
| F23 | Chưa | S7 Chat (pha sau) | Comment/trích dẫn trên câu trả lời |
| F24 | Chưa | S7 Chat (pha sau) | Mở OMP side conversation |
| F25 | Chưa | S7 Chat (pha sau) | Duyệt artifact/đồ thị agent |
| F26 | Chưa có wizard agent; tạo terminal/workspace đã có | S7 Chat (pha sau) | Chọn agent, folder, model/mode khi tạo phiên |
| F27 | Chưa có UI/contract; không tự cài CLI | S7 Chat (pha sau) | Phát hiện agent đã cài và hướng dẫn cài, đăng nhập, cấu hình riêng agent |
| F28 | Một phần | S4 Agents/Needs You | Cảnh báo in-app khi agent chờ/xong/pane kết thúc và lọc loại |
| F29 | Chưa | S4 Agents/Needs You | Âm thanh và webhook alert tùy chọn (preset ntfy/Slack/Discord/Telegram bot token/JSON tuỳ chọn) — *webhook/ntfy đi ra từ trình duyệt phải đúng CSP `connect-src`; âm thanh là local* |
| F30 | Chưa có UI/worker Herdview; Gate có nền push riêng | S8 Vỏ app | Push khi app đã đóng, kiểm trạng thái push |
| F31 | Chưa | S7 Chat (pha sau) | Xem quota, cửa sổ reset và nguồn của số liệu |
| F33 | Chưa | S7 Chat (pha sau) | Đọc quota đã ghi từ agent/status line, đánh dấu số cũ |
| F34 | Chưa | S7 Chat (pha sau) | Dictation vào draft bằng trình duyệt hoặc dịch vụ, không tự gửi |
| F35 | Chưa | S7 Chat (pha sau) | Memory theo project |
| F36 | Chưa | S7 Chat (pha sau) | Thẻ `/effort` chọn mức effort (low → max) cho phiên hiện tại |
| F37 | Chưa | S7 Chat (pha sau) | Mục tiêu (goal) OmO hiện trên turn kèm trạng thái |
| F38 | Chưa | S7 Chat (pha sau) | Context ring / `% left` / `k used` (cả trên hàng agent, key `sidebarContext`), reasoning effort, mod |
| F39 | Chưa | S7 Chat (pha sau) | Lệnh terminal gửi từ Chat: `/` menu có nhóm "Terminal commands" mang badge Terminal, kết quả theo ho |
| F40 | Chưa | S4 Agents/Needs You | Thẻ teammate (Claude agent team) và agent con (ACP) nằm dưới agent cha trong sidebar |
| F41 | Chưa | S4 Agents/Needs You | Trạng thái đã đọc/seen đồng bộ giữa các thiết bị cùng server; read receipts; mở agent xong ở một bro |
| G12 | Chưa | S8 Vỏ app | Hiện favicon dự án để nhận diện workspace |
| H02 | Một phần | S8 Vỏ app | Danh sách PC của account và mở PC đã dùng gần đây |
| H05 | Một phần | S8 Vỏ app | Quản lý/gỡ thiết bị và PC; cảnh báo “It's me/Not me” |
| I01 | Chưa | S8 Vỏ app | Cài web app từ PWA và hướng dẫn thêm vào Home Screen |
| I02 | Chưa | S8 Vỏ app | Service worker cập nhật shell/cache và phục hồi tải lỗi |
| I03 | Chưa có Settings tổng | S8 Vỏ app | Settings theo trang, tìm xuyên mục, điều hướng Back |
| I04 | Chưa có i18n của app | S8 Vỏ app | Tiếng Anh/Hàn/Nhật/Trung giản thể |
| I05 | Một phần | S8 Vỏ app | Theme hệ thống/sáng/tối, chọn cặp theme và import bảng màu |
| I06 | Một phần | S8 Vỏ app | Density, font/size interface/chat/terminal và tùy chỉnh composer |
| I07 | Chưa | S8 Vỏ app | Đồng bộ một số preferences giữa thiết bị |
| I08 | Chưa | S8 Vỏ app | Setup guide nhiều bước và gợi ý lần đầu |
| I13 | Chưa đo | S8 Vỏ app | Nén Brotli/gzip cho JS/CSS/JSON, code-splitting, mở app trên ít dữ liệu hơn |

### Đã có ở Herdview nhưng khác cách làm của Ovis (không tính là "còn thiếu")

| ID | Herdview | Tính năng |
|---|---|---|
| A04 | Có ở mirror TUI; hc attach tương tác có fit/resize | Giữ lưới gốc khi xem từ client hẹp |
| A21 | Có với polling TUI | Ngừng đọc nền khi tab ẩn, bắt lại khi hiện |
| B20 | Có scope `read`; không đồng nghĩa parity lease của Ovis | Chế độ quan sát: không gửi phím hoặc chiếm lưới/tương tác |
| C06 | Có split tạo pane; pane web không thay lưới thật | Split ngang/dọc và mô tả bố cục split |
| E14 | Có cho một host; không replay write | Kết nối lại và nạp inventory đã xác nhận của host |

## Phụ lục B — Liên kết

- Review và fix roster: [`2026-11-30-herdview-roster-sdd.md`](2026-11-30-herdview-roster-sdd.md) (mục Review & fix).
- Nhật ký chung: [`2026-11-30-herdview-ovis-learning-sdd.md`](2026-11-30-herdview-ovis-learning-sdd.md) §9.
- Test mới: `herdview/test/find.test.ts`, `herdview/test/ui/terminal-find-firefox.mjs`; sửa: `test/session.test.ts`, `test/roster.test.ts`, `test/ui/roster-firefox.mjs`.
