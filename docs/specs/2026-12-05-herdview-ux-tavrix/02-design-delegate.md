# Giao — brief cho cha, request cho đúng worker

## 1. Mục tiêu và việc của người vận hành

Chọn đúng loại việc: advisor cho ý kiến không triển khai; committee có hai vai RCA/critic và phần phản biện; handoff bàn giao phạm vi thực hiện. Đi từ brief tới `host/workflow/worker/request` và ngược lại. Cha không còn hoặc không xác nhận được → có **bản nháp**, không có worker mới. act của thiết bị không đồng nghĩa quyền của cha gốc.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`, `P1-done`.
- `herdview/src/components/agents/AgentsToolbar.tsx:30–40` có mode Subagents trên **một host**, nhưng control bị ẩn ở phone (`herdview/src/styles/agents4.css:43–48`). `herdview/src/components/agents/SubagentsView.tsx:58–60` xây cây từ worker, `herdview/src/components/agents/SubagentDetail.tsx:216–229` tách controls theo canAct. `herdview/src/lib/protocol/subagents.ts:17–31` chỉ có 4 đọc, 5 điều khiển và giới hạn brief 12 KiB; không có RPC web start/restore/verdict/retire.

## 3. Màn và bề mặt đích

### 3.1 Brief và bàn giao cho cha
- Tavrix: `components/text-area`, `components/form-field`, `components/prompt-library`, `components/button`, `components/kbd`
- Kit: `Field`, `TextField`, `Select`, `Composer`, `Sheet`, `Picker`, `RowAction`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/lib/protocol/subagents.ts:18–31,80–86`, `plugin/agents/README.md:156–171`.
- Bố cục: `Sheet`, `Field`
- Điều hướng: `Picker`, `components/prompt-library`
- Hiển thị: `components/kbd`
- Nhập liệu: `TextField`, `Select`, `Composer`, `components/text-area`, `components/form-field`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: `RowAction`, `components/button`

```
1440×900                                 390×844
[Đích cha · mode][brief và preview]       [Đích cha][loại việc ▾]
[mục tiêu / ngoài phạm vi / base]        [brief cuộn: 4 trường]
[điều kiện mở lại] [Chép cho cha]       [Nháp] [Chép cho cha]
```
Brief gồm mục tiêu/đầu ra, ngoài phạm vi/quyền ghi, base SHA/worktree, điều kiện mở lại; thêm ràng buộc và phép kiểm vào mục tiêu nếu cần. Kiểm đủ bốn trường trước khi chép, tính UTF-8 bytes thay vì số ký tự. Cha không rõ: giữ nháp trong cửa sổ theo host + pane cha đã chọn (hoặc draftId chưa gắn); muốn đổi cha phải xác nhận gắn lại. Sau khi chép, người vận hành chuyển **văn bản** tới Pi cha gốc; không chèn vào PTY, không sinh lệnh shell từ nội dung brief. Chỉ hiện workflow đã tạo khi registry báo ID thật; clipboard thành công không phải dispatch. `herdview/vendor/tavrix/code/components/text-area/index.tsx:167–197` có value, aria-describedby và guard IME; dùng quy tắc này, không dùng shortcut soạn làm lệnh spawn.

### 3.2 Cây workflow và request
- Tavrix: `components/agent-tree`, `components/avatar`, `components/badge`, `components/dialog`, `components/skeleton`, `components/dropdown-menu`
- Kit: `SubagentTree`, `Row`, `Sheet`, `Menu`, `StatusPill`, `ConfirmDialog`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/lib/protocol/subagents.ts:100–165`, `herdview/src/components/agents/SubagentsView.tsx:58–90`, `herdview/src/components/agents/SubagentDetail.tsx:156–195`.
- Bố cục: `Sheet`
- Điều hướng: `Menu`, `components/dropdown-menu`
- Hiển thị: `SubagentTree`, `components/agent-tree`, `Row`, `components/avatar`, `StatusPill`, `components/badge`
- Nhập liệu: `Row`
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`

