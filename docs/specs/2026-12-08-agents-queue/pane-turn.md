# A2 — Lượt gõ tay trong pane worker được theo dõi và trả về cha (`adopt`)

Một câu: hôm nay chủ repo gõ "continue" trong pane worker → Pi chạy và trả lời, nhưng plugin không có request → không report,
không callback, không verdict/mốc. Fix: khi quan sát thấy worker **không có request sống** mà agent đang làm việc và transcript có
**user row mới hơn prompt của request trước**, plugin **nhận nuôi** lượt đó thành một request (`source: "pane"`) với bằng chứng
tổng hợp từ chính row đó → toàn bộ máy móc sẵn có chạy nguyên: `outcome` → `recordReturn` → inbox của Pi cha → callback; report,
`verdict`, `retire`, `history`, mốc O9-5.

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này. **Song song có worker O9-6b sửa `herdview/**` + test herdview trong cùng checkout** (file `M`/`??`
dưới `herdview/` là của nó): không đụng, không chạy test herdview, không `git stash/checkout/clean`. Plugin `plugin/agents` v0.13.0.

## Đo thật đã làm bởi Cha [Đ] (08/12 14:35–14:50, HEAD `0907f555`)

- Nguyên nhân: `observeRequest` (`plugin/agents/server/control.mjs:196–205`): `if (!pending && !awaiting) return request;`. Request
  `7e5a300e` của worker `8fa33d8c` là `response_observed` và đã có `delivery.result` (`interrupted`) → `needsOutcome` sai → lượt gõ
  tay **không bao giờ được nhìn**. Không có đoạn code nào nhận lượt ngoài request (grep `manual|unrequested|by hand`: không có).
- Bằng chứng hiện tại bắt **trước** khi gõ: `beforePrompt` (`transcript.mjs:108–123`) = `{ prompt: hash(text), file, offset, dev,
  ino, edge, leaf }`; `outcome` (`:308–328`) quét tới từ `offset`; `entryGate` (`:216–251`) đòi row đầu là user row đúng hash, chuỗi
  thẳng (`parentId` nối), tool result trả lời call sau nó. Lượt gõ tay: không có text trước, và khi event tới có thể đã có assistant
  row → cần bằng chứng **tổng hợp ngược** từ user row cuối.
- Trả kết quả do **inbox của Pi cha** làm (`pi-inbox.mjs:62–82`): nhận claim `delivery.pending` + `result` khớp phiên của chính nó →
  `pi.sendMessage(resultMessage(worker), { triggerTurn: true, deliverAs: "followUp" })`. Vậy request nhận nuôi chỉ cần
  `delivery.session` = phiên Pi ở pane cha — đã có `parentSessionOf(snapshot, worker.parent)` (`control.mjs:406–413`), được tính
  trong `observe` (`:429–437`).
- Request hiện được dựng ở `dispatch` (`control.mjs:679–702`): `floor = agent.state_change_seq`, `proof = beforePrompt(...)`,
  `tree = await treeStart` (trước khi prompt rời), `delivery: { session, phase: "pending" }`; request cũ được `checkpointProgress`
  + `writeReport` trước khi thay (`:698–701`). Tập hợp: `PENDING` `:39`, `FINAL_REQUEST` `:47`, `READY`/`STATES` `:37–38`.
- `backwardLines` (`transcript.mjs:330–348`) đi lùi theo dòng đầy đủ (bỏ dòng cuối đang xé) nhưng **không trả offset**; `edge(fd,
  offset)` (`:84–87`) băm 8 KiB kết thúc tại `offset`.

## Luật

1. **Chỉ nhận nuôi khi** (trong `observe`, trước `observeRequest`): có `agent` (pi, khớp phiên — đã tính); request hiện tại **không
   sống**: `!request || (!PENDING.has(request.phase) && request.phase !== "unverified")`; và **đã thấy agent làm việc**: `status ∈
   {working, blocked}` ở lần này, **hoặc** `status ∈ READY` lần này mà `worker.status` (đã lưu từ lần quan sát trước) ∈ `{working,
   blocked}` (lượt ngắn đã xong trước khi event tới). Không suy từ seq (Herdr khởi động lại thì đánh số lại): lượt không từng được
   thấy làm việc thì không nhận nuôi — không đoán.
2. **User row cuối phải là prompt mới**: hash text của nó ≠ `prompt` trong bằng chứng của request trước (bằng → đó là prompt của
   request cũ, đã có kết quả). Row cuối mà `textContent` không phải text thuần (ảnh, tệp đính kèm) → không nhận nuôi.
