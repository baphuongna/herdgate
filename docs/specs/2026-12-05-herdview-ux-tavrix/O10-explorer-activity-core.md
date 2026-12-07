# O10 — Explorer: sắp xếp Space theo hoạt động của agent, mỗi máy 10 Space + "More" (hợp đồng)

Chủ repo quyết 07/12 22:50 (sau O8-3f): *"điều chỉnh tree view, sắp xếp theo spaces mới nhất có agent hoạt động gần nhất
đến xa nhất, mỗi machine chỉ nên hiển thị 10 spaces, còn hiển thị thêm thì làm lazy load button + more."* Lát cắt
**O10-1** (một worker, chỉ `herdview/src/**` + test; không đổi protocol/RPC, không đụng backend/Gate).

## §0. Hiện trạng [Đ] (đo 07/12 22:42–22:43, Herdr 0.9.5, `herdr api snapshot --json` của session đang chạy)

- Snapshot **không có mốc thời gian** cho hoạt động: `agents[]` có `agent_status`, `state_change_seq`, `completion_seq`,
  `revision`, `terminal_title`, `tokens` (không có trường nào `*_at`); `workspaces[]` chỉ có `agent_status` tổng hợp,
  `pane_count`, `tab_count`, `number`, `focused`. Hai snapshot cách 45 s trong lúc một agent đang `working`: **không
  trường nào của record agent thay đổi** (`state_change_seq` 456, `revision` 2 ở cả hai lần).
- `state_change_seq` là bộ đếm đơn điệu **theo session Herdr** (`actions.rs:2879–2881`: tăng 1 mỗi lần trạng thái agent
  đổi; `mod.rs:614` reset về 0 khi server khởi động) → so được **các Space trong cùng một máy/session**, không so được
  giữa các máy, không biết "bao lâu trước".
- Thứ tự Space hôm nay trong `herdview/src/components/WorkspaceTree.tsx:737–746`: `decorate` → `orderWithPins` (D02 ghim
  trước) → `applyOrder(savedOrder)` (C11 thứ tự kéo-thả đã lưu theo thiết bị, `PREFS.workspaceOrder` `:269`) →
  `groupByRepository` (C16) → `splitBackground` (D16 nhánh riêng cho Space nền). Cây vẽ **mọi** hàng: 1 004 treeitem
  với 4 host × 250 pane (O8-3f), không ảo hoá. Mỗi máy (hàng `x4-machine-row`) có một `WorkspaceTree` riêng.

## §1. Định nghĩa

- **Máy** = một thực thể `WorkspaceTree` (một `useHost()`); mọi luật dưới đây áp **trong** một máy.
- **Khóa hoạt động của Space** `activityKey(space)` = **max `state_change_seq`** trên các agent (`snapshot.agents[]`)
  có `workspace_id` của Space; Space không có agent → 0. Lớn hơn = hoạt động gần hơn (cùng session). `completion_seq`
  không dùng (nguồn không rõ trong source refs; một lần hoàn tất cũng là một lần đổi trạng thái nên đã nằm trong
  `state_change_seq`).
- **Đang hoạt động** `activeNow(space)` = có agent với `statusOf(agent).state` ∈ {`working`, `blocked`} (`model.ts:11–16`
  định nghĩa `Status.state`; `statusOf` `:53` đọc `state`/`agent_status`).
- **Thứ tự mới** (thay `applyOrder(savedOrder)` ở vị trí hiện tại, sau ghim D02, trước C16/D16):
  1. Space đang hoạt động, theo `activityKey` giảm dần;
  2. Space không hoạt động, theo `activityKey` giảm dần;
  3. hoà → thứ tự đã lưu C11 → `number`.
  Ghim (D02) vẫn đứng đầu như hôm nay; nhánh Space nền (D16) dùng cùng luật bên trong; gộp theo kho (C16) nhận danh
  sách **đã sắp theo hoạt động**.
