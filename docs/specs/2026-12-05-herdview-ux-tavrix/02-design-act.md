# Hành động — trả lời câu hỏi, không duyệt thay cha

## 1. Mục tiêu và việc của người vận hành

Từ Cần bạn mở đúng câu hỏi trong ≤2 chạm. Trước mỗi lần gửi biết *gửi gì, vào đâu, có Enter hay không*. Gate ổn định: fixture nhận 600/600 ký tự đúng thứ tự, không lặp ×10; mất lease/đổi host trước gửi → 0 byte vào đích khác; mất mạng sau gửi → 0 lần phát lại. Không biến chữ “đồng ý” thành verdict.

## 2. Hôm nay

- Chẩn đoán: `P0-chữ`, `P0-đích`, `P1-done`, `P1-phone`.
- `herdview/src/components/kit/AgentBoard.tsx:55–67` ánh xạ idle thành done của vendor; nhãn hiện tại thực sự là Done/Xong (`herdview/src/lib/i18n.ts:1384–1388`, `herdview/src/lib/i18n.ts:2853–2857`). Đích đến: ghi Rảnh cho pane idle, không đổi riêng màu. `herdview/src/lib/client/input-queue.ts:1–16` phân loại item, gom chữ, không retry; `herdview/src/lib/client/attach.ts:738–742` ACK sau **output** write; `herdview/src/lib/client/attach.ts:792–798` và `herdview/src/lib/client/session.ts:771–777` chỉ biết đã gửi frame input. Không suy kết quả nghiệp vụ hay byte đã tới PTY từ boolean đó.

## 3. Màn và bề mặt đích

