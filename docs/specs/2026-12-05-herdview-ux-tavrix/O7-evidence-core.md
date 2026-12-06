# O.7 — Hợp đồng lõi cho bằng chứng (VerifyProof, RunUsage, RunEvent, HandoffEvent)

Cha viết trước khi giao (06/12 10:30), từ số đo trong code tại HEAD `595dceb1`. Mọi brief O7-* lấy định
nghĩa từ đây; nếu đo ra khác thì sửa file này trước, rồi làm.

## 0. Số đo [Đ] — đã có gì, thiếu gì

| Thứ | Đã có | Chưa có |
|---|---|---|
| Runner `herdview/scripts/verify.mjs` | ghi `head`, `dirty`, `at` (`:289–298`), `startedAt`, `changed`, `jobs[]` (`suite, build, status, exit, durationMs, reason?, log?`), `summary`, `exit`, `dryRun`; `hash` = SHA-256 của **đúng file** `report.json` đã lưu (`:404–417`) → `report.json`, `report.hash`, `report.md` | `worktree` (đường dẫn gốc đã đo), `runner`, `finishedAt`; lý do skip dạng **máy** (hiện là chữ Anh ở `select()` `:61–75`); `reason` cho fail |
| Plugin `plugin/agents/server/control.mjs` | `readEvidence(out)` `:294–304` đọc `report.json` + `report.hash` → `{head, dirty, reportHash, path, exit, summary}`; lệnh `verify <id> [-- cmd]` `:1689–1713` **chỉ với worker có worktree riêng** (`:1693` từ chối worker làm trong thư mục cha), ghim `worker.evidence` (cấp **worker**, đi theo request kế tiếp); `report <id> [--request]` `:519–540`; `history` `:1757–1795` | bằng chứng **cấp request**; đường gắn một lần verify do cha chạy (worker trong thư mục cha — toàn bộ worker của phiên này); trạng thái "đã xác minh" tính từ dữ liệu; cây git của request lúc bắt đầu/kết thúc |
| Transcript Pi của worker | `transcript.mjs`: proof trước prompt (`beforePrompt` `:108`: offset, file, edge hash, leaf id), quét theo nhài `parentId` từ proof (`scan` `:186`, `outcome` `:270`), ngân sách 64 MiB / 2 s; dòng `{type:"message", id (8 hex), parentId, timestamp, message:{role, content, model, provider, thinkingLevel, stopReason, durationMs, usage:{input, output, cacheRead, cacheWrite, reasoning, totalTokens, cost:{…, total, totalFromProvider}}}}`; khối `toolCall{id,name,arguments}`, `toolResult{toolCallId, toolName, isError, durationMs, timestamp}`; dòng `compaction{tokensBefore, usage?}`, `model_change`, `thinking_level_change` (đo trên transcript thật 2,85 MB / 802 dòng / 2 request của worker `1cd4aae7`) | tổng token/chi phí **theo request**; dòng thời gian sự kiện **theo request**; giới hạn ngữ cảnh (có ở `~/.pi/agent/models-store.json`: `contextWindow: 1000000` cho `zai/glm-5.4`, tiền tệ không ghi) |
| Lịch sử | `history` ghép `spawn` + `worker.log` (kinds: `spawn, handoff{to}, request, retry{requestId}, restore, resume, model, hold, unhold, interrupt, verify, verdict{requestId}, close, dispatch_rejected, unverified_reply`) + sự kiện transcript | `requestId` và `from`/`to` tường minh cho các cạnh bàn giao |

**Sửa D10 §1:** câu "verify.mjs chưa ghi HEAD/dirty" là **sai** — runner đã ghi `head`, `dirty`, `at`.

## 1. RequestRef và cây git của request

- `RequestRef = { workflowId, workerId, requestId }` — ba UUID đầy đủ. Plugin **không có** khái niệm
  `generation`; web khoá theo ba id + cờ `current`.
