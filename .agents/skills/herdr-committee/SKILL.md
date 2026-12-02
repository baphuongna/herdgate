---
name: herdr-committee
description: 'Dùng hai worker Herdgate Agents trong Herdr TUI để phân tích độc lập và phản biện một bài toán khó. Chỉ mở khi người dùng yêu cầu committee qua Herdr; không giao triển khai.'
---

# Herdr Committee

Dùng quy trình chung của [`herdr`](../herdr/SKILL.md). Nếu chỉ hỏi cách dùng hoặc muốn soạn brief, không mở worker.

1. Viết **một brief chung** có mục tiêu, triệu chứng, bằng chứng, thử nghiệm đã làm, ràng buộc và **quyết định cần đưa**. Không viết câu hỏi riêng cho từng vai trong brief — cả hai đều đọc cả brief và sẽ trả lời trùng; plugin đã gán góc nhìn (RCA: nguyên nhân nào đúng, test nào phân biệt; critic: giả định/bằng chứng nào yếu nhất, còn thiếu gì). Chỉ đọc không phải sandbox.
2. Từ pane Pi cha, chạy `herdgate agents committee "<brief>"` đúng một lần (hoặc `@file`). Dùng `--model <provider/model-id>` nếu user muốn **cùng một model** cho cả hai; cấu hình vai riêng thuộc profile `rca`/`critic` của plugin, không sửa config hoặc đổi provider để vượt lỗi. Kiểm hai dòng in ra (`id-8`, trạng thái, `return`); lấy `requestId` bằng `status <id-8>` hoặc `--json` khi cần. Báo riêng worker lỗi, không tự spawn bù hoặc gọi một ý kiến là Committee. Kết thúc lượt, không đợi cả hai trong cùng turn.
3. Callback có thể về ở hai lượt khác nhau và không theo thứ tự. Nếu mới có một, báo phần đã về và phần còn thiếu; không poll. Khi có đủ, tổng hợp **một bảng**: đồng thuận, bất đồng, thử nghiệm phân biệt giả thuyết, bằng chứng còn thiếu. Phán quyết chỉ dựa vào claim mà **cha tự đối chiếu nguồn** (đúng checkout); đồng thuận của hai vai không phải bằng chứng độc lập vì cùng một brief. Một vai chỉ được phản bác vai kia bằng bằng chứng mới (dòng/lệnh), không lặp lập luận; nếu vẫn bất đồng sau một vòng, nêu cả hai và để người dùng quyết. Chỉ khi đã được giao vòng phản biện, gửi tối đa một follow-up tới mỗi worker sẵn sàng; tóm tắt lập luận, không đẩy transcript thô. Dùng `--keep` ngay khi mở nếu dự kiến cần xem lại pane sau thời hạn. Không triển khai hoặc chỉnh repo dựa trên callback.
