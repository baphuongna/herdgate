---
name: herdr-handoff
description: 'Bàn giao công việc cho một worker Herdgate Agents mới trong Herdr TUI. Chỉ gửi khi người dùng yêu cầu chuyển việc qua Herdr; hỗ trợ checkout riêng theo yêu cầu.'
---

# Herdr Handoff

Dùng quy trình chung của [`herdr`](../herdr/SKILL.md). Handoff là một worker Pi mới với brief tự chứa, không phải cờ Herdr `--handoff`, không copy hội thoại và không chuyển quyền nghiệm thu. Nếu chỉ cần soạn brief, dừng ở brief.

1. Nêu mục tiêu, repo/cwd/branch/base, hiện trạng và bằng chứng, thử nghiệm đã làm, quyết định đã chốt, file được phép sửa và tiêu chí nghiệm thu. Nói rõ chỉ đọc hay được sửa; không giao commit, merge, publish hay ủy quyền tiếp nếu user chưa cho phép. Không chép secret hoặc toàn bộ transcript vào brief.
2. Từ pane Pi cha, chạy `herdgate agents start handoff --brief-file <absolute-path>` đúng một lần. Chỉ thêm `--worktree <branch> [--base <ref>]` khi được phép tạo checkout riêng; giải thích worktree **không có thay đổi chưa commit** và ghi cách cài theo lockfile nếu cần. `--space` đơn thuần vẫn dùng checkout hiện tại. Không tự stash, cherry-pick, merge hay dọn worktree. Giữ worker/request ID rồi nhường lượt; không làm song song phần đã giao.
3. Khi callback đúng ID đến, xem diff và test trong **đúng checkout** nếu cần, rồi báo từng tiêu chí đạt hoặc còn thiếu. Không suy thành công từ badge `done` hay callback `reply`. `report` có thể giữ tiến độ nếu worker chết nhưng không thay nghiệm thu. Để auto-retire dọn pane; worktree không bị xóa. Chỉ `retire` sớm nếu đã kiểm và không cần tiếp tục làm việc với worker.