- `RequestTree = { cwd, branch, headAtStart, headAtEnd, dirtyAtEnd }` — plugin đọc **chỉ** bằng
  `git -C <cwd>` (`rev-parse --abbrev-ref HEAD`, `rev-parse HEAD`, `status --porcelain`), mỗi lệnh
  trần 10 s, qua helper `git()` có sẵn (`worktree.mjs:23`); lỗi/không phải repo → `null`. `headAtStart` đọc
  lúc tạo request (cạnh `beforePrompt`, `control.mjs:589–590`); `headAtEnd`/`dirtyAtEnd` đọc **một lần**
  khi request lần đầu vào phase cuối (sau `observeRequest`, trong `observe()`); chưa đọc → `undefined`
  (không hiện ra JSON), đọc lỗi → `null`. Request gửi **trước** khi có tree (bản cũ) không có `tree` và
  **không** được đọc bù từ thư mục hiện tại [Đ: `131dccad` của `6912e341` từng bị ghi `headAtEnd 595dceb1`
  dù kết thúc ở `396590fd…` → sửa, test red→green].

## 2. VerifyProof (cấp request)

```ts
interface VerifyProof {
  v: 1;
  request: RequestRef;                 // plugin ghi lúc gắn
  source: "run" | "attach";            // run: `verify <id> -- cmd` trong checkout của worker; attach: lần chạy ở nơi khác do cha gắn
  reportHash: string;                  // "sha256:" + 64 hex; plugin tự tính lại từ bytes report.json lúc gắn
  headSha: string | null;              // report.head (40 hex) hoặc null
  dirty: boolean | null;
  at: string | null;                   // report.at (SHA chạy với --at) hoặc null
  worktree: string | null;             // MỚI trong report: đường dẫn gốc runner đã đo
  exit: number | null;                 // null khi runner bị giết vì trần thời gian
  dryRun: boolean;
  ranAt: string;                       // report.startedAt (runner ghi epoch ms; proof đổi sang ISO)
  finishedAt: string | null;           // MỚI trong report (epoch ms như startedAt; ISO trong proof)
  runner: { node: string; platform: string } | null;   // MỚI trong report
  summary: { pass: number; fail: number; timeout: number; refused: number; skipped: number; total: number };
  suites: Array<{ name: string; build: string | null; status: "pass" | "fail" | "timeout" | "refused" | "skipped";
                  exit: number | null; durationMs: number | null;
                  skipKind: "selected" | "builds" | "known_fail" | "real_fixture" | "changed" | null;
                  reason: string | null }>;            // ≤ 400 dòng, reason ≤ 240 ký tự
  findings: Array<{ suite: string; build: string | null; status: "fail" | "timeout" | "refused"; reason: string | null; log: string | null }>;
  status: "verified" | "partial" | "failed" | "dry_run" | "unbound";
  headMatch: boolean | null;           // headSha === request.tree.headAtEnd; null khi không biết cây của request
  boundAt: string;                     // ISO, lúc plugin gắn
}
```

**Runner thêm vào `report.json`** (giữ `v: 1`, chỉ thêm trường): `worktree` (toplevel), `runner`,
`finishedAt`; mỗi job `skipKind` (máy đọc được, thay vì dịch chữ Anh) và `reason` cho fail (dòng lỗi đầu
tiên của log, ≤ 240 ký tự). Hash vẫn là SHA-256 của đúng file đã lưu.

**Luật gắn** — hàm thuần `bindVerification({ report, hashText, request, source, now })` trong plugin:
1. `unbound`: không đọc được `report.json` / `v !== 1` / `report.hash` thiếu hoặc sai dạng / SHA-256 tính
   lại từ bytes **không** bằng / `exit` không phải số nguyên khi không dry-run.
2. `dry_run`: `report.dryRun === true` — lần chạy thử, không bao giờ là "đã xác minh".
3. `failed`: `exit !== 0` hoặc có job `fail | timeout | refused`.
4. `partial`: `exit === 0` nhưng có job skipped với `skipKind ∈ {selected, builds, changed}`.
5. `verified`: còn lại (chỉ bỏ qua `known_fail` / `real_fixture`).

