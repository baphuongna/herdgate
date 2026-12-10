# 03 — Báo cáo vùng AGENTS

Worktree `/home/bom/.herdr/worktrees/herdgate/hv-ui-agents`, nhánh `hv-ui-agents`, base `271360ba` (ảnh TavrixUI
`main 7a8b511`). Năm việc, năm commit, mỗi commit cây xanh:

| # | Việc | Sha |
|---|---|---|
| 1 | Một bộ lọc cho bảng + dòng tóm tắt + chip | `2f1aa33a` |
| 2 | Cây subagent theo `screens/agent-tasks` | `ab8e5782` |
| 3 | Bước của dòng thời gian mở chi tiết riêng | `cd1dd42f` |
| 4 | Thanh điều hướng con có nhóm và số | `e4df8187` |
| 5 | Lượt đồng bộ: kiểu chữ, vòng focus, khoảng cách | `7549eef1` |

**Không xem được ảnh.** Renderer của worker không mở được PNG. Mọi kết luận về hình dạng dưới đây là **đo DOM**
(`/tmp/hv-ui-agents/audit-sync.mjs`, `measure-agents.mjs`, `measure-tree.mjs`, `probe-subnav.mjs`): rect, computed
style, `scrollWidth - clientWidth`, tỉ lệ tương phản tính từ `getComputedStyle`. Ảnh trong `shots/` là để cha mở;
worker chưa từng nhìn chúng.

## Đã làm

### 1. Một bộ lọc làn (`2f1aa33a`)

Học `blocks/mission-control/index.tsx:52` (`filterAgents`) và `:85` (`visibleAgents` = một biến lọc): bộ lọc là
**một** trạng thái, không phải ba chỗ cùng tự lọc. Trước đợt này bảng lọc theo `state`, dòng tóm tắt và các chip
lọc theo danh sách chờ riêng — hai điều khiển có thể nói khác nhau giữa hai lần chụp.

- `lib/client/agents-board.ts:127` `laneCounts(rows)` đếm theo đúng hàng bảng sẽ vẽ, cộng `rechecking` và `total`;
  `:141` `singleLane(filter)` đọc làn đang chọn; `:148` `oneLane(filter)` thu một lựa chọn nhiều làn về làn đầu.
- `components/agents/LaneFilter.tsx:27` — kit `Segmented` kiểu radiogroup, `agents4-lanes`: Tất cả + 5 làn, mỗi từ
  một số. Làn rỗng vẫn có mặt ("Xong việc 0" là một sự thật về fleet, không phải hàng bị thiếu).
- `AgentsView.tsx` — bảng, dòng tóm tắt và chip cùng đọc `state`; nhóm "State" bỏ khỏi menu facet (một câu hỏi,
  một điều khiển). Một lựa chọn nhiều làn của bản cũ bị thu về làn đầu và **ghi lại**, nên điều khiển không nói
  "tất cả" trong khi bảng vẫn giấu hàng.

Đo: thanh công cụ cao 32 px ở 1440, `laneScrolls: 0`, số 9/2/1/1/3/2; chọn một làn → "2 of 9"; ở 390 px bộ lọc
cuộn ngang 144 px trong hộp của nó, không có tràn trang. Tương phản 0 lỗi cả hai theme.

### 2. Cây subagent vẽ đúng thứ `agents.list` mang (`ab8e5782`)

Học `screens/agent-tasks/index.tsx:565` (`needsCount`), `:687` (tổng "đang chờ"), `:1020` (`role="tree"`).

`lib/client/subagents.ts:101` `checksOf` đọc `request.verification.summary` **chỉ khi** trạng thái là
`verified|partial|failed|dry_run` (một request `unbound` không có bộ nào để vẽ vòng); `:109` `sumChecks` cộng dồn
cho nút nhóm/gốc và trả `undefined` cho danh sách rỗng — không có "0/0"; `:121` `factsOf` lấy nhánh từ
`worktree.branch ?? branch`, commit từ `request.tree.headAtEnd ?? evidence.head`, báo cáo từ
`request.verification.reportHash ?? evidence.reportHash` — **request trước, evidence của worker sau**.

`components/kit/SubagentTree.tsx:63` `CheckRing` (14 px, `data-bad` khi có fail/timeout/refused), `:87` `Facts`,
`:142` `useRovingNodes` (một Tab stop, ↑↓←→ Home End, nhớ chỗ theo chỉ số và áp lại mỗi lần render vì danh sách
đọc lại 5 giây/lần), `:120` vòng chỉ vẽ khi nút có `checks`.

"Needs you" chỉ trên nút **worker** — nút nhóm/gốc đã nói điều đó bằng nhãn trạng thái của chính nó. Fixture cố ý
mang hash/head khác ở `worker.evidence`: suite đo rằng hàng dữ kiện **không** bao giờ vẽ từ đó
(`evidence-firefox.mjs`, `tree.facts[2].title === HASH_R3`, `!== HASH_OTHER`).

Đo ở 390 px: không cuộn ngang, `wide: false`, một Tab stop, một "Needs you" nhìn thấy, không dữ kiện nào ra ngoài
thẻ. Không có bước và không có thanh thời gian từng bước: `agents.list` chỉ có `createdAt`.