3. **Bằng chứng tổng hợp** — hàm mới `adoptPrompt(state, id)` trong `transcript.mjs`: mở snapshot (`withSnapshot`), đi lùi
   (`backwardLines`, mở rộng `visit(line, end, start)` — caller cũ không truyền thêm vẫn chạy), lấy user row gần nhất; trả `{ prompt:
   promptHash(text), file, offset: start, dev, ino, edge: hash(edge(fd, start)), leaf: parentId của row (null nếu row trước là
   `session`), text }`, hoặc `null` khi không dựng được (không file, dòng cuối đang xé, row không chuẩn). **Tự kiểm**: gọi `entryGate`
   với bằng chứng này trên dòng đó — phải nhận đúng row làm `user`, không thì trả `null`. Không bao giờ quét tới cả file.
4. **Request nhận nuôi** = `{ id: randomUUID(), phase: "dispatching", floor: max(0, seq − 1), at: now, startedAt: now, proof, brief:
   text (cắt 4_000), source: "pane", reportPath, ...(parentSession ? { delivery: { session: parentSession, phase: "pending" } } : {}) }`
   — **không** `policy` (không tự retry: lỗi provider → callback `provider_error`, cha xử lý bằng `model`/`resume`), **không** `tree`
   (prompt đã rời trước khi plugin biết — không bịa). Trước khi thay `worker.request`: `checkpointProgress(worker)` +
   `writeReport(dirs.state, worker)` cho request cũ, đúng như `dispatch`. Log: `noted(worker, { at, kind: "adopt", requestId })`.
5. Sau đó **không sửa gì** các module khác: `observeRequest` cùng lượt (floor = seq − 1 → `moved` đúng → `phase working`; nếu agent
   đã `completed` → `outcome` → `reply` ngay), `recordReturn`, inbox Pi cha → callback mang `requestId` mới + `report` + `transcript`;
   `verdict`, `retire`, `forget`, `history`, mốc O9-5 (`request` row, `sourceRef: null`).
6. Không dựng được bằng chứng trong lúc agent đang làm việc → **không im**: `publicWorker` thêm `warning: "pane_turn_untracked"`
   (tính lúc refresh, không lưu) để `agents status` nói rõ; `send/resume/model` giữ luật hiện hành (request sống → `send` từ chối
   "Previous submission is not settled").
7. `agents status/ls/report/history` ghi `source: "pane"` của request (cha biết đây là lượt gõ tay, không phải brief mình gửi).
8. Plugin **0.13.1** (`herdr-plugin.toml`); `install.mjs` assets không đổi. Sau khi gộp Cha chạy `agents install` lúc không có
   worker đang bay (đã có lời chủ repo).

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. `transcript.mjs`: `backwardLines` trả offset + `adoptPrompt` (+ tự kiểm bằng `entryGate`). Test thuần trong `test/agents-pane-turn.test.ts`.
2. `control.mjs`: nhận nuôi trong `observe` (điều kiện 1–2, dựng request 4, ghi report cũ, log), `warning` (6), `source` (7). Chạy
   lại **nguyên** các test gốc cũ (`test/agents-*.test.ts`) trước khi sang bước 3.
3. Test đầu-cuối với fixture Herdr giả (`test/fixtures/agents-controller.mjs`, mẫu `test/agents-transcript.test.ts`,
   `agents-review-index.test.ts`): (a) gõ tay → request nhận nuôi `working` → kết thúc `reply` → `delivery.pending` + `result`,
   inbox nhận → `accepted`; (b) user row cuối = prompt của request trước → không nhận nuôi; (c) idle, không user row mới → không;
   (d) request còn sống → không; (e) lượt ngắn đã xong khi quan sát → nhận nuôi và settle ngay; (f) chỉ bookkeeping (`/model`) →
   không; (g) pane cha không có Pi → không `delivery`, `results` vẫn liệt kê; (h) dòng cuối đang xé → `null`; (i) report request cũ
   được ghi trước khi thay; (j) `send` trong lúc request nhận nuôi sống → từ chối; (k) lượt gõ tay kết thúc `provider_error` →
   callback `provider_error`, không retry.