Ghi chú nghiệm thu O7-1 [Đ]: job skip **không có** `skipKind` (report của runner cũ) đọc là loại
không rõ → `partial` — report sản xuất trước thay đổi này không bao giờ là `verified` (gate đầy đủ
O5b-3b, 34 pass + 3 skip real-fixture, gắn vào request thật → `partial`). Lần gắn sau nhất thắng, kể cả
`unbound` (log giữ từng lần: hash, head, trạng thái); `unbound`/`dry_run` không thành "evidence mới nhất"
của worker. `verify <id> [-- cmd]` kèm `--request` bị từ chối (chỉ `--attach` gắn vào request nêu rõ).
`MAX_REPORT_BYTES` của report file 64 KiB → 512 KiB (proof xấu nhất ~240 KiB pretty-printed; file thật
hôm nay ≤ 6,8 KB, proof 37 suite 7,4 KB).

"Verified" **không phải** verdict, không phải phát hành. `headMatch` chỉ so `headSha` với
`request.tree.headAtEnd`.

**Lưu**: `request.verification` (cấp request) → có trong `reportRecord` (`report.mjs:15`) và file report;
log `{ at, kind: "verify", requestId, source, status, reportHash, head }`. `worker.evidence` cũ giữ nguyên
vai trò "mới nhất" cho dòng `status`, lấy từ proof mới nhất (`{head, dirty, reportHash, path, exit, summary,
at, command}`). [Đ] `readEvidence` (`control.mjs:294–304`) hiện *tin* `report.hash`, không tính lại — O7-1
bắt buộc tính lại.

Hai cỡ, để `ls`/callback không phình (400 suite × ~150 B): **đầy đủ** (`VerifyProof` có `suites`) chỉ ở
`report` và `results`; **gọn** `{ status, source, headSha, headMatch, reportHash, exit, summary, findings (≤ 20) }`
ở `publicWorker` (`control.mjs:268`) → `ls`, `status`, callback.

**CLI**:
- `verify <id> --attach <dir> [--request <requestId>]` — không chạy gì; đọc `<dir>/report.json` +
  `report.hash`, gắn vào request (mặc định: request hiện tại, không có thì request cuối; `--request` để gắn
  vào request lịch sử). In `{ ok, status, verification }`; `ok` đúng chỉ khi `verified`; exit 0 khi gắn
  được (`status ≠ unbound`), 1 khi `unbound` hoặc từ chối.
- `verify <id> [-- cmd]` (worktree) — sau lần chạy, gắn cùng hàm với `source: "run"` vào request hiện
  tại/cuối, bên cạnh `worker.evidence` cũ.
- `report <id> [--request <requestId>]` — thêm `verification` (đầy đủ) và `tree` (`control.mjs:519`,
  `delegate.mjs:356`; cờ `--request` đọc qua `values.request`).
- `verify <id> [-- cmd]` cũ (`control.mjs:1689`, `delegate.mjs:368`) từ chối worker không có checkout riêng
  ở `:1693` — **giữ nguyên** cho lệnh chạy; `--attach` đi nhánh riêng, không qua `:1693`.

**Web đọc**: `agents.report` trả `verification: VerifyProof | null`, `tree: RequestTree | null`.

**Callback** [Đ] gửi ngay lúc có câu trả lời (`return.mjs:61,72–80`, `evidence` là của worker chép vào request lúc
gửi — `control.mjs:591`): lần verify chạy **sau** câu trả lời không bao giờ nằm trong callback của chính
request đó. Cha đọc ở `results` (mỗi dòng mang `verification` gọn của request nó nêu) hoặc `report`. Request
lịch sử (không còn là `worker.request`) được gắn qua `annotateReport` (`report.mjs:73`, hiện chỉ cho `verdict` →
thêm `verification`).

## 3. RunUsage và RunEvent (từ transcript, O7-2)