### 3.1 Cần bạn và quyết định có cấu trúc
- Tavrix: `components/agent-inbox`, `components/decision-card`, `components/approval-card`, `components/dialog`, `components/card`, `components/notification-stack`
- Kit: `Row`, `SectionHeader`, `Sheet`, `DecisionCard`, `ConfirmDialog`, `Notices`, `Loading`, `Empty`, `ErrorState`
- Mới: `StructuredDecision`
- Nguồn: `herdview/src/components/agents/AgentDetail.tsx:60–76`, `herdview/src/lib/client/notifier.ts:5–12`, `herdview/src/lib/protocol/subagents.ts:17–24`.
- Bố cục: `Sheet`, `SectionHeader`, `components/card`
- Điều hướng: `Row`, `components/agent-inbox`, `Notices`, `components/notification-stack`
- Hiển thị: `DecisionCard`, `components/decision-card`, `StructuredDecision`, `components/approval-card`
- Nhập liệu: `StructuredDecision`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`

```
1440×900                                390×844
[Cần bạn theo host][câu hỏi + Đích]      [Cần bạn] → [hàng host/P]
[đang chạy / rảnh: nhóm riêng]          [sheet: câu hỏi + nguồn + Đích]
[thẻ quyết định nếu có ref typed]       [xem tác động → xác nhận riêng]
```
Hàng cần bạn chỉ từ blocked xác nhận; hiển thị nguyên câu hỏi đã lọc nếu có, không đoán lựa chọn từ terminal. Hai chạm: Cần bạn → hàng mở chi tiết. Nút mở pane khi không có câu hỏi có cấu trúc. Mượn cách mở chi tiết và trả focus (`herdview/vendor/tavrix/code/components/agent-inbox/index.tsx:357–366`); **không mount** CTA mẫu: `herdview/vendor/tavrix/code/components/agent-inbox/index.tsx:346–355` thiếu callback thì tự đổi trạng thái local. Dùng hàng kit với danh sách thật; nếu render thẻ câu hỏi chỉ đưa option được backend xác nhận, không dùng điều khiển approve/reject của demo. Mở/đóng/đánh dấu đã xem không xóa chờ; cập nhật từ snapshot kế tiếp. Notice chỉ mở ref đang chờ. Thẻ kit giữ câu hỏi có chữ kể cả không options. Chips hiện tại trong AgentDetail được tạo từ mẫu reply, không phải option do host phát.

Lát sau D09: chỉ khi adapter quảng bá capability và trả `{decisionId, revision, paneRef, issuer, permittedActor, consequences, options[{id,label}], expiresAt}` thì mới hiện lựa chọn có cấu trúc. Chọn option chỉ mở ConfirmDialog với Đích/tác động; API giả định kiểm quyền actor, revision và hạn cùng thao tác trên host. Result phải có đúng `decisionId/revision` và trạng thái từ nguồn; pending/mismatch/timeout không gỡ hàng. Phase đầu không có capability → đọc câu hỏi hoặc chuyển cha, **không** parse approve từ text, không đổi Gate scope hay gọi `agents.verdict`. Không hiển thị hai nhóm lựa chọn có tên giống nhau: nhãn câu trả lời chữ thuộc 3.2/3.3.

### 3.2 Trả lời và biên nhận gửi
- Tavrix: `components/text-area`, `components/badge`, `components/thinking-loader`, `components/button`, `components/kbd`
- Kit: `Composer`, `StatusPill`, `Sheet`, `RowAction`, `Loading`, `Empty`, `ErrorState`
- Mới: `InputReceipt`
- Nguồn: `herdview/src/lib/client/input-queue.ts:1–16`, `herdview/src/lib/client/attach.ts:738–742,792–798`, `herdview/src/components/kit/Composer.tsx:40–62`.
- Bố cục: `Sheet`
- Điều hướng: `RowAction`
- Hiển thị: `StatusPill`, `components/badge`, `components/kbd`
- Nhập liệu: `Composer`, `components/text-area`
- Phản hồi: `InputReceipt`, `components/thinking-loader`, `Loading`, `Empty`, `ErrorState`
- Xác nhận: `RowAction`, `components/button`

```
1440×900                                390×844
[câu hỏi · host/W/P · scope]            [Đích · câu hỏi]
[nháp trả lời] [Dán] [Gửi kèm Enter]     [nháp] [Dán] [Gửi kèm Enter]
[biên nhận ngoài frame → xem pane]      [biên nhận] [Xem pane]
```
Soạn trả lời trong chi tiết là **nháp**, không phải raw PTY. Auto/direct trong pane vẫn gõ thẳng. Shell Text: dán không Enter hoặc text rồi Enter riêng qua đường backend hỗ trợ; named key là thao tác khác. Không mặc định `agent.prompt`. Ctrl/Meta+Enter chỉ là shortcut của CTA đã chọn và không chạy khi IME đang soạn (`herdview/vendor/tavrix/code/components/text-area/index.tsx:187–197`). Đóng băng `{host,key,generation,scope,lease/ready nếu cần}` lúc mở; tái kiểm ngay trước dispatch và trước bước Enter nếu tách. Mất lease giữa text/Enter: bỏ phần còn lại, hiển thị kết quả chưa rõ, xem pane; không thử bù. Không lấy count toàn cục làm biên nhận từng pane. Composer kit hiện chỉ có `onSubmit` và nhãn Gửi cố định (`herdview/src/components/kit/Composer.tsx:21–33`, `herdview/src/components/kit/Composer.tsx:69–83`). Đề xuất D03: một recipe nhận nhãn động và lựa chọn paste/submit từ màn, không bọc hai composer có thể cùng gửi. Nếu chưa duyệt đổi recipe, giữ form nháp và nút Xem pane, không giả hỗ trợ hai mode.

### 3.3 Trả lời nhanh là chèn nháp
- Tavrix: `components/prompt-library`, `components/icon-button`, `components/popover`, `components/empty-state`
- Kit: `Picker`, `Peek`, `Sheet`, `Row`, `RowAction`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/chat/QuickReplies.tsx:24–44,73–92`, `herdview/src/components/settings/QuickRepliesSection.tsx:11–19`.
- Bố cục: `Sheet`
- Điều hướng: `RowAction`, `components/icon-button`
- Hiển thị: `Row`, `Peek`, `components/popover`, `components/prompt-library`
- Nhập liệu: `Picker`
- Phản hồi: `Loading`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: không cần: chọn template chỉ chèn vào nháp đúng đích, xác nhận gửi ở 3.2.

