# Vận hành — tách host, backend, máy SSH và cửa sổ

## 1. Mục tiêu và việc của người vận hành

Khi một máy không phản hồi, biết mất kết nối **ở lớp nào** và vẫn dùng được host còn lại. Với 2 host trong fleet, 0 máy hc, 1 máy SSH đã lưu: hiển thị ba số với ba mẫu số khác nhau, không gợi ý “thêm máy” để chữa một host đang online. Hạn cửa sổ hiện đúng ở 10, 1, 0 phút dù một host vẫn online.

## 2. Hôm nay

- Chẩn đoán: `P1-máy`, `P1-hết-hạn`, `P0-đích`.
- `herdview/src/components/MachinesView.tsx:100–112` dùng chung nguồn Explorer, thêm Gate roster rồi đếm host online. `herdview/src/lib/client/insights-map.ts:347–354` đếm machines từ mảng runtime; `herdview/src/lib/client/insights-map.ts:416–426` có khuyến nghị thêm máy khi số đó là 0. `herdview/src/components/machines/HerdrMachinesSection.tsx:98–116` chỉ kê máy SSH và cho copy lệnh, **không** có nút mở terminal web. `herdview/src/lib/client/hosts.ts:158–170` cho biết dùng trạng thái host đã xử lý ngưỡng offline, không đếm timer mới.

## 3. Màn và bề mặt đích

### 3.1 Sổ máy phân lớp
- Tavrix: `components/badge`
- Kit: `Row`, `StatusPill`, `SectionHeader`, `FilterMenu`, `Empty`
- Mới: —

```
1440×900                                     390×844
[Host đã kết nối n/N][máy hc n][SSH n]       [Host n/N] [lọc ▾]
[host | Gate | adapter | hc/TUI | mốc]       [H1 · online · mốc]
[nhóm hc dưới host] [SSH dưới TUI]           [H2 · bản cũ] → [các lớp]
```
Một hàng mỗi hostId (local hay Gate), trạng thái adapter lấy từ host.state; room **presence ở Gate** không chứng minh adapter/backend đã bắt tay. Hiện nguồn và thời điểm cho cả hai. `n/N` chỉ dùng khi mẫu số xác nhận, nếu thiếu nói rõ chưa biết. Phân nhóm runtime hc thuộc host và máy SSH Herdr đã lưu thuộc backend TUI; không cộng số SSH vào fleet, không lấy số lượng pane làm số agent online. Nếu roster dở dang ghi số host đã trả và số chưa xác nhận, không khẳng định tổng. `herdview/vendor/tavrix/code/components/badge/index.tsx:36–45` bỏ count không hữu hạn; dùng text “chưa xác nhận”, không truyền 0 làm fallback. Không dùng màu đơn độc.

### 3.2 Chi tiết host và cửa sổ đang xem
- Tavrix: `components/profile-menu`
- Kit: `HostMenu`, `Sheet`, `Row`, `ConfirmDialog`, `StatusPill`
- Mới: —

```
1440×900                                     390×844
[List host][H · Gate/bridge · scope]          [H · scope][Lần xác nhận]
           [inventory hc/TUI, SSH, pane]     [Gate / adapter / backends]
[banner riêng: cửa sổ · hạn / bước sau]      [Cửa sổ đang xem · hạn]
```
Menu thao tác **gắn với host của hàng**; bật/tắt hiển thị tại thiết bị, đọc lại host này, xem các pane, copy lệnh TUI cho máy SSH có nhãn đúng. Chỉ nhóm hc của host đó có quản lý máy khi được phép; không thêm SSH web. `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:11–18` item có id/action; `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:104–115` bấm mới onSelect. Dùng ID ổn định, không dispatch theo vị trí (danh sách có thể đổi khi reconnect). Chi tiết cửa sổ là thông tin **origin đang xem**, không phải TTL của host đang chọn: local không áp dụng, deadline chưa biết nói chưa biết, ≤10 phút warn, ≤1 phút urgent, ≤0 khóa. 401 khi chưa đến hạn → cần đăng nhập lại cho thời gian còn; 410/deadline đã qua → xin cửa sổ mới. Không revoke device khi cửa sổ hết hạn. Bộ đọc hiện trả null cho nhiều loại lỗi (`herdview/src/lib/client/session-expiry.ts:44–51`); policy D06 cần phân biệt local/unauthenticated/expired/unreachable ở biên đọc, không diễn giải null là 410.

## 4. Bảng trạng thái

