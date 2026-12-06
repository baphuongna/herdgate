# O7-2 — RunUsage và RunEvent từ transcript Pi: token/chi phí theo request, dòng thời gian có con trỏ

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`). Cây có thay đổi **chưa
commit của O7-1** đã được cha nghiệm thu (nếu brief này nói tiếp request trước: đó là việc của chính bạn;
nếu bạn là worker mới: **đừng đụng** các file O7-1 ngoài chỗ brief này yêu cầu). Cha là Pi ở pane `wR:p1`.
**KHÔNG commit, KHÔNG amend, KHÔNG tạo worktree, KHÔNG git add/checkout/stash.**

Hợp đồng: `docs/specs/2026-12-05-herdview-ux-tavrix/O7-evidence-core.md` — đọc **toàn bộ**; brief này làm
**§3 (RunUsage, RunEvent, RunTrace)**. Số đo dạng dòng transcript, ngữ nghĩa thời gian, `usage`, models-store
đã ghi ở §3 — **kiểm lại** trước khi dựa vào. Không làm §4, không đụng UI (`herdview/src/components/**`).

## Việc

### A. `plugin/agents/server/run-trace.mjs` (module mới, chỉ đọc)

`traceRequest(state, id, proof, { cursor, limit, limits, modelsStore })` → `RunTrace` (§3). Tuân theo:

1. **Cùng nhài và khớp prompt với `scan()`** (`transcript.mjs:186` `visit`; luật ở `:199`, `:212–216`;
   `BOOKKEEPING` `:180`; `locate` `:36`, `withSnapshot` `:58`, ngân sách `:13–14`). Nếu thấy nên tách hàm
   chung thì tách, nhưng **hành vi và test của `scan`/`outcome` không đổi**.
2. Đoạn request: từ offset của proof → dòng user khớp hash prompt bắt đầu → kết thúc ở dòng assistant **đầu
   tiên không có khối `toolCall`** (mọi `stopReason`); dòng sau không thuộc request. Dòng cuối đang viết dở →
   `inFlight: true`. Chạm ngân sách → `truncated: true`. Nhài/khớp prompt hỏng → `reason` = mã của `scan`
   (`lineage`, `prompt`, `structure`, `entry_type`, `tool_result`), `usage: null`, `events: []`.
3. Sự kiện đúng §3: assistant → `message` (`startAt = message.timestamp`, `endAt = row.timestamp`,
   `durationMs`, `status` theo `stopReason`: stop/toolUse → `ok`, error → `error`, aborted → `aborted`,
   length → `limit`); mỗi khối `toolCall` → `tool` (`running`, start = end của dòng assistant) đến khi có
   `toolResult` (`ok`/`error`, end = timestamp của result, `durationMs`); `compaction` (`tokensBefore`),
   `model_change`, `thinking_level_change` → sự kiện cùng tên; dòng user khớp → `message` role `user`.
   `eventId` = `<entryId>` hoặc `<entryId>#<blockIndex>`; `parentEventId` = `row.parentId` (toolCall → id
   dòng assistant); `detailRef` = `<file>#<entryId>`. **Không bao giờ** chữ, args, kết quả, thinking.
4. `RunUsage`: tổng theo các dòng assistant của đoạn; `turnsWithoutUsage`; `contextUsed` của dòng assistant
   cuối; `contextLimit` từ models-store (provider + model của dòng assistant cuối; đọc file ≤ 2 MiB, sai
   dạng → `null`); `cost.basis` (`totalFromProvider` false ở mọi dòng → `pi-price-table`; true ở mọi dòng →
   `provider`; lẫn → `mixed`); `toolCalls`, `toolErrors`, `compactions`, `startedAt`, `endedAt`.
   Một lượt thiếu `usage` → các tổng token và `cost` là `null`.
5. Phân trang: cũ nhất trước; `cursor` = `eventId` → trả các sự kiện **sau** nó; `limit` 1–100 (mặc định 50);
   `next` = `eventId` cuối khi còn sự kiện; con trỏ không có trong đoạn (request đã khác, file khác) → lỗi
   rõ ràng `Unknown cursor`, client đọc lại từ đầu.

### B. Plugin

- `reportRecord` (`report.mjs:15`) ghi thêm `proof: request.proof` để request đã đóng còn dò được (request
  cũ hơn → `reason: "no_proof"`).
- `control.trace(ref, { requestId, cursor, limit })`: request hiện tại (proof trong record) hoặc request
  lịch sử (proof trong file report qua `readReport`); `requestId` không tồn tại → từ chối rõ ràng.
  `control.report()` thêm `usage` (chạy `traceRequest` lúc đọc, cùng ngân sách).
- CLI `trace <id> [--request <id>] [--cursor <eventId>] [--limit n]` (đọc, in kiểu `report`); USAGE
  (`delegate.mjs`), `index.mjs` (danh sách lệnh), README mục mới sau "Kiểm chuẩn của dự án": nói rõ số
  token/chi phí là Pi tự tính, không phải hoá đơn; thinking/không bao giờ có chữ.
- `install.mjs` `assets`: thêm `server/run-trace.mjs` (bắt buộc — bundle liệt kê từng file).

### C. Web đọc được

- `herdview/src/lib/protocol/subagents.ts`: `agents.timeline` vào `SUBAGENT_READ_METHODS`; `parseSubagentCall`
  kiểm `requestId`, `cursor` (`^[A-Za-z0-9#@._-]{1,80}$`), `limit` (số nguyên 1–100); `toRunTrace(raw)` và
  `toRunUsage(raw)` **chặn biên**: sự kiện ≤ 100, chuỗi cắt 240, thời điểm ISO hoặc `null`, số hữu hạn ≥ 0
  hoặc `null`, dòng sai dạng bỏ; `SubagentReport.usage`.
- `herdview/adapter/subagents.ts`: `PluginControl.timeline`; gọi — **phát hiện tính năng**: plugin đang bật
  không có `timeline` (bundle cũ) → `AdapterError` rõ ràng ("plugin chưa có trace: cài bundle mới"), không văng.
  `hv.ts` phân loại read tự động qua `SUBAGENT_READ_METHODS` (`:24`, `:110`) — kiểm lại.

### D. Test

- `test/agents-run-trace.test.ts` (mới; dựng JSONL bằng helper kiểu `jsonl()`/`promptRow()`/`replyRow()` ở
  `test/agents-plugin.test.ts:251–254`): 2 request trong một file → mỗi request dò riêng, dòng sau câu trả
  lời không lọt; tool running/ok/error với đúng thời điểm; tổng token, `contextUsed`; thiếu `usage` → tổng
  `null`, `turnsWithoutUsage`; compaction/model_change thành sự kiện; dòng dở → `inFlight`; ngân sách →
  `truncated`; nhài sai → `reason`; con trỏ + `next`; models-store (file tạm qua tham số) có/không model.
- `test/agents-plugin.test.ts`: `trace <id>` sau khi request settle; `report` có `usage`; worker đã đóng →
  `trace --request <cũ>` đọc từ proof trong file; `cursor` sai dạng bị từ chối.
- `herdview/test/subagents-protocol.test.ts`, `subagents-adapter.test.ts` cho C (kể cả bundle cũ không có
  `timeline`).

## Ràng buộc

- Mọi lệnh bash có `timeout`: test một file ≤ 300 s, **trừ** `node --test test/agents-plugin.test.ts
  test/agents-transcript.test.ts test/agents-policy.test.ts` (~282 s) → `timeout 900`; build ≤ 300 s.
- Môi trường sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- Trả phí: các file agents test pass (kể cả `test/agents-verify-proof.test.ts` của O7-1); ở `herdview`:
  `npm run typecheck` sạch, `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (hc-backend-robust "a failed
  reopen…", s6-rpc-count "a real backend counts…"); suite Firefox `s4-agents` và `fleet` pass (một lúc một
  suite, ≤ 900 s).
- Trong báo cáo: mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; lỗi nói thẳng.

## Trả

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Cha tự kiểm lại trong cùng checkout; báo cáo của bạn là dữ liệu không tin mặc định.