```ts
interface RunUsage {
  v: 1; request: RequestRef; source: "pi-transcript"; observedAt: string; complete: boolean;
  model: string | null;                  // "provider/model" của lượt assistant cuối
  thinking: string | null;
  turns: number;                         // số lượt assistant trong request
  turnsWithoutUsage: number;             // lượt không có `usage` (Pi luôn ghi; ≠ 0 thì tổng dưới đây là null)
  inputTokens: number | null; outputTokens: number | null; cacheReadTokens: number | null;
  cacheWriteTokens: number | null; reasoningTokens: number | null; totalTokens: number | null;
  cost: { total: number; currency: null; basis: "pi-price-table" | "provider" | "mixed"; fromProvider: boolean } | null;
                                         // Pi tự tính theo bảng giá của nó (totalFromProvider=false), không phải hoá đơn; Pi hiện "$" ở footer
  contextUsed: number | null;            // cỡ prompt của lượt assistant cuối = input + cacheRead + cacheWrite
  contextLimit: number | null;           // contextWindow của provider/model trong models-store của Pi; không có → null
  toolCalls: number; toolErrors: number; compactions: number;
  startedAt: string | null; endedAt: string | null;   // dòng prompt của request → dòng assistant cuối
}
interface RunEvent {
  eventId: string;                       // "<entryId>" hoặc "<entryId>#<blockIndex>" cho toolCall
  request: RequestRef; kind: "message" | "tool" | "compaction" | "model_change" | "thinking_change";
  role: "user" | "assistant" | "toolResult" | null; toolName: string | null;
  status: "ok" | "error" | "aborted" | "limit" | "running" | "unknown";   // limit = stopReason "length"
  startAt: string | null; endAt: string | null; durationMs: number | null;   // null khi Pi không ghi thời gian — không bịa
  parentEventId: string | null;          // entry cha theo nhài (toolCall → lượt assistant chứa nó)
  detailRef: string;                     // "<file>#<entryId>" — không bao giờ chữ/args/kết quả
}
interface EventPage { request: RequestRef; source: "pi-transcript"; events: RunEvent[]; next: string | null; truncated: boolean; inFlight: boolean }
interface RunTrace { request: RequestRef; source: "pi-transcript"; usage: RunUsage | null; page: EventPage; reason: null | "no_proof" | "no_file" | "busy" | "lineage" | "prompt" | "structure" | "entry_type" | "tool_result" }
// proof hỏng `file`/`edge` → `no_file`/`lineage`; đọc trong lúc Pi đang ghi → `busy` [nghiệm thu O7-2]
```

**Số đo** [Đ] trên transcript thật của `1cd4aae7` (802 dòng, 2 request): header
`{type:"session",version:3,id,timestamp,cwd}`; `model_change {id,parentId,timestamp,provider,modelId}`;
`thinking_level_change {…,thinkingLevel}`; `message:user {message:{role,content,timestamp(number ms)}}`;
`message:assistant {message:{role,content[],api,provider,model,usage,stopReason,timestamp(number ms),responseId,
rawStopReason,durationMs,thinkingLevel}}` — `message.timestamp` là lúc **bắt đầu** sinh, `row.timestamp` (ISO) là
lúc **xong** = start + `durationMs` (3274 ms, khớp); `message:toolResult {message:{role,toolCallId,toolName,
content,isError,durationMs,timestamp(number ms)}}` — `timestamp` là lúc ghi kết quả, tool chạy trong
`[timestamp − durationMs, timestamp]`; `compaction {…,summary,firstKeptEntryId,tokensBefore,details,usage,fromHook,
systemMessage}`. Khối của assistant: `thinking`, `text`, `toolCall{id,name,arguments}`; `toolResult` nối bằng
`toolCallId`. `usage` có ở **381/381** dòng assistant: `{input, output, cacheRead, cacheWrite, reasoning,
totalTokens, cost{input,output,cacheRead,cacheWrite,total,totalFromProvider}}`;
`totalTokens === input + output + cacheRead + cacheWrite` đúng 381/381; `stopReason` gặp `toolUse` 379, `stop` 2
(`scan` còn xử lý `error`, `aborted`, `length`). Nhài thẳng: `row.parentId === id dòng trước` suốt phiên.
models-store: `<PI_CODING_AGENT_DIR hoặc ~/.pi/agent>/models-store.json` (103 KB, 0600) dạng
`{ "<provider>": { models: [ { id, name, api, provider, baseUrl, reasoning, input, cost{input,output,cacheRead,
cacheWrite[,tiers]}, contextWindow, maxTokens, … } ], lastModified, etag, checkedAt } }`; `zai/glm-5.4`:
`contextWindow 1000000`, `maxTokens 131072`. Pi dùng `model.contextWindow || 128000` để quyết định nén
(`compaction.js:173–176`, `:200`).

