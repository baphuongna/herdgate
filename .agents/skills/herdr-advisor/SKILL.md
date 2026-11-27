---
name: herdr-advisor
description: 'Lấy một ý kiến thứ hai chỉ đọc từ worker Herdgate Agents trong Herdr TUI. Chỉ mở worker khi người dùng yêu cầu advisor qua Herdr; không giao triển khai.'
---

# Herdr Advisor

Dùng quy trình chung của [`herdr`](../herdr/SKILL.md) để xác minh pane Pi cha, giao việc và xử lý callback. Nếu chỉ hỏi cách dùng hoặc muốn soạn brief, không mở worker.

1. Chốt **một câu hỏi**. Brief nêu hiện trạng, file/commit, bằng chứng và giả định cần phản biện. Yêu cầu worker chỉ đọc, dẫn căn cứ và nêu giới hạn; không sửa file hay giao tiếp cho worker khác. Chỉ đọc là ràng buộc tác vụ, không phải quyền OS.
2. Từ pane Pi cha, chạy `herdgate agents start advisor --brief-file <absolute-path>` đúng một lần. Dùng tuỳ chọn model/Space/worktree/giữ pane theo quy trình chung và yêu cầu người dùng. Báo một worker, request, pane thực tế và trạng thái gửi; nhường lượt ngay, không đọc pane để chờ.
3. Khi callback đúng ID đến, đối chiếu nhận định với bằng chứng gốc. Tách **ý kiến Advisor** khỏi điều đã tự xác minh và khuyến nghị của cha. Báo nếu lỗi hoặc chỉ có phần trả lời bị cắt; không tự retry hay biến ý kiến thành lệnh sửa code. Để auto-retire dọn pane, hoặc chỉ `retire` sớm nếu không cần hỏi tiếp.
