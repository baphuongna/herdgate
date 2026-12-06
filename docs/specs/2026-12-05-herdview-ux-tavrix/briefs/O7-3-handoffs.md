# O7-3 — HandoffEvent: các cạnh bàn giao (cha ⇄ worker, worker → worker) đọc từ dữ liệu có

Tiếp nối request `094d87fc` của bạn (O7-2, Cha đã nghiệm thu `b3fec557`). Làm trên cùng checkout
`/home/bom/source/herdgate` (HEAD `6ad0299f`); cây sạch trừ `docs/research/2026-12-05-crossdesk/` (không phải
của bạn). **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash.** Hợp đồng: `O7-evidence-core.md` **§4**
— đọc lại §0 và §4 trước khi làm. Không làm UI (`herdview/src/components/**`), không làm gì ngoài §4.

## Vì sao

Thiết kế delegate (`02-design-delegate.md` §3.2, HandoffLanes) vẽ một request như một cạnh đi từ cha
tới worker rồi quay lại. Hôm nay `history` chỉ có dòng sự kiện lẻ (`request`, `restore`, `verdict`…); web
phải tự đoán "ai gửi cho ai, lúc nào, đã nhận chưa". O7-3 cho plugin tính các cạnh đó **từ dữ liệu đã có**,
không thêm ghi mới.

## Số đo của Cha tại HEAD `6ad0299f` [Đ] — kiểm lại

- `history()` (`control.mjs` ~`:1935–1975`) trả `{ worker, since, events }`; event có khoá
  `at, kind, requestId, current, endedAt, phase, outcome, model, thinking, verdict, retired, then, source,
  compactions, mode, role, profile, decision`. Request lịch sử đọc từ file report (`startedAt, phaseAt, phase,
  result, verdict, retirement, retry`; `delivery` chỉ còn `{ phase }` — `report.mjs` `reportRecord`); request
  hiện tại từ record (`phaseAt` = `request.at`; `delivery` đủ `{ session, phase, outcome, acceptedAt?, revision? }`).
- Registry thật (173 worker, chỉ đọc): `delivery.phase` đều `accepted` (168), `acceptedAt` có ở 158; log còn
  `close` 6, `verdict` 13, `resume` 1, `hold`/`unhold` 2/2, `restore` 3 (LOG_MAX 60); `handedOff` **chưa worker
  nào có** (takeover `handoff --from` chưa dùng trên máy này — làm theo code, không theo dữ liệu).
- Code: `takeoverBrief` `:146`; takeover ghi `handedOff: { to, at }` + log `{ kind: "handoff", to }` ở `:1104`,
  successor `launch` `:1115`; `retirement: { phase: "closing"|"closed"|"uncertain", by: "parent"|"auto",
  reason, at }` `:1165–1239`; `close` log `{ kind: "close", forced? }` `:1287`; `restore` log `{ kind: "restore",
  then? }` `:1391,1436`; `resume` log `{ kind: "resume", model?, thinking? }` `:1470`; delivery khởi tạo
  `phase: "pending"` `:674`; `publicWorker` `:271` tính `waiting: "parent_gone" | "parent_session" | null`.
- `delivery.phase` về bản chất là một trong `pending` → `sending` → `accepted` | `uncertain` (xem
  `return.mjs`, `pi-inbox.mjs`); `delivery.outcome` ghi kết quả bàn giao.

## Việc

### A. `plugin/agents/server/handoffs.mjs` (mới, thuần)

`handoffsOf({ worker, requests, liveWaiting })` → `HandoffEvent[]` (§4), xếp theo thời gian, ổn định
(cùng dữ liệu → cùng mảng). `at` là ISO; **không bịa thời gian**: cạnh chỉ biết phase (request lịch sử,
`delivery.phase` mà không có `acceptedAt`) thì `at: null`. `eventId = "<phase>:<at|->:<requestId|->"`.
`fromId`/`toId`: `parent:<terminalId>` (theo `worker.parent.terminalId`) hoặc `worker:<id>`.