```
1440×900                                  390×844
[Trả lời nhanh][mẫu thiết bị][preview]   [Trả lời nhanh]
[Chèn vào nháp] → [nháp chưa gửi]        [mẫu + xem đủ] → [Chèn vào nháp]
```
Nguồn là `useQuickReplies`, không phải bộ mẫu prompt vendor. Mượn chọn/xem mẫu trước khi dùng; bỏ token ước lượng theo độ dài (`herdview/vendor/tavrix/code/components/prompt-library/index.tsx:25–26`). **Đổi hành vi** của chip gửi trực tiếp ở Agents: chèn vào vị trí caret trong nháp của ref đã ghim, focus trở lại nháp, tuyệt đối không dán/Enter/approve tại đây. Read có thể xem tên nếu chính sách thiết bị cho, không chèn/sửa trong panel. Settings giữ quản lý danh sách riêng. Cửa sổ chia sẻ không lấy mẫu riêng nếu chưa có namespace người xem; không log chữ trong biên nhận.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Người dùng phân biệt Dán không Enter và Gửi có Enter. | Một guard cho cả chuột và phím, không bấm đôi. |
| icon-button | dùng | 3 | Nút mở Trả lời nhanh không chiếm chỗ nhãn Đích. | Label và 44×44, không phải nút gửi. |
| tooltip | không | 2 | Hệ quả gửi Enter phải hiện trong nhãn, không chỉ hover. | Nút có chữ và mô tả shortcut. |
| kbd | dùng | 2 | Hiển thị tổ hợp nếu CTA đủ điều kiện. | IME và người dùng quyết định, không gửi từ glyph. |
| separator | không | 1 | Hai loại câu hỏi cần heading và nguồn, vạch không phân quyền. | DecisionCard phân nhóm rõ. |
| skeleton | không | 2 | Không thay nội dung nháp bằng placeholder khi dispatch. | Giữ chữ và receipt theo attempt. |
| spinner | không | 2 | Queue chưa báo PTY nhận; spinner thường trực che kết quả không rõ. | ThinkingLoader controlled chỉ lúc thật sự chờ. |
| empty-state | dùng | 3 | Danh sách mẫu rỗng có thể là lựa chọn cố ý. | Không tự cài lại mẫu; lối Settings nếu được phép. |
| card | dùng | 1 | Thẻ câu hỏi/nguồn/đích thật cần vỏ đọc. | Không biến toàn thẻ thành action. |
| badge | dùng | 2 | Biên nhận cần tone/text, không phải chấm xanh chung. | Chỉ dùng từ feedback có thật. |
| dialog | dùng | 1 | Có tác động riêng khi host phát decision typed. | Confirm không thay server guard; giữ khi lỗi. |
| popover | dùng | 3 | Preview nội dung mẫu trước chèn, không làm chuyển pane. | Peek desktop, Sheet phone. |
| dropdown-menu | không | 3 | Mẫu dài cần preview đầy đủ, menu một dòng dễ đọc nhầm. | Picker/Sheet có nhãn. |
| context-menu | không | 1 | Nút trả lời/đọc không được giấu sau click phải. | Đường Cần bạn ≤2 chạm. |
| switch | không | 2 | Gửi Enter là quyết định mỗi lượt, không toggle lưu ngầm. | Hai CTA phân biệt. |
| checkbox | không | 1 | Không có approve hàng loạt cho pane đang chờ. | Confirm một decision revision. |
| avatar | không | 1 | Nhận diện hình không đảm bảo đúng host và request. | Đích bằng chữ/ID. |
| chat-composer | không | 2 | Models/dictation/approval trong composer không phải đường raw input. | Recipe Composer và input mode hiện có. |
| thinking-loader | dùng | 2 | Giai đoạn chờ lấy từ hàng đợi thực, không từ kịch bản. | `phase` controlled, dùng label tĩnh khi reduced. |
| text-area | dùng | 2 | Vietnamese IME có đường Ctrl/Meta+Enter không cắt dấu. | Soạn nháp, không nối thành typed decision. |
| toaster | không | 2 | Receipt không chắc phải ở đúng Đích và không tự biến mất. | Trạng thái ngay cạnh nháp. |
| agent-finder | không | 1 | Hàng chờ đã có host/pane; copy bare ID dễ mở sai. | Mở bằng ref chuẩn thay tìm lại. |
| agent-inbox | dùng | 1 | Blocked/current là nguồn danh sách Cần bạn. | Chỉ mẫu xem hàng, loại local Approve/Reject. |
| agent-issue-stack | không | 1 | Autoplay chuyển thẻ có thể đổi đích trước khi nhấn trả lời. | Chọn rõ hàng và khóa ref. |
| agent-monitor | không | 1 | Không có phép pause/resume chung cho pane đang hỏi. | Chỉ xem câu hỏi và xử lý kiểu đã xác nhận. |
| agent-steering | không | 2 | API queue/interrupt không phù hợp biên nhận PTY hạn chế. | Không dựng queue nghiệp vụ từ raw input. |
| decision-card | dùng | 1 | Câu hỏi từ blocked thật; kit đã có region/option. | Mượn bố cục, không load demo tự dismiss. |
| permission-request | không | 1 | Quyền act của Gate khác authorization một decision. | Xin scope ở Kết nối; không grant Always. |
| run-controls | không | 2 | Retry/control của demo trái no-replay khi đứt sau input. | Chỉ mở xem pane, không phát lại. |
| decision-inbox | không | 1 | Tự bỏ hàng bằng timer trước ACK phá dãy quyết định. | Giữ cho tới snapshot hoặc ACK đúng revision. |
| notification-stack | dùng | 1 | Có cạnh waiting hiện hành, notice chỉ dẫn tới hàng. | Mở ref chính xác, không “đã duyệt” khi dismiss. |
| approval-card | điều chỉnh | 1 | Thẻ có bố cục rủi ro nhưng demo tự approve theo timeout, chưa có event typed. | D09: DecisionRecord{issuer,paneRef,decisionId,revision,options,expiresAt}; quyết định ở host, kết quả gắn revision. |
| prompt-library | dùng | 3 | Mẫu text cục bộ đã có; cần xem trước/chèn chứ không gởi thẳng. | Mượn cách trình bày, bỏ token dự đoán và mọi callback chạy. |
| autonomy-dial | không | 1 | Mức tự chủ trong demo không cấp quyền hay ra verdict. | D09: chỉ read/act và actor đã kiểm. |