```
1440×900                                 390×844
[H · workflow > RCA / critic][request]   [H ▾][Subagents]
[worker/ref hiện tại]      [lịch sử]    [workflow > worker] → [request sheet]
```
Hiển thị ID đầy đủ khi focus/mở chi tiết; giữ nguyên host khi đi sang Bằng chứng. Nhóm committee chung workflow nhưng mỗi worker/request có lịch sử độc lập. Với worker đã có: send brief kế tiếp (replace mặc định tắt, xác nhận nếu thay request), hold/unhold, interrupt, close chỉ khi capability, phase và act cho phép; interrupt/close có xác nhận với ID. Không có nút retire/restore. Theo `herdview/src/lib/client/subagents.ts:128–136`, control Send của UI phụ thuộc trạng thái cho phép; không dùng send như mẹo mở lại worker đã đóng. Cờ hold có manual, chờ kết quả kế tiếp và đến giờ; hiển thị thời điểm kèm múi giờ trước xác nhận. `herdview/vendor/tavrix/code/components/agent-tree/index.tsx:244–257` có root/selected/onSelect và formatCost; truyền root thật, không cost giả. Kit ghi rõ CSS đổi chữ thấy được nhưng tên SR còn tiếng Anh (`herdview/src/components/kit/SubagentTree.tsx:5–9`); nếu kit chưa đáp ứng VI/EN, dùng danh sách Row phân cấp có cùng ID và hành vi, không để hai cây tương tác cùng tồn tại.

### 3.3 Bàn giao theo làn
- Tavrix: `components/handoff-swimlanes`, `components/agent-handoff`, `components/run-transit`, `components/agent-sequence`, `components/card`, `components/empty-state`
- Kit: `SectionHeader`, `Row`, `Sheet`, `StatusPill`, `Loading`, `Empty`, `ErrorState`
- Mới: `HandoffLanes`
- Nguồn: `herdview/src/lib/protocol/subagents.ts:100–123,125–165,232–239,284–313`, `plugin/agents/README.md:286–288`.
- Bố cục: `SectionHeader`, `Sheet`, `components/card`
- Điều hướng: `Row`, `components/handoff-swimlanes`
- Hiển thị: `HandoffLanes`, `components/agent-handoff`, `components/run-transit`, `components/agent-sequence`, `StatusPill`
- Nhập liệu: không cần: làn là phép chiếu registry, không drag/drop hay thay chủ.
- Phản hồi: `Loading`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: không cần: mở một mốc là đọc; điều khiển worker đã tồn tại ở 3.2.