### 3. Bước của dòng thời gian mở chi tiết riêng (`cd1dd42f`)

Học `screens/agent-run-detail/index.tsx:34–41` và `blocks/run-inspector/index.tsx:58–66`: bấm một bước thì bước đó
mở ra chỗ riêng, có Copy.

**Cái màn hình này KHÔNG có**: `agents.timeline` (biên `SubagentRunEvent`, `lib/protocol/subagents.ts:445`) mang
id, loại, vai, tên tool, trạng thái, mốc thời gian, thời lượng, `parentEventId`, `detailRef`, token, model,
thinking — **không có chữ của message, không có tham số, không có kết quả**. Nên panel không bịa "input/output";
nó mở đúng những gì sự kiện mang, cộng chỗ đọc lại trong transcript.

- `evidence/timeline-model.ts:165` `storyOf(event)` — 13 trường theo **một** thứ tự cố định, mỗi trường chỉ có mặt
  khi nguồn đã gửi (`tokensBefore` chỉ cho `compaction`, `model` chỉ cho `model_change`, `thinking` chỉ cho
  `thinking_change`); `:188` `storyText(event)` — cùng những dòng đó, cho Copy.
- `evidence/StepDetail.tsx:106` — panel `timeline-step-panel`: bảng trường, chỗ đọc lại, Copy cả hai (44×44 trên
  phone), Close. Đổi bước thì focus về tiêu đề bước mới.
- `RunTimeline.tsx` — mỗi hàng là một `<button>` (`aria-expanded`, tên riêng) bọc giờ + nhãn; thanh và cờ
  `unbound` nằm **ngoài** nút vì chúng là hình vẽ, không phải đích bấm. Chọn lại bước đang mở thì đóng; đổi request
  thì đóng — không có sự kiện của request này dưới tên request khác.

**Quyết định kỹ thuật, đo được:** trên phone bước mở **ngay dưới dòng vừa bấm**, không mở `Sheet` thứ hai. Hai
`<dialog>` modal lồng nhau thì **một** lần Esc đóng cả hai: đo được chuỗi `cancel`/`close` đi qua mọi tổ tiên, kể
cả khi `createPortal` ra `document.body` (đã thử và hỏng cả hai cách chặn). Ghi lý do tại `StepDetail.tsx:106`.

Bảng `RunMetrics` (ghim O7) **không bị đụng**: `test/ui/evidence-firefox.mjs` vẫn đo nguyên `run-metrics`.

### 4. Thanh điều hướng con có nhóm và số (`e4df8187`)

Học `screens/agent-activity/agent-layout.tsx:39` — `agentNav` đặt số lên **đúng** mục có nguồn số (`Inbox`) và để
các mục khác trơn — và `:77` `navGroups` (nhóm có nhãn thay vì dãy phẳng).

`components/agents/AgentsSubnav.tsx:29`: Board · List · Subagents là **một** nhóm có nhãn ("View"), một tablist, một
Tab stop, đúng một tab đang chọn. Tách "Board · List" khỏi "Subagents" sẽ thành hai tablist mà một cái không có tab
nào đang chọn — sai cả aria lẫn nghĩa.

Số chỉ nằm trên **Subagents**, và chỉ khi danh sách đứng sau nó **đã trả lời**: `lib/client/agents-nav.ts:26`
`navCount` trả `null` cho đang đọc, lỗi, không có plugin, và cho cây đang đóng; `:34` `workerCount` cùng luật.
`null` = **không vẽ số**, không phải 0; một danh sách **đã đọc** mà rỗng mới là 0. Cây báo số lên cha
(`SubagentsView` → `onCount`) và báo `null` khi rời màn, nên không có số cũ nào sống lâu hơn cây.

Không gọi `agents.list` từ chế độ bảng: một vòng poll cho một cây không ai nhìn là lãng phí, và một con số không
đọc được thì không được vẽ.

Đo ở 1440: thanh 208 × 28 ở cuối hàng công cụ, nhãn "View" 11 px tương phản 18,9:1, ba mục 12 px, một Tab stop,
không số nào trước khi nguồn trả lời; Agents vẫn 212 từ của `main` (ngưỡng 300).

### 5. Lượt đồng bộ (`7549eef1`)

Đo bằng `audit-sync.mjs` — mọi node đang vẽ: gap, radius, border, cỡ chữ, và vòng focus đi bằng **phím Tab thật**
(`:focus-visible` không khớp với `.focus()` lập trình).

- **Kiểu chữ**: vùng này là chỗ cuối còn viết rem thô (11/12/13/15 px) trong khi phần còn lại đọc
  `--hv-text-label/-sm/-md/-lg` (11,5/12,5/13/15). Hai thang xen nhau đặt một nhãn 11 px cạnh một nhãn 11,5 px
  trong cùng một hàng. **50 khai báo** nay đọc token. Đo lại: panel chi tiết vẽ 11,5/12,5/13/15, không còn cỡ nào
  của mình ngoài thang.