## 4. Bảng trạng thái

| Trạng thái | Cần bạn và quyết định có cấu trúc | Trả lời và biên nhận gửi | Trả lời nhanh là chèn nháp |
|---|---|---|---|
| loading | Giữ hàng đang xác minh; chưa có revision không hiện options. | Chưa current/ready: chỉ giữ nháp đúng ref, chờ xác nhận trước khi gửi. | Đợi mẫu thiết bị; không tự điền default lên nháp. |
| empty | Không có pane đang chờ sau inventory mới; chưa hỗ trợ decision typed thì chỉ hiện câu hỏi thật. | Nháp trắng: chỉ đọc câu hỏi; phím Enter đơn lẻ không gửi nháp rỗng. | Không có mẫu: soạn tay hoặc tới Settings, không phát lệnh. |
| error | Pane hoặc revision đổi: giữ thông điệp, yêu cầu đọc lại; timeout không xem là từ chối hay retry. | Phân biệt chưa gửi và có thể đã gửi một phần; kiểu sau chỉ xem pane, không Retry. | Lỗi kho thiết bị: giữ nháp cũ, soạn tay. |
| offline | Giờ chờ là của bản cuối; không trả lời/hoãn/duyệt ở backend. | Giữ kết quả không chắc nếu đã dispatch; không outbox bền, không replay khi reconnect. | Giữ ref; xem mẫu được phép nhưng không chèn vào ref stale. |
| readAct | read chỉ xem; act vẫn cần actor/capability/revision riêng để confirm. | read tháo composer/nút ghi, nói ai cấp act; act gửi rõ mode sau kiểm tra lại đích. | read xem, không chèn/sửa ở panel; act chèn nháp, không gửi. |
| expiry | Hết cửa sổ khác hết decision; che private và không auto reject. | Chặn gửi, hủy phần chưa gửi, không giữ nội dung riêng qua cửa sổ mới. | Đóng Picker, bỏ nháp thuộc cửa sổ. |

## 5. Component viết mới

