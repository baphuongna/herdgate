# Tìm — một pane có thể trùng tên nhưng không trùng đích

## 1. Mục tiêu và việc của người vận hành

Tìm lại pane qua cây, pin, gần đây, Cần bạn, palette, thông báo hoặc Back. Với hai host cùng có `tui:w1:p1`, sáu đường vào đều mở đúng cặp host/key hoặc yêu cầu người dùng chọn. Không mở host đầu tiên để “thử”. Không có lệnh ghi nào khi điều hướng.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`.
- `herdview/src/components/CommandPalette.tsx:155–175` đã có item ghép host/key, tên đọc cho SR và callback mang host; `herdview/src/components/explorer/MachineExplorer.tsx:39–63` đã có kiểm pane của host. Nhưng `herdview/src/lib/client/back-layers.ts:479–491` dò host theo thứ tự. Mô hình cần dùng con đường có host ở mọi entry, kể cả lịch sử trình duyệt.

## 3. Màn và bề mặt đích

### 3.1 Explorer theo host
- Tavrix: `components/tree-view`
- Kit: `Row`, `SectionHeader`, `Menu`, `Sheet`
- Mới: —

```
1440×900                                390×844
[Explorer | host W > tab > P][pane]      [Đích] → [sheet Explorer]
[Cần bạn · Ghim · Gần đây]               [Cần bạn / Ghim / Gần đây]
[H1 mở; H2 gập]                         [mở 1 nhánh] → [pane]
```
Cùng một PaneRef cho cả ba nhóm, khác thứ tự (chờ từ lâu nhất, thứ tự pin, mở gần nhất). Không dùng vị trí danh sách làm key; tên hiển thị trùng thì thêm workspace + hậu tố ID. Thao tác ghim là tùy chọn thiết bị, không ghi vào host. `herdview/vendor/tavrix/code/components/tree-view/index.tsx:223–238` cung cấp level/position và một tab stop; `herdview/vendor/tavrix/code/components/tree-view/index.tsx:282–288` giữ con nhánh đã xem. Mượn mô hình bàn phím, không nhập nguyên cây giữ mọi nhánh; giữ focus tại cha khi gập.

### 3.2 Picker và link không đủ đích
- Tavrix: `components/text-field`
- Kit: `Picker`, `Dialog`, `Sheet`, `Empty`
- Mới: —

```
1440×900                                390×844
[Mod+K: từ khóa / #pane]                 [Tìm pane________________]
[kết quả: host › workspace › pane]       [H1 · W · P  read          ]
[Back về đúng bộ lọc và hàng cũ]         [H2 · W · P  act           ]
```
Đề xuất link phiên bản mới `#host=<encodedHostId>&pane=<encodedPaneKey>` trong fragment; encode từng giá trị, parse đúng một lần, từ chối thiếu/trùng trường hoặc ID lạ. Không token, scope cấp quyền hay lệnh trong URL. HostId cloud hiện ghép Gate và deviceId (`herdview/src/lib/client/hosts.ts:52–55`): link này tiết lộ định danh, không chứa credential và chỉ có nghĩa ở fleet đã biết. Khi chép ra ngoài phải cho xem host sắp chia sẻ; thiết bị khác không biết ID thì chỉ cho chọn host thủ công, không tự ghép/kết nối. Link đủ đích chỉ tìm trong host chỉ định và inventory current. Link cũ chỉ tự mở khi tập host liên quan đã xác nhận đầy đủ và đúng một ứng viên; nhiều ứng viên, host offline chưa loại trừ được, hoặc chưa biết đủ → Picker chủ động. Không có kết quả → giữ query, mở danh sách host, không tự thay đích. Khi chọn, replace link cũ bằng link có host; Back/Forward phục hồi bộ lọc, cuộn và ref (không tự chạy command). `herdview/vendor/tavrix/code/components/text-field/index.tsx:72–88` phân biệt value có kiểm soát với text nội bộ; dùng query controlled của Picker, tên input cố định không chỉ placeholder. Nhận Enter sau compositionend; Esc xóa query/đóng theo tầng.

## 4. Bảng trạng thái

| Trạng thái | Explorer theo host | Picker và link không đủ đích |
|---|---|---|
| loading | Giữ hàng host, loader ở nhánh đang đối chiếu; mở nhánh khác, không chọn pane chưa xác nhận. | Giữ query và chiều cao kết quả; cho hủy chờ; không tự chọn lúc host đầu trả lời. |
| empty | Không có pane đã xác nhận: mở Kết nối hoặc bỏ lọc; pin hỏng hiện kèm đích chứ không đổi host. | Không khớp: bỏ lọc, sửa tên hoặc xem host; không chạy mục gần nhất. |
| error | Nhánh lỗi kèm nguyên nhân và đọc lại đúng host; các nhánh tốt vẫn dùng. | Link sai định dạng hoặc pane mất: chọn lại trong Picker; không mở key cùng tên. |
| offline | Cache kèm mốc cuối; cho xem metadata, chỉ mở lại sau inventory mới. | Hiện ứng viên cũ có giờ và cách kết nối; không dùng kết quả cũ để tự phân giải. |
| readAct | read/act đều duyệt cây; nhóm Cần bạn cho mở xem ở read, không có lệnh ghi. | read chỉ thấy tác vụ điều hướng; act chỉ thấy tác vụ đủ capability và vẫn xác nhận ở nơi thực hiện. |
| expiry | Shell chặn xem dữ liệu riêng; không coi cây rỗng. | Hủy điều hướng đang chờ; cửa sổ mới cần xác nhận lại ref. |

## 5. Component viết mới

Không. Resolver là hàm thuần dùng chung (link/notice/palette/Back): nhận target có hoặc thiếu host và snapshot các host → resolved / ambiguous / pending / missing. Chỉ controller thực hiện đổi view, sau lần kiểm lại ngay khi chọn. Test bảng gồm hai ID giống, host biến mất khi nhấn Enter, link escape lỗi, legacy pin không có host; tuyệt đối không di trú pin/nháp sang host đầu tiên.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.find.choose | Pane này có thể thuộc nhiều host. Hãy chọn đích. | This pane may belong to several hosts. Choose a target. |
| ux.find.confirming | Đang đối chiếu danh sách pane… | Checking pane inventories… |
| ux.find.missing | Không tìm thấy pane ở {host}. | Pane not found on {host}. |
| ux.find.cached | {host} · bản ghi lúc {time} | {host} · last seen at {time} |
| ux.find.badLink | Link không xác định được đích. | This link does not identify a target. |
| ux.find.pickAgain | Chọn đích khác | Choose another target |

Dùng lại tên nhóm Explorer/palette và khoá Đích của Shell. Không đọc to cả cây mỗi lần lọc; chỉ số kết quả khi người dùng dừng gõ.

## 7. Phone 390 px

Cần bạn trước pin/gần đây; Picker chiếm sheet, Đích không biến mất sau bàn phím. Mỗi hàng cả nhãn là vùng 44×44, nút gập riêng không lồng nút. Mũi tên duyệt, trái/phải gập cây, Enter chọn, Back/Esc trả focus về hàng hoặc trigger; nếu hàng mất, focus header nhóm. Không bắt drag hay hover để đọc ID.

## 8. Hiệu năng

Lazy Picker, lập chỉ mục sau inventory thay đổi theo host (không theo log pane), cây phẳng chỉ render hàng nhìn thấy + overscan; aria-level/setsize phản ánh tập thật. Không socket/poll mới; `prefers-reduced-motion` bỏ lướt highlight. §4: 1/4 host, 50/1 000 pane, INP p75 ≤200 ms; mở/đóng 20 lần về trong +5 MiB sau GC.

## 9. Quyết định cần chủ repo chốt

- D01: Chốt cú pháp fragment, xử lý link/pin cũ không host, khôi phục Back bằng ref; không tự nối host chưa chọn.
- D04: Duyệt sheet Explorer và ưu tiên Cần bạn trên 390 px, không lấy hàng từ terminal.
- D07: Căn cứ trực tiếp free; không thêm thư viện ảo hóa trước khi trace chứng minh cần.

## 10. Cổng nghiệm thu UI

Firefox `palette`, `fleet`, `roster`, `ux-views`, `fit` trong `herdview/test/ui/manifest.json`; thêm ma trận link mới/cũ, click notice khi host biến mất và Back sau split. Kiểm cây accessibility: roving focus, tên host trong từng kết quả, Enter trong IME không mở hàng. Ảnh fixture 1440×900, 390×844, 360 px, landscape, 200% hai theme; chữ ≥4,5:1, focus ≥3:1. Frame-diff: gập rail/đóng sheet không đổi style hoặc focus điều khiển của pane.