Đoạn của request: từ offset của proof, **cùng luật nhài và khớp prompt với `scan()`** (`transcript.mjs:186`
`visit`), bắt đầu ở dòng user khớp hash prompt, kết thúc ở **dòng assistant đầu tiên không còn khối
`toolCall`** (bất kể `stopReason`); dòng sau đó không thuộc request. Dòng cuối đang viết dở → `inFlight`.
Ngân sách 64 MiB / 2 s như cũ; `truncated` khi chạm ngân sách. Không có chữ, args, kết quả, thinking.
`usage` thiếu ở một lượt → các tổng token là `null`, `turnsWithoutUsage > 0`. Sự kiện: dòng assistant →
`message` (start = `message.timestamp`, end = `row.timestamp`); mỗi khối `toolCall` → `tool` (`running`,
start = end của dòng assistant) cho tới `toolResult` (`ok`/`error`, end = timestamp của result, duration);
`compaction`, `model_change` → sự kiện cùng tên, `thinking_level_change` → `thinking_change`; sự kiện `tool`
có `role: "toolResult"`, sự kiện bookkeeping có `role: null`. `eventId`: `<entryId>` hoặc `<entryId>#<blockIndex>`;
`parentEventId` = `row.parentId` (toolCall → id dòng assistant); `detailRef` = `<file>#<entryId>` (web chỉ nhận tên file).

**Lưu/đọc**: proof của request được ghi thêm vào `reportRecord` (nhỏ, ~200 B) để request đã đóng còn dò
được; request cũ hơn thay đổi này → `reason: "no_proof"`. RPC mới `agents.timeline {id, requestId?, cursor?,
limit?}` (`limit ≤ 100`, mặc định 50, cũ nhất trước; `cursor` = `eventId` cuối trang trước) → `RunTrace`;
`agents.report` thêm `usage`. CLI `trace <id> [--request <id>] [--cursor <eventId>] [--limit n]`.

## 4. HandoffEvent (O7-3)

```ts
interface HandoffEvent {
  eventId: string;                  // "<phase>:<at|->:<requestId|->"
  workflowId: string | null; workerId: string | null; requestId: string | null;
  fromId: string; toId: string;     // "parent:<terminalId>" hoặc "worker:<workerId>"
  phase: "dispatched" | "replied" | "delivery_waiting" | "delivery_uncertain" | "accepted" | "taken_over" | "resumed" | "closed";
  at: string | null;                // ISO; null khi thời điểm chưa từng được ghi — không bao giờ bịa
  origin: "cli" | "plugin" | "auto";
  waiting?: "parent_gone" | "parent_session" | null;   // chỉ delivery_waiting
  outcome?: string;                 // chỉ replied: loại kết quả (reply, provider_error, …), ≤ 40 ký tự
  note?: string;                    // chỉ resumed: ghi chú của restore (send), ≤ 40 ký tự
  reason?: string;                  // chỉ closed: mã lý do retire
  forced?: boolean;                 // chỉ closed: cha đóng bằng --yes
}
```

Plugin ghép từ dữ liệu có, không thêm trường vào record, không RPC mới (`plugin/agents/server/handoffs.mjs`,
thuần; luật đúng như đã nhận — O7-3 `4341d2b7`):

- `dispatched`: `request.startedAt`, cha → worker, `cli`.
- `replied`: khi request có `result`; `at` = kết thúc pha cuối (`phaseAt` khi pha ∈ FINAL và ≠ `startedAt`),
  đúng như mốc `request` của `history`; `outcome` = `result.status`.
- `delivery_waiting`: `delivery.phase === "pending"` **và** request đã có `result` — mọi request đều khởi tạo
  delivery `pending` lúc gửi (`control.mjs:675`), chỉ theo pha sẽ đánh dấu mọi request đang chạy là "chờ";
  `waiting` lấy từ `publicWorker` (`control.mjs:286`), chỉ request hiện tại; `at: null`.