```
1440×900                                     390×844
[H / workflow][các làn: Cha / RCA / Critic] [H / workflow]
[cha: chờ nhận][worker: R · đã gửi]         [Đang giữ việc] [Đang chờ nhận]
[mốc → request, time hoặc chưa biết]       [Row worker → sheet request]
```
Một làn theo cha gốc hoặc worker trong **cùng host/workflow**; nhãn vai trò riêng với người đang giữ việc. Projection từ `agents.list`: worker đang làm → nêu worker + R; delivery chờ `parent_gone/parent_session` → việc đang chờ cha, không chuyển sang worker khác; nhận tin → cha đã nhận thông điệp, không phải quyết định. Chỉ vẽ mũi tên thay người khi `takesOver`/`handedOff` khớp cùng workflow và không mâu thuẫn; thiếu cặp hoặc worker bị xóa thì nói chưa xác nhận liên kết. Mượn cách biểu diễn from/to của RunTransit, nhưng `herdview/vendor/tavrix/code/components/run-transit/index.tsx:53` ép giá trị vô hạn về 0: không vẽ % hoặc trục thời gian khi timestamp chưa biết. HandoffSwimlanes có thể tự nối task khi thiếu `after` (`herdview/vendor/tavrix/code/components/handoff-swimlanes/index.tsx:352–362`); adapter phải cấp cạnh tường minh, không import khả năng Approve/Reject. Lát D09 sau này mới có `HandoffEvent{eventId,workflowId,workerId,requestId,fromId,toId,phase,at,origin}` do cha/plugin cấp, giới hạn và phân trang theo cursor; chỉ lúc đó vẽ chuỗi message có timestamp. Histories worker cũ không được gắn đại request hiện tại.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 1 | Chép brief chỉ chuẩn bị bàn giao và phải có tên riêng. | Không gắn button với spawn. |
| icon-button | không | 2 | Close/interrupt cần chữ và tác động, không chỉ icon. | Menu có nhãn và confirm. |
| tooltip | không | 1 | Ngoài phạm vi và giới hạn byte phải thấy trước copy. | Hint và counter có a11y. |
| kbd | dùng | 1 | Form brief có shortcut nội bộ đã định nghĩa. | Glyph không tự động gửi/khởi tạo worker. |
| separator | không | 3 | Làn phải có heading semantic, vạch không nói ai giữ việc. | Nhóm theo actor. |
| skeleton | dùng | 2 | Cây đổi host cần giữ chỗ mà không hiện worker mẫu. | Một Loading theo host. |
| spinner | không | 3 | Delivery chờ cha có thể kéo dài, không phải spinner đang làm. | Text trạng thái và nguồn. |
| empty-state | dùng | 3 | Không có workflow xác nhận là trạng thái riêng. | Hướng tới Brief hoặc thông tin thiếu plugin. |
| card | dùng | 3 | Một thẻ có actor, ref, mốc thật, cần cách đọc tĩnh. | Không interactive giả button. |
| badge | dùng | 2 | Phase request, trạng thái pane và hold là các pill khác nhau. | Không suy verdict mà label không có. |
| dialog | dùng | 2 | Replace, interrupt và close có hệ quả với request. | Confirm đúng workerId và quyền act. |
| popover | không | 3 | Cạnh bàn giao phải đọc được không cần hover vào dây mảnh. | Sheet chi tiết theo event/worker. |
| dropdown-menu | dùng | 2 | Điều khiển một worker cần nhóm gọn và có lý do unavailable. | Không mở lối restore/retire. |
| context-menu | không | 3 | Click phải vào lane không cấp quyền chuyển chủ. | Chỉ mở bản ghi khi chọn thẻ. |
| switch | không | 2 | Hold có mode/ngày giờ, không bật tắt như cờ cục bộ. | Dùng hành động hiện có và trạng thái trả về. |
| checkbox | không | 1 | Không ghi cờ hoàn thành brief trước khi plugin có request. | Validity từ bốn trường thật. |
| avatar | dùng | 2 | Registry có role và worker ID để vẽ initials. | Chỉ nhận diện, label status độc lập, không model logo mẫu. |
| chat-composer | không | 1 | App/model/dictation không phải trường brief tối thiểu. | TextArea kit và preview. |
| thinking-state | không | 3 | Registry không phát các bước thinking định kỳ mà timer mô phỏng. | Dùng request.phase được báo. |
| tag-input | không | 1 | Giới hạn quyền là văn bản brief, không có tags bền registry. | Trường ngoài phạm vi có ví dụ ý nghĩa. |
| text-area | dùng | 1 | Brief nhiều dòng thật và giới hạn 12 KiB. | Không submit khi IME, chỉ chép. |
| agent-crew | không | 3 | Chỉ nhận thumbnail, không nhận roster RCA/critic. | Làn chuẩn theo worker id. |
| agent-fleet | không | 2 | Root/worker đã đủ, cost và mạng khác không có bản ghi ở đây. | Giữ SubagentTree hoặc Row fallback. |
| agent-graph | không | 3 | Không có edges tác vụ tùy ý ngoài bàn giao. | Không suy thêm cạnh từ thứ tự danh sách. |
| agent-handoff | dùng | 3 | `takesOver/handedOff` thật có ID worker. | Chỉ mượn tách agents/handoffs/tasks, loại assign/restore của board. |
| agent-inbox | không | 3 | Board Approve theo pane vẫn khác nhận việc của cha. | Lane theo request, không override local. |
| agent-lanes | không | 3 | Không có end timestamp chuẩn cho nhiều worker, clock riêng mỗi 250ms. | Làn vai trò không theo tỷ lệ thời gian. |
| agent-org-chart | không | 2 | Escalation/approve trong chart không có quyền backend tương ứng. | Cha gốc theo parentPaneId. |
| agent-sequence | điều chỉnh | 3 | Hiện có trạng thái mới nhất, thiếu event from/to theo request. | D09: HandoffEvent{origin,requestId,fromId,toId,phase,at}; sequence chỉ với bản ghi được lọc và liên kết. |
| agent-tree | dùng | 2 | `agents.list` có root/worker/ref thật. | Truyền data, now chung, không cost/resolve giả. |
| collaboration-stream | không | 3 | Không có chat giữa worker có thể gửi như stream. | Chỉ đọc report và delivery đã xác nhận. |
| delegate-board | không | 3 | Kéo thả không có contract đổi chủ hay spawn hợp lệ. | HandoffLanes read-only với lối nút. |
| fan-out-grid | không | 3 | Có hai vai committee nhưng không có fan-out retry do web. | Hai lane theo role thật. |
| form-field | dùng | 1 | Phần ngoài phạm vi/base cần required/hint/error rõ. | Dùng Field và counter UTF-8, không đếm char thay byte. |
| handoff-relay | không | 3 | Relay demo replay, không giữ mốc bàn giao sau reload. | Dùng lifecycle thật và phần chưa biết. |
| handoff-swimlanes | dùng | 3 | Cha, worker và liên kết có thể lập từ registry thật. | Dùng lane/task và `after` tường minh, layout list cho phone. |
| model-picker | không | 2 | `model` của worker là dữ liệu, không có RPC đổi model web. | Chỉ đọc và phân biệt profile với model lượt chạy. |
| project-card | không | 1 | Không có owner/due/status đã ghi trước khi dispatch brief. | Preview văn bản, không cập nhật dự án. |
| prompt-library | dùng | 1 | Mode advisor/committee/handoff có mẫu **trường** brief xác định. | Chọn mẫu chỉ điền cấu trúc thật, không token estimate/callback chạy. |
| run-transit | dùng | 3 | Request có phase delivery/waiting thật. | Mượn from/to theo pha, không đếm phần trăm. |
| agent-plan | không | 1 | Brief không là plan runner; retry bước vắng quyền và nguồn. | Giữ yêu cầu/tiêu chí trong form. |
| comment-thread | không | 3 | Registry không có thread reply nhiều người theo request. | Xem reply thật ở Bằng chứng, không append tại chỗ. |
| agents | không | 2 | Việc chọn builder/model mặc định gây lẫn với workflow thật. | Dùng dữ liệu thật ở cây hiện có. |
| client-context | không | 1 | Client CRM và thao tác create không khớp repo/cha. | 4 trường brief và ref đích. |
| task-board | không | 3 | Chuyển cột board không phải đổi state request. | Registry là nguồn duy nhất, không drag. |
| mission-timeline | không | 3 | onApprove của block demo đổi running và khó tách verdict. | Lane chỉ đọc, D09 giữ quyền cha. |
| live-session | không | 2 | Stream giả bước tool không có request/call ID đúng. | Chỉ tải report/history khi chọn. |
| ghosted-chat | không | 3 | Không có reply do cha vắng khác chat rỗng. | Nêu phase delivery và cách chuyển lại đúng cha. |