| Trạng thái | Sổ máy phân lớp | Chi tiết host và cửa sổ đang xem |
|---|---|---|
| loading | Giữ slot từng loại và ghi đang đối chiếu; các host đã trả độc lập, chưa hiện tổng 0. | Giữ header host, lấy scope từ hello; chỉ xem nguồn đã biết, không lộ action khi chưa xác nhận. |
| empty | Inventory current nhưng hc không có máy: nói riêng cho hc; host/pane TUI vẫn dùng. Chưa ghép host thì mở Kết nối. | Không có SSH đã lưu hoặc không hỗ trợ liệt kê là hai trạng thái khác nhau; giải thích, về danh sách host. |
| error | Sai Gate roster không xóa hàng local; chỉ lỗi ở lớp đó và đọc lại, không reset toàn fleet. | Lỗi backend ghi tên backend + thời điểm; xem nguồn khác, không đề xuất gia hạn Gate để chữa lỗi backend. |
| offline | Host A có last-confirmed, không ghi; host B current vẫn mở pane và vận hành độc lập. | A có bản gần nhất kèm giờ; mở metadata hoặc retry kết nối A. Không có read/write RPC máy cho đến inventory mới. |
| readAct | read thấy số và nguồn; không thêm/xóa/đổi tên máy. act thấy quản lý hc đúng host nếu capability hiện hành. | read xem path/scope và copy hướng dẫn SSH, không chạy lệnh. act chỉ thao tác đã hỗ trợ, xóa/quên có xác nhận nơi ảnh hưởng. |
| expiry | Cửa sổ này khóa mọi host; không đổi tất cả hàng thành mất kết nối, không coi đó là revoke. | 10/1 báo hạn origin, 0 che chi tiết và giữ hướng dẫn xin cửa sổ mới; không có nút tự gia hạn. |

## 5. Component viết mới

Không. Dùng cùng một projection có loại nguồn/ID/lastConfirmedAt cho Row của Explorer, Machines và số liệu Insights. Chi tiết đọc từ cache *của host ấy*; hồi đáp muộn từ A không cập nhật B. Banner dùng policy Shell; clock chỉ dựa deadline cửa sổ cuối cùng biết được, không lấy giờ từ Gate presence.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.ops.hosts | Host kết nối: {online}/{known} | Connected hosts: {online}/{known} |
| ux.ops.partial | {n} host chưa xác nhận | {n} hosts not yet confirmed |
| ux.ops.core | Máy herdr-core trên {host} | herdr-core machines on {host} |
| ux.ops.ssh | Máy SSH do Herdr lưu | SSH machines saved in Herdr |
| ux.ops.presence | Trạng thái room tại Gate | Room presence at the Gate |
| ux.ops.inventory | Inventory của {backend} lúc {time} | {backend} inventory at {time} |
| ux.ops.sshCopy | Chép lệnh để mở trong Herdr TUI | Copy command to open in Herdr TUI |
| ux.ops.window | Cửa sổ HTTPS đang xem | Current HTTPS window |
| ux.ops.signIn | Đăng nhập lại cho thời gian còn lại | Sign in again for the remaining time |

Cảnh báo/hết hạn, quyền read và giờ xác nhận dùng cùng khóa của Shell. Không quảng cáo phân biệt relay/direct nếu nguồn không cung cấp (`herdview/src/components/machines/ConnectionLine.tsx:11–17`).

## 7. Phone 390 px

Giữ tên host, trạng thái, scope và giờ; backend, SSH và lựa chọn quản lý vào sheet rõ tên. Chạm 44×44, không ép bảng rộng kéo ngang để tìm lỗi; đọc thứ tự host → lớp → lý do → bước tiếp. Esc/Back về đúng host; nếu hàng bị bỏ thì về tiêu đề nhóm, không chọn ngẫu nhiên.

## 8. Hiệu năng

Lazy Machines và chi tiết; dùng subscription fleet hiện có, không socket/poll mới mỗi host/pane. Dùng host.state thay vì dựng timer 45 s trong từng hàng. Đồng hồ deadline của Shell; `prefers-reduced-motion` bỏ nháy các badge. §4: INP p75 ≤200 ms ở 4 host/1 000 pane, log pane không render lại bảng nếu metadata không đổi.

## 9. Quyết định cần chủ repo chốt

- D05: Chốt tên và mẫu số ba lớp; bỏ gợi ý thêm máy chỉ vì fleet hc rỗng; SSH web tiếp tục chỉ liệt kê/copy.
- D06: Phân biệt deadline, lỗi xác thực và host offline; giữ cửa sổ độc lập với quyền thiết bị Gate.
- D07: Căn cứ trực tiếp free, không thêm backend/SDK quản lý máy, không sửa frame terminal.

## 10. Cổng nghiệm thu UI

Firefox `s6-machines`, `s6c-machines`, `herdr-machines`, `fleet`, `share`, `feedback`, `fit` trong `herdview/test/ui/manifest.json`. Fixture A rớt, B vẫn act; 10:01/10:00/01:00/00:00, local/401/410 và resume tab lúc quá hạn. Cây accessibility đọc nguồn và đơn vị, chỉ act có nút quản lý; 44×44, chữ ≥4,5:1/focus ≥3:1. Ảnh 1440×900, 390×844, landscape, 200%, che ID nhạy cảm; frame-diff khi chuyển về pane B.
