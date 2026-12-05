# Hành động — trả lời câu hỏi, không duyệt thay cha

## 1. Mục tiêu và việc của người vận hành

Từ Cần bạn mở đúng câu hỏi trong ≤2 chạm. Trước mỗi lần gửi biết *gửi gì, vào đâu, có Enter hay không*. Gate ổn định: fixture nhận 600/600 ký tự đúng thứ tự, không lặp ×10; mất lease/đổi host trước gửi → 0 byte vào đích khác; mất mạng sau gửi → 0 lần phát lại. Không biến chữ “đồng ý” thành verdict.

## 2. Hôm nay

- Chẩn đoán: `P0-chữ`, `P0-đích`, `P1-done`, `P1-phone`.
- `herdview/src/components/kit/AgentBoard.tsx:55–67` ánh xạ idle thành done của vendor; nhãn hiện tại thực sự là Done/Xong (`herdview/src/lib/i18n.ts:1384–1388`, `herdview/src/lib/i18n.ts:2853–2857`). Đích đến: ghi Rảnh cho pane idle, không đổi riêng màu. `herdview/src/lib/client/input-queue.ts:1–16` phân loại item, gom chữ, không retry; `herdview/src/lib/client/attach.ts:738–742` ACK sau **output** write; `herdview/src/lib/client/attach.ts:792–798` và `herdview/src/lib/client/session.ts:771–777` chỉ biết đã gửi frame input. Không suy kết quả nghiệp vụ hay byte đã tới PTY từ boolean đó.

## 3. Màn và bề mặt đích

### 3.1 Cần bạn và câu hỏi
- Tavrix: `components/agent-inbox`
- Kit: `Row`, `SectionHeader`, `Sheet`, `DecisionCard`
- Mới: —

```
1440×900                                390×844
[Cần bạn theo host][câu hỏi + Đích]      [Cần bạn] → [hàng host/P]
[đang chạy / rảnh: nhóm riêng]          [sheet: câu hỏi + nguồn + Đích]
```
Hàng cần bạn chỉ từ blocked xác nhận; hiển thị nguyên câu hỏi đã lọc nếu có, không đoán lựa chọn từ terminal. Hai chạm: Cần bạn → hàng mở chi tiết. Nút mở pane khi không có câu hỏi có cấu trúc. Mượn cách mở chi tiết và trả focus (`herdview/vendor/tavrix/code/components/agent-inbox/index.tsx:357–366`); **không mount** CTA mẫu: `herdview/vendor/tavrix/code/components/agent-inbox/index.tsx:346–355` thiếu callback thì tự đổi trạng thái local. Dùng hàng kit với danh sách thật; nếu render thẻ câu hỏi chỉ đưa option được backend xác nhận, không dùng điều khiển approve/reject của demo. Mở/đóng/đánh dấu đã xem không xóa chờ; cập nhật từ snapshot kế tiếp.

### 3.2 Trả lời và biên nhận gửi
- Tavrix: `components/text-area`, `components/badge`
- Kit: `Composer`, `StatusPill`, `Sheet`
- Mới: `InputReceipt`

```
1440×900                                390×844
[câu hỏi · host/W/P · scope]            [Đích · câu hỏi]
[nháp trả lời] [Dán] [Gửi kèm Enter]     [nháp] [Dán] [Gửi kèm Enter]
[biên nhận ngoài frame → xem pane]      [biên nhận] [Xem pane]
```
Soạn trả lời trong chi tiết là **nháp**, không phải raw PTY. Auto/direct trong pane vẫn gõ thẳng. Shell Text: dán không Enter hoặc text rồi Enter riêng qua đường backend hỗ trợ; named key là thao tác khác. Không mặc định `agent.prompt`. Ctrl/Meta+Enter chỉ là shortcut của CTA đã chọn và không chạy khi IME đang soạn (`herdview/vendor/tavrix/code/components/text-area/index.tsx:187–197`). Đóng băng `{host,key,generation,scope,lease/ready nếu cần}` lúc mở; tái kiểm ngay trước dispatch và trước bước Enter nếu tách. Mất lease giữa text/Enter: bỏ phần còn lại, hiển thị kết quả chưa rõ, xem pane; không thử bù. Không lấy count toàn cục làm biên nhận từng pane. Composer kit hiện chỉ có `onSubmit` và nhãn Gửi cố định (`herdview/src/components/kit/Composer.tsx:21–33`, `herdview/src/components/kit/Composer.tsx:69–83`). Đề xuất D03: một recipe nhận nhãn động và lựa chọn paste/submit từ màn, không bọc hai composer có thể cùng gửi. Nếu chưa duyệt đổi recipe, giữ form nháp và nút Xem pane, không giả hỗ trợ hai mode.

## 4. Bảng trạng thái

