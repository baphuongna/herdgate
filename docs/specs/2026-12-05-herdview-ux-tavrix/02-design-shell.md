# Shell — Đích của thao tác

## 1. Mục tiêu và việc của người vận hành

Trước khi đọc, trả lời hay xác nhận, thấy **Đích: host · workspace · pane · scope (read/act)**. Đích là của *bề mặt đang thao tác*, không nhất thiết là host chính của cửa sổ: đặc biệt quan trọng khi chia đôi pane. P0 trước: 2 host trùng key → 0 lần mở/ghi nhầm; chưa qua phép thử 600/600 ký tự ×10 thì chưa mở rộng đường ghi. P1: từ Cần bạn tới câu hỏi ≤2 chạm; ở 10/1/0 phút người đọc biết cái sắp hết là **cửa sổ HTTPS**. Các chỉ tiêu trong loạt 02 là cổng tương lai, không phải số đo mới.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P0-chữ`, `P1-done`, `P1-phone`, `P1-máy`, `P1-hết-hạn`.
- `herdview/src/lib/client/hosts.ts:45–50` phân biệt host/key; `herdview/src/lib/client/back-layers.ts:460–461` chỉ ghi key vào link. `herdview/src/App.tsx:548–596` đã có Cần bạn, chuông và HostMenu; `herdview/src/App.tsx:616–636` tách Explorer khỏi panel terminal. Đặt nhãn ở shell, không chèn hàng vào lưới terminal.
- `herdview/src/lib/client/notifier.ts:5–12` chỉ xác nhận cạnh waiting/disconnected, không có nguồn agent lỗi. `herdview/src/lib/client/session-expiry.ts:6–32` tắt banner cả khi quá hạn; `herdview/src/App.tsx:635–642` trỏ “Gia hạn” về login. Server trả 410 khi cửa sổ đã hết và cookie chỉ có thời gian còn lại (`herdview/server/operator.ts:99`, `herdview/server/operator.ts:123–129`).

## 3. Màn và bề mặt đích

### 3.1 Thanh Đích và điều hướng
- Tavrix: `components/breadcrumb`, `components/profile-menu`, `components/resizable`, `components/separator`, `components/badge`, `components/popover`
- Kit: `HostMenu`, `Menu`, `Sheet`, `Picker`, `Peek`, `Loading`, `Empty`, `ErrorState`
- Mới: `TargetLabel`
- Nguồn: `herdview/src/lib/client/hosts.ts:45–55`, `herdview/src/App.tsx:583–623`.
- Bố cục: `components/resizable`, `components/separator`, `Sheet`
- Điều hướng: `HostMenu`, `Menu`, `Picker`, `Peek`, `components/popover`, `components/profile-menu`, `components/breadcrumb`
- Hiển thị: `TargetLabel`, `components/badge`
- Nhập liệu: `Picker`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: không cần: chọn host hoặc pane chỉ đổi màn; xác nhận lệnh ở màn đích.

```
1440×900                                   390×844
[Host ▾][Đích H › W › P · read][Cần bạn]  [Đích H · P · read ▾][Cần bạn]
[Explorer] [Workbench / split ở đích H2]   [pane đã duyệt; tự cuộn như cũ]
[Trạng thái]                               [sheet khi mở: H / W / P / scope]
```
Quy ước cả bộ: *Tavrix* là căn cứ trực tiếp, không đồng nghĩa nhập mã hay có quyền phát hành; *Kit* là recipe; *Mới* là API phải viết. Trong **Rà catalog**, số màn trỏ tới 3.n; ID ngắn tra trong [A](01-catalog-audit.md). Map ghi đầy đủ `section/id` và đính vị trí bằng chứng của A vào mỗi lượt rà. Mẫu số mỗi vùng là 17 mục nền ∪ verdict tích cực có từ/cụm từ vùng trong toàn `fit` (kể cả lời nhắc ngoài nhãn); mục xét thêm báo riêng. **Dùng** = có nguồn thật hoặc tác vụ cục bộ thật (có thể chỉ mượn mẫu UI); **điều chỉnh** = màn/contract đã phác nhưng cần core, chưa bật; **không** = không nằm trong sáu lớp. Không liệt kê lại import bắc cầu của kit hay dùng screen rỗng làm khung. Màu có nghĩa lấy từ `--aui-*`, chữ/khoảng cách/lớp phủ từ `--hv-*`, chỉ áp vào chrome ngoài frame.

Chọn rail chỉ thay view; Back đóng lớp trên cùng rồi về đúng ref, không phát action. Vào Agents có cả Cần bạn và Subagents; Machines tách host đã kết nối, runtime hc và máy SSH đã lưu. “Rảnh” là trạng thái pane; chỉ kết quả có nguồn mới vào số công việc hoàn tất. Trước mọi CTA ghi, lặp lại Đích *trong* xác nhận. Với thao tác cấp host, ghi rõ không áp dụng cho workspace/pane; chưa biết scope không suy ra read hay act. Nếu đổi đích giữa chừng, tháo CTA cũ, không chuyển nháp theo.

### 3.2 Thông báo và hạn cửa sổ
- Tavrix: `components/notification-stack`, `components/dialog`, `components/skeleton`, `components/empty-state`
- Kit: `Notices`, `Dialog`, `Sheet`, `StatusPill`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/App.tsx:365–386`, `herdview/src/App.tsx:635–656`, `herdview/src/lib/client/notifier.ts:5–12`, `herdview/server/operator.ts:99`.
- Bố cục: `Dialog`, `components/dialog`, `Sheet`
- Điều hướng: `Notices`
- Hiển thị: `StatusPill`, `Notices`, `components/notification-stack`
- Nhập liệu: không cần: không có bộ lọc hay trả lời trong danh sách thông báo.
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `components/empty-state`, `ErrorState`, `StatusPill`
- Xác nhận: không cần: bỏ thông báo chỉ thay danh sách cục bộ, không ghi vào pane.

