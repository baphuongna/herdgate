# O9-2 — ReviewSummary: chỉ mục request theo host có con trỏ (plugin) + `ReviewQueue` trong view Agents (D11-C1)

O9-1 đã nghiệm thu (`b6e21568`) — đọc `O9-review-core.md` §3 và phần "Sửa sau O9-1" trước khi làm. Checkout `/home/bom/source/herdgate`, nhánh `main`; mã không đổi từ
HEAD khi bạn đọc brief này (sau đó chỉ có commit docs của Cha). **KHÔNG commit, KHÔNG git add/checkout/stash/clean/
worktree.** Đọc trước: `docs/specs/2026-12-05-herdview-ux-tavrix/O9-review-core.md` **§4** (hợp đồng — số đo của Cha,
kiểm lại) và `02-design-review.md` §3.1, §4, §5 (`ReviewQueue`), §6 (copy), §7 (phone 390), §8, §10 cùng thư mục.

## Vì sao

Duyệt một request hôm nay phải biết **đúng worker** rồi mới gọi `agents.report {id, requestId}`; `agents.list` chỉ mang
request hiện tại của từng worker đang mở, worker đã retire thì không còn trong registry — trong khi 246 report của
mọi request vẫn nằm trên đĩa (46 có verdict). Thiết kế §3.1 cần một chỉ mục đọc: ba dữ kiện độc lập — delivery của
plugin · verify của runner · verdict của cha — **không** có nút phán quyết trên web (D09: chỉ cha gốc ra verdict).

## Việc (mỗi mục có test đỏ trước khi viết code)

1. **Module thuần** `plugin/agents/server/review-index.mjs`: `reviewIndexOf({ reports, live, cursor, limit, now })`
   đúng §4 — hàng `ReviewSummary` (đủ các trường, không đường dẫn, không reply/brief), thứ tự chưa-verdict trước rồi
   `startedAt` giảm dần, con trỏ mờ `<startedAt>:<requestId>`, `nextCursor` null khi hết, `limit` 1..200, `skipped` đếm
   report không hợp lệ. Mẫu viết: `plugin/agents/server/handoffs.mjs` (thuần) + test `test/agents-handoffs.test.ts`
   (bản ghi tự chế). Test `test/agents-review-index.test.ts` (mới): ≥ 8 test — thứ tự, con trỏ qua 3 trang, giới hạn,
   report hỏng bị đếm, request hiện tại trùng report thì lấy bản hiện tại, không lộ `reply`/`brief`/đường dẫn.
2. **Controller + CLI**: `reviewIndex({ cursor, limit })` trong `control.mjs` (đọc `reports/*/*.json` qua
   `readReport` `report.mjs:62–78` + `reportRecord` cho worker còn sống) gọi module thuần; lệnh
   `herdgate agents review [--cursor] [--limit]` trong `delegate.mjs` in bảng; mục README `plugin/agents/README.md`.
   Một test với fixture `test/fixtures/agents-controller.mjs` nếu fixture cho phép viết report vào state tạm (nếu không
   được, nói lý do trong báo cáo).
3. **Web protocol + adapter**: `"agents.review"` vào `SUBAGENT_READ_METHODS` (`herdview/src/lib/protocol/subagents.ts:18`),
   tham số `{ cursor?: string; limit?: number }` (limit 1..200), kiểu `ReviewSummary` + bộ đọc `readReviewPage` ở biên
   (sha 40 hex hoặc null, `note` cắt 240, `decision` ∈ 4 giá trị, `outcome`/`phase` là mã); adapter
   `herdview/adapter/subagents.ts:117–119` thêm nhánh `toReviewPage(await control.reviewIndex(...))`. Test mở rộng
   `herdview/test/subagents-protocol.test.ts`, `subagents-adapter.test.ts`.