- `delivery_uncertain`: `at: null`.
- `accepted`: `acceptedAt`; report của request cũ chỉ giữ `delivery.phase` (`report.mjs:25`) → `at: null`.
- `taken_over`: `worker.handedOff.to`, thiếu thì log `handoff{to}`; worker thay thế có `workflowId` **mới**
  (`control.mjs:1096,1118`) — cạnh mang `workflowId` của worker cũ (chữ "cùng workflow" của bản đầu sai).
- `resumed`: log `resume`/`restore`, cha → worker, `cli`; `note` = `then`.
- `closed`: `retirement.phase === "closed"` của **từng request** (`by: "auto"` → auto, khác → cli, kèm
  `reason` nếu có) **hoặc** log `close` của cha (`cli`, `forced`, `auto` khi `for: "retry"`).
- Thứ tự: cũ nhất trước; cạnh không giờ xếp sau mọi cạnh có giờ, giữ thứ tự dựng. `--since` giữ cạnh có giờ
  ≥ since và mọi cạnh không giờ. Văn bản CLI: khối `handoffs:` cuối, các dòng sự kiện không đổi.

Web: `SubagentHistory { events, handoffs }` qua cùng RPC `agents.history` — `toSubagentHandoffs` /
`readSubagentHandoffs`: pha/origin ngoài danh sách → bỏ; thiếu lane → bỏ; `at` không phải ISO và không
phải null → **bỏ** (không ép thành null); thiếu `eventId` → dựng lại bằng công thức; cắt 120 (lane),
160 (eventId), 80 (ids), 40 (codes); ≤ 200 cạnh cuối; bundle cũ → `[]`. Adapter `agents.history` bọc
`{ events, handoffs }` — brief O7-3 ghi "adapter không đổi" là sai, không bọc thì cạnh không tới thiết bị.
Web chỉ vẽ cạnh đã xác nhận — thiếu cặp thì "chưa xác nhận liên kết".

Đo trên registry (bản sao, 06/12 12:36): 173 worker, 843 cạnh — dispatched 235, accepted 232 (61 cạnh không
giờ trong 97 worker của terminal cha), replied 223, closed 148 (retire theo request; log `close` 6),
resumed 5; `taken_over` / `delivery_waiting` / `delivery_uncertain` chưa có mẫu thật (0) — chỉ test.
12 request cũ trong registry (worker thời trước 0.11.0) không có `result` → có `dispatched` + `accepted`
nhưng không có `replied` — đúng sự thật, không còn nguồn nào khác. Mã gặp trên dữ liệu thật: `outcome` ∈
{reply, provider_error, interrupted, response_limit, unverified_reply}, `note` = send; không chữ trên cạnh nào.

## 5. Thứ tự giao

O7-1 VerifyProof (runner + plugin + adapter/protocol + test) → O7-2 RunUsage/RunEvent → O7-3 HandoffEvent
→ O7-4 UI (EvidencePanel, RunMetrics, RunTimeline, HandoffLanes theo `02-design-evidence.md`,
`02-design-delegate.md`). Mỗi brief một worker, tuần tự trong checkout của cha, Cha nghiệm thu từng cái.

## 6. Triển khai trên máy này [Đ]

CLI `node bin/herdgate.mjs agents …` và adapter của herdview **không** chạy code plugin trong checkout mà
bản **bundle đã đăng ký với Herdr**: `local:~/.config/herdr/plugins/config/dev.herdgate.agents/herdgate-bundled/
bundle-<md5>` (`index.mjs:35`, đầu `adapter/subagents.ts`). Bản đang bật: `bundle-b441adcdec5bdc347c88f570e034faf7`,
cài 04/12 11:23, trùng HEAD cho mọi file `plugin/agents/server/*` (không đổi từ `f43074f3`). Code O.7 có hiệu
lực thật chỉ sau `node bin/herdgate.mjs agents install` (bundle mới; file mới phải có trong `assets` của
`install.mjs`) — việc của chủ, làm sau nghiệm thu. Test dùng fixture nạp thẳng code trong checkout nên vẫn
đo đúng bản đang sửa.
