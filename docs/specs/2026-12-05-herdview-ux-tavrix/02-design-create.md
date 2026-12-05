# Tạo — một New… và một đích đã xác nhận

## 1. Mục tiêu và việc của người vận hành

Từ ngữ cảnh đủ dữ liệu, mở New… rồi xác nhận: ≤2 thao tác (không tính nhập trường tùy chọn). Thấy kết quả sẽ xuất hiện ở host, workspace, tab hoặc máy hc nào. Click đôi, Enter trùng click hay Back trong lúc chờ không bao giờ phát lệnh tạo thứ hai. Nếu không rõ đã tạo chưa, **kiểm inventory** thay vì thử lại.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`.
- `herdview/src/components/NewTerminalDialog.tsx:26–32` có bốn kind; `herdview/src/components/NewTerminalDialog.tsx:90–113` kiểm thiếu backend/workspace/machine; `herdview/src/components/NewTerminalDialog.tsx:158–176` phân luồng terminal hc, split, worktree/tab, workspace. `herdview/src/components/NewTerminalDialog.tsx:193–208` preview vị trí nhưng không mang host trong chuỗi kết quả. Đã có `inFlight.current` chặn tái nhập (`herdview/src/components/NewTerminalDialog.tsx:133–141`, `herdview/src/components/NewTerminalDialog.tsx:157–160`); giữ guard đó. Handler Enter ở `herdview/src/components/NewTerminalDialog.tsx:183–191` chưa kiểm composition. Tạo tab ở worktree là biến thể của tab, không phải workflow giao việc.

## 3. Màn và bề mặt đích

### 3.1 New theo ngữ cảnh
- Tavrix: `components/select`, `components/form-field`
- Kit: `Dialog`, `Sheet`, `Segmented`, `TextField`, `Select`, `Checkbox`, `Field`
- Mới: —

```
1440×900                                  390×844
[Explorer dòng W: New…] → [Đích H/W/act]  [New… → sheet: Đích H/W]
[Space / Tab / Pane / Terminal]           [loại ▾][trường của loại]
[trường của loại] [sẽ thêm ở H/W/tab]     [sẽ thêm ở H/W/tab]
[Hủy]                        [Tạo]       [Hủy]                 [Tạo]
```
Dialog giữ host lúc mở; thay host bằng đóng/chọn lại, không đổi ngầm khi fleet refresh. **Space:** tên + cwd tùy chọn, preview workspace mới có tab/pane gốc. **Tab:** workspace đã chọn + tên/cwd; nếu có capability, bật worktree để nhập branch/base/path và xem lại checkout. **Pane:** hiển thị pane gốc và hướng split; không có gốc → không đề xuất. **Terminal hc:** tên, dòng chạy tùy chọn; mặc định localhost của backend hc **trên host đích**, hoặc máy hc đã chọn thuộc host đó (`herdview/src/components/NewTerminalDialog.tsx:318–329`). Không dùng danh sách SSH thay. Tùy chọn chuyên sâu gập, không chèn wizard agent vào đường xác nhận nhanh. Giao việc đi qua [Giao](02-design-delegate.md), không coi “tạo terminal” là spawn subagent.

`herdview/vendor/tavrix/code/components/select/index.tsx:78–81` lấy lựa chọn theo value, `herdview/vendor/tavrix/code/components/select/index.tsx:116–125` chỉ pick option hợp lệ và trả focus; giữ value đã biến mất là lỗi, không tự thay bằng hàng đầu. `herdview/vendor/tavrix/code/components/form-field/index.tsx:67–84` nối lỗi/hint vào field. Preview lấy từ cùng object sẽ dispatch, không phải text ghép từ label. Guard đồng bộ theo một intent lúc kích hoạt (cả keyboard/click), kiểm host/generation/scope/current/kind ngay trước gửi. Khi thành công theo ID trả về, refresh và mở **đúng host**; thiếu ID hoặc response bị mất → đối chiếu, không chọn theo tên giống.

## 4. Bảng trạng thái

| Trạng thái | New theo ngữ cảnh |
|---|---|
| loading | Giữ form và preview; khi inventory chưa current chỉ cho Hủy; khi đã dispatch khóa submit, không diễn đạt đóng form là hủy được thao tác trên host. |
| empty | Chưa có workspace: đề nghị Space nếu có quyền và TUI online; hc online với 0 máy từ xa vẫn có đích localhost của hc. Nếu máy đã chọn biến mất, không tự rơi về localhost. |
| error | Lỗi trước gửi: cạnh trường thiếu, sửa và xem lại. Mất phản hồi sau gửi: nêu kết quả chưa rõ, mở Explorer của đúng host để đối chiếu. |
| offline | Đích cũ + giờ cuối; giữ nội dung form trong lần mở đó, không tạo ngoại tuyến hoặc phát khi quay lại online. |
| readAct | read không có New/nút Tạo, kể cả palette; mở link cũ chỉ thấy yêu cầu host cấp act. act chỉ hiện kind đúng khả năng, một CTA tại một thời điểm. |
| expiry | Hủy intent chưa gửi, bỏ nháp riêng; intent đang bay không gửi lại qua cửa sổ mới. |

## 5. Component viết mới

Không. Mở rộng state của dialog hiện tại: `editing → validating → inFlight → confirmed / unknown`; lỗi trường quay về editing. Xóa intent khi đổi generation; generation mới không được dùng lại khóa để gửi. Chặn hai input trong *cùng tick* (không chỉ disabled sau render); test riêng timeout sau khi host tạo thành công, workspace bị xóa và mất act khi chọn máy.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.create.destination | Sẽ tạo tại {host} · {place} | Will create at {host} · {place} |
| ux.create.targetGone | Đích không còn trong danh sách của {host}. | The target is no longer listed on {host}. |
| ux.create.inFlight | Đã gửi yêu cầu tạo tới {host}. | Creation requested on {host}. |
| ux.create.unknown | Chưa rõ kết quả. Kiểm tra Explorer trước khi tạo lại. | Outcome unknown. Check Explorer before creating again. |
| ux.create.inspect | Xem vị trí trong Explorer | Inspect location in Explorer |

Tái dùng `create.kind.*`, `create.workspace`, `create.splitDirection`, `create.worktree.*`, `create.submit` cho nhãn form; tên repo/host không dịch và không rút gọn trong preview xác nhận.

## 7. Phone 390 px

Giữ 1 sheet và 1 footer; chuyển kind bằng Select nếu bốn nhãn không vừa. Bàn phím mềm không che preview/CTA; lỗi đầu tiên được focus và đọc kèm tên trường. Điều khiển 44×44, Enter lúc IME đang compose không tạo, Esc/Back khi editing trả focus về hàng mở (nếu mất thì header).

## 8. Hiệu năng

Lazy form và phần worktree khi chọn; lookup danh sách theo host đã nạp. Không socket/poll mới; đọc lại có chủ ý sau kết quả không rõ. `prefers-reduced-motion` tắt gliding, không chạy animation tạo pane giả. §4: mở từ context INP p75 ≤200 ms, shell JS ≤210 KiB nén; đo cold/warm riêng.

## 9. Quyết định cần chủ repo chốt

- D01: Chốt preview đóng băng theo host và nguyên tắc đối chiếu khi tạo không rõ kết quả. UI chỉ ngăn dispatch trùng của intent, không hứa exactly-once xuyên transport.
- D04: Cùng form cho phone, không thay split/frame để thêm nút New.
- D07: Select và FormField free; tái dùng kit, không dependency mới.

## 10. Cổng nghiệm thu UI

Firefox `new-dialog`, `fleet`, `s5-workbench`, `fit` trong `herdview/test/ui/manifest.json`; fixture đếm RPC ở cả bốn kind, nhấn đôi cùng tick, host đổi, read không mở submit. Cây accessibility đọc preview trước CTA, field có lỗi và hướng thoát; thử Tab/IME, chữ ≥4,5:1/focus ≥3:1. Ảnh 1440×900, 390×844, landscape, zoom 200% bằng tên giả dài. Frame-diff trước/sau mở dialog, không remount split để cập nhật preview.