4. **UI** `herdview/src/components/agents/review/ReviewQueue.tsx` + `review-model.ts` (thuần: lọc cục bộ, nhóm
   chưa-verdict/đã-verdict, nhãn), gắn trong vùng `s4-panel` của `AgentsView.tsx:485` thành một mục có tiêu đề
   `ux.review.queue`, **lazy**: chỉ gọi `agents.review` khi view Agents mở; "Thêm" khi `nextCursor ≠ null` kèm dòng
   `ux.review.queuePartial`; `skipped > 0` → `ux.review.skipped` {n}. Mỗi hàng: 8 hex request · `role` · delivery (chữ)
   · verify (`ux.evidence.*` có sẵn) · verdict (`ux.review.parent` {decision} hoặc `ux.review.pending`). Chọn hàng →
   chọn đúng (worker, request) trong chi tiết có sẵn (`SubagentDetail` + `EvidencePanel`, đọc `agents.report {id,
   requestId}`) — không fallback. **Không** nút approve/accept; Skip chỉ chuyển focus; lọc không đổi gì. Phone 390: một
   cột, control 44×44, không cuộn ngang. Chuỗi qua `t()` ở **cả** `src/lib/i18n.ts` (en) và `src/lib/i18n.vi.ts` (vi).
5. **Suite Firefox** `herdview/test/ui/review-queue-firefox.mjs` (mới) + dòng `manifest.json`: fixture trả `agents.review`
   2 trang + `agents.report`; kiểm: thứ tự hiển thị, "Thêm" gọi đúng con trỏ, chọn hàng mở đúng request (id đầy đủ),
   **0 RPC ghi**, read scope không có nút ghi, phone 390.

## Phạm vi ghi

`plugin/agents/server/{review-index.mjs,control.mjs,delegate.mjs}`, `plugin/agents/README.md`,
`test/agents-review-index.test.ts`, `test/fixtures/agents-controller.mjs` (chỉ nếu cần), `herdview/src/lib/protocol/
subagents.ts`, `herdview/adapter/subagents.ts`, `herdview/test/subagents-*.test.ts`, `herdview/src/components/agents/
review/**`, `herdview/src/components/AgentsView.tsx` (chỉ điểm gắn), `herdview/src/lib/i18n.ts`, `herdview/src/lib/
i18n.vi.ts`, `herdview/test/review-model.test.ts`, `herdview/test/ui/review-queue-firefox.mjs`,
`herdview/test/ui/manifest.json`. Ngoài: mọi thứ khác — kể cả `herdview/test/perf/**`, `src/web/**`, `herdview/dist`.

## Cổng (env sạch — env của pane này là của publisher thật, C25; **mọi lệnh có `timeout`**)

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <s> <lệnh>` — một lệnh một lần, không `export`:
- `timeout 300 node --test test/agents-review-index.test.ts` xanh; `timeout 600 node --test test/agents-handoffs.test.ts`
  không hồi quy.
- `cd herdview && … timeout 300 npm run typecheck` → 0; `… timeout 900 npm test` → không thêm fail (nền sau O9-1: 1024 test,
  1021 pass, 2 fail cũ #204, #612, 1 skip).
- `cd herdview && … timeout 1200 npm run verify -- --out /tmp/o92-verify --only review-queue,evidence,s4-agents,ux-frame,fit
  --concurrency 1` → pass (`ux-frame` = frame-diff nền 0.16.10 phải 5/5). Một Firefox mỗi lúc; loadavg > 3 thì chờ.
- Mutant: mỗi test mới bẻ đúng dòng nó bảo vệ (bản sao trong `/tmp`) → `not ok` từng cái.

## Không

Không RPC ghi mới; không socket/poll mới; không suy verdict từ `delivery.accepted`; không đưa `reply`/`brief`/đường
dẫn vào chỉ mục; không đổi `agents.report`; không `git` thật, `systemctl`, `~/.config/herdgate`, Gate, `herdview/dist`.

## Báo cáo (reply)

Dòng đầu `CANDIDATE` (hoặc `BLOCKED`/`QUESTION`). Việc đã làm `file:dòng`; **[Đ]** = đo/đọc, **[T]** = suy; bảng test
trước/sau từng file; giờ từng cổng; mutant đã giết; lệch brief + lý do; **chưa đo** gì (Chrome/Safari, host nhiều hơn
một, số liệu với 10 000 report). Cha nghiệm thu trong clone riêng trước khi nhận.