- **Sàn 11 px**: mác chữ cái của cây (vendor) là 10 px. Nâng trên class của mình
  (`.hv-subagent-tree .ui-agtc__avatar`) — `vendor/**` không bị sửa. Cây nay không còn text leaf nào dưới 11 px
  (đo: `[0px, 11px, 11.5px, 12.5px, 13px]`, trong đó 0 px là chữ tiếng Anh của vendor bị thay bằng `::after`).
- **Vòng focus**: vùng này vẽ **ba** kiểu (offset 1 px, offset 2 px, và một cái màu `--aui-primary` thay vì
  `--aui-focus`) vì mỗi màn tự vẽ lấy. Nay **một** luật: 2 px `--aui-focus`, offset 2. Kit `Row` giữ vòng inset
  của nó (nó là cả một hàng; vòng ngoài sẽ đè lên hàng trên). Đo bằng Tab thật: 8 loại điều khiển, 2 kiểu vòng,
  cả hai đều 2 px, không điều khiển nào không có vòng.
- **Khoảng cách**: gap/padding của vùng vốn đã trên thang 2/4/8/12/16/24; bốn chỗ 4 px viết thô và gap
  0,375/0,25/0,125rem của hàng cây nay gọi tên thang. Thứ audit còn báo ngoài thang là 5/6/10 px **của vendor**
  (bảng `agent-inbox`), nằm trong `vendor/**`.

## Số liệu

| Bước | Kết quả |
|---|---|
| `env -i … npx tsc --noEmit` | **0** (sau mỗi việc; lần cuối sau `7549eef1`) |
| `node --test "test/*.test.ts"` | **1295 test, 1294 pass, 0 fail, 1 skip** (105 suite); trước đợt: 1280/1279/0/1 |
| `node scripts/verify.mjs --builds web,preview,kit --concurrency 1` | **43 pass, 0 fail, 0 timeout, 0 refused, 3 skip** (`--real`), 1123 s, head `7549eef1` |
| i18n | 1958 khoá mỗi file, **cùng thứ tự**; thêm 20 khoá mới ở cả `i18n.ts` và `i18n.vi.ts` |

Test mới: `test/agents-board.test.ts` (+4), `test/subagents-model.test.ts` (+5),
`test/timeline-model.test.ts` (+4), `test/agents-nav.test.ts` (3). Suite UI: `s4-agents` thêm bước "sub-nav
(grouped, counted)"; `evidence` thêm bước desktop + phone cho panel bước, và bước cây trên cả hai khung.

Ba lần đỏ trong quá trình, đều đã xử lý và ghi lý do tại chỗ:

- `fit` (lần đầu) — `reading-tools overlay/Escape/focus` fail dưới tải; chạy riêng **pass** (138 s), và pass lại
  trong verify cuối. Flake của suite đó, không phải của vùng này (không có mã Agents nào trên đường đó).
- `evidence` (dưới tải) — thứ tự `status < picker < tabs < answer` so với `answer = Infinity` khi câu trả lời chưa
  về. Nay chờ `.hv-sa-reply` có mặt trước khi so bốn ô; nghĩa của assertion giữ nguyên. Pass 4/4 lần sau đó.
- `ux-views` (đợt 1) — sàn 11 px bắt pill đếm 10 px của vendor; nâng trong `agents4.css` thay vì sửa `vendor/**`.

## Ảnh (`shots/`, 10)

`agents-{before,after}-1440x900.png`, `agents-{before,after}-390x844.png`,
`agents-detail-{before,after}-1440x900.png`, `agents-subagents-{before,after}-1440x900.png` — bốn cặp trước/sau;
`agents-timeline-after-1440x900.png` (dòng thời gian của một request), `agents-step-after-1440x900.png` (một bước
mở panel riêng). Mỗi ảnh được chụp sau khi **đo** rằng thứ nó chụp đang trên màn (`shots-agents.mjs` in ra
`state:` của đúng selector đó) — không có ảnh nào là ảnh của màn khác.

## Để lại

- **Bảng `RunMetrics` không đổi** (ghim O7) và dòng thời gian vẫn không có thanh thời gian từng bước: biên
  `agents.timeline` không mang `endAt` cho sự kiện đang chạy, và một thanh vẽ từ `startAt` cộng thời lượng ước
  lượng sẽ là hình vẽ không có nguồn.
- **Không có "input/output" trong panel bước** vì nguồn không có chữ. Muốn có thì phải mở `detailRef` (đọc
  transcript) — một lần đọc tệp khác, cần quyết định riêng về quyền và cỡ.
- Trên phone **không có thanh điều hướng con** (dưới 768 px nó ẩn như view switch trước đây); đường vào cây vẫn
  là ⋯ → Subagents, hai lần bấm, và `s4-agents` đo đúng điều đó.
- Số của Subagents **không** xuất hiện trên phone (không có thanh để vẽ nó) — muốn có thì phải là một pill riêng,
  và đó là quyết định của lượt sau.
- Gap 5/6/10 px còn lại thuộc vendor (`agent-inbox`); sửa được nhưng phải làm ở tầng override có kiểm, không phải
  trong lượt đồng bộ này.
