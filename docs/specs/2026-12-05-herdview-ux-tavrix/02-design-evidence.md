# Lấy bằng chứng — mỗi báo cáo thuộc một request

## 1. Mục tiêu và việc của người vận hành

Trả lời được ba câu riêng: worker đã nói gì, runner đã kiểm *cái gì*, còn thiếu gì trước khi đưa cho cha. Chọn R1 rồi R2 của cùng worker, cho R1 trả về muộn: không một dòng R1 xuất hiện dưới R2. Thiếu reportHash, khác HEAD, verify chưa chạy, suite bắt buộc bị bỏ qua hoặc exit không rõ → **không hiện đã xác minh**.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-done`.
- `herdview/src/components/agents/SubagentDetail.tsx:41–53` có key chứa request nhưng gọi report chỉ với `{id}`; `herdview/src/lib/protocol/subagents.ts:68–76` nhận cả `requestId`. `herdview/src/components/agents/SubagentDetail.tsx:67–84` đã tách reply, progress và cờ cắt. `herdview/src/lib/protocol/subagents.ts:155–164` chỉ đặt head/reportHash/exit ở evidence **của worker**; không chứng minh chúng thuộc report lịch sử đang xem. Đừng ghép “gần nhất” để tô xanh.

## 3. Màn và bề mặt đích

### 3.1 Hồ sơ bằng chứng theo request
- Tavrix: `components/code-block`, `components/badge`, `components/card`, `components/agent-findings`, `components/tool-call-card`, `components/message-actions`, `components/skeleton`, `components/empty-state`
- Kit: `SectionHeader`, `Row`, `StatusPill`, `Sheet`, `Segmented`, `FindingsPanel`, `CopyAction`, `Loading`, `Empty`, `ErrorState`
- Mới: `EvidencePanel`
- Nguồn: `herdview/src/lib/protocol/subagents.ts:249–282,393–406`, `herdview/scripts/verify.mjs:402–417`, `plugin/agents/README.md:404–417`.
- Bố cục: `SectionHeader`, `Sheet`, `components/card`
- Điều hướng: `Segmented`, `Row`
- Hiển thị: `EvidencePanel`, `FindingsPanel`, `components/agent-findings`, `components/tool-call-card`, `components/code-block`, `CopyAction`, `components/message-actions`
- Nhập liệu: không cần: hồ sơ chỉ chọn request rồi xem, không gửi file hay trả lời từ report.
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `components/empty-state`, `ErrorState`, `StatusPill`, `components/badge`
- Xác nhận: không cần: mở báo cáo, chọn chữ và đọc lại không ghi bên runner.

```
1440×900                                      390×844
[H > workflow > worker > R ▾][trạng thái]     [H · worker · R ▾][trạng thái]
[reply / progress, cờ cắt] [nguồn / verify]   [Báo cáo | Kiểm chứng]
[diff theo SHA] [suite chạy / bỏ qua / lỗi]    [nguồn · giờ][xem diff theo phần]
```
Mở từ Giao, Duyệt hoặc ID trong Học; khóa truy vấn `(hostId,workflowId,workerId,requestId,generation)`. Xóa report *và* chi tiết verify cũ ngay khi đổi ref, gửi `{id,requestId}`; so returned requestId và generation trước render. Không có requestId dùng màn chọn, không fallback latest. Lịch sử worker là ngữ cảnh: không quy event cho R nếu record thiếu liên kết. Report bị cắt vẫn đọc phần nhận, không hash phần reply. `results --verify` đối chiếu nguồn và ID của **câu trả lời** (`plugin/agents/README.md:156–162`); `verify` giữa các request ghim bằng chứng của **sản phẩm** lên worker, request kế tiếp có thể mang nó sang (`plugin/agents/README.md:404–417`). Hai phép kiểm không thay cho nhau.

Cột kiểm chứng ghi nguồn plugin/runner/Git, thời điểm, base và candidate SHA, tình trạng dirty, reportHash, exit, suite chạy/skip + lý do và phạm vi diff. Cần bản ghi verify **được nguồn tin cậy ràng buộc vào tuple + SHA + hash của report runner**, so HEAD/worktree hiện hành. `reportHash` ở đây là SHA-256 của bytes `report.json` của runner, kể cả LF cuối, không phải hash reply hay transcript (`herdview/scripts/verify.mjs:402–417`). Chỉ báo đã xác minh khi phía tin cậy đã đối chiếu digest, đây là lần chạy thật (dry-run có thể exit 0), exit 0, sạch hoặc snapshot đúng chính sách đã duyệt và không thiếu suite bắt buộc; trạng thái này **không** phải verdict hay release. Chưa có hợp đồng read cho runner → ghi thiếu và chỉ điểm cho cha kiểm ngoài web; không yêu cầu log thô/token/path tuyệt đối. `herdview/vendor/tavrix/code/components/badge/index.tsx:17–28` tách tone/dot/live: dùng nhãn chữ độc lập, không pulse cho trạng thái chưa biết. CopyAction là căn cứ copy-only, nhưng cần dùng nút có kiểm kết quả clipboard trước khi thông báo vì vendor nuốt lỗi (`herdview/src/components/kit/insights/Everyday.tsx:119–121`, `herdview/vendor/tavrix/code/components/message-actions/index.tsx:208–215`). Nếu bị chặn, để chọn chữ thủ công, không ghi nhận đã chép.

### 3.2 Dòng thời gian lượt chạy
- Tavrix: `components/trace-waterfall`, `components/tool-call-card`, `components/diff-timeline`, `components/commit-trail`, `components/pagination`, `components/scroll-area`, `components/button`
- Kit: `SectionHeader`, `Sheet`, `Segmented`, `Row`, `RowAction`, `Loading`, `Empty`, `ErrorState`
- Mới: `RunTimeline`
- Nguồn: `herdview/src/lib/protocol/subagents.ts:284–313`, `herdview/src/components/git/HistoryTab.tsx:53–69`, `herdview/src/lib/client/insights-map.ts:173–195`.
- Bố cục: `Sheet`, `SectionHeader`, `components/scroll-area`
- Điều hướng: `Segmented`, `components/pagination`, `RowAction`, `components/button`
- Hiển thị: `RunTimeline`, `Row`, `components/trace-waterfall`, `components/tool-call-card`, `components/diff-timeline`, `components/commit-trail`
- Nhập liệu: `Segmented`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: không cần: mở tool summary/commit/diff chỉ đọc, không chạy lại tool.

```
1440×900                                    390×844
[R · mốc · giờ · nguồn][chi tiết mốc]       [R][Mốc | Git]
[tool / verify / commit SHA / diff]         [hàng theo giờ] → [sheet chi tiết]
```
Tách lane mốc theo request với **ngữ cảnh Git đã chọn**. Cho mở `git.show` theo SHA đầy đủ đã được xác nhận (show là patch của commit, không phải toàn bộ diff base→HEAD); thiếu ref vẫn cho người dùng sang Git, không lập mốc đã làm. `agents.history` hiện có sự kiện worker không chứa requestId trong `SubagentEvent`, nên chỉ nhìn như ngữ cảnh đổ riêng. `toToolCalls` dùng tên **event backend** để dựng thẻ Insights; không gọi đó là tool của R. Lát D10: `RunEvent{eventId,requestRef,at,endAt?,parentEventId?,kind,source,detailRef?,sha?}` phát từ plugin/runner, cap 50/page, chỉ allowlist tên/summary đã lọc, không args/results thô. Sequence/cursor ổn định; Prev/Next chỉ theo cursor nguồn (hoặc `skip` của Git), không trộn tổng trang. Lệch request hoặc parent lạ → loại hoặc đánh dấu chưa liên kết; duration thiếu không vẽ 0. Với span đã ràng buộc mới có waterfall phụ desktop, phone luôn danh sách văn bản. Commit và diff hiện có chỉ gắn vào R nếu nguồn đã ghi quan hệ.

### 3.3 Chỉ số ngữ cảnh và chi phí của request
- Tavrix: `components/context-window`, `components/token-budget`, `components/card`, `components/skeleton`
- Kit: `SectionHeader`, `StatusPill`, `Sheet`, `Row`, `Loading`, `Empty`, `ErrorState`
- Mới: `RunMetrics`
- Nguồn: `herdview/src/lib/protocol/subagents.ts:100–123,125–159,249–261`, `herdview/src/components/agents/SubagentDetail.tsx:93–99`.
- Bố cục: `SectionHeader`, `Sheet`, `components/card`
- Điều hướng: `Row`
- Hiển thị: `RunMetrics`, `StatusPill`, `components/context-window`, `components/token-budget`
- Nhập liệu: không cần: số đã xác nhận chỉ đọc, không chỉnh budget/compact.
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `ErrorState`
- Xác nhận: không cần: không có nút charge, đổi model hay thu hẹp ngữ cảnh.

```
1440×900                                    390×844
[R][model thật][cửa sổ / token] [tiền]     [R · model][Chỉ số]
[đơn vị / mốc / nguồn / đầy đủ hay không]   [đã dùng / hạn] [tiền / đơn vị]
```
Hiện tại chỉ hiển thị tên model **của request** nếu có, ghi thiếu nguồn token/chi phí. D10 cần aggregate đọc đã lọc `RunUsage{requestRef,model,observedAt,source,contextUsed?,contextLimit?,inputTokens?,outputTokens?,billedMinor?,currency?,complete}`. Context tại một mốc khác tổng tokens cả lượt; chỉ vẽ ngưỡng khi limit >0 và cùng đơn vị. `0` là đo được bằng 0; unknown/đo một phần không được cộng như 0. Tiền chỉ khi nguồn có bill và currency; không đổi tiền, không lấy giá mẫu × token. Cột nguyên số/giờ đọc được bằng Tab và văn bản, chart chỉ bổ trợ; không phân quyền compact/remove, không phơi đoạn transcript.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Phân trang mốc cần bước Tiếp có chủ ý, không đến request khác. | Gắn cursor với request và nguồn. |
| icon-button | không | 1 | Metadata/SHA và trạng thái không thể chỉ đọc qua icon. | Hàng mở chứng cứ có chữ. |
| tooltip | không | 3 | Đơn vị và unknown cần thấy ở phone, không phụ thuộc tooltip. | Bảng số tĩnh. |
| kbd | không | 1 | Hồ sơ chỉ xem, không có phím gửi/verify tắt. | Tab và Enter chuẩn. |
| separator | không | 2 | Nguồn Git khác mốc request, phải có heading và nguồn, vạch không đủ. | Segmented tên rõ. |
| skeleton | dùng | 1 | Chuyển R phải xoá reply cũ nhưng giữ khung đọc. | Loading theo ref; không làm lộ mốc cũ. |
| spinner | không | 3 | Không nguồn chi phí không có tác vụ đang chạy. | Thiếu nguồn bằng chữ, không quay vô hạn. |
| empty-state | dùng | 1 | Reply absent khác progress và lỗi. | Một hướng sang request, không đánh pass. |
| card | dùng | 1 | Report, HEAD và verify cần đứng chung phạm vi có tên. | Vỏ thẻ tĩnh, nút điều hướng riêng. |
| badge | dùng | 1 | Verify/partial/unknown phải tách nhãn khỏi màu. | Chỉ xanh cho record được đối chiếu. |
| dialog | không | 2 | Mở một mốc đọc không phải xác nhận đột ngột chồng modal. | Sheet và Back đúng event. |
| popover | không | 3 | Các con số so sánh cần cùng lúc, không mở từng cái bằng hover. | Bảng số, giải thích ngay sau giá trị. |
| dropdown-menu | không | 2 | Chỉ hai nhóm nguồn, menu làm khó thấy Git không ràng buộc. | Segmented giữ tên nguồn. |
| context-menu | không | 1 | Không có hành động ngầm với báo cáo bất biến. | Nút chọn/copy text rõ tên. |
| switch | không | 3 | Giới hạn context và quota không thể thay từ báo cáo. | Chỉ hiển thị tiêu thụ/giới hạn có nguồn. |
| checkbox | không | 1 | Đánh dấu đã đọc không biến suite skip thành pass. | Trạng thái runner chỉ đọc. |
| avatar | không | 1 | Worker ID và requestId mới phân biệt report liên tiếp. | Ghi nguồn/ID, không avatar mặc định. |
| ai-answer | không | 1 | Báo cáo hiện là plain reply, không có source index có xác minh. | Không parse citation từ chữ, dùng ref đã biết. |
| pagination | dùng | 2 | Git lịch sử hỗ trợ skip/limit, lịch sử worker đã bị giới hạn. | Không đưa tổng giả; trang Git độc lập request. |
| tag-input | không | 1 | Bộ xác minh không nhận nhãn của người đọc. | Dùng labels nguồn/suite, không sửa report. |
| dropzone | không | 1 | Chưa có nguồn cho nhập artefact được ràng buộc và phép đọc. | Xem chứng cứ do runner cấp, không tải file tùy ý. |
| toaster | không | 1 | Thông tin thiếu hash phải tồn tại cạnh R, không mất sau toast. | ErrorState và StatusPill. |
| agent-checkpoints | không | 2 | Không có khả năng rewind lúc xem lịch sử. | Dòng thời gian sự kiện, không reducer tự tick. |
| agent-findings | điều chỉnh | 1 | Có runner report.json nhưng web chưa đọc được findings theo request. | D10: VerifyProof{requestRef,reportHash,head,suites,findings[]}; now chung và mở đúng ref. |
| agent-flame-graph | không | 2 | Không cần đồ thị thứ hai cho trace chưa có span chuẩn; retry không có quyền. | Waterfall đơn khi có parent/end xác thực. |
| agent-ledger | không | 2 | Undo liên đới không phải revert Git hay sửa báo cáo. | Chọn RunTimeline một nguồn trạng thái, không ledger viết. |
| agent-overlap-map | không | 2 | Bằng chứng diff của một R không chứng minh quyền ghi chồng hai worker. | Sang Duyệt nếu có phạm vi ghi do cha cấp. |
| agent-sequence | không | 2 | Source delivery thuộc quan hệ cha/worker, không thay trục tool. | Chuyển Giao xem chuỗi so ref. |
| agent-trail | không | 2 | Demo đặt cứng agent/phần việc, không nhận timeline thật. | RunTimeline nhận event. |
| cited-answer | không | 1 | Marker tự kích hoạt trong demo, reply có thể bị cắt trước citation. | Đường liên kết chỉ từ sourceRef thật. |
| code-block | dùng | 1 | Reply/diff đã lọc có thể copy theo đúng R. | Hiển thị text/clip và không chạy HTML. |
| context-map | không | 3 | Chỉ xin aggregate ngữ cảnh, không cần nội dung từng block. | Không yêu cầu transcript để vẽ. |
| deep-research-progress | không | 1 | Có progress text nhưng không có tổng bước nghiên cứu. | Đọc progress riêng, không timeline phần trăm. |
| message-actions | dùng | 1 | Reply đã đọc có thể được copy có chủ ý. | Copy only, giữ lỗi clipboard; không regenerate. |
| reasoning-summary | không | 1 | Không dùng private thinking làm bằng chứng. | Steps công khai từ runner và nguồn, không tạo từ nội dung ẩn. |
| root-cause-tree | không | 2 | Không có liên kết RCA xác thực cho mỗi tool error. | Hiện lỗi nguồn và path được phép, không tự xác nhận nguyên nhân. |
| tool-call-card | điều chỉnh | 2 | `agents.history` không phân biệt tool thật theo R; event backend chỉ là ngữ cảnh. | D10: RunEvent với kind/toolName/status/summary an toàn và detailRef, bỏ Retry/args thô. |
| tool-calls-network | không | 2 | Không có edges call tùy ý ngoài span cha được cấp. | Waterfall/list giới hạn, không tổng thời gian từ giờ hiện tại. |
| trace-waterfall | điều chỉnh | 2 | Chưa có start/end/parent per request do runner trả. | D10: RunEvent có parentEventId và endAt nullable; chỉ vẽ span đủ mốc. |
| data-table | không | 1 | Verify findings không nên dùng bảng editable mặc định. | FindingsPanel có danh sách và trạng thái khoá theo ref. |
| response-stream | không | 1 | Source report bất biến và có thể truncated, không phải stream token. | Hiện snapshot đã đọc, không đoán kết thúc. |
| comment-thread | không | 1 | Thảo luận cá nhân không thuộc hồ sơ immutable của runner. | Phiên ghi chú tách ở Học. |
| scroll-area | dùng | 2 | Patch và timeline có nội dung dài và đã có giới hạn nguồn. | Vùng cuộn được đặt tên, không thêm xterm. |
| diff-timeline | dùng | 2 | Có Git show theo SHA để mở patch thật, không có tổng run từ demo. | Chỉ mượn gắn mốc với diff chọn, note rõ Git và scope. |
| agent-activity | không | 2 | Undo và sample event gây lẫn hồ sơ lịch sử đã xác nhận. | Timeline theo nguồn, không viết. |
| run-inspector | không | 1 | Block ghép cây không đưa hash/exit/dirty của runner. | EvidencePanel với VerifyProof, không dựng supervisor giả. |
| mission-timeline | không | 2 | Demo có approve đổi running, không phải thời điểm run thực. | Sự kiện chỉ đọc, lane riêng theo nguồn. |
| commit-trail | dùng | 2 | `git.log` và `git.show` có SHA và patch thật. | Mượn bố cục mốc, không autoplay hay gắn sai request. |
| context-window | điều chỉnh | 3 | Không có used/limit theo R trong giao thức hiện tại. | D10: RunUsage{contextUsed,contextLimit,observedAt,source}; bỏ compact/remove. |
| token-budget | điều chỉnh | 3 | Model ở report không đủ suy tokens hay chi phí. | D10: RunUsage{inputTokens,outputTokens,billedMinor,currency,complete}; không lấy mẫu model/limit. |
| cost-waterfall | không | 3 | rAF thay đổi số theo modulo, không phải bill. | D10 loại demo; chỉ dùng RunUsage thật. |

## 4. Bảng trạng thái

| Trạng thái | Hồ sơ bằng chứng theo request | Dòng thời gian lượt chạy | Chỉ số ngữ cảnh và chi phí của request |
|---|---|---|---|
| loading | Giữ khung hai cột và ref; không giữ reply trước hay enable duyệt. | Giữ ref/nguồn đang đọc, không hiện event của R trước. | Giữ ô model và số; không đặt meter vào 0. |
| empty | Progress khác reply; thiếu verify nêu trường thiếu và bước hỏi cha. | Không nguồn tool khác danh sách tool rỗng; Git chỉ có mốc đã liên kết hoặc phần Git riêng. | Hiện thiếu quyền nguồn hoặc thiếu thống kê; model vẫn hiển thị nếu thật. |
| error | Báo lỗi nguồn và cho đọc lại đúng R; suite không đọc được không pass. | Một nguồn lỗi không xóa phần còn có; retry chỉ đọc, không retry tool. | Nhầm đơn vị/mismatch ref: bỏ phép tính, giải thích nguồn cần đọc lại. |
| offline | Mốc cuối, không xanh từ SHA chưa tái kiểm. | Bản cũ có giờ; không đo tiếp duration bằng giờ thiết bị. | Giữ sample được phép và mốc stale; không làm dự toán tiền. |
| readAct | Cả hai đọc hồ sơ lọc; act không thành quyền runner/cha. | Cả hai chỉ xem diff/commit/tool đã lọc, không thực thi hoặc retry. | Cả hai chỉ xem nếu nguồn cho phép; không compact, quota hoặc đổi model. |
| expiry | Che private và bỏ kết quả đến muộn. | Xoá vùng nhớ event/diff của cửa sổ. | Ẩn cả metrics, không coi hết cửa sổ là hết quota. |

## 5. Component viết mới

### EvidencePanel
- Gốc: `components/agent-findings` — `herdview/vendor/tavrix/code/components/agent-findings/index.tsx:125–165` nhận `findings`, `onOpen` và now để khỏi chạy timer riêng. Chỉ mượn nhóm theo mức/hàng mở; không dùng counter vendor làm cổng verify.
- Gốc: `components/tool-call-card` — `herdview/vendor/tavrix/code/components/tool-call-card/index.tsx:28–59,96–118` có chi tiết và `open` controlled. Chỉ mượn disclosure cho từng chứng từ lỗi, không cho Retry hay in object chưa lọc.
- Gốc: `components/card` — `herdview/vendor/tavrix/code/components/card/index.tsx:29–37,45–64` có vỏ nhóm và heading; không coi `interactive` là xác nhận.
- Gốc: `components/code-block` — `herdview/vendor/tavrix/code/components/code-block/index.tsx:54–60` phân biệt source và phần hiển thị; `herdview/vendor/tavrix/code/components/code-block/index.tsx:128–141` chỉ đưa vùng cuộn overflow vào Tab. Mượn vùng text giới hạn, không giả làm verifier. Dùng text node cho reply/diff, không thực thi HTML/link do worker đưa vào.
- Props: `refKey: RequestRef`, `report: ReportLoad`, `verification: VerifyLoad`, `currentHead: string | null`, `onReload: (ref: RequestRef) => void`, `onOpenDiff?: (ref: DiffRef) => void`. Không `?` là bắt buộc. ReportLoad mang returnedId/phase/outcome/truncated; VerifyLoad phân biệt absent, unavailable và bản ghi đã ràng buộc nguồn.
- Trạng thái: đang đọc; chỉ có tiến độ; báo cáo bị cắt; chưa có verify; sai ref/hash/HEAD; kiểm thất bại; đã xác minh; bản cũ
- A11y: region có heading mang request ID; đổi request focus heading và aria-busy khi đọc; Tab tới diff cuộn được, Esc về hàng request; chỉ thông báo kết quả kiểm một lần
- i18n: `ux.evidence.title`, `ux.evidence.progress`, `ux.evidence.partial`, `ux.evidence.missing`, `ux.evidence.mismatch`, `ux.evidence.failed`, `ux.evidence.verified`, `ux.evidence.skipped`, `ux.evidence.source`
- Cỡ và test: 150–220 dòng UI, mapper verify thuần riêng. Fixture report R1 muộn sau R2, cùng requestId trên host khác, report bị cắt nhưng có/không có hash chuẩn, exit null/1/0, skipped bắt buộc, HEAD vừa đổi. So sánh hash đầy đủ, không chỉ tiền tố thấy trên chip.

### RunTimeline
- Gốc: `components/diff-timeline` — `herdview/vendor/tavrix/code/components/diff-timeline/index.tsx:1008–1023,1167–1168` có mốc với hunk text nhưng export là demo. Chỉ mượn bố cục, không dùng data/callback demo.
- Gốc: `components/trace-waterfall` — `herdview/vendor/tavrix/code/components/trace-waterfall/index.tsx:97–116` có span/collapse và cộng token/cost thiếu như 0. Không nhập logic tổng; thiếu parent/end chỉ dùng list.
- Props: `request: RequestRef`, `events: EventPage`, `gitContext: GitRef | null`, `onInspect: (ref: EvidenceDetailRef) => void`, `onNext?: () => void`. Required nếu không `?`; full cursor gắn với request, nguồn và sort.
- Trạng thái: đang đọc; thiếu nguồn; mốc rời; mốc đã ràng buộc; patch bị cắt; lỗi cục bộ; bản cũ
- A11y: heading nguồn và giờ, ol cho mốc; mở disclosure không cướp focus, bảng tương đương waterfall, Esc trả về event; không auto-scroll tới cuối
- i18n: `ux.evidence.timeline`, `ux.evidence.gitContext`, `ux.evidence.noEvents`, `ux.evidence.unbound`
- Cỡ và test: 130–190 dòng UI; ref trùng host khác, sort ties theo eventId, cursor cũ, Git.show đúng hash, backend event không biến thành tool success.

### RunMetrics
- Gốc: `components/context-window` — `herdview/vendor/tavrix/code/components/context-window/index.tsx:205–220` tách parts/limit và onRemoveItem/onCompact. Không dùng hành động hay nội dung block; chỉ aggregate.
- Gốc: `components/token-budget` — `herdview/vendor/tavrix/code/components/token-budget/index.tsx:29–47,73–78` tách runs/limit/formatter nhưng có DEFAULT_RUNS. Không mount với dữ liệu thiếu, không dùng thang mặc định.
- Props: `request: RequestRef`, `usage: RunUsage | null`, `availability: SourceState`, `onSource?: (ref: EvidenceDetailRef) => void`. Required nếu không `?`; số tiền minor nguyên theo currency của nguồn, không giá tự suy.
- Trạng thái: chưa có nguồn; chưa biết; một phần; đã đo; vượt hạn xác nhận; bản cũ
- A11y: bảng tên cột/đơn vị, text thay màu/biểu đồ; không announcement mỗi tick; focus link nguồn nếu được phép
- i18n: `ux.evidence.metrics`, `ux.evidence.context`, `ux.evidence.tokens`, `ux.evidence.cost`, `ux.evidence.noUsage`, `ux.evidence.incomplete`
- Cỡ và test: 75–120 dòng UI; 0/null, limit 0, currency khác, snapshot từ R trước, mẫu tiền thiếu. Không suy context từ History.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.evidence.title | Bằng chứng · request {id} | Evidence · request {id} |
| ux.evidence.progress | Tiến độ, chưa phải kết quả | Progress, not a final reply |
| ux.evidence.partial | Báo cáo hiển thị bị cắt | Displayed report is truncated |
| ux.evidence.missing | Thiếu bằng chứng: {field} | Missing evidence: {field} |
| ux.evidence.mismatch | Không khớp {field}; cần kiểm lại. | {field} mismatch; verify again. |
| ux.evidence.failed | Lần kiểm không đạt | Verification failed |
| ux.evidence.verified | Đã xác minh tại {sha}; chưa phải phán quyết. | Verified at {sha}; not a verdict. |
| ux.evidence.skipped | Suite bỏ qua: {name} · {reason} | Skipped suite: {name} · {reason} |
| ux.evidence.source | Nguồn: {source} · {time} | Source: {source} · {time} |
| ux.evidence.timeline | Dòng thời gian request | Request timeline |
| ux.evidence.gitContext | Ngữ cảnh Git, chưa gắn với request | Git context, not linked to this request |
| ux.evidence.noEvents | Nguồn chưa cung cấp mốc lượt chạy. | No run events from this source. |
| ux.evidence.unbound | Mốc chưa được ràng buộc với request này. | Event not bound to this request. |
| ux.evidence.metrics | Chỉ số request | Request metrics |
| ux.evidence.context | Ngữ cảnh: {used}/{limit} token | Context: {used}/{limit} tokens |
| ux.evidence.tokens | Token cả lượt: vào {input}, ra {output} | Run tokens: {input} input, {output} output |
| ux.evidence.cost | Chi phí được nguồn báo: {amount} | Reported cost: {amount} |
| ux.evidence.noUsage | Chưa có dữ liệu sử dụng cho request này. | No usage data for this request. |
| ux.evidence.incomplete | Chỉ số chưa đủ; không cộng như số 0. | Incomplete metric; not counted as zero. |

Tên trường SHA/hash/exit và suite là dữ liệu kỹ thuật, giữ nguyên. Dùng `agents5.detail.reply`, `agents5.detail.history` và copy đọc lại/Đích của kit/Shell.

## 7. Phone 390 px

Status + request ID trước, rồi reply hoặc progress; verify/diff ở tab thứ hai, không giấu cờ cắt sau menu. Tên/SHA dài có ngắt hoặc vùng text cuộn độc lập; có cách chọn/copy đầy đủ có chủ ý. Tất cả control 44×44; Tab/Enter/Esc, Back giữ request và vị trí danh sách, không biến thao tác đọc thành mở PTY.

## 8. Hiệu năng

Lazy panel/diff; chỉ đọc report của request được chọn, history có giới hạn. Adapter giới hạn reply/progress 4 000/2 000 ký tự (`herdview/src/lib/protocol/subagents.ts:262–278`); đừng tải toàn transcript để “bù”. Không socket/poll mới; `prefers-reduced-motion` bỏ fade/pulse. §4 INP p75 ≤200 ms, đóng sheet 20 lần heap về ≤+5 MiB sau GC.

## 9. Quyết định cần chủ repo chốt

- D10: Cần core cho VerifyProof/RunEvent/RunUsage, do plugin/runner/adapter cấp theo đúng ref, full SHA, hash, dirty, exit, suite, provenance và quyền; chi phí chỉ từ nguồn xác nhận. Thiếu hợp đồng thì giữ trạng thái chưa xác minh/chưa biết và chuyển kiểm cho cha. Loại `components/cost-waterfall` vì số tự thay theo rAF, không phải bill (`herdview/vendor/tavrix/code/components/cost-waterfall/index.tsx:1117–1132`).
- D09: Report và delivery chỉ là bằng chứng đầu vào; quyền verdict vẫn của cha gốc.
- D07: `components/agent-findings`, `components/trace-waterfall`, `components/diff-timeline`, `components/commit-trail`, `components/context-window`, `components/token-budget` pro chỉ là căn cứ thiết kế; dùng Row/CodeBlock/bảng chữ độc lập nếu chưa có quyền. Không nhúng terminal/log viewer hay dependency mới.

## 10. Cổng nghiệm thu UI

Firefox `s4-agents`, `ux-overlay`, `fleet`, `fit` trong `herdview/test/ui/manifest.json` là nền; bổ sung fixture 2 request đáp ngược thứ tự và SKIP/HEAD mismatch; tách kiểm mốc Git/worker/tool, cursor stale, context null/0 và bill thiếu currency. Cây accessibility phải phân biệt heading reply/progress, đọc nguyên nhân chưa verify và không có CTA ghi ở read. Ảnh fixture 1440×900, 390×844, 200%, landscape, hai theme, che dữ liệu; chữ ≥4,5:1/focus ≥3:1. Frame-diff khi đóng panel về pane; suite board không thay test binding request.