## 4. Bảng trạng thái

| Trạng thái | Brief và bàn giao cho cha | Cây workflow và request | Bàn giao theo làn |
|---|---|---|---|
| loading | Giữ 4 trường gắn với nháp, chờ xác nhận cha; chưa có ID không báo đã giao. | Giữ chiều cao nhóm; chờ registry, không tự mở worker. | Giữ khung làn đã biết; không nối mũi tên bằng thứ tự tạm. |
| empty | Chưa có cha hợp lệ: giữ nháp trong cửa sổ; không spawn. | Registry current và rỗng: giải thích chưa có workflow, qua brief khi được phép. | Workflow không có cạnh: cho thấy actor, nói chưa biết người giữ nếu thiếu phase. |
| error | Thiếu base/phạm vi hoặc >12 KiB: lỗi cạnh trường, vẫn sửa; clipboard bị chặn thì chọn text. | Plugin không trả/role lạ: nêu nguồn và đọc lại; lỗi send không phát lại; role lạ chỉ đọc. | Cạnh trùng hoặc thiếu đối tác: đánh dấu không khớp, vẫn mở bản ghi gốc. |
| offline | Nháp có nhãn chưa giao, không xếp hàng gửi. | Giữ cây có mốc cuối; không send/hold/interrupt/close. | Mốc cũ có giờ; không suy đã đổi chủ trong thời gian mất kết nối. |
| readAct | read xem brief đã lọc; act chuẩn bị/chuyển brief, vẫn cần cha gốc. | read chỉ list/report/history/read; act chỉ controls đủ điều kiện, không cấp quyền cha. | Cả hai chỉ xem làn, không drag/assign; quay về cây có guard nếu cần điều khiển. |
| expiry | Xóa nháp nhạy cảm, không ghi clipboard tự động. | Khóa đọc; không đóng worker hay rút request. | Che actor và request; không sửa liên kết trên host. |