4. Mutant (mục dưới), README (≤ 12 dòng). Full `verify` **không chạy** (herdview đang bị worker kia sửa — Cha chạy trên clone sạch khi nghiệm thu); thay bằng chạy **đủ bộ** `test/*.test.ts` gốc với `--test-concurrency=1` một lần cuối.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test từng file trước/sau; gốc `--test-concurrency=1` (baseline **789 = 773/0/16** tại HEAD của brief; số mới = 789 + số test mới của cậu); **không chạy test herdview**; probe thật **không bắt buộc** (không gõ vào pane thật); **mutant ≥ 10, mỗi mutant
một `not ok`** (ghi lệnh): bỏ điều kiện "không có request sống"; bỏ điều kiện "đã thấy làm việc" (nhận nuôi cả khi idle); bỏ so hash
prompt cũ; `floor = seq` (lượt ngắn không settle); `leaf` sai (không tự kiểm); `offset` lệch một dòng; nhận nuôi khi `textContent`
không phải text; bỏ `writeReport` request cũ; `delivery` dựng cả khi pane cha không có Pi; có `policy` mặc định (tự retry); không
`warning` khi bằng chứng thất bại. **Chưa kiểm** nói thẳng. Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree trong kho. Chỉ ghi trong: `plugin/agents/server/transcript.mjs`,
`plugin/agents/server/control.mjs`, `plugin/agents/herdr-plugin.toml` (chỉ dòng version), `plugin/agents/README.md`,
`test/agents-pane-turn.test.ts` (mới), `test/fixtures/agents-controller.mjs` (chỉ nếu bắt buộc).
**Không đụng:** `herdview/**`, `herdr-plugin.toml` ngoài dòng version, `pi-inbox.mjs`, `return.mjs`, `state.mjs`, `review-index.mjs`,
`milestone-index.mjs`, `verify-proof.mjs`, `bin/**`. Buộc phải đổi file ngoài danh sách → **dừng**, ghi `STATUS` nêu lý do. Không
`agents install`, không `systemctl`, không gõ vào pane worker thật, không ghi vào `~/.local/state` ngoài state tạm của test. Thư mục
tạm ngoài repo. Mọi lệnh bash có `timeout`; env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin
HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb timeout <N> <lệnh>`. Một suite nặng một lúc. Một lượt một việc; nếu lượt sắp hết
chỗ, để lại `STATUS` cuối lượt. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].

---
**Xong `a69c1bcf`** (Cha nghiệm thu 08/12 18:25; worker `c4d7f28d`, workflow `1a7e2ca6`; lượt đầu trên cả brief chết `response_limit`
→ Cha giao lại **bốn bước hẹp**, mỗi bước một nghiệm thu trên clone sạch — C42). Đo: `test/agents-pane-turn.test.ts` 28/28; bộ
`agents-*` 204 = 202/0/2; bộ gốc đầy đủ **817 = 801/0/16** (711 s); mutant Cha 20/27 (4 con sống lúc bước 2 → có test ở bước 3; 3
con còn lại tương đương/benign: `finishedEarly` với status `unknown`, `warning` khi lượt ngắn + đuôi xé, `floor: 0`); worker 19.
`adoptPrompt` chạy trên transcript Pi thật (bản chép): tìm đúng dòng "continue" chủ repo gõ ở `8fa33d8c` và prompt của `c4d7f28d`
(4–6 ms). Registry thật: `floor` 15…1977 → `seq ≥ 1` luôn khi agent làm việc (rủi ro (a) chỉ còn trên giấy). Sai lệch so với luật
4: `phase: "submitted"` (không `dispatching`) để `observeRequest` cùng lượt chạy tiếp — mutant về `dispatching` kẹt vĩnh viễn, đã
chết. Thêm ngoài brief: `delegate.mjs` 2 dòng nhãn `(typed in the pane)` (Cha cho phép). **Chưa kiểm:** nhận nuôi qua tiến trình hook
Herdr thật (mọi test in-process qua `controller`).
**Cài 18:40** (lời chủ repo "làm theo khuyến nghị", 0 worker đang bay): `agents install` → bundle `fe4502b5…` 0.13.1 enabled, inbox
loader trỏ sang bundle mới; 7 file chính sha trùng repo (toml chỉ khác `node` → đường dẫn tuyệt đối do install ghi); qua loader của
adapter trên bản chép registry: `milestoneIndex()` 363 dòng / 60 ms, `reviewIndex()` 50 dòng / 38 ms. Herdr chạy mỗi hook là một tiến
trình từ đường dẫn trong config → không cần restart.
**Bằng chứng thật 18:50** (worker thử `8da61885`, workflow `84a674ff`): sau request đầu kết thúc, Cha gửi lượt "gõ tay" bằng Herdr
native (`herdr agent prompt`, ngoài plugin) → **6 s** sau record có request mới `b1d0064c` dán nhãn **`(typed in the pane)`**, reply
"OK", `results` liệt kê, `delivery.pending` → callback về Pi cha. Ghi chú [T] từ lần thử: (1) file report trên đĩa không mang
`source`/`floor`/log `adopt` (chỉ `report`/`status` qua controller có); (2) `history` in cạnh "dispatched … (cli)" cho request nhận
nuôi — nên là "adopted (typed in the pane)"; (3) `retire` từ chối tới khi Pi cha nhận kết quả (đúng thiết kế).
