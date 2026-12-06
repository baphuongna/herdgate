# O7-4b — Dòng thời gian request (RunTimeline) + Bàn giao theo làn (HandoffLanes) trong panel Subagents

Tiếp nối request `d1ad29e0` của bạn (O7-4a, Cha đã nghiệm thu `db94c85b`, docs `fb82cb40`; đã push, đã build).
Làm trên cùng checkout `/home/bom/source/herdgate` (HEAD `fb82cb40`); cây sạch trừ `docs/research/2026-12-05-crossdesk/`
(không phải của bạn). **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash.** Không đụng `plugin/**`,
`test/agents-*`, `vendor/**`, `herdview/dist`. Đọc trọn trước khi làm: `02-design-evidence.md` §3.2, §5 (RunTimeline),
§6, §7, §8; `02-design-delegate.md` §3.3, §5 (HandoffLanes), §6, §7, **§9 (D07, D09)**; hợp đồng `O7-evidence-core.md`
§3, §4 (**hình dữ liệu thật thắng thiết kế** khi tên trường khác); `herdview/AGENTS.md`.

## Vì sao

Hai màn cuối của thiết kế chưa có chỗ vẽ: dòng thời gian lượt chạy **theo request** (mốc có giờ, không chữ) và các cạnh
bàn giao cha ⇄ worker **theo request**. O7-2 (`agents.timeline`) và O7-3 (`history.handoffs`) đã cấp dữ liệu qua biên web.

## Số đo của Cha tại HEAD `fb82cb40` [Đ] — kiểm lại

- `agents.timeline {id, requestId?, cursor?, limit?}` (`herdview/src/lib/protocol/subagents.ts:45–47`); adapter map
  `toRunTrace` (`adapter/subagents.ts:120–124`, bundle cũ → `subagents_unavailable`); kiểu web `SubagentRunEvent` `:432–449`
  (`eventId, kind message|tool|compaction|model_change|thinking_change, role, toolName, status ok|error|aborted|limit|running|unknown,
  startAt, endAt, durationMs, parentEventId, detailRef, tokensBefore?, model?, thinking?`), `SubagentEventPage` `:451`
  (`events, next: string|null, truncated, inFlight`), `SubagentRunTrace` `:476–485` (`reason` null hoặc
  no_proof|no_file|busy|lineage|prompt|structure|entry_type|tool_result), `readRunTrace` `:572`. **Chưa component nào gọi
  `agents.timeline`.** Mốc thật (`trace --json --limit 2`, request `d1ad29e0`): `{eventId:"78d67fc1", kind:"message", role:"user",
  toolName:null, status:"ok", startAt, endAt, durationMs:12, parentEventId:"4992c3d9", detailRef:"<file>.jsonl#78d67fc1"}`,
  `page.next:"36aed0f8"`. Mốc **không có chữ, không có SHA git**.
- Handoff: `history.handoffs` qua `readSubagentHandoffs` (`:835`); `useWorkerHistory` (`SubagentDetail.tsx:64–81`) hiện chỉ
  giữ `events`. Thật (`643e15f3`): 19 cạnh — dispatched/replied/accepted/closed ×4, resumed ×3; 3 cạnh **không giờ** (`accepted`
  của request cũ, `at: null`); 2 lane `parent:term_…` / `worker:643e15f…`; chưa có `taken_over`/`delivery_waiting`/
  `delivery_uncertain` thật (làm theo code + test).
- Vendor (D07): `handoff-swimlanes`, `agent-handoff`, `run-transit`, `agent-sequence` là **pro** — chỉ mượn thiết kế,
  **không import**; `trace-waterfall` chưa có kit recipe — cũng không import ở lát này. Dùng kit (`Row`, `Segmented`,
  `StatusPill`) và `ol`/`ul` thường.
- Git: không mở `git.show` từ request được — sự kiện không mang SHA, `tree` web không có đường dẫn (`git.show {path, commit}`,
  `src/lib/protocol/git.ts:147`). Lát này chỉ hiện ngữ cảnh Git bằng chữ.
- i18n: chưa có khoá `ux.delegate.*`, `ux.evidence.timeline/gitContext/noEvents/unlinked`. Phone hiện có 2 tab `Segmented`
  kind="tabs" (`SubagentDetail.tsx` ~`:335–345`).

## Việc

### A. RunTimeline — `herdview/src/components/agents/evidence/`
- `timeline-model.ts` (thuần): `timelineOf(trace)` → mốc xếp theo giờ, mốc con (`parentEventId`) nằm dưới cha một cấp;
  `durationMs` null → "không biết", **không vẽ 0**; trạng thái loading | noSource (`reason`) | inFlight | empty | ready;
  luật con trỏ: chỉ đi tới theo `page.next`, gắn với (request, nguồn); `truncated` → nói bị giới hạn.
- `RunTimeline.tsx` (130–190 dòng): gọi `agents.timeline {id, requestId, limit: 50}` **lazy** (desktop: khi panel mở;
  phone: khi tab của nó lần đầu được chọn), một trang đầu; nút **"Thêm"** đọc trang kế theo `next` rồi nối đuôi — không có
  Prev (con trỏ nguồn chỉ đi tới; ghi là lệch so với §3.2 "Prev/Next"); đổi request là xoá; trace của request khác về muộn
  bị bỏ (so `trace.requestId`). `ol` mốc: giờ · loại (lời/lượt; tool + `toolName` + trạng thái; nén ngữ cảnh + `tokensBefore`;
  đổi model/thinking + giá trị) · thời lượng khi biết. Phone luôn danh sách; desktop được thêm **thanh thời lượng CSS thuần**
  chỉ khi có cả `startAt` và `endAt`. `reason`/`inFlight` nói bằng chữ (`noEvents` + mã lý do là dữ liệu). A11y: heading nguồn
  và giờ, mở chi tiết không cướp focus, không auto-scroll, Esc về mốc.
