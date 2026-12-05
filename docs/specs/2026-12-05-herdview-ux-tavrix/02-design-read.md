# Đọc — xem đúng pane mà không chạm PTY

## 1. Mục tiêu và việc của người vận hành

Đọc hiện tại/lịch sử, tìm chữ, copy và zoom; mở Git hoặc Files đúng worktree của pane. Với read, bộ đếm input, focus, scroll gửi tới backend và resize đều **bằng 0**, kể cả khi bàn phím ảo mở hoặc Back từ sheet. Hai host trùng workspace/cwd không nhìn thấy tab, file hay nháp của nhau.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`.
- `herdview/src/components/terminal/PaneToolbar.tsx:128–130` tách copy vùng chọn native khỏi copy màn mirror; `herdview/src/components/terminal/TuiTerminalView.tsx:212–224` ghi rõ tuỳ chọn đọc ở máy khách. `herdview/src/components/pane-tools/paneTools.tsx:62–78` gắn tool vào workspace/key; `herdview/src/components/files/filesMemory.ts:20–31` khóa nháp theo workspace/cwd, thiếu host. `herdview/src/lib/protocol/fs.ts:4–10` yêu cầu act kể cả liệt kê/đọc Files; Git có tập đọc riêng (`herdview/src/lib/protocol/git.ts:18–28`).

## 3. Màn và bề mặt đích

### 3.1 Workbench và công cụ đọc
- Tavrix: `components/scroll-area`, `components/hover-card`, `components/number-input`, `components/kbd`, `components/dropdown-menu`, `components/badge`, `components/icon-button`
- Kit: `Menu`, `Sheet`, `Row`, `RowAction`, `Peek`, `NumberField`, `Loading`, `Empty`, `ErrorState`, `StatusPill`
- Mới: —
- Nguồn: `herdview/src/components/terminal/PaneToolbar.tsx:128–130,177–192`, `herdview/src/components/terminal/TuiTerminalView.tsx:212–224`, `herdview/src/components/TerminalFindBar.tsx:10–15`.
- Bố cục: `Sheet`, `components/scroll-area`
- Điều hướng: `Menu`, `components/dropdown-menu`, `RowAction`, `components/icon-button`, `components/kbd`
- Hiển thị: `Row`, `Peek`, `components/hover-card`
- Nhập liệu: `NumberField`, `components/number-input`
- Phản hồi: `Loading`, `Empty`, `ErrorState`, `StatusPill`, `components/badge`
- Xác nhận: không cần: xem, tìm, copy và zoom cục bộ không phát lệnh host.

```
1440×900                                390×844
[Đích H/W/P/read] [Find | Copy | menu]   [Đích H/P/read] [Menu pane]
[mirror TUI / native / hc theo mode]     [màn đã duyệt] → [sheet công cụ]
[History khi nguồn hỗ trợ]               [Find · Copy · History · Zoom]
```
Giữ nguyên renderer và toolbar. Mirror read: xem snapshot, History cuộn cục bộ; Find lùi/tới bằng Shift+Enter/Enter; Esc đóng, không xin lease. Native chỉ khi backend hỗ trợ và scope cho phép; không hứa lịch sử không có trong buffer; hc read quan sát, không resize. Copy nêu chính xác “vùng chọn” hay “màn đang thấy”, không tự copy cả scrollback. Sheet công cụ *ngoài* mặt vẽ chỉ là danh sách cuộn; mượn `herdview/vendor/tavrix/code/components/scroll-area/index.tsx:14–26` (orientation, maxHeight), `herdview/vendor/tavrix/code/components/scroll-area/index.tsx:97–105` (hủy ResizeObserver). Không bao xterm trong scroll-area thứ hai.

### 3.2 Tab Git và Files của pane
- Tavrix: `components/code-block`, `components/repo-map`, `components/message-actions`, `components/tree-view`, `components/skeleton`, `components/empty-state`, `components/dialog`, `components/button`
- Kit: `Segmented`, `SectionHeader`, `Sheet`, `ConfirmDialog`, `Row`, `RowAction`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/git/PaneGit.tsx:12–25`, `herdview/src/components/git/ChangesTab.tsx:8–13`, `herdview/src/lib/protocol/fs.ts:4–10,17–27,39–47`.
- Bố cục: `Sheet`, `SectionHeader`
- Điều hướng: `Segmented`, `components/tree-view`
- Hiển thị: `components/code-block`, `components/repo-map`, `Row`, `components/message-actions`
- Nhập liệu: `RowAction`, `components/button`
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`

```
1440×900                                390×844
[Đích][Terminal · Git · Files]           [Đích][Công cụ ▾]
[cây / trạng thái] [diff hoặc file]      [Git hoặc Files] → [chi tiết]
[worktree xác nhận / base khi sửa]       [worktree][trở về hàng file]
```
Khóa tool theo `(hostId,workspaceId,paneKey)`; buffer theo `(hostId,workspaceId,worktreeId hoặc cwd đã đối chiếu,file)`; không dùng tham chiếu React làm host. Chỉ repo thuộc inventory, không có repo thì không tự chọn repo đầu. Cache cũ thiếu host bỏ, không migrate theo tên. Diff Git hiển thị text hữu hạn, wrap tùy chọn; `herdview/vendor/tavrix/code/components/code-block/index.tsx:15–32` nhận code/maxHeight/wrap; `herdview/vendor/tavrix/code/components/code-block/index.tsx:84–89` copy nguồn ban đầu, không phải dòng đã format. Tab Changes đã có preview này bằng import trực tiếp (`herdview/src/components/git/ChangesTab.tsx:8–13`); giữ chức năng đó, không nhân đôi import vendor ở view mới. Khi không bản địa hóa được nút Copy hard-code (`herdview/vendor/tavrix/code/components/code-block/index.tsx:109–115`), dùng text chọn được và nút có nhãn từ kit; editor Files không đổi thành code block. Trình bày flags truncated/conflict. Downgrade act→read xóa ngay nội dung, cây và nháp Files khỏi bộ nhớ có thể mở; không cho đọc cache Files bằng Back.

Reading settings ngoài frame: `NumberField` giới hạn zoom/dòng theo giá trị hiện hành, giữ validation đến blur, không phát resize khi read. Peek chỉ hiển thị Đích và chế độ mirror/native, không tải ảnh pane khác khi hover. Trong Git, mượn tách `branch` khỏi `files/agents` ở `herdview/vendor/tavrix/code/components/repo-map/index.tsx:98–117`: vẽ nhóm path chỉ từ `git.status` hoặc phần `fs.list` đã được phép đọc; không gắn agent sở hữu file hay scan thêm. Copy only từ `message-actions` nhưng dùng `await` và báo reject, không nuốt lỗi như `herdview/vendor/tavrix/code/components/message-actions/index.tsx:208–215`. Nhập/sửa file qua editor hiện có; lớp xác nhận chỉ cho bỏ nháp/thao tác cần hỏi, không buộc xác nhận đọc. Context usage chuyển sang Bằng chứng nếu có nguồn theo request, không suy từ kích thước scrollback.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Copy diff và mở file là hai action khác nhau. | Giữ nút có nhãn; read không thấy lưu Files. |
| icon-button | dùng | 1 | Sheet đọc cần trigger 44 px nhưng không thêm thanh vào terminal. | Nút với label, ngoài frame. |
| tooltip | không | 1 | Chế độ đọc và nguồn copy phải biết trên touch không hover. | Tên luôn thấy trong menu. |
| kbd | dùng | 1 | Find có Enter lùi/tới và Esc. | Chỉ gợi phím của Find, không giả phím PTY. |
| separator | không | 2 | Tab Files/Git đã tách nhóm, vạch mới không giúp xác định worktree. | Heading ngay trên cây. |
| skeleton | dùng | 2 | Giữ chỗ hai cột trong lúc đối chiếu worktree. | Một Loading, không giả tên file. |
| spinner | không | 1 | Đọc mirror lặp có cadence, spinner mỗi snapshot làm nhiễu. | Mốc frame cuối và trạng thái stale. |
| empty-state | dùng | 2 | Phân biệt ngoài repo với repo sạch. | Empty có lời và bước chọn đúng pane. |
| card | không | 2 | Tab file dài cần diện tích diff, không card mỗi path. | Cây + viewer. |
| badge | dùng | 1 | Mirror/read phải có nhãn ngoài màu. | Tĩnh; không báo control nếu không có lease. |
| dialog | dùng | 2 | Đóng tab có nháp Files cần hỏi riêng. | ConfirmDialog giữ nháp nếu hủy, đúng host. |
| popover | không | 1 | Thông tin nguồn cần tồn tại khi thao tác Find/Copy. | Peek có đường mở Sheet, không thêm popover thứ hai. |
| dropdown-menu | dùng | 1 | Đặt công cụ đọc bổ sung ngoài frame trên phone. | Menu tách tool đọc khỏi actions ghi. |
| context-menu | không | 1 | Click phải trong xterm có nghĩa hiện hành, không chiếm trên frame. | Nút menu đọc bên ngoài. |
| switch | không | 1 | Chế độ native thuộc scope/capability, không toggle xem thành control. | Cho thấy mode thật và lý do. |
| checkbox | không | 2 | Cửa đọc không stage hàng loạt; sẽ đổi Git index. | Xem diff từng nhóm. |
| avatar | không | 2 | Không có nguồn người sở hữu path theo pane. | Hiển thị path, ref và backend. |
| hover-card | dùng | 1 | Có metadata thật của pane, không phải output. | Peek dùng focus, touch mở chi tiết. |
| agent-graph | không | 1 | Đọc pane không hứa biết quan hệ call/worker. | Mở Workflow khi có dữ liệu đó. |
| agent-loop | không | 1 | Mirror chỉ có khung PTY, không phải loop audit. | LoopStatus riêng ở Học. |
| code-block | dùng | 2 | Git trả diff và truncated. | Text giới hạn, hl dòng có dữ liệu đã lọc. |
| context-map | không | 1 | Scrollback không cho biết block context của model. | Không dựng bản đồ từ đoán. |
| context-window | không | 1 | Không mở remove/compact từ thao tác Đọc. | Chỉ số riêng ở Evidence, nếu được cấp. |
| deep-research-progress | không | 1 | Thời gian đọc pane không đo tiến độ đọc nguồn của agent. | Hiện lần nhận cuối, không phần trăm. |
| message-actions | dùng | 2 | Có diff thật để copy nguyên văn. | Chỉ copy; xử lý lỗi clipboard thay vì nuốt. |
| number-input | dùng | 1 | Có tuỳ chọn cỡ chữ và lượng History hiện hành. | NumberField ngoài frame; read không gửi resize. |
| repo-map | dùng | 2 | `git.status` và `fs.list` có path thật ở worktree xác nhận. | Chỉ mượn nhóm path/branch, không giả agents hay đọc ngoài act. |
| run-window | không | 1 | History pane không nói hạn phiên HTTPS. | Đi đến trạng thái phiên ở Vận hành. |
| data-table | không | 2 | Cây path/diff không cần bảng editable, có nguy cơ sửa local khác file. | Giữ cây và editor hiện có. |
| response-stream | không | 1 | Ghép token UI có thể làm biến dạng ANSI/snapshot. | Giữ renderer và nguồn đọc cũ. |
| scroll-area | dùng | 1 | Sheet công cụ có overflow thật; frame đã có viewport riêng. | Chỉ cuộn sheet ngoài xterm. |
| ghosted-chat | không | 1 | Chưa có frame không chứng minh agent chưa trả lời. | Empty theo trạng thái đọc. |
| glass-folder | không | 2 | Tranh folder không phân biệt read thiếu quyền và file rỗng. | Lý do Files cần act. |
| side-folder | không | 2 | Worktree trống cần CTA chọn pane, không tranh thay cây file. | Empty dịch VI/EN. |
| shimmer-loader | không | 1 | Snapshot dồn không cần animation rAF phụ. | Loading tĩnh, giữ grid. |
| tree-view | dùng | 2 | Git/Files có cây path thật, keyboard chọn được file. | Giữ id theo host + worktree + path. |

## 4. Bảng trạng thái

| Trạng thái | Workbench và công cụ đọc | Tab Git và Files của pane |
|---|---|---|
| loading | Giữ grid và tên đích; Find/Copy chờ frame đầu, có thể quay về Explorer. | Giữ cột tên file/chi tiết; chưa biết worktree thì không gọi diff hoặc fs. |
| empty | Chưa có output khác pane đã đóng; giữ vùng đọc, đọc lại hoặc chọn pane. | Git sạch nói rõ không có thay đổi; thư mục rỗng nói rỗng chỉ sau đáp ứng; không có repo thì chọn lại pane. |
| error | Nêu nguồn mirror/native/hc hỏng; đọc lại đúng pane, không tự chuyển sang control. | Hiện lỗi đọc/giới hạn file; cho quay lại cây. Xung đột mtime chỉ tải lại/so bản nháp, không ghi đè tự động. |
| offline | Màn cuối đã được phép xem có mốc thời gian; chỉ tìm trong phần đang có, không gửi phím để tìm. | Git giữ bản đã xác nhận và giờ; đóng dữ liệu Files khi không xác nhận được act; không lưu hay đồng bộ nháp ngầm. |
| readAct | read có Find/Copy/Zoom cục bộ, không focus/resize/input ở backend; act muốn control phải focus thật theo lease. | read chỉ Git đọc; Files là giải thích yêu cầu act, **không fs RPC**. act + inventory mới mới được mở Files. |
| expiry | Che cả ảnh cũ và selection; dừng tương tác, hướng dẫn xin cửa sổ mới. | Xóa buffer riêng khỏi cửa sổ; Back không làm lộ lại dữ liệu. |

## 5. Component viết mới

Không viết renderer, editor hay toolbar mới. Compose tool hiện có và một policy trước khi mount/đổi tab; phải kiểm lại ref khi kết quả async về. Fixture: host A/B có cùng cwd và file; đổi host giữa read→response; trên B không có tab A, không autosave/copy nhầm. Khi tên file dài hoặc bị cắt, đọc tên đầy đủ bằng focus, không cần hover.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.read.mirror | Bản phản chiếu · không điều khiển | Mirror · no control |
| ux.read.snapshot | Màn đã nhận lúc {time} | Screen received at {time} |
| ux.read.noFrame | Chưa nhận được màn của pane này. | No screen received for this pane yet. |
| ux.read.filesAct | Cần quyền act để xem cả danh sách file. | Act access is required even to list files. |
| ux.read.noRepo | Không có worktree đã xác nhận cho pane này. | No confirmed worktree for this pane. |
| ux.read.clipped | Chỉ hiện phần đã nhận; bản nguồn dài hơn. | Showing the received excerpt; the source is longer. |
| ux.read.lostScope | Đã đóng Files vì không còn xác nhận được quyền act. | Files closed because act access is no longer confirmed. |

Giữ tên hành động Find/History/Copy/Zoom hiện có, chỉ dịch qua từ điển khi được duyệt cho frame. Không coi clipboard API thành công khi bị từ chối; cho chọn chữ thủ công.

## 7. Phone 390 px

Pane trước, công cụ vào menu pane hiện có; không thêm thanh cuộn/zoom bắt gesture độc quyền. Sheet trả focus về nút mở, không raise focus PTY. Nút ngoài frame và hàng chi tiết 44×44; nhãn scope luôn đọc được khi xoay ngang. Bàn phím tìm VI không gửi Enter lúc đang composing. Mục frame nào chưa đạt kích cỡ báo riêng chờ quyết định.

## 8. Hiệu năng

Lazy Git/Files/diff khi mở tab; không tokenize toàn repo, không socket/poll mới. `prefers-reduced-motion`: tắt fade/scroll mượt ở sheet. §4: heap một pane ≤10 MiB sau tải, đỉnh ≤40, sau 20 lần mở/đóng ≤+5 MiB sau GC. So trace log/flood cùng fixture; đích CPU renderer/GPU log ≤40/18%, flood ≤30/10%, rảnh ≤3% một lõi; không đổi renderer để đạt số liệu trên giấy.

## 9. Quyết định cần chủ repo chốt

- D01: Đổi khóa tool/nháp và chính sách bỏ dữ liệu không rõ host; chủ repo duyệt mất nháp cũ thay vì lộ chéo.
- D02: Giữ PaneToolbar, TuiTerminalView, XtermView, TerminalPane và attach.ts hiện tại; không bọc/làm lại renderer. Khác biệt frame khi sửa quyền/focus/phone phải mở ngoại lệ và chạy lại frame-diff, không tự giải bằng WebGL.
- D07: `components/repo-map` pro là tham chiếu nhóm path; giữ cây Git/Files độc lập nếu chưa có quyền. Không thêm highlighter hay thư viện renderer.

## 10. Cổng nghiệm thu UI

Firefox `s2-reading`, `terminal-find`, `terminal-native`, `s5-workbench`, `fleet`, `fit` trong `herdview/test/ui/manifest.json`; thêm fixture read đếm từng lệnh và downgrade lúc đang mở Files. Cây accessibility có region cuộn chỉ khi cần, menu đọc có tên, không nút ghi; kiểm Tab/Shift+Tab, IME, tương phản chữ ≥4,5:1/focus ≥3:1. Ảnh fixture che nội dung 1440×900, 390×844, landscape và 200%; frame-diff theo Shell ở mọi size/pointer đã duyệt, kiểm selection/find không đổi.