### InputReceipt
- Gốc: `components/badge` — `herdview/vendor/tavrix/code/components/badge/index.tsx:36–44` có tone và text độc lập với count; `herdview/vendor/tavrix/code/components/badge/index.tsx:55–62` dot ẩn với SR. Dùng chữ và không pulse.
- Gốc: `components/thinking-loader` — `herdview/vendor/tavrix/code/components/thinking-loader/index.tsx:43–80` có phase controlled bỏ timer đổi bước. Chỉ mượn nhãn đang chờ, không dùng dãy Thinking/Search mẫu hay `doneLabel` đếm thời gian làm ACK.
- Props: `target: PaneRef`, `attemptId: string`, `phase: InputPhase`, `onInspect: () => void`, `detail?: SafeReason`. Không `?` là bắt buộc. Phase từ controller của **đúng lần gửi**; thiếu tín hiệu thì unknown, không tự chế ACK.
- Trạng thái: đang chờ gửi; chưa gửi; đã chuyển frame; kết quả chưa rõ
- A11y: role=status chỉ đọc khi phase đổi; Tab tới xem pane, Enter mở chế độ quan sát; không chuyển focus khi nháp chuyển trạng thái
- i18n: `ux.act.queued`, `ux.act.notSent`, `ux.act.frame`, `ux.act.unknown`, `ux.act.inspect`
- Cỡ và test: 45–70 dòng UI, fake adapter chặn trước/sau dispatch, response cũ ở generation mới, hai split có hai receipt khác nhau. Không dựng receipt nếu nguồn không phân biệt được attempt; chỉ hiện cảnh báo chung.

### StructuredDecision
- Gốc: `components/approval-card` — `herdview/vendor/tavrix/code/components/approval-card/index.tsx:569–599` tách ảnh hưởng/rủi ro và chi tiết. Không nhập demo vì promise 700 ms tự đổi status.
- Gốc: `components/decision-card` — `herdview/vendor/tavrix/code/components/decision-card/index.tsx:750–765` cho thấy tự rút hàng theo thời gian. Chỉ mượn bố cục câu hỏi và lựa chọn, không dùng chu kỳ demo. Kit giới hạn ba chip; hơn ba đưa danh sách, không bỏ option.
- Props: `decision: DecisionRecord`, `access: DecisionAccess`, `receipt: DecisionReceipt`, `onInspect: () => void`, `onChoose?: (optionId: string) => void`. Required nếu không có `?`; thiếu callback không có nút ghi. Component không chạy RPC.
- Trạng thái: xem; chờ xác nhận; đang gửi; revision đổi; đã ghi đúng ref; kết quả chưa rõ
- A11y: heading nêu câu hỏi và nguồn; confirm focus Hủy, đọc tác động trước CTA; Enter trên hàng chỉ mở confirm, Esc trả về hàng; live một lần từ receipt đã khóa revision
- i18n: `ux.act.typed`, `ux.act.typedUnavailable`, `ux.act.revision`, `ux.act.impact`, `ux.act.recorded`
- Cỡ và test: 90–140 dòng UI; fixture text “Approve”, ID trùng khác host, stale revision, actor không hợp lệ, nhiều hơn ba option, kết quả về muộn. Cả sáu không được biến thành approve ngoài nguồn có quyền.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.act.queued | Đang chờ gửi | Waiting to send |
| ux.act.notSent | Chưa gửi vào pane | Not sent to the pane |
| ux.act.frame | Đã chuyển frame; chưa xác nhận tại pane. | Frame sent; not confirmed at the pane. |
| ux.act.unknown | Có thể đã gửi một phần. Xem pane trước khi làm gì tiếp. | Some input may have arrived. Inspect the pane before continuing. |
| ux.act.inspect | Xem pane | Inspect pane |
| ux.act.idle | Pane rảnh | Idle pane |
| ux.act.unreported | Chưa biết trạng thái pane | Pane state unknown |
| ux.act.queueFull | Hàng đợi đã đầy. Chưa gửi phần còn lại. | Queue full. The remaining input was not sent. |
| ux.act.paste | Dán, không Enter | Paste without Enter |
| ux.act.submit | Gửi kèm Enter | Send with Enter |
| ux.act.changed | Đích hoặc quyền điều khiển đã đổi. | The target or control lease changed. |
| ux.act.textOnly | Trả lời bằng chữ; không ghi phán quyết. | Text reply; does not record a verdict. |
| ux.act.typed | Quyết định do {issuer} yêu cầu | Decision requested by {issuer} |
| ux.act.typedUnavailable | Không có lựa chọn được nguồn xác nhận. | No source-confirmed options available. |
| ux.act.revision | Yêu cầu này đã đổi; hãy xem lại. | This request changed; review it again. |
| ux.act.impact | Ảnh hưởng tại đích: {impact} | Effect on target: {impact} |
| ux.act.recorded | Đã ghi lựa chọn {option}. | Recorded choice: {option}. |
| ux.act.quick | Trả lời nhanh | Quick replies |
| ux.act.insert | Chèn vào nháp, chưa gửi | Insert into draft without sending |
| ux.act.noQuick | Không có mẫu trên thiết bị này. | No quick replies on this device. |

