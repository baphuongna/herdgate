# Đọc — xem đúng pane mà không chạm PTY

## 1. Mục tiêu và việc của người vận hành

Đọc hiện tại/lịch sử, tìm chữ, copy và zoom; mở Git hoặc Files đúng worktree của pane. Với read, bộ đếm input, focus, scroll gửi tới backend và resize đều **bằng 0**, kể cả khi bàn phím ảo mở hoặc Back từ sheet. Hai host trùng workspace/cwd không nhìn thấy tab, file hay nháp của nhau.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`.
- `herdview/src/components/terminal/PaneToolbar.tsx:128–130` tách copy vùng chọn native khỏi copy màn mirror; `herdview/src/components/terminal/TuiTerminalView.tsx:212–224` ghi rõ tuỳ chọn đọc ở máy khách. `herdview/src/components/pane-tools/paneTools.tsx:62–78` gắn tool vào workspace/key; `herdview/src/components/files/filesMemory.ts:20–31` khóa nháp theo workspace/cwd, thiếu host. `herdview/src/lib/protocol/fs.ts:4–10` yêu cầu act kể cả liệt kê/đọc Files; Git có tập đọc riêng (`herdview/src/lib/protocol/git.ts:18–28`).

## 3. Màn và bề mặt đích

### 3.1 Workbench và công cụ đọc
- Tavrix: `components/scroll-area`
- Kit: `Menu`, `Sheet`, `Row`
- Mới: —

```
1440×900                                390×844
[Đích H/W/P/read] [Find | Copy | menu]   [Đích H/P/read] [Menu pane]
[mirror TUI / native / hc theo mode]     [màn đã duyệt] → [sheet công cụ]
[History khi nguồn hỗ trợ]               [Find · Copy · History · Zoom]
```
Giữ nguyên renderer và toolbar. Mirror read: xem snapshot, History cuộn cục bộ; Find lùi/tới bằng Shift+Enter/Enter; Esc đóng, không xin lease. Native chỉ khi backend hỗ trợ và scope cho phép; không hứa lịch sử không có trong buffer; hc read quan sát, không resize. Copy nêu chính xác “vùng chọn” hay “màn đang thấy”, không tự copy cả scrollback. Sheet công cụ *ngoài* mặt vẽ chỉ là danh sách cuộn; mượn `herdview/vendor/tavrix/code/components/scroll-area/index.tsx:14–26` (orientation, maxHeight), `herdview/vendor/tavrix/code/components/scroll-area/index.tsx:97–105` (hủy ResizeObserver). Không bao xterm trong scroll-area thứ hai.

### 3.2 Tab Git và Files của pane
- Tavrix: `components/code-block`
- Kit: `Segmented`, `SectionHeader`, `Dialog`, `ErrorState`
- Mới: —

```
1440×900                                390×844
[Đích][Terminal · Git · Files]           [Đích][Công cụ ▾]
[cây / trạng thái] [diff hoặc file]      [Git hoặc Files] → [chi tiết]
[worktree xác nhận / base khi sửa]       [worktree][trở về hàng file]
```
Khóa tool theo `(hostId,workspaceId,paneKey)`; buffer theo `(hostId,workspaceId,worktreeId hoặc cwd đã đối chiếu,file)`; không dùng tham chiếu React làm host. Chỉ repo thuộc inventory, không có repo thì không tự chọn repo đầu. Cache cũ thiếu host bỏ, không migrate theo tên. Diff Git hiển thị text hữu hạn, wrap tùy chọn; `herdview/vendor/tavrix/code/components/code-block/index.tsx:15–32` nhận code/maxHeight/wrap; `herdview/vendor/tavrix/code/components/code-block/index.tsx:84–89` copy nguồn ban đầu, không phải dòng đã format. Tab Changes đã có preview này bằng import trực tiếp (`herdview/src/components/git/ChangesTab.tsx:8–13`); giữ chức năng đó, không nhân đôi import vendor ở view mới. Khi không bản địa hóa được nút Copy hard-code (`herdview/vendor/tavrix/code/components/code-block/index.tsx:109–115`), dùng text chọn được và nút có nhãn từ kit; editor Files không đổi thành code block. Trình bày flags truncated/conflict. Downgrade act→read xóa ngay nội dung, cây và nháp Files khỏi bộ nhớ có thể mở; không cho đọc cache Files bằng Back.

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
- D07: Các căn cứ trực tiếp free; không thêm highlighter hay thư viện renderer.

## 10. Cổng nghiệm thu UI

Firefox `s2-reading`, `terminal-find`, `terminal-native`, `s5-workbench`, `fleet`, `fit` trong `herdview/test/ui/manifest.json`; thêm fixture read đếm từng lệnh và downgrade lúc đang mở Files. Cây accessibility có region cuộn chỉ khi cần, menu đọc có tên, không nút ghi; kiểm Tab/Shift+Tab, IME, tương phản chữ ≥4,5:1/focus ≥3:1. Ảnh fixture che nội dung 1440×900, 390×844, landscape và 200%; frame-diff theo Shell ở mọi size/pointer đã duyệt, kiểm selection/find không đổi.
