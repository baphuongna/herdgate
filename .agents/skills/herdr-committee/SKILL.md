---
name: herdr-committee
description: 'Dùng hai worker Herdgate Agents trong Herdr TUI để phân tích độc lập và phản biện một bài toán khó. Chỉ mở khi người dùng yêu cầu committee qua Herdr; không giao triển khai.'
---

# Herdr Committee

Dùng quy trình chung của [`herdr`](../herdr/SKILL.md). Nếu chỉ hỏi cách dùng hoặc muốn soạn brief, không mở worker.

1. Viết **một brief chung** có mục tiêu, triệu chứng, bằng chứng, thử nghiệm đã làm và ràng buộc. Cả hai worker chỉ đọc; plugin gán vai `rca` (nguyên nhân) và `critic` (phản biện). Không đưa kết luận của vai này vào brief ban đầu của vai kia. Chỉ đọc không phải sandbox.
2. Từ pane Pi cha, chạy `herdgate agents start committee --brief-file <absolute-path>` đúng một lần. Dùng `--model <provider/model-id>` nếu user muốn **cùng một model** cho cả hai; cấu hình vai riêng thuộc profile `rca`/`critic` của plugin, không sửa config hoặc đổi provider để vượt lỗi. Kiểm từng worker ngay trong JSON, giữ workflow ID và cả hai cặp worker/request ID. Báo riêng worker lỗi, không tự spawn bù hoặc gọi một ý kiến là Committee. Kết thúc lượt, không đợi cả hai trong cùng turn.
3. Callback có thể về ở hai lượt khác nhau và không theo thứ tự. Nếu mới có một, báo phần đã về và phần còn thiếu; không poll. Khi có đủ, báo đồng thuận, bất đồng, thử nghiệm phân biệt giả thuyết và bằng chứng còn thiếu. Chỉ khi đã được giao vòng phản biện, gửi tối đa một follow-up tới mỗi worker sẵn sàng; tóm tắt lập luận, không đẩy transcript thô. Dùng `--keep` ngay khi mở nếu dự kiến cần xem lại pane sau thời hạn. Không triển khai hoặc chỉnh repo dựa trên callback.
