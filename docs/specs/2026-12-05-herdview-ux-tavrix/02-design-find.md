# Tìm — một pane có thể trùng tên nhưng không trùng đích

## 1. Mục tiêu và việc của người vận hành

Tìm lại pane qua cây, pin, gần đây, Cần bạn, palette, thông báo hoặc Back. Với hai host cùng có `tui:w1:p1`, sáu đường vào đều mở đúng cặp host/key hoặc yêu cầu người dùng chọn. Không mở host đầu tiên để “thử”. Không có lệnh ghi nào khi điều hướng.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-phone`.
- `herdview/src/components/CommandPalette.tsx:155–175` đã có item ghép host/key, tên đọc cho SR và callback mang host; `herdview/src/components/explorer/MachineExplorer.tsx:39–63` đã có kiểm pane của host. Nhưng `herdview/src/lib/client/back-layers.ts:479–491` dò host theo thứ tự. Mô hình cần dùng con đường có host ở mọi entry, kể cả lịch sử trình duyệt.

## 3. Màn và bề mặt đích

### 3.1 Explorer theo host
- Tavrix: `components/tree-view`, `components/breadcrumb`, `components/hover-card`, `components/context-menu`, `components/skeleton`, `components/icon-button`, `components/badge`, `components/separator`
- Kit: `Row`, `RowAction`, `SectionHeader`, `Menu`, `Sheet`, `ContextMenu`, `Peek`, `StatusPill`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/explorer/MachineExplorer.tsx:39–63`, `herdview/src/lib/client/hosts.ts:45–50`.
- Bố cục: `SectionHeader`, `Sheet`, `components/separator`
- Điều hướng: `Menu`, `ContextMenu`, `components/context-menu`, `components/breadcrumb`, `RowAction`, `components/icon-button`
- Hiển thị: `Row`, `components/tree-view`, `Peek`, `components/hover-card`
- Nhập liệu: không cần: pin và mở nhánh không nhập văn bản, tìm từ khóa ở Picker.
- Phản hồi: `Loading`, `components/skeleton`, `StatusPill`, `components/badge`, `Empty`, `ErrorState`
- Xác nhận: không cần: ghim là tùy chọn thiết bị; mở pane chỉ quan sát.

```
1440×900                                390×844
[Explorer | host W > tab > P][pane]      [Đích] → [sheet Explorer]
[Cần bạn · Ghim · Gần đây]               [Cần bạn / Ghim / Gần đây]
[H1 mở; H2 gập]                         [mở 1 nhánh] → [pane]
```
Cùng một PaneRef cho cả ba nhóm, khác thứ tự (chờ từ lâu nhất, thứ tự pin, mở gần nhất). Không dùng vị trí danh sách làm key; tên hiển thị trùng thì thêm workspace + hậu tố ID. Thao tác ghim là tùy chọn thiết bị, không ghi vào host. `herdview/vendor/tavrix/code/components/tree-view/index.tsx:223–238` cung cấp level/position và một tab stop; `herdview/vendor/tavrix/code/components/tree-view/index.tsx:282–288` giữ con nhánh đã xem. Mượn mô hình bàn phím, không nhập nguyên cây giữ mọi nhánh; giữ focus tại cha khi gập.

### 3.2 Picker và link không đủ đích
- Tavrix: `components/text-field`, `components/command-menu`, `components/combobox`, `components/filter-menu`, `components/toggle-group`, `components/popover`, `components/dialog`, `components/kbd`, `components/empty-state`
- Kit: `Picker`, `Dialog`, `Sheet`, `Empty`, `ErrorState`, `Loading`, `Peek`, `FilterMenu`, `ToggleGroup`
- Mới: —
- Nguồn: `herdview/src/components/CommandPalette.tsx:155–175,265–281`, `herdview/src/lib/client/back-layers.ts:479–491`.
- Bố cục: `Dialog`, `components/dialog`, `Sheet`
- Điều hướng: `Picker`, `components/command-menu`, `components/kbd`
- Hiển thị: `Peek`, `components/popover`
- Nhập liệu: `FilterMenu`, `ToggleGroup`, `components/text-field`, `components/combobox`, `components/filter-menu`, `components/toggle-group`
- Phản hồi: `Loading`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: không cần: chọn đích mơ hồ là điều hướng; hành động ghi luôn do màn đích hỏi.

