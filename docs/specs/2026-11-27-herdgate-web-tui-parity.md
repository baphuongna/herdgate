# Herdgate Web: vận hành máy local, SSH và Relay theo chuẩn Herdr TUI

**Trạng thái (27/11/2026):** đã chốt hướng và tiêu chí cho mốc đầu, chưa triển khai hay nghiệm thu máy xa. Note này bổ sung [spec full fork Ovis](2026-11-26-ovis-full-fork.md) và giữ nguyên quyết định [rút hai bản thử F6b](2026-11-27-herdgate-native-remote.md).

## Quyết định

Thay Ovis dần. **Herdgate tiếp quản cách cài đặt, khởi chạy, giám sát và kết nối trước.** Giao diện và logic sản phẩm Ovis vẫn được dùng ở mốc này. Worker Ovis cùng phiên bản được đóng gói và quản lý bởi Herdgate trên máy cần phục vụ; người dùng không phải cài, cấu hình hay cập nhật một dịch vụ Ovis riêng. Bỏ dịch vụ vận hành riêng không đồng nghĩa với bỏ worker, Bun hay mã Ovis.

Đích của mốc đầu là thao tác được trên **cùng phiên Herdr thật** bằng giao diện Web: máy → workspace → tab → pane → agent/terminal. Không dùng cây chỉ hiện tên, snapshot đọc một lần hoặc cửa sổ TUI nhúng để thay thế. Máy chưa được cấp quyền hoặc chưa có worker chỉ hiện trạng thái phù hợp, không tự kết nối hay cài đặt.

## Ba đường kết nối bắt buộc

| Đường | Cách vận hành | Bằng chứng riêng |
|---|---|---|
| **Local** | Herdgate phục vụ phiên Herdr trên cùng máy qua worker được quản lý. | Chuẩn so với TUI native trên đúng phiên. |
| **SSH trực tiếp** | Dùng SSH tới dịch vụ Ovis riêng tư trên máy đích đã được phép. Không chạy SSH `exec` mới cho mỗi RPC. | Các thao tác đạt qua SSH trực tiếp, không dựa vào Relay để hoàn tất. |
| **Herdgate Relay** | Publisher máy đích chủ động nối outbound; Gate chuyển tiếp luồng dịch vụ Ovis được phép. Không cần cổng inbound trên máy đích. | Các thao tác đạt khi máy chạy Herdgate Web không thể SSH trực tiếp vào đích. SSH `exec` qua Gate không tính là bài thử của kênh Web Relay. |

Hai đường máy xa đưa máy vào cùng roster và giao diện Ovis. Kênh mang REST, WebSocket và SSE theo hợp đồng Ovis; không mở chuyển tiếp tùy ý, không dùng cơ chế phát lại frame của PWA cũ để gửi lại thao tác ghi. Nếu một máy có cả SSH lẫn Relay, chỉ gộp thành một mục sau khi xác minh cùng danh tính; không gộp theo tên và không tự đổi đường nếu việc đó làm tăng quyền.

## Ma trận nghiệm thu mốc đầu

Dùng phiên Herdr cô lập. So TUI native với Web local, rồi lặp cùng nhóm thao tác qua **SSH trực tiếp** và **Herdgate Relay**. Đối chiếu kết quả với snapshot Herdr và nội dung terminal, không chỉ với màn hình Web. Hai đường máy xa phải đạt riêng; không dùng kết quả của đường này để đánh dấu đường kia đạt.

- **Điều hướng và thao tác:** vào đúng máy và phiên; chuyển workspace, tạo/đổi tên/đóng tab, split/chọn pane, chạy agent, gõ/dán, cuộn và tìm trong terminal. Thay đổi trong TUI native hiện trên Web và ngược lại.
- **Quyền theo máy:** `watch` chỉ quan sát và server từ chối thao tác làm thay đổi trạng thái Herdr; `drive` mới được thao tác sau khi được cấp quyền. Kiểm tra lại quyền ở máy đích; khi thu hồi quyền hoặc hết phiên, đóng các luồng liên quan.
- **Giữ phiên native:** mở, resize hoặc reconnect Web không tự đổi lưới TUI native. Ngắt mạng giữa thao tác không tự gửi lại input. Máy offline và phiên không còn tồn tại được báo đúng, không tự thay bằng phiên khác.
- **Vận hành:** kiểm tra đúng worker và phiên bản, báo rõ đang khởi động/sẵn sàng/lỗi, khôi phục được khi worker dừng. Cài mới, nâng cấp và rollback không đổi pairing hay dừng phiên Herdr đang chạy. Chỉ thử trên máy đã được chủ máy đồng ý; ghi rõ OS/runtime nào đã kiểm.

## Sau mốc đầu

Chỉ bắt đầu thay backend sản phẩm khi **cả SSH và Relay** vượt qua ma trận cùng với local. Chat theo transcript, thẻ approval, Files/Git, Usage, push và các nhóm khác không được viết lại trong mốc đầu; giữ nguyên phần Ovis đang xử lý và nghiệm thu riêng về sau. Chuyển từng nhóm, mỗi máy chỉ có một bên thực thi cho nhóm đó, có cách quay lại bản trước mà không phát lại thao tác ghi. Chỉ bỏ worker Ovis sau khi bản cài sạch không có worker vẫn qua toàn bộ ma trận tính năng đã cam kết.

Tham chiếu: [phạm vi máy đã lưu F6a](2026-11-27-herdgate-herdr-machine-tree.md) và [ma trận F5 cho tính năng Ovis giữ lại](2026-11-26-ovis-f3-f5-delivery.md).