| phase | Từ đâu | origin |
|---|---|---|
| `dispatched` | mỗi request: `startedAt`, cha → worker | `cli` |
| `replied` | request có `outcome` (kết quả đã ghi): `phaseAt`/`endedAt` của phase cuối, worker → cha | `plugin` |
| `delivery_waiting` | `delivery.phase === "pending"`: kèm `waiting` (`parent_gone`/`parent_session`/`null` — lấy từ `publicWorker`/`liveWaiting`, không tính lại) | `plugin` |
| `delivery_uncertain` | `delivery.phase === "uncertain"` | `plugin` |
| `accepted` | `delivery.acceptedAt` (hoặc `phase === "accepted"` → `at` = `acceptedAt` hoặc `null`) | `plugin` |
| `taken_over` | log `handoff{to}` + `worker.handedOff`: worker này → `worker:<to>` | `cli` |
| `resumed` | log `resume` / `restore` (`restore.then` = ghi chú) | `cli` |
| `closed` | `retirement.phase === "closed"` (`by: "auto"` → `auto`, `by: "parent"` → `cli`) hoặc log `close` | theo `by` |

Cạnh theo request mang `requestId`; cạnh theo worker (`restore`, `close` không thuộc request) mang `null`.
Không thêm trường nào vào record; không RPC mới.

### B. Plugin

- `history()` trả thêm `handoffs` (đã sắp); `control.history` là nguồn duy nhất.
- CLI `history` (text): in thêm khối cuối `handoffs:` một dòng mỗi cạnh
  (`<giờ> dispatched request <8 hex> · parent → worker` …) chỉ khi có cạnh; **không đổi** các dòng sự kiện
  hiện có (test đang soi). USAGE một câu.
- README: mục ngắn sau mục trace.

### C. Web

- `herdview/src/lib/protocol/subagents.ts`: `SubagentHistory.handoffs?: SubagentHandoff[]` qua
  `toSubagentHistory`, có chặn biên như các hàm cùng file (phase ngoài 7 giá trị → bỏ; `at` ISO hoặc `null`;
  chuỗi cắt; ≤ 200 cạnh). Adapter không cần đổi (`agents.history` đã đi qua `toSubagentHistory`).

### D. Test

- `test/agents-handoffs.test.ts` (mới): bản ghi dựng tay — spawn + 1 request (dispatched → replied →
  accepted đủ `acceptedAt`) + close bởi `auto`; request lịch sử chỉ có `delivery.phase: "accepted"` → `at:
  null`; pending + `parent_gone` → `delivery_waiting` kèm `waiting`; `uncertain`; `handedOff` + log handoff
  → `taken_over`; `resume`/`restore` → `resumed`; không request → chỉ `spawn`? (không có cạnh nào nếu chưa
  gửi gì); thứ tự thời gian; `eventId` ổn định; không có khoá chữ của brief/reply.
- `test/agents-plugin.test.ts`: sau một request settle + callback nhận (`return accepted`) → `history --json`
  có `handoffs` đúng bộ ba `dispatched/replied/accepted` cho request đó, `fromId`/`toId` đúng fixture; đóng
  worker → thêm `closed`. Text có khối `handoffs:` và các dòng cũ không đổi.
- `herdview/test/subagents-protocol.test.ts`: mapping + chặn biên.

## Ràng buộc

- Mọi lệnh bash có `timeout`: test một file ≤ 300 s, **trừ** `node --test test/agents-plugin.test.ts
  test/agents-transcript.test.ts test/agents-policy.test.ts` (~400 s) → `timeout 900`.
- Môi trường sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- **Không build vào `herdview/dist`** (lần trước `npm run build` đã làm mới thư mục đó — `herdgate view`
  cục bộ phục vụ từ đó). Cần build thì `--outDir /tmp/...`. Brief này không cần build.
- Trả phí: các file agents test pass; `herdview`: `npm run typecheck` sạch, `node --test "test/*.test.ts"`
  chỉ 2 fail có sẵn (hc-backend-robust "a failed reopen…", s6-rpc-count "a real backend counts…"); Firefox
  `--only s4-agents` và `--only fleet` pass (một lúc một suite).
- Trong báo cáo: mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; lỗi nói thẳng.

## Trả

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Cha tự kiểm lại trong cùng checkout; báo cáo của bạn là dữ liệu không tin mặc định.