```
1440×900                                390×844
[Mod+K: từ khóa / #pane]                 [Tìm pane________________]
[kết quả: host › workspace › pane]       [H1 · W · P  read          ]
[Back về đúng bộ lọc và hàng cũ]         [H2 · W · P  act           ]
```
Đề xuất link phiên bản mới `#host=<encodedHostId>&pane=<encodedPaneKey>` trong fragment; encode từng giá trị, parse đúng một lần, từ chối thiếu/trùng trường hoặc ID lạ. Không token, scope cấp quyền hay lệnh trong URL. HostId cloud hiện ghép Gate và deviceId (`herdview/src/lib/client/hosts.ts:52–55`): link này tiết lộ định danh, không chứa credential và chỉ có nghĩa ở fleet đã biết. Khi chép ra ngoài phải cho xem host sắp chia sẻ; thiết bị khác không biết ID thì chỉ cho chọn host thủ công, không tự ghép/kết nối. Link đủ đích chỉ tìm trong host chỉ định và inventory current. Link cũ chỉ tự mở khi tập host liên quan đã xác nhận đầy đủ và đúng một ứng viên; nhiều ứng viên, host offline chưa loại trừ được, hoặc chưa biết đủ → Picker chủ động. Không có kết quả → giữ query, mở danh sách host, không tự thay đích. Khi chọn, replace link cũ bằng link có host; Back/Forward phục hồi bộ lọc, cuộn và ref (không tự chạy command). `herdview/vendor/tavrix/code/components/text-field/index.tsx:72–88` phân biệt value có kiểm soát với text nội bộ; dùng query controlled của Picker, tên input cố định không chỉ placeholder. Nhận Enter sau compositionend; Esc xóa query/đóng theo tầng.

Tìm không dấu chỉ mở rộng **tên hiển thị** (kể cả quy đổi `đ` ở lớp tiếng Việt), không normalize ID, SHA hay ref để dispatch. Mượn NFD/bỏ marks của `herdview/vendor/tavrix/code/components/combobox/index.tsx:24`; đánh dấu từ khớp rõ, Tab tới nhóm lọc scope/backend, Esc đóng popover trước Picker. Chọn bộ lọc không tự set host của hành động.

