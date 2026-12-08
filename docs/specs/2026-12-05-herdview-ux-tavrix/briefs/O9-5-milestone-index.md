# O9-5 — Chỉ mục mốc: `milestone.list` (registry Agents + kho phát hành, một dòng mỗi mốc, theo con trỏ keyset)

Một câu: sau reload (hoặc ở thiết bị khác) vẫn **tìm lại đúng hồ sơ theo ID** — request → verify → verdict, và release → probe →
duyệt — bằng một RPC đọc gộp của host, không đoán từ tên pane hay "release gần nhất" (D13 `04-decisions.md:572–588`;
`02-design-learn.md:34`: "ID mờ không credential; ghim link đến nguồn chứ không sao chép; source hết retention thì nói không truy xuất
được, không tìm một release khác thế chỗ"). **Lát này không có UI** (tab "mốc theo ID" + chuỗi số liệu là O9-6).

## Đo thật đã làm bởi Cha [Đ] (08/12 11:55–12:20, HEAD `4f5fca10`)

- **Registry** (`~/.local/state/herdr/plugins/dev.herdgate.agents/sessions/<session>/workers.sqlite`, 1 196 003 B): bảng `workers`
  **188 dòng** (169 `closed`, 17 `gone`, 2 `launch_failed`), `body` JSON: `createdAt` 2026-11-26 14:50:46 → 2026-12-08 09:32:42.
  `log` của worker chỉ ghi việc **cha** làm: `verdict` 128, `hold` 25, `restore` 22, `forget` 14, `close` 14, `model` 8, `unhold` 6,
  `resume` 4, `verify` 1 — **không có kind "request"**: request đến từ `worker.request` + file report
  (`control.mjs:2044–2087` `history()`).
- **Report**: 270 file `reports/<workerId>/<requestId>.json` (55 `reply.md`). 72 có `verdict` (`at, by, decision, note, requestId`),
  **1** có `verification` (khoá gồm `finishedAt`, `ranAt`, `boundAt`, `status`, `exit`, `source`…; `at` = `null`), 191 có `retirement`.
  Khoá gốc của report: `branch, cwd, delivery, mode, paneId, phase, phaseAt, requestId, result, retirement, role, startedAt,
  transcriptDir, v, workerId, workerStatus, workflowId, workspaceId, worktree` — **223/270 file không có `tree`** (47 có `headAtEnd`) → `sourceRef` của
  request có thể `null`; cả 72 verdict có `at` dạng số.
- **Kho phát hành**: 1 bản ghi (`rel_7d98c58_0.16.11`: 19 mục, 1 deploy, 0 `ownerApproval`) → số hàng release kỳ vọng hôm nay:
  recorded 1 + proof 9 + deploy 1 = 11. → cả máy này: **354 hàng** (270 request + 72 verdict + 1 verify + 11).
- Chỉ mục duyệt O9-2 đã có nửa thu thập: `control.mjs:2096–2117` `reviewIndex()` đọc mọi file report + request hiện thời của mọi
  worker trong registry; nửa thuần `review-index.mjs:31–62` `rowOf()`. `compactVerification` (`verify-proof.mjs:155–172`) **không mang
  thời gian** → mốc verify phải lấy `verification.finishedAt` từ report thô.
- **Không có `hostId` ở đâu cả** (adapter, bridge, `hv.ts`; `Hello` ở `hv.ts:273–278` không có danh tính host). `herdr machine list`
  chỉ cấp id cho **máy SSH** (`herdr-machines.ts:27–29`), không có id máy cục bộ.
- Adapter nạp **bundle đang bật** (`subagents.ts:86` `loadInstalledPlugin`, `:141` `createSubagents` — xếp hàng từng lời gọi, `load`
  thay được trong test; `tui-backend.ts:152,166,218` đang nối `agents.*`). Bundle bật trên máy = `bundle-c0bf0286…`; `control.mjs`,
  `review-index.mjs`, `verify-proof.mjs` trùng sha với repo → mọi đổi ở `plugin/agents/server/**` chỉ có hiệu lực trên máy sau khi
  chủ repo chạy `node bin/herdgate.mjs agents install` (adapter nói "cài bundle mới" cho tới lúc đó).
- Cổng: `TUI_READ_METHODS` `hv.ts:85`, `classify` `:171`; route adapter `tui-backend.ts:218–227`. Test mẫu: `test/agents-review-index.test.ts`
  (gốc, 248 dòng), `herdview/test/subagents-adapter.test.ts` (fake `load`), `subagents-protocol.test.ts`, `release-protocol.test.ts`.
- Baseline: `herdview` unit **1137 = 1136 / 0 fail / 1 skip**; gốc `--test-concurrency=1` **779 = 763 / 0 / 16** (từ `218d758d`, gốc không
  đổi từ đó); plugin `herdr-plugin.toml` version `0.12.1` (bump theo từng tính năng: 0.12.0 → 0.12.1 ở `7d45c9da`).

## Luật (viết vào `O9-release-core.md` §11 sau khi xong — Cha ghi)

1. **Chỉ đọc, một RPC:** `milestone.list { cursor?, limit?, kind?, workflowId?, workerId?, requestId?, releaseId?, since?, until? }` →
   `{ ok: true, rows, nextCursor, asOf, source }` | `{ ok: false, error: "invalid" }`. Scope `read`. Không RPC ghi, không sửa nguồn.
2. **Hai nguồn, host tự gộp** (không qua Herdr, không qua mạng — trả lời được cả khi herdr-core/TUI chết, đúng tiền lệ `release.*`):
   - *Agents* — do **plugin** đếm (JS, nửa thuần `plugin/agents/server/milestone-index.mjs` + `control.mjs` `milestoneIndex()`), đọc
     đúng những gì `reviewIndex()` đọc (mọi file report + request hiện thời của worker trong registry; tách phần thu thập chung ra
     một hàm dùng chung, **không đổi hành vi `reviewIndex`** — test cũ phải xanh nguyên). Bundles cũ không có hàm này → adapter ném
     `AdapterError("subagents_unavailable", …)` như `agents.review` (`subagents.ts:127–130`), không TypeError.
   - *Phát hành* — do adapter đếm từ bản ghi đã whitelist của `release-records.ts` (hàm thuần `milestonesOfRelease(record)`).
   - Adapter gộp, sắp, lọc, cắt trang (thuần, test được): `adapter/milestones.ts` + `src/lib/protocol/milestones.ts`.
3. **Một mốc = một dòng**, `at` **chỉ là thời gian đã ghi**, không bao giờ `Date.now()`; thiếu giờ → không có dòng, đếm `skipped`:

   | `kind` | `at` | id đi kèm | `sourceRef` | `status` |
   |---|---|---|---|---|
   | `request` | `startedAt` | `workflowId, workerId, requestId` | `proof.headSha` → `tree.headAtEnd` (40 hex) → nhánh → `null` | `result.status` khi đã kết thúc, `null` khi chưa |
   | `verdict` | `verdict.at` | như trên | `null` | `verdict.decision` |
   | `verify` | `verification.finishedAt` | như trên | `verification.headSha` (40 hex) | `verification.status` |
   | `release.recorded` | `firstRecordedAt` | `releaseId` | `repo.commit` | `status` của bản ghi |
   | `release.proof` | `at` của bằng chứng **mới nhất** theo nhãn (9 nhãn: 6 bước + 3 suite dưới Package) | `releaseId` | `repo.commit` | `pass`/`fail`/`pending`/`skipped`; `label` = nhãn |
   | `release.deploy` | `deploys[].at` | `releaseId` | `repo.commit` | `probe` của deploy; `label` = `environment` |
   | `release.approval` | `ownerApproval.at` | `releaseId` | `repo.commit` | `ownerApproval.by` |

   Không có dòng cho thứ không tồn tại (không deploy → không dòng deploy). Một request **chưa có verdict** vẫn có dòng `request`.
4. **Dòng là whitelist**, đúng 12 khoá: `hostId, at, kind, id, workflowId, workerId, requestId, releaseId, sourceRef, status, label,
   environment?` — không: đường dẫn, `note` của verdict, reply, brief, tên pane, session, token. `id` = chuỗi bền để phân biệt hai mốc
   cùng `at`: `${kind}:${requestId|releaseId}[:${label}]`. Id phải khớp regex của từng loại (`rel_[0-9a-f]{7}_…`, id request/workflow
   hex gạch nối tối đa 64, `commit` 40 hex thường, kind trong bảng trên, `at` ISO 8601 UTC có mili-giây).
5. **`hostId`** = 16 hex đầu của SHA-256 một giống ổn định theo máy, thứ tự: env `HERDGATE_HOST_ID` (test/fleet) → nội dung
   `/etc/machine-id` (Linux, cắt khoảng trắng) → `os.hostname()`. Giống thô **không bao giờ** rời host; test chứng minh `hostId` không
   chứa hostname/machine-id. [T — chủ repo gật: machine-id trước hostname vì hostname laptop có thể đổi; nếu không muốn đọc
   machine-id thì chỉ cần bỏ một nhánh.] → **Chủ repo chốt 08/12 12:03: theo khuyến nghị.**
6. **Thứ tự và con trỏ:** mới nhất trước (`at` giảm, hoà theo `id` giảm). Con trỏ **keyset** `<at-ms>:<id>` — vị trí = dòng đầu tiên
   đứng ngay sau cặp đó trong thứ tự trên; **không** có lỗi "unknown cursor" (mốc mới xuất hiện giữa hai trang không làm hỏng trang
   sau — khác `review-index.mjs:98` có chủ đích); con trỏ sai dạng → `invalid`. `nextCursor` = `null` khi hết.
7. **Giới hạn:** `limit` 1..200, mặc định 50; `kind` một trong bảng trên; `since`/`until` ISO (cắt theo `at`, khoang kín bên trái, mở bên
   phải); `workflowId/workerId/requestId/releaseId` lọc đúng id (không tiền tố, không "gần nhất"); tham số sai → `invalid`, không kẹp im
   lặng. Mỗi lần gọi đọc lại nguồn (không cache) và trả `source: { agents: { workers, reports, skipped }, release: { records, skipped,
   missing } }` để màn nói "mấy mục không đọc được" thay vì im.
8. **Mở hồ sơ = gọi RPC có sẵn đúng ID**: dòng Agents → `agents.report {id: workerId, requestId}`; dòng release → `release.read
   {releaseId}`. Nguồn không còn (đã `forget`, đã xoá) → dòng cũng biến mất (chỉ mục là **cảnh** của nguồn, không phải kho riêng) và
   RPC chi tiết nói `not_found` — không tự mở một hồ sơ khác thế chỗ.
9. Phía thiết bị đọc lại bằng `toMilestonePage(raw)`: dòng thiếu khoá bắt buộc/sai dạng bị bỏ, không vẽ nửa vời; `nextCursor` rác → `null`.
10. **Plugin 0.13.0** (`herdr-plugin.toml`): mặt RPC mới. Sau khi gộp, máy này cần `node bin/herdgate.mjs agents install` (chủ repo).

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. `plugin/agents/server/milestone-index.mjs` (thuần) + `test/agents-milestone-index.test.ts` (gốc): `milestonesOf({ reports, live })`
   → `{ rows, source }` với ba kind Agents; `control.mjs`: tách `gatherReports()` chung cho `reviewIndex` + `milestoneIndex()`.
   `test/agents-review-index.test.ts` chạy lại **nguyên** trước khi sang bước 2.
2. `herdview/src/lib/protocol/milestones.ts` + `test/milestones-protocol.test.ts`: kiểu, `milestonesOfRelease`, `mergeMilestones`,
   `pageMilestones` (keyset), `parseMilestoneCall`, `toMilestonePage`, `hostIdOf` (thuần với giống truyền vào).
3. `herdview/adapter/milestones.ts` + `subagents.ts` (thêm `milestoneIndex()` qua hàng đợi, thiếu hàm ở bundle cũ → `subagents_unavailable`)
   + `test/milestones-adapter.test.ts` (fake `load`, kho phát hành tạm, gói cũ).
4. `tui-backend.ts` nối `milestone.list` **trước** mọi lời gọi Herdr; `hv.ts` thêm vào `TUI_READ_METHODS`; `test/bridge-server.test.ts` +2:
   thiết bị scope `read` được trả lời khi không có socket Herdr; `milestone.write/run` → `unknown_method`; frame trước hello đóng socket.
5. Đo thật **chỉ đọc** trên máy này (script ngoài repo, `env -i`): kỳ vọng ~354 hàng; ghi counts, ms, xác nhận đầu ra không có
   `/home/`, `/tmp/`, hostname; sha256 + mtime của `workers.sqlite` và file bản ghi không đổi trước/sau. Không `agents install`.
6. Mutant (mục dưới), `tsc`, full `verify` một lần (C43), `AGENTS.md` (≤ 12 dòng).

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test từng file trước/sau; `npm test` herdview (baseline **1137 = 1136/0/1**) và `npm test` gốc với
`--test-concurrency=1` (baseline **779 = 763/0/16**); `tsc --noEmit` 0; `review-index` cũ bao nhiêu/bấy nhiêu; probe chỉ đọc ở bước 5
với số đo; **mutant ≥ 10, mỗi mutant một `not ok`** (ghi lệnh): con trỏ bao gồm dòng cuối; con trỏ kiểu "unknown cursor" (test "chèn
mốc mới giữa hai trang" phải chết); sắp tăng; limit không trần; mốc verify bịa giờ khi thiếu `finishedAt`; dòng mang `note`/đường dẫn;
`release.proof` lấy mục cũ nhất; dòng deploy/approval bịa khi không có; `hostId` là giống thô; bundle cũ trả trang rỗng thay vì
`subagents_unavailable`; bỏ lọc `requestId`; `milestone.list` không nằm trong `TUI_READ_METHODS`. **Chưa kiểm** nói thẳng.
Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree **trong kho gốc** (kể cả `git checkout -- <file của chính mình>`: muốn làm lại file thì
ghi đè nội dung mới). Chỉ ghi trong: `plugin/agents/server/milestone-index.mjs` (mới), `plugin/agents/server/control.mjs`,
`plugin/agents/herdr-plugin.toml` (chỉ dòng version), `plugin/agents/README.md`, `herdview/src/lib/protocol/milestones.ts` (mới),
`herdview/src/lib/protocol/hv.ts`, `herdview/adapter/milestones.ts` (mới), `herdview/adapter/subagents.ts`, `herdview/adapter/tui-backend.ts`,
`herdview/test/milestones-*.test.ts`, `herdview/test/bridge-server.test.ts`, `test/agents-milestone-index.test.ts` (mới),
`herdview/AGENTS.md`. **Không đụng:** `adapter/release-records.ts`, `src/lib/protocol/release.ts`, `adapter/core.ts`, `server/**`,
`herdview/src/components/**` (UI là O9-6), `bin/**`, `plugin/agents/server/review-index.mjs` (trừ khi tách hàm chung bắt buộc phải
chạm — thì một dòng import và test cũ phải nguyên), `herdview/scripts/**`, `herdview/vite.config.ts`, `test/verify-runner.test.ts`.
Buộc phải đổi file ngoài danh sách → **dừng**, ghi `STATUS` nêu lý do. Không build vào `herdview/dist`. Không `systemctl`, không
`agents install`, không `approve`, không ghi vào `~/.local/state` (kho thật chỉ đọc). Thư mục tạm ngoài repo. Mọi lệnh bash có `timeout`;
env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`. Một suite nặng một lúc. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì,
lệnh kế tiếp — vòng sau Cha `send` tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].
