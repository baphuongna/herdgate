# S6 — Explorer E4 (dời pane sang tab khác) rồi E3 (đóng: nói rõ lan, chọn sibling)

Một câu: Thư mục Explorer hiện chỉ cho dời pane **cạnh một sibling trong cùng tab** (C13). Herdr đã nhận
`pane.move` sang **tab khác** (không cần `target_pane_id`), **tab mới**, **workspace mới** — nhưng UI chưa lộ. Lát này: **E4** =
trong dialog "Dời sang cạnh" thêm nhóm đích "Tab khác trong cùng workspace" + "Tab mới"; **E3** = khi đóng, câu hỏi nói rõ
lan (pane cuối tab → tab cũng đóng; đóng tab → N pane) và sau khi đóng, thư mục **tự chọn sibling** (pane khác cùng tab, không
thì hàng cha) thay vì rơi về gốc. Thứ tự: **E4 trước, E3 sau** (cùng một file `WorkspaceTree.tsx`, làm lần lượt).

Nguồn thiết kế: `docs/specs/2026-12-01-herdview-explorer-redesign.md` (mục E3/E4), `docs/specs/2026-12-01-herdview-ux-analysis-r2.md`
§5 r2-D; luật tavrix `04-decisions.md` (D-kit: chỉ dùng component kit; một Picker/Dialog cho mọi lựa chọn).

## Đo thật đã làm bởi Cha [Đ] (09/12, HEAD `3e967028`)

- Herdr `PaneMoveDestination` (`/home/bom/source/my-herdr/source-refs/herdr/src/api/schema/panes.rs:58–79`), `rename_all =
  "snake_case"`, `type` là tag: `{ type: "tab", tab_id, target_pane_id?, split, ratio? }` (`:60–67`), `{ type: "new_tab",
  workspace_id?, label? }` (`:69–73`), `{ type: "new_workspace", label?, tab_label? }` (`:75–79`). `PaneMoveParams { pane_id,
  destination, focus }` (`:50–55`). `PaneMoveResult { changed, reason?, previous_pane_id, previous_workspace_id,
  previous_tab_id, pane, source_layout?, target_layout }` (`:486–497`); `PaneMoveReason = SameTab | ZoomedTab` (`:510–513`) —
  **khi `changed:false` có `reason`** (tab đang zoom thì không dời được). Đây là source tham chiếu herdr (chỉ để đọc; **không sửa**).
- Cổng có sẵn: `herdview/src/lib/client/session.ts:1195–1205` `moveTuiPane(paneId, targetPaneId, split)` — tự suy `tab_id` từ
  terminal đích và **bắt buộc `target_pane_id`**, `focus: false`, rồi `#refreshBackend("tui")` khi generation còn nguyên.
  `:1207` `swapTuiPanes`. Phép `pane.move` đã được khai báo ở `src/components/workbench/availability.ts:17/:57`
  (`backend: "tui", write: true`) — **không cần thêm op mới**.
- UI hiện tại: `src/components/WorkspaceTree.tsx:277` `moveSource`; `:784–785` `movers` = terminal `tui` **cùng `tabId`, khác id**
  → một tab một pane thì `movers.length === 0` → chỉ hiện `explorer.moveBesideEmpty` (`:1138`). Dialog dời `:1127–1162`
  (`Dialog size="sm"`, mỗi đích 2 nút right/down → `session.moveTuiPane`). Key i18n có: `explorer.moveBeside`,
  `moveBesideEmpty`, `moveBesideTitle`, `besideRight`, `belowDown`.
- Đóng pane: `AlertDialog` `:1031–1058`, mô tả `explorer.closeDesc` = "Closing {pane} will stop its running processes."
  (`src/lib/i18n.ts:900`) — **không nói pane cuối tab kéo tab theo**; xác nhận = `mutate("close pane", …)` rồi thôi — **không
  chọn lại gì**. Đóng tab/space: dialog `:1098` (`explorer.closeTabQuestion` `:903`, `closeSpaceQuestion`), mô tả là tên cấp.
  Đổi tên pane/tab/space đã giữ **đích theo id** (`withLiveTerminal`, `levelRename` `:1059–1075`).
