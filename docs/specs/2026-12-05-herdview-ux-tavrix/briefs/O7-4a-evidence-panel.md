# O7-4a — Hồ sơ bằng chứng theo request trong panel Subagents (chọn request, EvidencePanel, RunMetrics)

Tiếp nối request `0743c100` của bạn (O7-3, Cha đã nghiệm thu `4341d2b7`, docs `ce525c49`; bundle mới đã cài).
Làm trên cùng checkout `/home/bom/source/herdgate` (HEAD `ce525c49`); cây sạch trừ `docs/research/2026-12-05-crossdesk/`
(không phải của bạn). **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash.** Không đụng `plugin/**`,
`test/agents-*` (plugin xong ở O7-1..3). Đọc trọn trước khi làm: `02-design-evidence.md` §1, §3.1, §3.3, §4, §5
(EvidencePanel, RunMetrics), §6, §7, §8; hợp đồng `O7-evidence-core.md` §2–§3 (**hình dữ liệu thật thắng thiết kế**
khi tên trường khác); `herdview/AGENTS.md`.

## Vì sao

Mở R1 rồi R2 của cùng worker, R1 trả về muộn: không một dòng R1 được nằm dưới tên R2. Thiếu reportHash, khác HEAD,
chưa chạy verify, suite bị bỏ qua, exit không rõ → **không hiện "đã xác minh"**. Hôm nay panel chỉ đọc report của
request hiện tại và dòng "Kiểm chứng" lấy evidence **của worker**.

## Số đo của Cha tại HEAD `ce525c49` [Đ] — kiểm lại

- `herdview/src/components/agents/SubagentDetail.tsx:38–58` `useReport` gọi `agents.report` chỉ `{id}` (`:49`),
  không so `requestId` trả về; `:105` dòng "Kiểm chứng" đọc `worker.evidence.exit/head` (của worker — `subagents.ts:233`),
  không phải report của request. `data-testid="subagents-panel"` dùng ở hai nơi: `SubagentsView.tsx:65` và `SubagentDetail.tsx:255`.
- `herdview/src/lib/protocol/subagents.ts` (biên web — đã lọc, chỉ đọc): `SubagentCall` `:45–47` (`agents.report {id, requestId?}`,
  `agents.timeline {id, requestId?, cursor?, limit?}`); `SubagentReport` `:575–594` có `requestId, phase, outcome, reply,
  truncated, progress, verdict, verification?, tree?, usage?`; `SubagentVerificationFull` `:188–200` (`status` ∈ verified|partial|
  failed|dry_run|unbound, `source` run|attach, `headSha`, `headMatch` true|false|null, `reportHash`, `exit`, `summary`, `findings`,
  `dryRun`, `at`, `ranAt`, `finishedAt`, `runner`, `suites[]` name/build/status pass|fail|timeout|refused|skipped/exit/durationMs/
  skipKind selected|builds|known_fail|real_fixture|changed/reason, `suitesTruncated`); `SubagentTree` `:150–155`;
  `SubagentRunUsage` `:452–474` (`complete, turns, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens,
  totalTokens, cost{total, basis pi-price-table|provider|mixed, fromProvider} | null, contextUsed, contextLimit, toolCalls, toolErrors,
  compactions, startedAt, endedAt, observedAt`). Web `SubagentEvent` `:618–630` **chưa có** `requestId/current/endedAt`, dù event
  `request` của plugin có (`plugin/agents/server/control.mjs:1962`).
- Luật (hợp đồng §2–§3, plugin đã guarantees): `verified` = report nguyên vẹn (plugin tính lại sha256), lần chạy thật (`dryRun`
  false), exit 0, mọi job được chọn đều chạy và pass — **không phải verdict, không phải release**; `headMatch === null` = không
  biết cây của request; `contextUsed` là context lượt cuối (≠ `totalTokens`); `0` là đo được 0, `null` là không biết; `cost.total`
  là USD theo bảng giá của Pi (type không có currency) — "không phải hoá đơn".