```
1440×900                                   390×844
[chuông] → [hộp: host · sự kiện · mở]      [menu Ứng dụng → Thông báo]
[pane]                                     [pane]
[banner cửa sổ / việc tiếp theo]            [banner → chi tiết, không che phím]
```
Tách chuông (mở ref, không phản hồi thay người dùng) khỏi banner không thể bỏ qua khi hết hạn. Gộp theo host + pane/request nếu có + loại cạnh; tôn trọng mute/giờ yên; bỏ notice chỉ bỏ khỏi danh sách. `herdview/vendor/tavrix/code/components/notification-stack/index.tsx:67–79` gọi dismiss trước timer 320 ms; `herdview/vendor/tavrix/code/components/notification-stack/index.tsx:96–114` làm thẻ sau inert. Không dùng timer làm mốc xử lý công việc. Banner lấy deadline đã xác nhận của origin; đồng hồ cục bộ tính lại lúc foreground và ngay trước write. Lỗi đọc hạn ≠ hết hạn; local không có countdown. Với origin đã biết là cửa sổ, không xác nhận được quyền phiên thì không mở đường ghi; 401 trước deadline đưa về đăng nhập cho *thời gian còn lại*. SR chỉ báo khi bước qua ngưỡng, không đọc mỗi phút. Deadline đã qua hoặc 410 của *cửa sổ* → khóa toàn cửa sổ, không đổi trạng thái từng host, không revoke Gate.