## 5. Component viết mới

Dùng form kit, cây kit hoặc Row thay thế và sheet worker; state nháp ở controller màn, không phải registry. Xác nhận một worker **đã tồn tại** trước `agents.send`; lưu tuple lấy từ registry, không suy request mới nhất bằng thời gian hoặc tiền tố ID. Test hai host trùng pane cha, committee hai worker, mất cha khi đang soạn, replace đang chờ và Esc hủy.

### HandoffLanes
- Gốc: `components/handoff-swimlanes` — `herdview/vendor/tavrix/code/components/handoff-swimlanes/index.tsx:311–324,348–362` tách làn và cạnh. Không dùng nguyên phần suy after mặc định hay Approve/Reject.
- Gốc: `components/agent-handoff` — `herdview/vendor/tavrix/code/components/agent-handoff/index.tsx:258–268` tách handoffs/tasks/actors và callback. Chỉ lấy hình thức chuyển chủ, không gọi onAssign/onRestore.
- Gốc: `components/run-transit` — `herdview/vendor/tavrix/code/components/run-transit/index.tsx:41–55` giới hạn đo lường và clamp; không dùng % tự suy cho delivery.
- Props: `workflow: WorkflowRef`, `actors: readonly LaneActor[]`, `transfers: readonly HandoffEdge[]`, `sourceState: SourceState`, `onOpen: (ref: RequestRef) => void`, `events?: readonly HandoffEvent[]`. Required nếu không có `?`; không có events vẫn xem projection từ registry.
- Trạng thái: thiếu dữ liệu; có actor xác nhận; chờ cha; đã nhận tin; cạnh chưa đối chiếu; stale
- A11y: heading cho từng làn, ordered list thay SVG trên phone; chọn bằng Tab/Enter và trả focus đúng thẻ; thông tin liên kết đọc được không cần màu hay kéo
- i18n: `ux.delegate.lanes`, `ux.delegate.heldBy`, `ux.delegate.awaitingParent`, `ux.delegate.delivered`, `ux.delegate.unlinked`
- Cỡ và test: 120–180 dòng UI; fixture committee phát hai kết quả ngược thứ tự, missing parent, cạnh cross-host, take-over không đối ứng, không mutation trên Tab/Enter.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.delegate.goal | Mục tiêu và đầu ra | Goal and deliverable |
| ux.delegate.exclude | Ngoài phạm vi và giới hạn ghi | Out of scope and write limits |
| ux.delegate.base | Base SHA và worktree | Base SHA and worktree |
| ux.delegate.reopen | Điều kiện mở lại | Reopen conditions |
| ux.delegate.parent | Pane của cha gốc | Original parent pane |
| ux.delegate.noParent | Chưa xác nhận được cha. Brief vẫn là nháp. | Parent not confirmed. This brief is still a draft. |
| ux.delegate.copy | Chép brief cho cha | Copy brief for the parent |
| ux.delegate.copied | Đã chép; chưa tạo request. | Copied; no request created. |
| ux.delegate.limit | Brief dùng {bytes}/12288 byte UTF-8. | Brief uses {bytes}/12288 UTF-8 bytes. |
| ux.delegate.lanes | Bàn giao theo người giữ việc | Handoffs by current holder |
| ux.delegate.heldBy | {actor} đang giữ request {request} | {actor} holds request {request} |
| ux.delegate.awaitingParent | Đang chờ cha nhận kết quả | Waiting for the parent to receive the result |
| ux.delegate.delivered | Cha đã nhận tin, chưa phải phán quyết | Parent received the message; not a verdict |
| ux.delegate.unlinked | Chưa xác nhận được liên kết bàn giao | Handoff link not confirmed |