- Test: chưa suite Firefox nào mở panel Subagents có dữ liệu (`s4-agents-firefox.mjs:606–620` chỉ soi `subagents-empty`); không
  node test cho `SubagentDetail`. Harness mẫu: `s4-agents-firefox.mjs:37–80` (`createBridge({ core: new HerdviewCore({ backends:
  [hc, tui] }), dist, vendor: dist, scope, loopback: true, token: null })`, `FakeBackend.rpc` ghi đè theo method), mở Subagents
  qua ⋯ → Subagents `:600–606`; `PRESETS` `test/ui/presets.ts:14`; manifest `test/ui/manifest.json:38`.
- i18n `src/lib/i18n.ts`: EN `:19`, VI `:1602` (`Record<MessageKey, string>` — thiếu một key là lỗi type); chưa có `ux.evidence.*`.
  CSS: `src/styles/agents4.css` (tiền tố `hv-a4-`). Adapter `agents.report/history` đã map `verification/usage/tree` và
  `{events, handoffs}` — theo số đo của Cha **adapter không cần đổi**; nếu bạn đo khác: ghi `file:dòng` trong báo cáo, sửa tối thiểu.

## Việc

### A. Chọn request và đọc đúng request (`SubagentDetail.tsx`, sửa tối thiểu)
1. `SubagentEvent` thêm `requestId: string | null`, `current: boolean | null`, `endedAt: number | null` (guard như các trường
   cùng file; test protocol).
2. Bộ chọn request: request hiện tại + các request trước (từ event `request`, mới nhất trước), mặc định request hiện tại; desktop
   và phone đều thấy, control ≥ 44×44. Không có request nào khác thì không vẽ bộ chọn.
3. Gọi `agents.report {id, requestId}` cho request đang chọn (kể cả request hiện tại). Đổi ref → **xoá ngay** report,
   verification, usage cũ; chỉ render khi `report.requestId === request đang chọn` (`null`/khác → trạng thái mismatch); không
   fallback "mới nhất". `agents.history` đọc một lần cho worker.

### B. Thư mục mới `herdview/src/components/agents/evidence/`
- `evidence-model.ts` (thuần, không React): `evidenceOf({ report, requestId }) → EvidenceState` — một trong các trạng thái
  thiết kế §5 (đang đọc; chỉ tiến độ; bị cắt; chưa có verify; sai ref/hash/HEAD; không đạt; dry-run; một phần; đã xác minh; bản
  cũ) + `missing: string[]` (tên trường thiếu: reportHash, exit, head…), suite chia chạy / bỏ qua (kèm `skipKind` + lý do) / lỗi,
  findings. So hash **đầy đủ**, không so tiền tố. `metricsOf(usage) → MetricsState` (chưa có nguồn; một phần; đã đo; thanh context
  chỉ khi `contextUsed` và `contextLimit` đều biết và limit > 0).
- `EvidencePanel.tsx` (150–220 dòng): region có heading mang request ID; nguồn (`run`/`attach`, `at`/`ranAt`/`finishedAt`), HEAD
  (`headSha`; so `tree.headAtEnd` → khớp / khác / không biết), reportHash đầy đủ + nút copy **kiểm kết quả clipboard** rồi mới báo,
  exit, bảng suite, findings mở từng mục (disclosure). **Không** nút verify/retry/chạy gì. `verified` → "Đã xác minh tại {sha}; chưa
  phải phán quyết." Chữ là dữ kiện; SHA/hash/tên suite giữ nguyên.
- `RunMetrics.tsx` (75–120 dòng): bảng tên cột + đơn vị, chữ trước, biểu đồ chỉ bổ trợ; `0` ≠ không biết; chi phí kèm căn cứ
  (`pi-price-table` → "theo bảng giá của Pi, không phải hoá đơn"; `provider`/`mixed` → "do provider báo").