| Trạng thái | Cần bạn và câu hỏi | Trả lời và biên nhận gửi |
|---|---|---|
| loading | Giữ hàng đang xác minh, xem Đích; không hiện câu hỏi giả. | Chưa current/ready: chỉ giữ nháp đúng ref, chờ xác nhận trước khi gửi. |
| empty | Không có pane đang chờ sau inventory mới: về Workbench; chưa biết không ghi 0. | Nháp trắng: chỉ đọc câu hỏi; phím Enter đơn lẻ không gửi nháp rỗng. |
| error | Khi pane mất hoặc câu hỏi đổi, giải thích và về danh sách thay vì nhảy sang pane mới. | Phân biệt chưa gửi và có thể đã gửi một phần; kiểu sau chỉ xem pane, không Retry. |
| offline | Giờ chờ là của bản cuối; đọc metadata, không cho trả lời hay hoãn ở backend. | Giữ kết quả không chắc nếu đã dispatch; không outbox bền, không replay khi reconnect. |
| readAct | read chỉ xem; act xem câu hỏi và lựa chọn thật nếu capability/inventory hiện hành. | read tháo composer/nút ghi, nói ai cấp act; act gửi rõ mode sau kiểm tra lại đích. |
| expiry | Tách lý do hết cửa sổ khỏi mất pane; quay về hướng dẫn của Shell. | Chặn gửi, hủy phần chưa gửi, không giữ nội dung riêng qua cửa sổ mới. |

## 5. Component viết mới

### InputReceipt
- Gốc: `components/badge` — `herdview/vendor/tavrix/code/components/badge/index.tsx:36–44` có tone và text độc lập với count; `herdview/vendor/tavrix/code/components/badge/index.tsx:55–62` dot ẩn với SR. Dùng chữ và không pulse.
- Props: `target: PaneRef`, `attemptId: string`, `phase: InputPhase`, `onInspect: () => void`, `detail?: SafeReason`. Không `?` là bắt buộc. Phase từ controller của **đúng lần gửi**; thiếu tín hiệu thì unknown, không tự chế ACK.
- Trạng thái: đang chờ gửi; chưa gửi; đã chuyển frame; kết quả chưa rõ
- A11y: role=status chỉ đọc khi phase đổi; Tab tới xem pane, Enter mở chế độ quan sát; không chuyển focus khi nháp chuyển trạng thái
- i18n: `ux.act.queued`, `ux.act.notSent`, `ux.act.frame`, `ux.act.unknown`, `ux.act.inspect`
- Cỡ và test: 45–70 dòng UI, fake adapter chặn trước/sau dispatch, response cũ ở generation mới, hai split có hai receipt khác nhau. Không dựng receipt nếu nguồn không phân biệt được attempt; chỉ hiện cảnh báo chung.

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

## 7. Phone 390 px

Giữ đích/câu hỏi ở đầu sheet khi bật bàn phím mềm; nút Dán và Gửi cách nhau và đủ 44×44, không hover, không thêm keybar. Có đường hoãn **xem sau ở thiết bị** bằng đóng sheet; hold thật của worker là lệnh khác trong Giao. Tab/Esc trả đúng hàng; không gửi do compositionend, blur hay thao tác Back.

## 8. Hiệu năng

Lazy phần chi tiết, receipt chỉ subscribe theo attempt; không listener mỗi phím ở shell, không socket/poll mới. `prefers-reduced-motion` bỏ FLIP/chuyển thẻ. Theo §4 đo byte PTY local/Gate + mirror/native/hc, p95 phím→echo ≤RTT p95+80 ms, 600/600 ×10; đơn vị là ký tự trong fixture và đối chiếu cả byte UTF-8, bao gồm paste/IME, Enter và rớt kết nối. Không trì hoãn phím đơn để làm đẹp số liệu. Đề xuất backpressure: trần theo byte UTF-8 của socket và lượng đang bay, không chỉ số phím; đầy thì báo phần chưa nhận, dừng trước Enter, không cắt thầm. Chốt con số trần sau trace, không suy ra từ ACK output.

## 9. Quyết định cần chủ repo chốt

- D03: Chốt semantics biên nhận và ngân sách input trước khi cho sửa TerminalComposer, attach.ts hoặc session.ts. Mặc định giữ raw input, ACK output và no-retry; nếu không chứng minh đúng chữ thì dừng nút ghi mới.
- D02: Không thay KeyBar/PaneToolbar hay frame; receipt ngoài frame. Đụng đường input cần frame-diff và suite input riêng, so với ngoại lệ 03/12.
- D05: Tách trạng thái pane khỏi kết quả request; không dùng “Done” cho rảnh hoặc một reply đã chuyển.
- D07: `components/agent-inbox` là pro; nếu chưa có quyền, chỉ dùng Row/Sheet độc lập, không ship nguồn pro. Không dependency mới.

## 10. Cổng nghiệm thu UI

Firefox `terminal-input`, `s3-input`, `s4-agents`, `terminal-native`, `decision-card`, `fleet` trong `herdview/test/ui/manifest.json`; thêm fake lease đổi ngay trước submit, đứt sau frame, 2 pane cùng key. So cây accessibility read/act, IME tiếng Việt, trả focus và 0 Approve trên trả lời chữ. Ảnh fixture 1440×900, 390×844 có bàn phím mềm, 200%, landscape; chữ ≥4,5:1/focus ≥3:1. Frame-diff ma trận Shell; trace 600 ký tự là cổng riêng, ảnh/UI không chứng minh giao nhận.