- Suite liên quan: `test/ui/explorer-activity-firefox.mjs` (manifest `explorer-activity`, fixture fake, desktop+phone),
  `test/ui/s5-workbench-firefox.mjs`, `test/ui/workbench-firefox.mjs`. Đơn vị: `test/terminal-workbench.test.ts`,
  `test/s5-workbench.test.ts`. Mẫu fixture TUI: `test/fixtures/tui-snapshot.ts`, `test/fixtures/fake-herdr.mjs`.
- Baseline [Đ]: herdview unit **1255 = 1254/0/1**; `tsc` 0; `verify` đầy đủ **41/0/0/0/3**.

## Luật

1. **Không op mới, không parser mới**: đích đi qua `rpc("tui","pane.move", …)` có sẵn; `tui-terminal.ts` không đọc trường nào
   ngoài `changed`/`reason` đã có trong `PaneMoveResult` (nếu hiện bỏ qua `reason` thì đọc thêm, fail-closed: `changed:false`
   → **không** hiện "đã dời", hiện lý do).
2. **Một thao tác = một RPC**; sau đó đúng một `#refreshBackend("tui")` như hàm hiện tại. Không optimistic UI.
3. **Đích theo id, không theo vị trí**: dialog giữ `moveSource` (Terminal) và tab đích theo `tabId`; nếu lúc xác nhận tab đích
   không còn trong `terminals` → lỗi `dialogError` (role="alert"), không gửi RPC.
4. Kit only: `Dialog`/`AlertDialog`/`Button`/`Row` của `components/kit`; mục đích **≥ 44 px** trên coarse (đường `_pick`
   của kit nếu dùng Row), `aria-label` cho nút chỉ có ký hiệu; i18n **en + vi** đủ, không chuỗi cứng.
5. `focus: false` giữ như hiện tại (người đọc không bị giật); nếu `changed:false` → thông báo lý do (`SameTab`/`ZoomedTab`
   thành câu người đọc được), không throw.
6. Đọc fixture, không invent: fixture TUI trong test phải sinh trạng thái **2 tab trong 1 workspace** để có đích; nếu fixture
   chưa hỗ trợ `pane.move` sang tab khác thì mở rộng fixture **theo schema ở trên** (kiểm `tui-terminal.ts` đọc lại gì).

## Bước 1 (E4) — hẹp, làm trước

- Thêm `session.moveTuiPaneToTab(paneId, tabId | null /* null = tab mới trong workspace của pane */, …)` (hoặc mở rộng
  `moveTuiPane` bằng tham số tuỳ chọn — chọn cách ít đổi chữ ký nhất; nêu rõ trong CANDIDATE).
- Dialog dời (`:1127`): giữ nhóm "cạnh sibling" hiện tại; thêm nhóm **"Sang tab khác"**: mỗi tab khác của cùng workspace
  (tên tab, số pane) → một nút "Dời vào" (append: `{ type:"tab", tab_id, split:"right" }` không `target_pane_id`); và một nút
  **"Tab mới"** (`{ type:"new_tab", workspace_id }`). Tab đang zoom → vẫn cho bấm, Herdr trả `reason`, hiển thị.
  Khi `movers.length === 0` **vẫn** hiện nhóm tab khác nếu có ≥ 1 tab khác hoặc "Tab mới" luôn có.
- Test đơn vị: (a) RPC đúng dạng đích (append / new_tab) — đọc lại bằng parser thật nếu có; (b) tab đích biến mất trước xác
  nhận → không RPC + alert; (c) `changed:false, reason:"zoomed_tab"` → không refresh? (giữ refresh một lần như luật 2) + câu
  lý do. Mutants ≥ 6 (bỏ guard id, bỏ nhóm tab, đổi `type`, …).