- Nhúng vào `Body` (`:222`): thay dòng "Kiểm chứng" của `Facts` (`:105`) bằng panel theo request đang chọn. Không tô xanh từ
  `worker.evidence`. `agents.timeline` và `handoffs` **không dùng** ở slice này (O7-4b).

### C. i18n, CSS, phone
- Khoá `ux.evidence.*` của thiết kế §6 (vi + en), thêm khoá cần thiết: `dryRun`, nguồn run/attach, căn cứ chi phí, tiêu đề bộ chọn,
  "Request {id}" (`{id}` = 8 hex đầu). Đặt cạnh các khoá `agents5.detail.*` (`i18n.ts:1444–1460`).
- CSS trong `agents4.css` (hoặc `evidence.css` nếu > 80 dòng, import như file khác), token `--aui-*`/`--hv-*`; không sửa `vendor/**`.
- Phone 390 (§7): trạng thái + request ID trước; `Segmented` [Báo cáo | Kiểm chứng] (Chỉ số nằm trong Kiểm chứng — hoặc tab riêng,
  chọn một, ghi lý do); không giấu cờ cắt; không tràn ngang; `prefers-reduced-motion`.

### D. Test
- `herdview/test/evidence-model.test.ts` (thuần): mọi trạng thái; fixture §5 — R1 muộn sau R2; cùng requestId khác worker;
  bị cắt có/không hash; exit null/1/0; suite bắt buộc bị bỏ qua; HEAD vừa đổi; hash khác ở ký tự cuối; usage `null`/`0`/limit 0/
  `complete: false`.
- `subagents-protocol.test.ts`: 3 trường mới + chặn biên.
- Firefox mới `herdview/test/ui/evidence-firefox.mjs`, manifest entry `evidence` (builds web, fixture fake, devices desktop +
  phone). Fixture: 1 worker, 3 request (R3 hiện tại `verified`, R2 `partial` có suite bỏ qua + lý do, R1 không verify); `agents.report`
  của R1 trả **muộn** 300 ms. Soi: mở panel → EvidencePanel của R3 đọc "Đã xác minh…"; chọn R2 → không còn chữ của R3, thấy partial +
  tên suite bỏ qua + lý do; chọn R1 rồi ngay lập tức R3 → innerText không bao giờ chứa chữ của R1; phone: tab [Báo cáo | Kiểm chứng],
  control ≥ 44×44, `scrollWidth <= clientWidth`; contrast WCAG (hàm `contrast` của `s4-agents`) trên phần tử mới; `page.err()` rỗng;
  không ghi nào tới backend. Ảnh 1440×900 và 390×740 → `/tmp/o74a/shots/`.

## Ràng buộc

- Mọi lệnh bash có `timeout`: một file test ≤ 300 s; `npm run typecheck` ≤ 300 s; `node --test "test/*.test.ts"` ở `herdview`
  ≤ 1200 s; một suite Firefox `npm run verify -- --out /tmp/o74a/run-<tên> --only <suite>` ≤ 900 s, một lúc một suite.
- Môi trường sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- **Không build vào `herdview/dist`** (`herdgate view` cục bộ phục vụ từ đó) — `verify --out` tự build ra thư mục `--out`.
- Không thêm RPC/poll/socket; không đổi `plugin/**`; không đổi kiểu web khác ngoài 3 trường của `SubagentEvent`; text của worker
  hiển thị bằng text node (không HTML/link).
- Trả phí: `herdview` typecheck sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (hc-backend-robust "a failed reopen…",
  s6-rpc-count "a real backend counts…"); Firefox `--only evidence`, `--only s4-agents`, `--only fleet` pass.
- Trong báo cáo: mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; nêu lệch so với brief/thiết kế; lỗi nói thẳng.

## Trả

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Cha tự kiểm lại trong cùng checkout; báo cáo của bạn là dữ liệu không tin mặc định.
