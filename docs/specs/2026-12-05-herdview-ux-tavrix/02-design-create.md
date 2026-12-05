# Tạo — một New… và một đích đã xác nhận

## 1. Mục tiêu và việc của người vận hành

Từ ngữ cảnh đủ dữ liệu, mở New… rồi xác nhận: ≤2 thao tác (không tính nhập trường tùy chọn). Thấy kết quả sẽ xuất hiện ở host, workspace, tab hoặc máy hc nào. Click đôi, Enter trùng click hay Back trong lúc chờ không bao giờ phát lệnh tạo thứ hai. Nếu không rõ đã tạo chưa, **kiểm inventory** thay vì thử lại.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`.
- `herdview/src/components/NewTerminalDialog.tsx:26–32` có bốn kind; `herdview/src/components/NewTerminalDialog.tsx:90–113` kiểm thiếu backend/workspace/machine; `herdview/src/components/NewTerminalDialog.tsx:158–176` phân luồng terminal hc, split, worktree/tab, workspace. `herdview/src/components/NewTerminalDialog.tsx:193–208` preview vị trí nhưng không mang host trong chuỗi kết quả. Đã có `inFlight.current` chặn tái nhập (`herdview/src/components/NewTerminalDialog.tsx:133–141`, `herdview/src/components/NewTerminalDialog.tsx:157–160`); giữ guard đó. Handler Enter ở `herdview/src/components/NewTerminalDialog.tsx:183–191` chưa kiểm composition. Tạo tab ở worktree là biến thể của tab, không phải workflow giao việc.

## 3. Màn và bề mặt đích

### 3.1 New theo ngữ cảnh
- Tavrix: `components/select`, `components/form-field`, `components/text-field`, `components/dialog`, `components/checkbox`, `components/button`, `components/stepper-form`, `components/scroll-area`
- Kit: `Dialog`, `Sheet`, `Segmented`, `Stepper`, `TextField`, `Select`, `Checkbox`, `Field`, `Row`, `StatusPill`, `RowAction`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/NewTerminalDialog.tsx:90–113,133–176,247–329`.
- Bố cục: `Dialog`, `components/dialog`, `Sheet`, `components/scroll-area`
- Điều hướng: `Segmented`, `Stepper`, `components/stepper-form`
- Hiển thị: `Row`, `StatusPill`, `Field`
- Nhập liệu: `TextField`, `Select`, `Checkbox`, `components/text-field`, `components/select`, `components/checkbox`, `components/form-field`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: `RowAction`, `components/button`

```
1440×900                                  390×844
[Explorer dòng W: New…] → [Đích H/W/act]  [New… → sheet: Đích H/W]
[Space / Tab / Pane / Terminal]           [loại ▾][trường của loại]
[trường của loại] [sẽ thêm ở H/W/tab]     [sẽ thêm ở H/W/tab]
[Hủy]                        [Tạo]       [Hủy]                 [Tạo]
```
Dialog giữ host lúc mở; thay host bằng đóng/chọn lại, không đổi ngầm khi fleet refresh. **Space:** tên + cwd tùy chọn, preview workspace mới có tab/pane gốc. **Tab:** workspace đã chọn + tên/cwd; nếu có capability, bật worktree để nhập branch/base/path và xem lại checkout. **Pane:** hiển thị pane gốc và hướng split; không có gốc → không đề xuất. **Terminal hc:** tên, dòng chạy tùy chọn; mặc định localhost của backend hc **trên host đích**, hoặc máy hc đã chọn thuộc host đó (`herdview/src/components/NewTerminalDialog.tsx:318–329`). Không dùng danh sách SSH thay. Tùy chọn chuyên sâu gập, không chèn wizard agent vào đường xác nhận nhanh. Giao việc đi qua [Giao](02-design-delegate.md), không coi “tạo terminal” là spawn subagent.

`herdview/vendor/tavrix/code/components/select/index.tsx:78–81` lấy lựa chọn theo value, `herdview/vendor/tavrix/code/components/select/index.tsx:116–125` chỉ pick option hợp lệ và trả focus; giữ value đã biến mất là lỗi, không tự thay bằng hàng đầu. `herdview/vendor/tavrix/code/components/form-field/index.tsx:67–84` nối lỗi/hint vào field. Preview lấy từ cùng object sẽ dispatch, không phải text ghép từ label. Guard đồng bộ theo một intent lúc kích hoạt (cả keyboard/click), kiểm host/generation/scope/current/kind ngay trước gửi. Khi thành công theo ID trả về, refresh và mở **đúng host**; thiếu ID hoặc response bị mất → đối chiếu, không chọn theo tên giống.

