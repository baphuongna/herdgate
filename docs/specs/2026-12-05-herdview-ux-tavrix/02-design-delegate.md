# Giao — brief cho cha, request cho đúng worker

## 1. Mục tiêu và việc của người vận hành

Chọn đúng loại việc: advisor cho ý kiến không triển khai; committee có hai vai RCA/critic và phần phản biện; handoff bàn giao phạm vi thực hiện. Đi từ brief tới `host/workflow/worker/request` và ngược lại. Cha không còn hoặc không xác nhận được → có **bản nháp**, không có worker mới. act của thiết bị không đồng nghĩa quyền của cha gốc.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`, `P1-done`.
- `herdview/src/components/agents/AgentsToolbar.tsx:30–40` có mode Subagents trên **một host**, nhưng control bị ẩn ở phone (`herdview/src/styles/agents4.css:43–48`). `herdview/src/components/agents/SubagentsView.tsx:58–60` xây cây từ worker, `herdview/src/components/agents/SubagentDetail.tsx:216–229` tách controls theo canAct. `herdview/src/lib/protocol/subagents.ts:17–31` chỉ có 4 đọc, 5 điều khiển và giới hạn brief 12 KiB; không có RPC web start/restore/verdict/retire.

## 3. Màn và bề mặt đích

### 3.1 Brief và bàn giao cho cha
- Tavrix: `components/text-area`
- Kit: `Field`, `TextField`, `Select`, `Composer`, `Sheet`
- Mới: —

```
1440×900                                 390×844
[Đích cha · mode][brief và preview]       [Đích cha][loại việc ▾]
[mục tiêu / ngoài phạm vi / base]        [brief cuộn: 4 trường]
[điều kiện mở lại] [Chép cho cha]       [Nháp] [Chép cho cha]
```
Brief gồm mục tiêu/đầu ra, ngoài phạm vi/quyền ghi, base SHA/worktree, điều kiện mở lại; thêm ràng buộc và phép kiểm vào mục tiêu nếu cần. Kiểm đủ bốn trường trước khi chép, tính UTF-8 bytes thay vì số ký tự. Cha không rõ: giữ nháp trong cửa sổ theo host + pane cha đã chọn (hoặc draftId chưa gắn); muốn đổi cha phải xác nhận gắn lại. Sau khi chép, người vận hành chuyển **văn bản** tới Pi cha gốc; không chèn vào PTY, không sinh lệnh shell từ nội dung brief. Chỉ hiện workflow đã tạo khi registry báo ID thật; clipboard thành công không phải dispatch. `herdview/vendor/tavrix/code/components/text-area/index.tsx:167–197` có value, aria-describedby và guard IME; dùng quy tắc này, không dùng shortcut soạn làm lệnh spawn.

### 3.2 Cây workflow và request
- Tavrix: `components/agent-tree`
- Kit: `SubagentTree`, `Row`, `Sheet`, `ConfirmDialog`
- Mới: —

```
1440×900                                 390×844
[H · workflow > RCA / critic][request]   [H ▾][Subagents]
[worker/ref hiện tại]      [lịch sử]    [workflow > worker] → [request sheet]
```
Hiển thị ID đầy đủ khi focus/mở chi tiết; giữ nguyên host khi đi sang Bằng chứng. Nhóm committee chung workflow nhưng mỗi worker/request có lịch sử độc lập. Với worker đã có: send brief kế tiếp (replace mặc định tắt, xác nhận nếu thay request), hold/unhold, interrupt, close chỉ khi capability, phase và act cho phép; interrupt/close có xác nhận với ID. Không có nút retire/restore. Theo `herdview/src/lib/client/subagents.ts:128–136`, control Send của UI phụ thuộc trạng thái cho phép; không dùng send như mẹo mở lại worker đã đóng. Cờ hold có manual, chờ kết quả kế tiếp và đến giờ; hiển thị thời điểm kèm múi giờ trước xác nhận. `herdview/vendor/tavrix/code/components/agent-tree/index.tsx:244–257` có root/selected/onSelect và formatCost; truyền root thật, không cost giả. Kit ghi rõ CSS đổi chữ thấy được nhưng tên SR còn tiếng Anh (`herdview/src/components/kit/SubagentTree.tsx:5–9`); nếu kit chưa đáp ứng VI/EN, dùng danh sách Row phân cấp có cùng ID và hành vi, không để hai cây tương tác cùng tồn tại.

## 4. Bảng trạng thái

| Trạng thái | Brief và bàn giao cho cha | Cây workflow và request |
|---|---|---|
| loading | Giữ 4 trường gắn với nháp, chờ xác nhận cha; chưa có ID không báo đã giao. | Giữ chiều cao nhóm, chỉ hiện dữ liệu đã xác nhận; chờ registry, không tự mở worker. |
| empty | Chưa có cha hợp lệ: lưu nháp trong bộ nhớ cửa sổ; giải thích cần cha gốc, không spawn. | Registry current và rỗng: giải thích chưa có workflow, qua brief khi được phép. |
| error | Thiếu base/phạm vi hoặc >12 KiB: lỗi cạnh trường, vẫn sửa được; clipboard bị chặn thì chọn text. | Plugin không trả/role lạ: nêu nguồn và đọc lại; lỗi send không phát lại; role lạ chỉ đọc. |
| offline | Nháp có nhãn chưa giao, chỉ đọc lại trong cùng cửa sổ; không xếp hàng gửi. | Giữ cây có mốc cuối, mở metadata cũ; không send/hold/interrupt/close. |
| readAct | read xem brief đã lọc, không form submit/spawn; act chuẩn bị/chuyển brief, vẫn cần cha gốc thực hiện. | read chỉ list/report/history/read được phép; act chỉ lộ controls hiện có, không cấp quyền cha. |
| expiry | Xóa nháp nhạy cảm khỏi cửa sổ, không ghi clipboard tự động. | Khóa/hủy đọc; không đóng worker hay rút lại request ở host. |

## 5. Component viết mới

Không. Dùng form kit, cây kit hoặc Row thay thế và sheet worker; state nháp ở controller màn, không phải registry. Xác nhận một worker **đã tồn tại** trước `agents.send`; lưu tuple lấy từ registry, không suy request mới nhất bằng thời gian hoặc tiền tố ID. Test hai host trùng pane cha, committee hai worker, mất cha khi đang soạn, replace đang chờ và Esc hủy.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.delegate.goal | Mục tiêu và đầu ra | Goal and deliverable |
| ux.delegate.exclude | Ngoài phạm vi và giới hạn ghi | Out of scope and write limits |
| ux.delegate.base | Base SHA và worktree | Base SHA and worktree |
| ux.delegate.reopen | Điều kiện mở lại | Reopen conditions |
| ux.delegate.parent | Pane của cha gốc | Original parent pane |
| ux.delegate.noParent | Chưa xác nhận được cha. Brief vẫn là nháp. | Parent not confirmed. This brief is still a draft. |
| ux.delegate.copy | Chép brief cho cha | Copy brief for the parent |
| ux.delegate.copied | Đã chép; chưa tạo request. | Copied; no request created. |
| ux.delegate.limit | Brief dùng {bytes}/12288 byte UTF-8. | Brief uses {bytes}/12288 UTF-8 bytes. |

Tên role/mode là dữ liệu giao thức; dùng khoá `agents5.*` đang có cho hành động, lịch sử và giới hạn quyền. Không dịch ID.

## 7. Phone 390 px

Từ Agents luôn có mục Subagents có tên, không phụ thuộc segmented ẩn. Chọn host trước workflow, mở sheet request; nút chuyển brief không đặt cạnh interrupt. Trường và mục menu 44×44, phím mũi tên/Tab tới được từng worker, Esc/Back trả về worker/cha tương ứng. Nếu worker biến mất, focus heading workflow; IME không submit khi chốt dấu.

## 8. Hiệu năng

Lazy cây và brief theo mode, chỉ tải lịch sử worker đang mở. Không socket/poll mới (dùng luồng Subagents hiện có); dừng subscription của sheet khi đóng. `prefers-reduced-motion` bỏ đường nối động, số chạy và pulse; §4 INP p75 ≤200 ms, sau 20 lần mở/đóng heap ≤+5 MiB sau GC.

## 9. Quyết định cần chủ repo chốt

- D09: Bàn giao cho cha bằng văn bản, không web spawn/verdict/retire; mọi đề nghị RPC mới phải có hợp đồng chứng minh cha gốc và phê duyệt riêng.
- D04: Duyệt đường vào Subagents trên phone và sheet riêng, không thay frame terminal.
- D07: `components/agent-tree` pro; chỉ dùng recipe nếu có quyền và tên SR đúng ngôn ngữ, không thì dùng Row độc lập; không thêm dependency.

## 10. Cổng nghiệm thu UI

Firefox `s4-agents`, `fleet`, `ux-overlay`, `fit` trong `herdview/test/ui/manifest.json`; **thêm** case Subagents 390 px và registry giả, vì suite board không tự chứng minh workflow. Kiểm cây accessibility VI/EN, Tab/IME, hiện quyền đúng và không control giả cha; 44×44, chữ ≥4,5:1, focus ≥3:1. Ảnh fixture 1440×900, 390×844, landscape, zoom 200%; frame-diff như Shell khi quay lại pane cha, không thực sự mở worker.
