---
name: herdr-advisor
description: 'Lấy một ý kiến thứ hai chỉ đọc từ worker Herdgate Agents trong Herdr TUI. Chỉ mở worker khi người dùng yêu cầu advisor qua Herdr; không giao triển khai.'
---

# Herdr Advisor

Dùng quy trình chung của [`herdr`](../herdr/SKILL.md) để xác minh pane Pi cha, giao việc và xử lý callback. Nếu chỉ hỏi cách dùng hoặc muốn soạn brief, không mở worker.

1. Chốt **một câu hỏi**. Brief nêu hiện trạng, file/commit, bằng chứng và giả định cần phản biện. Yêu cầu worker chỉ đọc, dẫn căn cứ và nêu giới hạn; không sửa file hay giao tiếp cho worker khác. Chỉ đọc là ràng buộc tác vụ, không phải quyền OS.
2. Từ pane Pi cha, chạy `herdgate agents advisor "<brief>"` đúng một lần (hoặc `@file`). Dùng `--model`/`--space`/`--worktree`/`--keep` theo quy trình chung và yêu cầu người dùng. Báo `id-8`, pane/tab thực tế và trạng thái gửi từ dòng in ra; nhường lượt ngay, không đọc pane để chờ.
3. Khi callback đúng ID đến, đọc dòng đầu và các claim `verified` trước; đối chiếu chúng với bằng chứng gốc, tách **ý kiến Advisor** (đã kiểm / chưa kiểm) khỏi điều đã tự xác minh và khuyến nghị của cha. Báo nếu lỗi hoặc chỉ có phần trả lời bị cắt; không tự retry hay biến ý kiến thành lệnh sửa code. Kết thúc bằng dòng phán quyết rồi `herdgate agents retire <id-8>` ngay nếu không cần hỏi tiếp; chỉ để auto-retire khi còn chờ gì đó.