### 3.2 Preview vị trí và đối chiếu sau tạo
- Tavrix: `components/breadcrumb`, `components/card`, `components/badge`, `components/spinner`, `components/empty-state`
- Kit: `SectionHeader`, `StatusPill`, `Row`, `Sheet`, `Spinner`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/NewTerminalDialog.tsx:193–209,330–335`, `herdview/src/lib/client/session.ts:884–906`.
- Bố cục: `components/card`, `SectionHeader`, `Sheet`
- Điều hướng: `components/breadcrumb`, `Row`
- Hiển thị: `StatusPill`, `components/badge`
- Nhập liệu: không cần: preview do intent ở 3.1 tạo; không có form thứ hai.
- Phản hồi: `Spinner`, `components/spinner`, `Empty`, `components/empty-state`, `StatusPill`, `ErrorState`
- Xác nhận: không cần: không có nút Tạo thứ hai; dùng CTA duy nhất ở form 3.1.

```
1440×900                                   390×844
[New: form][sẽ xuất hiện ở host/W/T]      [form cuộn][preview dính trên CTA]
[đối chiếu ID trả về] [Xem vị trí]         [không rõ ⇒ Xem Explorer của host]
```
Preview là cột phụ đồng bộ hoặc band của cùng sheet; không thêm bước cho đường nhanh. Kiểm lại vị trí thật trước show pane, so inventory bằng ID và đúng backend. Compass: ý định → RPC đang chờ → inventory có ID đúng hoặc kết quả chưa rõ; không đánh dấu đã tạo vì Stepper chạy hết. `herdview/vendor/tavrix/code/components/stepper-form/index.tsx:203–215` là mẫu giữ lỗi không tự qua bước; chỉ dùng cho phần nâng cao chọn worktree. Với không rõ, người dùng mở danh sách **cùng host** để đối chiếu, không hiện Retry và không đoán theo label.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 1 | Tạo một intent cần một CTA có chữ và busy. | Guard cũ trong cùng tick; disabled không thay kiểm. |
| icon-button | không | 1 | Tạo Space/Pane chỉ có icon khó biết loại sắp tạo. | Nút hiển thị verb/kind. |
| tooltip | không | 1 | Lỗi worktree và khả năng backend phải thấy cạnh field. | Hint/ErrorState. |
| kbd | không | 1 | Không gợi Enter chung cho mọi field khi IME. | Chỉ Enter có chủ ý sau composition. |
| separator | không | 2 | Cột preview đã có heading Đích, vạch không truyền được ID. | Breadcrumb và status. |
| skeleton | không | 2 | Giữ preview đã chọn trong lúc chờ, không che bằng giả hàng. | Spinner có chữ khác với unknown. |
| spinner | dùng | 2 | Một request tạo đang bay có trạng thái thật. | Tắt khi hết hạn/unknown; không auto tick. |
| empty-state | dùng | 2 | Không có workspace phù hợp cần bước chọn rõ ràng. | Còn hc localhost nếu backend sẵn sàng. |
| card | dùng | 2 | Gộp preview với kết quả cho cùng intent. | Card tĩnh, chỉ Row mở Explorer. |
| badge | dùng | 2 | Chưa gửi/đang chờ/đã đối chiếu không cùng trạng thái. | Không xanh trước inventory đúng. |
| dialog | dùng | 1 | New cần giữ focus và ref chụp lúc mở. | Kit Dialog/Sheet với Hủy. |
| popover | không | 2 | Đích cần thấy cạnh CTA, không chỉ trong Peek. | Preview luôn hiển thị. |
| dropdown-menu | không | 1 | Kind không phải lệnh ngay khi chọn, menu dễ hiểu thành thực hiện. | Segmented desktop, Select phone. |
| context-menu | không | 1 | Không buộc chuột phải để vào New từ workspace. | Nút có nhãn trong row. |
| switch | không | 1 | Tuỳ chọn thêm worktree không phải trạng thái toàn cục. | Checkbox theo intent. |
| checkbox | dùng | 1 | Tạo tab có worktree chỉ khi backend hỗ trợ. | Hiện trường branch/base khi đã chọn. |
| avatar | không | 2 | Kết quả là workspace/pane, không có chủ avatar. | Hiện tên host và repo. |
| tag-input | không | 1 | Lệnh tạo workspace/tab không nhận tags. | Không lưu tag giả ra inventory. |
| text-field | dùng | 1 | Tên/cwd/branch dùng form có state và lỗi thật. | Không echo command nhạy cảm sang notice. |
| stepper-form | dùng | 1 | Đường nâng cao worktree có form và kết quả thật. | Giữ bước khi lỗi; không bắt bước phụ trong đường nhanh. |
| scroll-area | dùng | 1 | Trường nâng cao dài hơn viewport điện thoại. | Cuộn thân sheet, không bọc xterm. |
| side-folder | không | 2 | Tranh thư mục không chỉ ra worktree/cwd được tạo. | Preview text đầy đủ. |
| agent-team | không | 1 | New terminal không phải bố trí team. | Bàn giao qua Giao, không dựng prompt mẫu. |
| select | dùng | 1 | Chọn workspace/máy thật hoặc null có nghĩa. | Không tự chọn máy khác khi hàng biến mất. |
| form-field | dùng | 1 | Trường thiếu base/name cần liên kết lỗi. | Cho sửa tại chỗ và focus trường lỗi đầu. |
| breadcrumb | dùng | 2 | Preview cần host → workspace → tab/pane theo nguồn. | Không biến crumb tương lai thành link mở pane chưa có. |

## 4. Bảng trạng thái

| Trạng thái | New theo ngữ cảnh | Preview vị trí và đối chiếu sau tạo |
|---|---|---|
| loading | Giữ form và preview; khi inventory chưa current chỉ cho Hủy; khi đã dispatch khóa submit, không diễn đạt đóng form là hủy được thao tác trên host. | Giữ Đích từ intent, chờ RPC và ID; không tự mở kết quả đầu tiên. |
| empty | Chưa có workspace: đề nghị Space nếu có quyền và TUI online; hc online với 0 máy từ xa vẫn có đích localhost của hc. Nếu máy đã chọn biến mất, không tự rơi về localhost. | Chưa đủ vị trí: nói thiếu workspace/pane gốc; CTA quay về form riêng của cùng intent. |
| error | Lỗi trước gửi: cạnh trường thiếu, sửa và xem lại. Mất phản hồi sau gửi: nêu kết quả chưa rõ, mở Explorer của đúng host để đối chiếu. | RPC mất reply: giữ tình trạng chưa rõ, chỉ xem danh sách; không tạo lại. |
| offline | Đích cũ + giờ cuối; giữ nội dung form trong lần mở đó, không tạo ngoại tuyến hoặc phát khi quay lại online. | Giữ preview mờ kèm mốc xác nhận; không mở pane từ kết quả stale. |
| readAct | read không có New/nút Tạo, kể cả palette; mở link cũ chỉ thấy yêu cầu host cấp act. act chỉ hiện kind đúng khả năng, một CTA tại một thời điểm. | read chỉ xem lại vị trí được phép; act không có nút ghi thứ hai trong preview. |
| expiry | Hủy intent chưa gửi, bỏ nháp riêng; intent đang bay không gửi lại qua cửa sổ mới. | Che vị trí private, không suy rằng host hủy thao tác đã nhận. |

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
- D02: Giữ `session.ts` như phiên bản đã duyệt; preview/đối chiếu dùng kết quả hiện có. Nếu cần đổi chữ ký tạo hoặc cách chọn pane sau tạo, phải xin ngoại lệ, frame-diff và suite New/Workbench.
- D07: `components/stepper-form` pro chỉ làm tham chiếu chờ kết quả; dùng Stepper và form kit nếu chưa có quyền. Không dependency mới.

## 10. Cổng nghiệm thu UI

Firefox `new-dialog`, `fleet`, `s5-workbench`, `fit` trong `herdview/test/ui/manifest.json`; fixture đếm RPC ở cả bốn kind, nhấn đôi cùng tick, host đổi, read không mở submit. Cây accessibility đọc preview trước CTA, field có lỗi và hướng thoát; thử Tab/IME, chữ ≥4,5:1/focus ≥3:1. Ảnh 1440×900, 390×844, landscape, zoom 200% bằng tên giả dài. Frame-diff trước/sau mở dialog, không remount split để cập nhật preview.