### 3.3 Tìm mốc Git và kiểm chứng
- Tavrix: `components/date-picker`, `components/pagination`, `components/button`
- Kit: `SectionHeader`, `Row`, `DayField`, `RowAction`, `Sheet`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/lib/protocol/git.ts:148–184`, `herdview/src/lib/protocol/git.ts:267–277`, `herdview/src/lib/protocol/subagents.ts:284–313`.
- Bố cục: `SectionHeader`, `Sheet`
- Điều hướng: `components/pagination`, `RowAction`, `components/button`
- Hiển thị: `Row`
- Nhập liệu: `DayField`, `components/date-picker`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: không cần: tìm và mở SHA chỉ đọc; không checkout khi chọn.

```
1440×900                                  390×844
[Đích repo][mốc ngày ▾][loại nguồn]      [Đích][Bộ lọc ▾]
[ngày/nguồn/SHA/subject] [trước · sau]   [các mốc] [Trước] [Tiếp]
```
Git: đọc `git.log` đúng worktree, dùng `skip/limit` và một mục nhìn trước, không đặt total giả; list giới hạn tối đa 50 kết quả hiển thị/lần. Lọc ngày áp dụng trên dữ liệu đã nạp, hiển thị phạm vi đã quét và giữ nút Tiếp kể cả kết quả lọc rỗng; không tuyên bố tìm toàn repo. Ngày theo locale/múi giờ hiện ở bộ lọc, cắt theo ngày địa phương; `herdview/vendor/tavrix/code/components/pagination/index.tsx:54–59` tách total và pageCount nhưng mặc định chỉ một trang khi thiếu cả hai; recipe Pager hiện yêu cầu total (`herdview/src/components/kit/insights/Everyday.tsx:93–100`). Mượn Prev/Next bằng RowAction và `hasNext` thực, không cấp tổng giả. HEAD đổi giữa hai lần tra thì bỏ cursor theo offset, giữ filter và yêu cầu nạp lại. `agents.history` là lịch sử worker giới hạn, event thiếu request ID chỉ mở ngữ cảnh worker; tra mốc verify đã ràng buộc ở Bằng chứng nếu có contract D10. Request dài/quá giới hạn không tự tải hàng loạt.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 3 | Qua trang lịch sử khi tổng Git chưa biết vẫn cần nút thật. | Tắt Tiếp chỉ khi không có mục nhìn trước. |
| icon-button | dùng | 1 | Hàng có action phụ xem đích không lồng trong nút mở pane. | Label host/pane và 44×44. |
| tooltip | không | 1 | Tên host dài cần đọc trên touch và SR, không hover-only. | Peek có trigger, phone xem chi tiết. |
| kbd | dùng | 2 | Nhắc Mod+K và phím chọn mà không tự mở đích. | Glyph ngoài tên truy cập. |
| separator | dùng | 1 | Ngăn Ghim/Gần đây khỏi cây runtime dễ lẫn. | Vạch trang trí và heading nhóm. |
| skeleton | dùng | 1 | Host tải bất đồng bộ; giữ chiều cao hàng hiện có. | Một Loading mỗi nhánh, không loader toàn fleet. |
| spinner | không | 3 | Quét nhiều trang Git không phải việc tự chờ vô hạn. | Nạp một trang theo yêu cầu, có hủy chờ. |
| empty-state | dùng | 2 | Không khớp sau filter khác lookup chưa phân giải. | Giữ query, một CTA chọn host hoặc bỏ lọc. |
| card | không | 1 | 1 000 pane cần hàng ảo hóa, không lưới card phá focus. | Tree/Row. |
| badge | dùng | 1 | Cached/stale và scope dùng chữ để nhận biết nhà cung cấp. | Không biến badge thành nút cấp act. |
| dialog | dùng | 2 | Picker modal cần focus input và trả về entry. | Dùng Dialog kit, một lớp Back. |
| popover | dùng | 2 | Xem đầy đủ Đích một kết quả mà không chọn nó. | Peek có touch fallback. |
| dropdown-menu | không | 2 | Cùng một menu cho nhóm kết quả sẽ cạnh tranh phím mũi tên của Picker. | FilterMenu theo nhóm riêng. |
| context-menu | dùng | 1 | Ghim/mở xem trên node bằng bàn phím. | Cùng menu qua nút 44×44. |
| switch | không | 2 | Scope là dữ liệu lọc, không thể bật từ kết quả. | ToggleGroup điều khiển bộ lọc, không quyền. |
| checkbox | không | 1 | Cây chọn đúng một pane, không có lệnh hàng loạt. | Roving focus. |
| avatar | không | 1 | Avatar không phân biệt host trùng tên. | Breadcrumb và ID. |
| breadcrumb | dùng | 1 | Đường đi host/workspace/pane hiển thị rõ trước mở. | Chuỗi đầy đủ trong sheet. |
| date-picker | dùng | 3 | `git.log` có timestamp commit thật. | Dùng locale và ghi giờ phạm vi đã nạp. |
| pagination | dùng | 3 | `git.log` nhận `skip/limit`; tổng có thể chưa biết. | Prev/Next, không ép total 0. |
| combobox | dùng | 2 | Danh sách pane thật đã có query có dấu. | Chỉ mượn normalizer tên vào Picker, không mount demo. |
| command-menu | dùng | 2 | Palette có group host/cache thực để quyết định trong onRun. | Bỏ nhóm mẫu; phân giải theo ID chính xác. |
| date-range-picker | không | 3 | RPC Git không nhận from/to; demo chọn range dễ giả vờ tìm trọn repo. | Ngày đơn lọc phần đã nạp, ghi phạm vi. |
| hover-card | dùng | 1 | Cần metadata host/workspace trước mở pane. | Peek bàn phím hoặc sheet, không đọc terminal. |
| agent-finder | không | 2 | Copy ID trần mất host và kết quả Files có act khác. | Picker giữ ref ghép, không tìm Files read. |
| reasoning-summary | không | 3 | Tra SHA/mốc không cần và không có quyền lấy suy luận worker. | Chỉ dữ liệu mốc đã lọc. |
| filter-menu | dùng | 2 | Host/scope/status là ba nhóm lọc, không phải điều hướng đích. | Query controlled; giữ khi Back. |
| tree-view | dùng | 1 | Dữ liệu Explorer đã gắn host và pane key. | Mượn treeitem keyboard, chỉ mount nhánh nhìn thấy. |
| toggle-group | dùng | 2 | Chuyển nhanh scope lọc ở Picker, độc lập quyền thực. | Controlled, reset không gửi lệnh. |
| text-field | dùng | 2 | Nhập query VI, không submit lúc composition. | Giữ giá trị khi lỗi link. |

## 4. Bảng trạng thái

| Trạng thái | Explorer theo host | Picker và link không đủ đích | Tìm mốc Git và kiểm chứng |
|---|---|---|---|
| loading | Giữ hàng host, loader ở nhánh đang đối chiếu; mở nhánh khác, không chọn pane chưa xác nhận. | Giữ query và chiều cao kết quả; cho hủy chờ; không tự chọn lúc host đầu trả lời. | Giữ trang đúng repo, vô hiệu mở kết quả chưa đối chiếu. |
| empty | Không có pane đã xác nhận: mở Kết nối hoặc bỏ lọc; pin hỏng hiện kèm đích chứ không đổi host. | Không khớp: bỏ lọc, sửa tên hoặc xem host; không chạy mục gần nhất. | Trang không khớp ngày: xóa lọc hoặc tiếp tục đọc; không tuyên bố repo rỗng. |
| error | Nhánh lỗi kèm nguyên nhân và đọc lại đúng host; các nhánh tốt vẫn dùng. | Link sai định dạng hoặc pane mất: chọn lại trong Picker; không mở key cùng tên. | Nêu repo/nguồn lỗi; thử lại trang, không đổi ref. |
| offline | Cache kèm mốc cuối; cho xem metadata, chỉ mở lại sau inventory mới. | Hiện ứng viên cũ có giờ và cách kết nối; không dùng kết quả cũ để tự phân giải. | Cho xem mốc cũ kèm giờ; cần online để đọc SHA mới. |
| readAct | read/act đều duyệt cây; nhóm Cần bạn cho mở xem ở read, không có lệnh ghi. | read chỉ thấy tác vụ điều hướng; act chỉ thấy tác vụ đủ capability và vẫn xác nhận ở nơi thực hiện. | Hai quyền chỉ tra cứu; không checkout, chạy verify hay sửa phán quyết. |
| expiry | Shell chặn xem dữ liệu riêng; không coi cây rỗng. | Hủy điều hướng đang chờ; cửa sổ mới cần xác nhận lại ref. | Xóa trang cache thuộc cửa sổ, không giữ query repo trong link. |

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
| ux.find.scan | Chỉ tìm trong các trang đã đọc ({n}). | Searching loaded pages only ({n}). |
| ux.find.dateAt | Ngày tại {zone} | Date in {zone} |
| ux.find.noPageMatch | Trang này không có mốc khớp. | No matching events on this page. |

Dùng lại tên nhóm Explorer/palette và khoá Đích của Shell. Không đọc to cả cây mỗi lần lọc; chỉ số kết quả khi người dùng dừng gõ.

## 7. Phone 390 px

Cần bạn trước pin/gần đây; Picker chiếm sheet, Đích không biến mất sau bàn phím. Mỗi hàng cả nhãn là vùng 44×44, nút gập riêng không lồng nút. Mũi tên duyệt, trái/phải gập cây, Enter chọn, Back/Esc trả focus về hàng hoặc trigger; nếu hàng mất, focus header nhóm. Không bắt drag hay hover để đọc ID.

## 8. Hiệu năng

Lazy Picker, lập chỉ mục sau inventory thay đổi theo host (không theo log pane), cây phẳng chỉ render hàng nhìn thấy + overscan; aria-level/setsize phản ánh tập thật. Không socket/poll mới; `prefers-reduced-motion` bỏ lướt highlight. §4: 1/4 host, 50/1 000 pane, INP p75 ≤200 ms; mở/đóng 20 lần về trong +5 MiB sau GC.

## 9. Quyết định cần chủ repo chốt

- D01: Chốt cú pháp fragment, xử lý link/pin cũ không host, khôi phục Back bằng ref; không tự nối host chưa chọn.
- D04: Duyệt sheet Explorer và ưu tiên Cần bạn trên 390 px, không lấy hàng từ terminal.
- D07: `components/command-menu` và `components/combobox` là căn cứ pro; dùng Picker và bộ lọc tên viết độc lập nếu thiếu quyền. Không thêm thư viện ảo hóa trước khi trace chứng minh cần.

## 10. Cổng nghiệm thu UI

Firefox `palette`, `fleet`, `roster`, `ux-views`, `fit` trong `herdview/test/ui/manifest.json`; thêm ma trận link mới/cũ, click notice khi host biến mất và Back sau split. Kiểm cây accessibility: roving focus, tên host trong từng kết quả, Enter trong IME không mở hàng. Ảnh fixture 1440×900, 390×844, 360 px, landscape, 200% hai theme; chữ ≥4,5:1, focus ≥3:1. Frame-diff: gập rail/đóng sheet không đổi style hoặc focus điều khiển của pane.