### 3.3 Lối điều hướng gọn và phím tắt
- Tavrix: `components/command-menu`, `components/dropdown-menu`, `components/context-menu`, `components/segmented-control`, `components/tooltip`, `components/kbd`, `components/icon-button`, `components/button`
- Kit: `Picker`, `Menu`, `ContextMenu`, `Segmented`, `RowAction`, `Sheet`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/App.tsx:548–596`, `herdview/src/components/agents/AgentsToolbar.tsx:30–40`, `herdview/src/components/CommandPalette.tsx:265–281`.
- Bố cục: `Sheet`
- Điều hướng: `Menu`, `ContextMenu`, `Segmented`, `components/dropdown-menu`, `components/context-menu`, `components/segmented-control`
- Hiển thị: `components/kbd`, `components/tooltip`, `RowAction`, `components/icon-button`, `components/button`
- Nhập liệu: `Picker`, `components/command-menu`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: không cần: palette chỉ chuyển sang cửa thực hiện có guard, không dispatch ghi.

```
1440×900                                390×844
[Workbench / Agents / Machines][Mod+K]  [Cần bạn] [Ứng dụng]
[menu nhóm · tên · phím |]              [sheet: Tìm / Subagents / Thiết lập]
```
Đưa Subagents và Tìm vào thứ tự cố định ở menu Ứng dụng; thanh tab ngoài terminal hiển thị cùng tập đích. Phím tắt chỉ khi focus ngoài textbox/IME hoặc shortcut đã đăng ký; phím mở menu ngữ cảnh có nút tương đương touch. Mượn `groups/onRun` của nguồn `herdview/vendor/tavrix/code/components/command-menu/index.tsx:514–524` cho Picker đang có, **không** nạp nhóm mặc định hay bundle pro vào shell.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 3 | Cần bạn là nút dẫn tới danh sách, không phải dot trang trí. | Nút có chữ và count từ snapshot hiện hành. |
| icon-button | dùng | 3 | Icon Ứng dụng phải khác ⋯ pane và có tên. | `RowAction` và tên từ i18n. |
| tooltip | dùng | 3 | Desktop cần giải thích phím tắt không che pane. | Chỉ bổ trợ focus/hover; 390 px có tên. |
| kbd | dùng | 3 | Gợi Mod+K theo nền tảng cho Picker. | Không nối glyph vào PTY. |
| separator | dùng | 1 | Chia rail và nhóm Đích không thêm tab stop. | Vạch trang trí, không làm handle. |
| skeleton | dùng | 2 | Notice chưa trả không phải 0. | Giữ chỗ khi đọc dữ liệu cũ/mới. |
| spinner | không | 2 | Countdown không phải việc đang chạy; xoay liên tục gây hiểu nhầm. | Loading theo vùng và mốc thời gian bằng chữ. |
| empty-state | dùng | 2 | Chuông có thể rỗng sau dismiss. | Empty đã kiểm số tin, CTA quay về. |
| card | không | 2 | Một deadline không cần card chồng lên lưới terminal. | Giữ banner shell mảnh và sheet chi tiết. |
| badge | dùng | 1 | Read/act cần nhìn được ngay cả khi breadcrumb thu gọn. | Truyền scope từ hello, không pulse. |
| dialog | dùng | 2 | Desktop mở thông báo cần tên vùng và trả focus. | Một dialog, không bọc thêm một dialog trong sheet. |
| popover | dùng | 1 | Peek Đích đầy đủ mà không chuyển pane. | Đóng trả nút đang mở; coarse vào Sheet. |
| dropdown-menu | dùng | 3 | Menu Ứng dụng chứa Subagents lúc nút view ẩn. | Dùng Menu, phân biệt menu pane. |
| context-menu | dùng | 3 | Rail shell có lối menu bằng Shift+F10 ngoài click phải. | Cùng ID và nhãn như nút menu chạm. |
| switch | không | 1 | Scope không phải tùy chọn thiết bị có thể bật tại shell. | StatusPill chỉ đọc. |
| checkbox | không | 2 | Dismiss tin riêng không có khái niệm đã xử lý hàng loạt. | Nút có tên thông báo, không mark worker hoàn thành. |
| avatar | không | 1 | Người ghép trình duyệt không phải tên host đang thao tác. | Tên host kèm ID ngắn và scope. |
| breadcrumb | dùng | 1 | Split cần biết đủ phân cấp của pane được focus. | Scope đặt ngoài nếp gập. |
| command-menu | dùng | 3 | Palette thật đã có nhóm theo host. | Chỉ mượn hợp đồng nhóm và run từ core hiện có. |
| segmented-control | dùng | 3 | Chọn view ngoài frame, không điều khiển pane. | Dùng Segmented title đã dịch. |
| agent-graph | không | 1 | Shell chỉ phân giải một đích, không có đồ thị phụ thuộc worker. | Mở Giao nếu cần quan hệ. |
| agent-issue-stack | không | 2 | Tự lật thẻ có thể đổi câu hỏi ngay trước chạm trên phone. | Chuông tĩnh mở đúng ref. |
| delegate-board | không | 3 | Điều hướng ứng dụng không có hành động chuyển chủ task. | Mở Giao, không kéo trên rail. |
| handoff-swimlanes | không | 3 | Lan thuộc workflow, không phải một mục trong thanh phone. | Dẫn tới màn Giao. |
| metering-chart | không | 1 | Scope và Đích không có số usage theo chuỗi ở shell. | Không chart trong đường tải lạnh. |
| number-input | không | 3 | Cỡ chữ thuộc Settings/Đọc, không đặt steppers cạnh nút pane. | Link Settings ngoài frame. |
| profile-menu | dùng | 1 | HostMenu có ID ổn định, không lấy tên tài khoản. | Chỉ truyền host; bỏ mẫu account/setup. |
| running-now | không | 2 | Chuông nhận cạnh waiting/disconnected, không phải hàng việc đang chạy. | Mở danh sách Agents riêng. |
| agent-plan | không | 3 | Menu không chạy/tạo plan; quyền và phạm vi ở màn Giao. | Chỉ điều hướng. |
| toggle-group | không | 3 | View chính chọn duy nhất; không có bộ lọc đa chọn ở shell. | Segmented đồng nhất bàn phím. |
| decision-inbox | không | 2 | Bỏ tin nhìn thấy không giải quyết yêu cầu. | Không dùng timer bỏ card thay xác nhận backend. |
| resizable | dùng | 1 | Desktop có rail Explorer đổi bề rộng, pane giữ mount. | Chỉ chỉnh rail hiện có, phone mở sheet. |
| agents | không | 3 | Screen đặt sẵn builder và mẫu, dễ tạo shell Agents thứ hai. | Routes hiện có. |
| tab-overload | không | 3 | Tranh không giúp tìm pane trùng ID và làm chật 390 px. | Nút Tìm có tên. |
| blur-crossfade | không | 1 | Hai nhãn Đích cùng tồn tại trong transition tăng nguy cơ đọc nhầm. | Đổi tức thì. |
| notification-stack | dùng | 2 | App có notice thật; dismiss theo host và id. | Chuông riêng deadline; hàng sau inert. |
| agent-workbench | không | 1 | Cảnh tự chạy không đại diện frame hay inventory pane. | Theo D02, không dùng code vào Workbench. |

## 4. Bảng trạng thái

| Trạng thái | Thanh Đích và điều hướng | Thông báo và hạn cửa sổ | Lối điều hướng gọn và phím tắt |
|---|---|---|---|
| loading | Giữ chiều cao nhãn, ghi đang đối chiếu; mở Picker được, không ghi trước inventory. | Giữ vị trí banner nếu đã biết hạn; nguồn chưa trả thì không báo 0 tin. | Menu tĩnh vẫn mở Settings; giữ chỗ nhóm host/pane chưa nạp. |
| empty | Chưa chọn pane: giữ tên host, mở Explorer/Kết nối; không tự nhắm pane đầu. | Hộp nói chưa có thông báo; đóng về chuông. Không hiện banner ở local. | Không tìm thấy: bỏ lọc, quay về mục Tìm. |
| error | Ref không giải được: nói đích đã đổi, cho chọn lại; không tự chuyển sang host khác. | Không kiểm được hạn: giữ hạn cuối nếu có, đọc lại khi người dùng yêu cầu; không hứa gia hạn. | Route lỗi giữ menu; về danh sách, không mở route gần nhất. |
| offline | Giữ nhãn, mốc xác nhận cũ; cho xem nguồn cache, đổi host có chủ ý; không ghi. | Notice cũ vẫn có Đích và giờ; chỉ mở chi tiết cũ, không tự nối/gửi vào pane. | Cho đổi host hoặc mở cài đặt; pane stale không tự mở điều khiển. |
| readAct | read: chỉ xem/chọn, nói host cấp act; act: chỉ hiện action khi ref, inventory, capability và lease cần thiết còn đúng. | Cả hai xem/đóng thông báo; không có action ghi trong thông báo. | read chỉ lối đọc; act chuyển tới nơi có xác nhận, không gửi qua phím toàn cục. |
| expiry | Khóa thao tác ở deadline dù transport còn online; che dữ liệu riêng, không đưa sang cửa sổ mới. | 10 phút báo nhẹ; ≤1 phút khẩn; 0 giữ lý do và hướng dẫn xin chủ host mở cửa sổ mới. | Đóng menu/palette có dữ liệu riêng; chỉ còn đường hỗ trợ phiên. |

## 5. Component viết mới

### TargetLabel
- Gốc: `components/breadcrumb` — `herdview/vendor/tavrix/code/components/breadcrumb/index.tsx:30–46` tách label/href/callback; `herdview/vendor/tavrix/code/components/breadcrumb/index.tsx:59–73` giữ đầu/cuối khi gập. Mượn phân cấp, không nhập menu overflow hard-code tiếng Anh. Scope nằm ngoài chuỗi gập.
- Gốc: `components/profile-menu` — `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:11–18,72–85` tách ID/nút/di chuyển focus; chỉ dùng cho chọn và xem host rõ danh tính, không dùng nguyên header Account/email.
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
- D02: Theo `herdview/AGENTS.md:15–44`, giữ KeyBar (một hàng touch), PaneToolbar (menu pane), TerminalComposer (auto/direct và prompt gập), TuiTerminalView (mirror/native), XtermView (hc), TerminalPane (split/host), attach.ts (ACK output), session.ts (generation/scope). Không thay phần nào bằng vendor; loại `components/agent-workbench` vì timer diễn tập tự đổi cảnh (`herdview/vendor/tavrix/code/components/agent-workbench/index.tsx:1313–1324`). Mọi đổi byte/frame phải được duyệt riêng và có frame-diff + suite trước/sau.
- D03: Chỉ mở lại phạm vi sửa input sau trace tái lập sai chữ; gửi frame ≠ đã nhận ở PTY, không replay bất kể kết quả.
- D04: Duyệt lối Cần bạn/Subagents và nhãn đích bên ngoài frame trên phone; nếu 44×44 không đạt trong frame thì dừng, xin ngoại lệ trước khi chuyển bố cục.
- D05: Một từ vựng cho trạng thái pane, kết quả request và số host/backend/máy SSH; không suy Done hay số 0.
- D06: Thay lời hứa Gia hạn bằng deadline của riêng cửa sổ và luồng xin cửa sổ mới; không tự kéo dài hoặc thu hồi thiết bị.
- D07: `components/command-menu` pro chỉ là căn cứ thiết kế; giữ Picker nếu chưa có quyền. Chỉ recipe kit hoặc viết tương đương độc lập; không thêm package. Các mục pro của loạt 02 phải có căn cứ cấp phép phân phối và giữ notice theo yêu cầu, hoặc được thay độc lập trước khi ship công khai (`herdview/vendor/tavrix/UPSTREAM.md:3–7`).

## 10. Cổng nghiệm thu UI

Đề nghị chạy Firefox `s8-shell`, `fleet`, `share`, `feedback`, `fit` trong `herdview/test/ui/manifest.json`, thêm fixture clock và split khác host. Chụp **fixture đã che dữ liệu** 1440×900 và 390×844; kiểm thêm 360 px, landscape, zoom 200%, light/dark, IME VI, reduced-motion. Cây accessibility: tên menu khác nhau, thứ tự Đích → Cần bạn → pane, expired có lời hướng dẫn, không còn CTA ghi; chữ ≥4,5:1, focus/control ≥3:1. So `frame-diff-firefox.mjs` với dist đã duyệt có ngoại lệ 03/12 và fleet 05/12, cả coarse/fine ở ma trận AGENTS; không lấy ảnh mới làm baseline để tự thông qua. Các cổng UI trong 12 file là **kế hoạch**, không chạy ở giai đoạn B.
