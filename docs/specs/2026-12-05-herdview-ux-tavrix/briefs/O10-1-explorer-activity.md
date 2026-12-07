# O10-1 — Explorer: Space theo hoạt động của agent, 10 Space/máy + "More" (lazy)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Hợp đồng: `docs/specs/2026-12-05-herdview-ux-tavrix/O10-explorer-activity-core.md` — đọc **toàn bộ** trước khi viết
dòng nào. Tham chiếu mã: `herdview/src/components/WorkspaceTree.tsx` (`:235` component, `:269` `savedOrder`,
`:737–746` pipeline thứ tự), `herdview/src/components/explorer/{MachineExplorer,MachineBody,MachineRow}.tsx`,
`herdview/src/lib/model.ts` (`:11–16` Status, `:53` `statusOf`, `:114` `fromTuiSnapshot`, `:408`
`fromTuiSnapshotDetails`), `herdview/src/lib/client/session.ts:862` (nơi snapshot được áp, `tuiRaw`),
`herdview/test/fixtures/tui-snapshot.ts` (snapshot giả), `herdview/test/ui/{firefox,fleet-firefox}.mjs` (cách dựng
fixture nhiều máy), `herdview/test/ui/manifest.json`.

## Việc (chỉ `herdview/src/**`, `herdview/test/**`)

1. `lib/model.ts`: hàm thuần `spaceActivityOf(snapshotRaw)` → `Map<workspaceId, { key, active }>` với `key` = max
   `state_change_seq` trên `snapshot.agents[]` của Space (`workspace_id`), `active` = có agent `working`/`blocked`
   qua `statusOf`. Test `herdview/test/space-activity.test.ts` (snapshot giả + trường thiếu + Space không agent).
2. Thứ tự (§1): hàm thuần `orderSpaces(nodes, { pinned, activity, savedOrder, number })` thay `applyOrder(savedOrder)`
   ở đúng vị trí trong pipeline (sau ghim D02, trước C16/D16); nhánh Space nền (D16) cùng luật. Test đơn vị:
   đang hoạt động trước, `key` giảm dần, hoà → thứ tự đã lưu → `number`; ghim vẫn đầu; danh sách nền.
3. Giới hạn 10 + nút **More/Less** (§1, §3): component nhỏ, `role="button"`, `aria-expanded`, tab/Enter/Space, class
   trong `explorer4.css`/`s5.css`; hàng còn lại **không có DOM** trước khi bấm; trạng thái không lưu; ≤ 10 Space →
   không nút. i18n en + vi (`explorer.moreSpaces`, `explorer.fewerSpaces`, `explorer.moreSpacesAria`) — bảng khoá
   hai ngôn ngữ phải khớp (test i18n hiện có).
4. Suite `herdview/test/ui/explorer-activity-firefox.mjs` (manifest `explorer-activity`, web, fake, desktop + phone):
   fixture 12 Space; kiểm 10 hàng + nút "More 2"; bấm → 12 hàng + "Less"; thu gọn → 10; đổi `agent_status` +
   `state_change_seq` của một Space (qua fixture) → Space đó lên đầu nhóm đang hoạt động **không tải lại trang**;
   đếm RPC không tăng thêm loại mới (như `test/ui/s6-machines-firefox.mjs` làm).
5. Chạy lại mọi suite đi tới Explorer: `grep -l "WorkspaceTree\|x4-explorer\|s5-tree" herdview/test/ui/*.mjs`, cộng
   `verify --only ux-frame,fit,s5-workbench,fleet,explorer-activity` (build ra `/tmp/o10/build` bằng
   `npm run build -- --outDir /tmp/o10/build --emptyOutDir` trong `herdview/`; **không** build vào `herdview/dist`).
   Frame-diff vùng Explorer ở các suite cũ với ≤ 10 Space phải **bằng 0** — nêu con số cho từng suite.
6. Unit herdview: `npm test` trong `herdview/` (hoặc `node --test test/*.test.ts`): nêu tổng số, so với nền
   1037 = 1034 / 2 cũ (#204 `hc-backend-robust`, #615 `s6-rpc-count`) / 1 skip.

## Bằng chứng trong reply (FINDINGS)

- Mỗi mục việc: file:dòng đã thêm/sửa; số test mới; kết quả từng suite (exit, frame-diff Explorer); unit tổng.
- Mutant tự làm ≥ 8 (vd: bỏ `active` khỏi khóa sắp → test thứ tự phải đỏ; vẽ 11 hàng mặc định → suite phải đỏ;
  nút không có `aria-expanded` → test a11y đỏ; `key` dùng `completion_seq` → test đơn vị đỏ; More lưu trạng thái →
  red; thiếu khóa vi → test i18n đỏ) — mỗi mutant một dòng `not ok`/exit ≠ 0.
- Chưa kiểm gì (vd Chrome/Safari, máy thật, > 1 000 pane), và bất kỳ lệch hợp đồng nào nêu rõ.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không đụng `herdview/dist`; không sửa `server/**`, `adapter/**`,
`plugin/**`, `src/cloud/**`; không mở cổng mới, không `systemctl`, không đụng Gate đang chạy. Mọi lệnh bash có
`timeout`; chạy test trong env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <N> <lệnh>` (suite Firefox cần thêm `HV_HERDR_BIN=/home/bom/.local/bin/herdr
HV_HC_BIN=/home/bom/.local/bin/herdr-core`). Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt:
đã xong gì, đang làm gì, lệnh kế tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất đánh dấu [T].