- **Giới hạn 10**: sau khi sắp (trước C16), một máy chỉ **vẽ** 10 Space đầu; phần còn lại nằm sau nút
  **"More {n}"** / vi **"Thêm {n}"** (một hàng-nút trong cùng danh sách: `role="button"`, `aria-expanded`, tab tới
  được, Enter/Space bật); bấm thì vẽ các hàng còn lại (lazy — chưa bấm chưa có DOM) và nút thành "Less"/"Thu gọn".
  Trạng thái mở **không** lưu qua lần tải. Space ghim tính trong 10. Máy có ≤ 10 Space: **không có nút, khung hình
  không đổi** (frame-diff bằng 0 ở mọi suite hiện có đi tới Explorer — điều kiện nhận).
- Không hiển thị "bao lâu trước" trong lát này (không có mốc thời gian ở §0); tooltip của Space có thể ghi
  `activityKey`? **Không** — không lộ số nội bộ. Cột "đang hoạt động" đã có glyph trạng thái (`SpaceBadge`).

## §2. Dữ liệu & nơi nối

- `activityKey`/`activeNow` đọc từ snapshot thô đã có (`session.ts:862` là nơi snapshot được áp, `tuiRaw` chứa
  `result.snapshot.agents[]`); thêm hàm thuần trong `herdview/src/lib/model.ts` (vd `spaceActivityOf(snapshot)`) trả
  `Map<workspaceId, { key, active }>` — kèm test. Thêm trường `stateChangeSeq` vào model agent/tab/workspace nếu cần,
  nhưng **không** thêm RPC, **không** đổi envelope.
- Thứ tự là hàm thuần trong `WorkspaceTree.tsx` (hoặc `lib/client/explorer-model.ts`): `orderSpaces(nodes, { pinned,
  activity, savedOrder })` → test đơn vị với snapshot giả (`test/fixtures/tui-snapshot.ts`).
- Nút More là component nhỏ trong `components/explorer/` (hoặc cùng file), class trong `styles/explorer4.css`/s5.

## §3. i18n · a11y · điện thoại

- Khóa `explorer.moreSpaces` (en "More {n}", vi "Thêm {n}"), `explorer.fewerSpaces` (en "Less", vi "Thu gọn"),
  `explorer.moreSpacesAria` (en "Show {n} more spaces", vi "Hiện thêm {n} space") — cả `i18n.ts` lẫn `i18n.vi.ts`;
  test i18n hiện có đòi hai bảng khoá khớp.
- Nút nằm trong luồng tab, kích thước chạm ≥ 40 px ở `compact`, không che hàng cuối; drawer điện thoại cuộn được.

## §4. Kiểm chứng (bắt buộc trong reply)

1. Unit: `space-activity` (khóa hoạt động, activeNow, sắp xếp, hoà, ghim, nền), `explorer-order` (10 + More: 9 Space
   → không nút; 11 → 10 + "More 1"; bấm → 11 hàng + "Less"; thu gọn → 10).
2. Suite Firefox mới `test/ui/explorer-activity-firefox.mjs` (manifest `explorer-activity`, desktop + phone): fixture
   12 Space, trạng thái agent đặt được; kiểm: 10 hàng + nút; bấm → 12; đổi trạng thái một Space của máy → nó lên đầu
   nhóm "đang hoạt động" mà không tải lại trang; **không** có request RPC mới (đếm RPC như `s6-rpc-count`).
3. Chạy lại **mọi** suite đi tới Explorer (`grep -l "WorkspaceTree\|x4-explorer\|s5-tree" test/ui/*.mjs`) và
   `verify --only ux-frame,fit,s5-workbench,fleet,explorer-activity`: tất cả xanh; frame-diff vùng Explorer ở các
   suite cũ **bằng 0** (≤ 10 Space).
4. Không đổi `herdview/dist` của checkout (build ra `/tmp/…`, C34); mọi lệnh có `timeout`; env sạch (C25).

## §5. Ngoài phạm vi