- Ngữ cảnh Git: một dòng từ `tree` của report (nhánh, `headAtStart → headAtEnd`, `dirtyAtEnd`) với chữ `gitContext`; không liên kết.
- Tổng mốc giữ ở máy ≤ 500; không parse `detailRef` thành chữ; không hiện args/kết quả (nguồn không có).

### B. HandoffLanes — `herdview/src/components/agents/handoffs/`
- `handoffs-model.ts` (thuần): `lanesOf({ handoffs, requestId, worker, workerIds })` → lane Cha (`parent:<terminalId>`), lane
  worker, lane worker nhận bàn giao khi có `taken_over`; mỗi lane là danh sách cạnh của **request đang chọn** + cạnh cấp
  worker (`requestId null`: resumed/closed/taken_over), giữ thứ tự của nguồn; cạnh không giờ có cờ "chưa biết giờ", xếp cuối,
  **không bịa**. Trạng thái: heldBy (request đang chạy: "{worker} đang giữ request {id}") | awaitingParent (`delivery_waiting`)
  | delivered (`accepted` → "Cha đã nhận tin, chưa phải phán quyết") | closed | unlinked (`taken_over` tới id không có trong
  `workerIds`, hoặc request đã settled mà thiếu `replied`).
- `HandoffLanes.tsx` (120–180 dòng): desktop hai cột Cha | worker (3 khi có takeover), danh sách dọc, chữ phase + origin + giờ;
  phone xếp chồng: Đang giữ việc → Đang chờ nhận → danh sách. Không drag/drop, không nút chuyển chủ, **không suy cạnh từ thứ tự
  danh sách**. Chỉ vẽ từ `handoffs`; `agents.list` chỉ dùng để kiểm tra worker tồn tại (`workerIds` — truyền từ `SubagentsView`,
  sửa tối thiểu).

### C. Nhúng, i18n, CSS
- Desktop (một cột của panel bên): sau `RunMetrics` thêm `RunTimeline` rồi `HandoffLanes`. Phone: tab `[Báo cáo | Kiểm chứng |
  Dòng thời gian]`; `HandoffLanes` đặt **cuối tab Dòng thời gian** (hoặc cuối tab Báo cáo — chọn một, ghi lý do). Mọi control
  ≥ 44×44; lazy theo tab.
- i18n vi/en: đủ khoá §6 của hai thiết kế (`ux.evidence.timeline/gitContext/noEvents/unlinked`, `ux.delegate.lanes/heldBy/
  awaitingParent/delivered/unlinked`) + từ phase/origin/kind/status/lý do (`ux.timeline.*`, `ux.lanes.*`). ID không dịch.
- CSS vào `evidence.css` (hoặc `handoffs.css` mới), token sẵn có; `prefers-reduced-motion`.

### D. Test
- node `timeline-model.test.ts`, `handoffs-model.test.ts`: mọi trạng thái; con dưới cha; `0` ≠ `null`; con trỏ; cạnh không giờ;
  unlinked; lọc theo request; junk bị bỏ; cùng dữ liệu → cùng kết quả.
- Firefox: mở rộng `evidence-firefox.mjs` (hoặc `timeline-firefox.mjs` + manifest): fixture `agents.timeline` **2 trang qua con
  trỏ** cho R3, R2 `reason: "no_proof"`, một mốc tool `error`, một mốc không `endAt`; `history.handoffs` theo mẫu 19 cạnh thật
  ở trên + 1 `taken_over` tới id lạ. Soi: "Thêm" đọc đúng `cursor` và nối đuôi, hết `next` thì nút biến mất; đổi request là xoá;
  R2 đọc "Nguồn chưa cung cấp mốc lượt chạy"; tool lỗi hiện lỗi; mốc không `endAt` không có số 0; lane Cha/worker đúng cạnh theo
  request; cạnh không giờ có cờ; "Chưa xác nhận được liên kết bàn giao" cho takeover lạ; phone 3 tab ≥ 44×44, không tràn ngang;
  contrast ≥ 4,5:1; `page.err()` rỗng; không ghi. Ảnh 1440×900 + 390×740 → `/tmp/o74b/shots/`.

## Ràng buộc

- Mọi lệnh bash có `timeout`: một file test ≤ 300 s; `npm run typecheck` ≤ 300 s; `node --test "test/*.test.ts"` ở `herdview`
  ≤ 1200 s; một suite Firefox `npm run verify -- --out /tmp/o74b/run-<tên> --only <suite>` ≤ 900 s, một lúc một suite.
- Môi trường sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- **Không build vào `herdview/dist`** (đang phục vụ `herdgate view` cục bộ) — `verify --out` tự build ra `--out`.
- Không import vendor mới (D07); không thêm RPC/poll/socket; không đổi `plugin/**`; kiểu web chỉ thêm nếu bắt buộc (ghi `file:dòng`).
- Trả phí: typecheck sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (hc-backend-robust "a failed reopen…", s6-rpc-count
  "a real backend counts…"); Firefox `--only evidence` (+ suite mới nếu tách), `--only s4-agents`, `--only fleet` pass.
- Trong báo cáo: mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; nêu lệch so với brief/thiết kế; lỗi nói thẳng.

## Trả

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Cha tự kiểm lại trong cùng checkout; báo cáo của bạn là dữ liệu không tin mặc định.