Tên role/mode là dữ liệu giao thức; dùng khoá `agents5.*` đang có cho hành động, lịch sử và giới hạn quyền. Không dịch ID.

## 7. Phone 390 px

Từ Agents luôn có mục Subagents có tên, không phụ thuộc segmented ẩn. Chọn host trước workflow, mở sheet request; nút chuyển brief không đặt cạnh interrupt. Trường và mục menu 44×44, phím mũi tên/Tab tới được từng worker, Esc/Back trả về worker/cha tương ứng. Nếu worker biến mất, focus heading workflow; IME không submit khi chốt dấu.

## 8. Hiệu năng

Lazy cây và brief theo mode, chỉ tải lịch sử worker đang mở. Không socket/poll mới (dùng luồng Subagents hiện có); dừng subscription của sheet khi đóng. `prefers-reduced-motion` bỏ đường nối động, số chạy và pulse; §4 INP p75 ≤200 ms, sau 20 lần mở/đóng heap ≤+5 MiB sau GC.

## 9. Quyết định cần chủ repo chốt

- D09: Bàn giao cho cha bằng văn bản, không web spawn/verdict/retire. Cần core cho lịch sử cạnh theo request: plugin/adapter cấp HandoffEvent đọc được theo quyền, cursor và source; thiếu thì chỉ hiện projection đã xác nhận. RPC ghi mới nếu từng đề nghị phải chứng minh cha gốc và được duyệt riêng.
- D04: Duyệt đường vào Subagents trên phone và sheet riêng, không thay frame terminal.
- D07: `components/agent-tree`, `components/handoff-swimlanes`, `components/agent-handoff`, `components/run-transit`, `components/agent-sequence`, `components/prompt-library` pro; chỉ mượn thiết kế cho tới khi xác minh quyền, giữ Row/Sheet độc lập và tên SR VI/EN. Không thêm dependency.

## 10. Cổng nghiệm thu UI

Firefox `s4-agents`, `fleet`, `ux-overlay`, `fit` trong `herdview/test/ui/manifest.json`; **thêm** case Subagents 390 px và registry giả, vì suite board không tự chứng minh workflow. Kiểm cây accessibility VI/EN, Tab/IME, hiện quyền đúng và không control giả cha; 44×44, chữ ≥4,5:1, focus ≥3:1. Ảnh fixture 1440×900, 390×844, landscape, zoom 200%; frame-diff như Shell khi quay lại pane cha, không thực sự mở worker.