Ảo hoá cây (O8-3f A1 hướng c), local echo (A1/4c — lát khác), thay đổi thứ tự giữa các máy, "hoạt động bao lâu
trước", lưu trạng thái More. Mở lại quyết định khi: Herdr thêm mốc thời gian vào snapshot (lúc đó `activityKey` đổi
sang thời gian thật, cùng luật sắp).

## §4. O10-1 xong (Cha nghiệm thu 08/12 01:37 — `48849dcf`, worker `63fe4807`, 2 vòng: need evidence → accept)

| Mục | Kết quả [Đ] |
|---|---|
| `lib/model.ts` | `SpaceActivity {key, active}`; `spaceActivityOf(raw)`: khóa = max `state_change_seq` trong Space; active = `statusOf(agent).state ∈ {working, blocked}`. |
| `client/session.ts` | `state.spaceActivity` tính từ `tuiRaw` mỗi snapshot (cùng lượt làm mới sau `pane.agent_status_changed`, một `session.snapshot`, không RPC mới); TUI backend mất (`tuiGone`) → rỗng. |
| `client/explorer-model.ts` | `orderSpaces`: ghim (D02) → active → khóa giảm → C11 `savedOrder` → `number`; `limitSpaces`: `SPACE_LIMIT = 10`, hàng không phải Space không chiếm slot, ghim tính vào 10. |
| `WorkspaceTree.tsx` | cửa sổ 10 lấy **trước** C16/D16; `moreSpacesOpen` là state React-local (không lưu); `collapsedIds` giữ nếp gấp của Space sau More; nút `MoreSpaces` (`role="button"`, `aria-expanded`, `aria-description`) cạnh cây ARIA, cùng vùng cuộn; i18n en+vi `explorer.moreSpaces`/`fewerSpaces`/`moreSpacesAria`; CSS 28 px, 44 px ở `data-compact`/`pointer: coarse`. |
| Đổi hành vi cũ (cố ý) | `treeMarks.groupByRepository(tree, worktrees, background)`: Space nền **không** gom vào nhóm repo (trước đây `splitBackground` chỉ quét cấp đầu nên Space nền có `worktree.list` bị chôn trong nhóm — D16 thắng); bỏ `orderWithPins`; `s5-workbench.test.ts` sửa khẳng định ghim cũ (ghim đứng đầu). |
| Cha đo (clone `9726bf0a` + 15 file; clone sạch `48849dcf`) | unit **1075 = 1072 / 2 cũ (#215, #635) / 1 skip** = nền 1051 + 24; `tsc` 0; `verify --only` 12 suite pass (explorer-activity, ux-frame, fit, s5-workbench, fleet, credentials, deeplink, fleet-health, palette, s0-quick-wins, ux-chat-sheet, ux-overlay); suite `explorer-activity`: 10 Space **không nút** → 11 (nút xuất hiện) → 12; More/Less bằng Tab + Enter và chạm; reorder sống không reload; reload khi đang mở; cửa sổ trước C16/D16 (w12 `role=background`); nếp gấp sau More; sàn 44 px ở khung 700 px fine. Mutant Cha **24/25** chết (18 đơn vị + 6 suite; sống ở mức suite: `treeMarks` bỏ background — fixture không có `worktree.list`, đơn vị đã giết); worker 12 (M9 tương đương) + 3/3. |
| Cha thêm | pha 10 Space không nút + `add(11)`/`add(12)` (giết "nút hiện cả khi `more = 0`"); test `tuiGone` qua reconnect (giết "giữ activity cũ"). Vòng 2 của worker thêm `windowBeforeSplit`, `foldsBehindMore`, `compactFineTarget`, assert cao ≥ 28 (desktop). |
| Chưa đo | máy thật > 10 Space (chỉ `FakeBackend`); Chrome/Safari; C16 (`worktree.list`) với cửa sổ 10 chỉ chứng minh qua điểm chèn chung với D16; `LastKnownSpaces` (máy offline) không giới hạn 10, không nút More (hợp đồng "mỗi máy = một `WorkspaceTree`" — **chờ chủ repo** quyết định); Space nền tính vào 10 (cửa sổ trước khi tách nhánh) — điểm dễ tranh luận. |