## 7. Phone 390 px

Giữ đích/câu hỏi ở đầu sheet khi bật bàn phím mềm; nút Dán và Gửi cách nhau và đủ 44×44, không hover, không thêm keybar. Có đường hoãn **xem sau ở thiết bị** bằng đóng sheet; hold thật của worker là lệnh khác trong Giao. Tab/Esc trả đúng hàng; không gửi do compositionend, blur hay thao tác Back.

## 8. Hiệu năng

Lazy phần chi tiết, receipt chỉ subscribe theo attempt; không listener mỗi phím ở shell, không socket/poll mới. `prefers-reduced-motion` bỏ FLIP/chuyển thẻ. Theo §4 đo byte PTY local/Gate + mirror/native/hc, p95 phím→echo ≤RTT p95+80 ms, 600/600 ×10; đơn vị là ký tự trong fixture và đối chiếu cả byte UTF-8, bao gồm paste/IME, Enter và rớt kết nối. Không trì hoãn phím đơn để làm đẹp số liệu. Đề xuất backpressure: trần theo byte UTF-8 của socket và lượng đang bay, không chỉ số phím; đầy thì báo phần chưa nhận, dừng trước Enter, không cắt thầm. Chốt con số trần sau trace, không suy ra từ ACK output.

## 9. Quyết định cần chủ repo chốt

- D03: Chốt semantics biên nhận và ngân sách input trước khi cho sửa TerminalComposer, attach.ts hoặc session.ts. Mặc định giữ raw input, ACK output và no-retry; nếu không chứng minh đúng chữ thì dừng nút ghi mới.
- D02: Không thay KeyBar/PaneToolbar hay frame; receipt ngoài frame. Đụng đường input cần frame-diff và suite input riêng, so với ngoại lệ 03/12.
- D05: Tách trạng thái pane khỏi kết quả request; không dùng “Done” cho rảnh hoặc một reply đã chuyển.
- D07: `components/agent-inbox`, `components/decision-card`, `components/approval-card`, `components/prompt-library` là căn cứ pro; chỉ dùng Row/Sheet/DecisionCard của kit hay viết độc lập nếu chưa đủ quyền. Không dependency mới.
- D09: Cần core cho quyết định typed (actor, revision, option, tác động, hạn và kết quả khớp); tiếp tục loại `components/autonomy-dial` vì mức risk/điểm local không phải quyền (`herdview/vendor/tavrix/code/components/autonomy-dial/index.tsx:9–13`). Chốt chuyển chip Agents sang chèn nháp, không auto gửi và không có quyền cha ngầm.

## 10. Cổng nghiệm thu UI

Firefox `terminal-input`, `s3-input`, `s4-agents`, `terminal-native`, `decision-card`, `fleet` trong `herdview/test/ui/manifest.json`; thêm fake lease đổi ngay trước submit, đứt sau frame, 2 pane cùng key. So cây accessibility read/act, IME tiếng Việt, trả focus và 0 Approve trên trả lời chữ. Ảnh fixture 1440×900, 390×844 có bàn phím mềm, 200%, landscape; chữ ≥4,5:1/focus ≥3:1. Frame-diff ma trận Shell; trace 600 ký tự là cổng riêng, ảnh/UI không chứng minh giao nhận.