- UI: mở rộng `explorer-activity-firefox.mjs` (hoặc suite mới trong `manifest.json`, fixture fake): 2 tab; mở menu pane →
  "Dời sang cạnh" → thấy nhóm tab khác + "Tab mới"; bấm → fixture nhận **đúng 1 RPC** `pane.move` với đích không có
  `target_pane_id`; đóng dialog trả focus về nút đã mở (law focus-return có sẵn trong Dialog). Chạy ở desktop 1440 + phone 390.

## Bước 2 (E3) — sau khi bước 1 được chấp nhận

- Đóng pane: nếu pane là **pane cuối của tab** → mô tả thêm câu "Tab … cũng đóng." (key mới, en+vi). Đóng tab với N pane → mô tả
  "N pane trong tab sẽ đóng." (N đếm từ `terminals`, không từ text).
- Sau khi đóng thành công pane: chọn **sibling cùng tab** (ưu tiên pane liền kề theo thứ tự hiện có), không thì hàng tab/space
  cha; sau khi đóng tab: chọn tab kế tiếp trong workspace, không thì workspace. Dùng đúng cơ chế chọn mà Explorer/App đang có
  (**đo trước**: prop/hook nào đang set selection — nêu `file:dòng` trong CANDIDATE; không tự chế state mới nếu đã có).
  Nếu Herdr tự dời focus trong TUI (không đồng bộ với thư mục) → chỉ chọn trong thư mục, **không** gửi focus RPC.
- Test: đơn vị cho hàm chọn sibling (pure, tách khỏi component); UI: đóng pane cuối tab → câu mô tả có tên tab; sau đóng, hàng
  sibling có `aria-selected`/trạng thái chọn; hủy → focus về nút đã mở. Mutants ≥ 4.

## Cách làm (bắt buộc)

- Mỗi turn **một bước hẹp** (C42): turn 1 chỉ đọc ≤ 6 file liên quan + nêu kế hoạch 5–8 dòng trong CANDIDATE rồi **dừng**; turn 2
  viết bước 1 + test; turn 3 chạy test; turn 4 (sau khi Cha nhận) làm bước 2. **Không** đọc lan sang 10+ file trước khi viết
  (C48). Không chạy `npm run build` vào `herdview/dist` của repo chính — build/verify dùng `--out /tmp/s6-e3e4/…` (C34).
- Chỉ sửa trong phạm vi: `herdview/src/components/WorkspaceTree.tsx`, `herdview/src/lib/client/session.ts`,
  `herdview/src/lib/i18n.ts`, `herdview/src/lib/i18n.vi.ts`, `herdview/test/**`, fixture nếu cần, `test/ui/manifest.json`.
  Ngoài phạm vi → ghi `GAP`, không tự sửa.
- Chạy (từ `herdview/`, env sạch): `npx tsc --noEmit -p .`; `npx vitest run test/<file>`; suite UI:
  `node test/ui/<suite>.mjs /tmp/s6-e3e4/web` sau `npx vite build --outDir /tmp/s6-e3e4/web` (đọc `test/ui/firefox.mjs`
  để biết cách nhận thư mục build). Mọi số trong báo cáo phải là số **đo được**, kèm lệnh.
- Báo cáo cuối mỗi turn: `STATUS <done|blocked|ask> — <1 dòng>`; cuối cùng: CANDIDATE sha chưa commit (không commit/push/deploy),
  danh sách `file:dòng` cho mỗi thay đổi, test đỏ→xanh, mutants, ảnh chụp 1440 + 390 vào `/tmp/s6-e3e4/shots/`, và
  **những gì chưa kiểm**. Gặp lỗi ngoài phạm vi: ghi `GAP <file:dòng> — <hiện tượng>`, tiếp tục phần khác.
