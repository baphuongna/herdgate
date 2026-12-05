# Shell — Đích của thao tác

## 1. Mục tiêu và việc của người vận hành

Trước khi đọc, trả lời hay xác nhận, thấy **Đích: host · workspace · pane · scope (read/act)**. Đích là của *bề mặt đang thao tác*, không nhất thiết là host chính của cửa sổ: đặc biệt quan trọng khi chia đôi pane. P0 trước: 2 host trùng key → 0 lần mở/ghi nhầm; chưa qua phép thử 600/600 ký tự ×10 thì chưa mở rộng đường ghi. P1: từ Cần bạn tới câu hỏi ≤2 chạm; ở 10/1/0 phút người đọc biết cái sắp hết là **cửa sổ HTTPS**. Các chỉ tiêu trong loạt 02 là cổng tương lai, không phải số đo mới.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P0-chữ`, `P1-done`, `P1-phone`, `P1-máy`, `P1-hết-hạn`.
- `herdview/src/lib/client/hosts.ts:45–50` phân biệt host/key; `herdview/src/lib/client/back-layers.ts:460–461` chỉ ghi key vào link. `herdview/src/App.tsx:548–596` đã có Cần bạn, chuông và HostMenu; `herdview/src/App.tsx:616–636` tách Explorer khỏi panel terminal. Đặt nhãn ở shell, không chèn hàng vào lưới terminal.
- `herdview/src/lib/client/notifier.ts:5–12` chỉ xác nhận cạnh waiting/disconnected, không có nguồn agent lỗi. `herdview/src/lib/client/session-expiry.ts:6–32` tắt banner cả khi quá hạn; `herdview/src/App.tsx:635–642` trỏ “Gia hạn” về login. Server trả 410 khi cửa sổ đã hết và cookie chỉ có thời gian còn lại (`herdview/server/operator.ts:99`, `herdview/server/operator.ts:123–129`).

## 3. Màn và bề mặt đích

### 3.1 Thanh Đích và điều hướng
- Tavrix: `components/breadcrumb`
- Kit: `HostMenu`, `Menu`, `Sheet`, `Picker`
- Mới: `TargetLabel`

```
1440×900                                   390×844
[Host ▾][Đích H › W › P · read][Cần bạn]  [Đích H · P · read ▾][Cần bạn]
[Explorer] [Workbench / split ở đích H2]   [pane đã duyệt; tự cuộn như cũ]
[Trạng thái]                               [sheet khi mở: H / W / P / scope]
```
Quy ước đọc cả bộ: *Tavrix* là ID nguồn trực tiếp chọn từ kiểm kê 268 mục (mượn hành vi không đồng nghĩa nhập mã); *Kit* là recipe; *Mới* là API phải viết. Không liệt kê lại import bắc cầu của kit hay dùng screen rỗng làm khung. Màu có nghĩa lấy từ `--aui-*`, chữ/khoảng cách/lớp phủ từ `--hv-*`, chỉ áp vào chrome ngoài frame.

Chọn rail chỉ thay view; Back đóng lớp trên cùng rồi về đúng ref, không phát action. Vào Agents có cả Cần bạn và Subagents; Machines tách host đã kết nối, runtime hc và máy SSH đã lưu. “Rảnh” là trạng thái pane; chỉ kết quả có nguồn mới vào số công việc hoàn tất. Trước mọi CTA ghi, lặp lại Đích *trong* xác nhận. Với thao tác cấp host, ghi rõ không áp dụng cho workspace/pane; chưa biết scope không suy ra read hay act. Nếu đổi đích giữa chừng, tháo CTA cũ, không chuyển nháp theo.

### 3.2 Thông báo và hạn cửa sổ
- Tavrix: `components/notification-stack`
- Kit: `Notices`, `Dialog`, `Sheet`, `StatusPill`
- Mới: —

```
1440×900                                   390×844
[chuông] → [hộp: host · sự kiện · mở]      [menu Ứng dụng → Thông báo]
[pane]                                     [pane]
[banner cửa sổ / việc tiếp theo]            [banner → chi tiết, không che phím]
```
Tách chuông (mở ref, không phản hồi thay người dùng) khỏi banner không thể bỏ qua khi hết hạn. Gộp theo host + pane/request nếu có + loại cạnh; tôn trọng mute/giờ yên; bỏ notice chỉ bỏ khỏi danh sách. `herdview/vendor/tavrix/code/components/notification-stack/index.tsx:67–79` gọi dismiss trước timer 320 ms; `herdview/vendor/tavrix/code/components/notification-stack/index.tsx:96–114` làm thẻ sau inert. Không dùng timer làm mốc xử lý công việc. Banner lấy deadline đã xác nhận của origin; đồng hồ cục bộ tính lại lúc foreground và ngay trước write. Lỗi đọc hạn ≠ hết hạn; local không có countdown. Với origin đã biết là cửa sổ, không xác nhận được quyền phiên thì không mở đường ghi; 401 trước deadline đưa về đăng nhập cho *thời gian còn lại*. SR chỉ báo khi bước qua ngưỡng, không đọc mỗi phút. Deadline đã qua hoặc 410 của *cửa sổ* → khóa toàn cửa sổ, không đổi trạng thái từng host, không revoke Gate.

## 4. Bảng trạng thái

| Trạng thái | Thanh Đích và điều hướng | Thông báo và hạn cửa sổ |
|---|---|---|
| loading | Giữ chiều cao nhãn, ghi đang đối chiếu; mở Picker được, không ghi trước inventory. | Giữ vị trí banner nếu đã biết hạn; nguồn chưa trả thì không báo 0 tin. |
| empty | Chưa chọn pane: giữ tên host, mở Explorer/Kết nối; không tự nhắm pane đầu. | Hộp nói chưa có thông báo; đóng về chuông. Không hiện banner ở local. |
| error | Ref không giải được: nói đích đã đổi, cho chọn lại; không tự chuyển sang host khác. | Không kiểm được hạn: giữ hạn cuối nếu có, đọc lại khi người dùng yêu cầu; không hứa gia hạn. |
| offline | Giữ nhãn, mốc xác nhận cũ; cho xem nguồn cache, đổi host có chủ ý; không ghi. | Notice cũ vẫn có Đích và giờ; chỉ mở chi tiết cũ, không tự nối/gửi vào pane. |
| readAct | read: chỉ xem/chọn, nói host cấp act; act: chỉ hiện action khi ref, inventory, capability và lease cần thiết còn đúng. | Cả hai xem/đóng thông báo; không có action ghi trong thông báo. |
| expiry | Khóa thao tác ở deadline dù transport còn online; che dữ liệu riêng, không đưa sang cửa sổ mới. | 10 phút báo nhẹ; ≤1 phút khẩn; 0 giữ lý do và hướng dẫn xin chủ host mở cửa sổ mới. |

## 5. Component viết mới

### TargetLabel
- Gốc: `components/breadcrumb` — `herdview/vendor/tavrix/code/components/breadcrumb/index.tsx:30–46` tách label/href/callback; `herdview/vendor/tavrix/code/components/breadcrumb/index.tsx:59–73` giữ đầu/cuối khi gập. Mượn phân cấp, không nhập menu overflow hard-code tiếng Anh. Scope nằm ngoài chuỗi gập.
- Props: `target: TargetRef`, `scope: ScopeOrUnknown`, `freshness: Freshness`, `onInspect?: () => void`. Không có `?` là bắt buộc. TargetRef phân biệt `kind: host / pane / unresolved`: host chỉ cần hostId; pane cần hostId + paneKey (workspaceId có thể null với hc); unresolved không thể dispatch. Freshness gồm trạng thái + lastConfirmedAt. Dùng tên thật để hiển thị, ID đầy đủ để chọn; không nhận credential.
- Trạng thái: chưa phân giải; hiện hành; bản cũ; mất đích; chỉ cấp host
- A11y: nav có tên Đích và scope bằng chữ; nút xem đầy đủ dùng Enter/Space; mở sheet focus tiêu đề, Esc/Back trả về nút; không live-announce mỗi frame
- i18n: `ux.target.name`, `ux.target.full`, `ux.target.none`, `ux.target.read`, `ux.target.act`, `ux.target.unknown`, `ux.target.hostOnly`
- Cỡ và test: 70–110 dòng UI; test hai split trùng pane key nhưng khác host, tên dài 200%, null khác host-only, đổi scope khi sheet mở. Không gọi RPC. Dùng lại component này trong các vùng sau; bản đồ đếm ở nơi định nghĩa, không đếm mỗi lần nhúng.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.target.name | Đích | Target |
| ux.target.full | Xem đích đầy đủ | Show full target |
| ux.target.none | Chưa chọn pane | No pane selected |
| ux.target.read | Chỉ xem (read) | View only (read) |
| ux.target.act | Có quyền thao tác (act) | Can act (act) |
| ux.target.unknown | Chưa xác nhận quyền | Scope not confirmed |
| ux.target.hostOnly | Áp dụng cho host, không phải pane | Applies to the host, not a pane |
| ux.shell.appMenu | Ứng dụng | Application |
| ux.shell.loading | Đang đối chiếu đích… | Checking target… |
| ux.shell.noTime | Chưa có mốc xác nhận | No confirmation time yet |
| ux.shell.hostUnknown | Chưa xác định host | Host not identified |
| ux.shell.openTarget | Mở đúng đích của thông báo | Open this notification’s target |
| ux.shell.dismiss | Bỏ thông báo: {title} | Dismiss notification: {title} |
| ux.shell.stale | Xác nhận lần cuối: {time} | Last confirmed: {time} |
| ux.shell.readHelp | Chủ host cấp quyền thao tác. | The host owner grants act access. |
| ux.shell.expiring | Cửa sổ này còn {m} phút. | This window expires in {m} min. |
| ux.shell.expired | Cửa sổ đã hết hạn. Hãy xin chủ host mở cửa sổ mới. | This window expired. Ask the host owner to open a new one. |
| ux.shell.noDeadline | Chưa xác nhận được hạn cửa sổ. | Window deadline not confirmed. |

Chuỗi đã có dùng từ điển chung (`nav.needsYouLabel`, `notices.title`, `notices.empty`, `session.logout`), không hard-code aria tiếng Anh của vendor. Đây cũng là copy dùng chung cho bảng trạng thái các vùng; giờ, tên, ID, lỗi đã lọc là dữ liệu, không phải khoá dịch.

## 7. Phone 390 px

Đích + quyền và Cần bạn luôn với tới; workspace dài gập vào sheet có tên đầy đủ. Menu ứng dụng có tên/biểu tượng riêng, không tạo `⋯` vô danh thứ ba. Chừa nơi cho bàn phím mềm và safe-area; 44×44 CSS px không chồng cho mọi control coarse, kể cả item trong sheet. Hàng phím terminal có CSS cao `1.125rem`, min-width `2.5rem` (`herdview/src/styles/phone-compact.css:29–33`), không được tính là đã đạt 44×44. Đề xuất cung cấp đường thao tác tương đương bằng menu ngoài frame; thay kích thước bản đã duyệt là ngoại lệ D02/D04, không lén sửa bằng CSS shell. Tab/Enter/Esc/Back không nhảy focus vào PTY.

## 8. Hiệu năng

Shell chỉ mang nhãn và trigger; lazy-load nội dung dialog, Machines và sheet khi mở. Dùng cùng snapshot theo host, không socket/poll mới; chỉ banner thức ở ngưỡng deadline. `prefers-reduced-motion`: bỏ pulse, dịch chuyển stack và shimmer. §4: shell ≤300 KiB nén (JS ≤210, CSS ≤35); pane đầu p75 ≤2,5 s ở 4G/RTT 100 ms; INP p75 ≤200 ms. Đo cold/first-pane riêng với 1/4 host và 50/1 000 pane. Không đem lịch sử terminal vào bộ nhớ shell.

## 9. Quyết định cần chủ repo chốt

- D01: Dùng định danh host tường minh cho link, lịch sử và mọi đích ghi; link cũ mơ hồ đi qua Picker, không di trú nháp sang host đoán.
- D02: Theo `herdview/AGENTS.md:15–44`, giữ KeyBar (một hàng touch), PaneToolbar (menu pane), TerminalComposer (auto/direct và prompt gập), TuiTerminalView (mirror/native), XtermView (hc), TerminalPane (split/host), attach.ts (ACK output), session.ts (generation/scope). Không thay phần nào bằng vendor; mọi đổi byte/frame phải được duyệt riêng và có frame-diff + suite trước/sau.
- D03: Chỉ mở lại phạm vi sửa input sau trace tái lập sai chữ; gửi frame ≠ đã nhận ở PTY, không replay bất kể kết quả.
- D04: Duyệt lối Cần bạn/Subagents và nhãn đích bên ngoài frame trên phone; nếu 44×44 không đạt trong frame thì dừng, xin ngoại lệ trước khi chuyển bố cục.
- D05: Một từ vựng cho trạng thái pane, kết quả request và số host/backend/máy SSH; không suy Done hay số 0.
- D06: Thay lời hứa Gia hạn bằng deadline của riêng cửa sổ và luồng xin cửa sổ mới; không tự kéo dài hoặc thu hồi thiết bị.
- D07: Chỉ recipe kit hoặc viết tương đương độc lập; không thêm package. Các mục pro của loạt 02 phải có căn cứ cấp phép phân phối và giữ notice theo yêu cầu, hoặc được thay độc lập trước khi ship công khai (`herdview/vendor/tavrix/UPSTREAM.md:3–7`).

## 10. Cổng nghiệm thu UI

Đề nghị chạy Firefox `s8-shell`, `fleet`, `share`, `feedback`, `fit` trong `herdview/test/ui/manifest.json`, thêm fixture clock và split khác host. Chụp **fixture đã che dữ liệu** 1440×900 và 390×844; kiểm thêm 360 px, landscape, zoom 200%, light/dark, IME VI, reduced-motion. Cây accessibility: tên menu khác nhau, thứ tự Đích → Cần bạn → pane, expired có lời hướng dẫn, không còn CTA ghi; chữ ≥4,5:1, focus/control ≥3:1. So `frame-diff-firefox.mjs` với dist đã duyệt có ngoại lệ 03/12 và fleet 05/12, cả coarse/fine ở ma trận AGENTS; không lấy ảnh mới làm baseline để tự thông qua. Các cổng UI trong 12 file là **kế hoạch**, không chạy ở giai đoạn B.
