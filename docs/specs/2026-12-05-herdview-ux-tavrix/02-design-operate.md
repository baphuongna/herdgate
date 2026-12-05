# Vận hành — tách host, backend, máy SSH và cửa sổ

## 1. Mục tiêu và việc của người vận hành

Khi một máy không phản hồi, biết mất kết nối **ở lớp nào** và vẫn dùng được host còn lại. Với 2 host trong fleet, 0 máy hc, 1 máy SSH đã lưu: hiển thị ba số với ba mẫu số khác nhau, không gợi ý “thêm máy” để chữa một host đang online. Hạn cửa sổ hiện đúng ở 10, 1, 0 phút dù một host vẫn online.

## 2. Hôm nay

- Chẩn đoán: `P1-máy`, `P1-hết-hạn`, `P0-đích`.
- `herdview/src/components/MachinesView.tsx:100–112` dùng chung nguồn Explorer, thêm Gate roster rồi đếm host online. `herdview/src/lib/client/insights-map.ts:347–354` đếm machines từ mảng runtime; `herdview/src/lib/client/insights-map.ts:416–426` có khuyến nghị thêm máy khi số đó là 0. `herdview/src/components/machines/HerdrMachinesSection.tsx:98–116` chỉ kê máy SSH và cho copy lệnh, **không** có nút mở terminal web. `herdview/src/lib/client/hosts.ts:158–170` cho biết dùng trạng thái host đã xử lý ngưỡng offline, không đếm timer mới.

## 3. Màn và bề mặt đích

### 3.1 Sổ máy phân lớp
- Tavrix: `components/badge`, `components/stat-card`, `components/data-table`, `components/filter-menu`, `components/skeleton`, `components/empty-state`, `components/dialog`
- Kit: `Row`, `StatusPill`, `StatCard`, `SectionHeader`, `FilterMenu`, `ConfirmDialog`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/MachinesView.tsx:100–112,154–197`, `herdview/src/components/machines/HerdrMachinesSection.tsx:98–116`.
- Bố cục: `SectionHeader`, `components/data-table`
- Điều hướng: `Row`
- Hiển thị: `StatCard`, `components/stat-card`, `StatusPill`, `components/badge`
- Nhập liệu: `FilterMenu`, `components/filter-menu`
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`

```
1440×900                                     390×844
[Host đã kết nối n/N][máy hc n][SSH n]       [Host n/N] [lọc ▾]
[host | Gate | adapter | hc/TUI | mốc]       [H1 · online · mốc]
[nhóm hc dưới host] [SSH dưới TUI]           [H2 · bản cũ] → [các lớp]
```
Một hàng mỗi hostId (local hay Gate), trạng thái adapter lấy từ host.state; room **presence ở Gate** không chứng minh adapter/backend đã bắt tay. Hiện nguồn và thời điểm cho cả hai. `n/N` chỉ dùng khi mẫu số xác nhận, nếu thiếu nói rõ chưa biết. Phân nhóm runtime hc thuộc host và máy SSH Herdr đã lưu thuộc backend TUI; không cộng số SSH vào fleet, không lấy số lượng pane làm số agent online. Nếu roster dở dang ghi số host đã trả và số chưa xác nhận, không khẳng định tổng. `herdview/vendor/tavrix/code/components/badge/index.tsx:36–45` bỏ count không hữu hạn; dùng text “chưa xác nhận”, không truyền 0 làm fallback. Không dùng màu đơn độc. Mượn cột/row của DataTable nhưng nguồn là snapshot theo host và **không editable** (`herdview/vendor/tavrix/code/components/data-table/index.tsx:33–47` mặc định editable). Dùng bảng semantic tĩnh trên desktop và Row trên phone, không dùng undo/selection vendor thay quyền. Confirm xóa máy hc/quên binding ở nơi được cấp, dùng đúng ID của hàng, không áp cho SSH TUI.

### 3.2 Chi tiết host và cửa sổ đang xem
- Tavrix: `components/profile-menu`, `components/run-window`, `components/badge`, `components/card`, `components/button`, `components/separator`
- Kit: `HostMenu`, `Sheet`, `Row`, `RowAction`, `ConfirmDialog`, `StatusPill`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/lib/client/session-expiry.ts:6–32,44–51`, `herdview/server/operator.ts:99,123–129,141–151`, `herdview/src/components/machines/ConnectionLine.tsx:33–46`.
- Bố cục: `Sheet`, `components/card`, `components/separator`
- Điều hướng: `HostMenu`, `components/profile-menu`, `Row`, `RowAction`
- Hiển thị: `components/run-window`, `StatusPill`, `components/badge`
- Nhập liệu: không cần: deadline của origin là dữ liệu cố định, không có trường kéo/đổi giờ.
- Phản hồi: `Loading`, `Empty`, `ErrorState`, `StatusPill`
- Xác nhận: `ConfirmDialog`, `components/button`

```
1440×900                                     390×844
[List host][H · Gate/bridge · scope]          [H · scope][Lần xác nhận]
           [inventory hc/TUI, SSH, pane]     [Gate / adapter / backends]
[banner riêng: cửa sổ · hạn / bước sau]      [Cửa sổ đang xem · hạn]
```
Menu thao tác **gắn với host của hàng**; bật/tắt hiển thị tại thiết bị, đọc lại host này, xem các pane, copy lệnh TUI cho máy SSH có nhãn đúng. Chỉ nhóm hc của host đó có quản lý máy khi được phép; không thêm SSH web. `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:11–18` item có id/action; `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:104–115` bấm mới onSelect. Dùng ID ổn định, không dispatch theo vị trí (danh sách có thể đổi khi reconnect). Chi tiết cửa sổ là thông tin **origin đang xem**, không phải TTL của host đang chọn: local không áp dụng, deadline chưa biết nói chưa biết, ≤10 phút warn, ≤1 phút urgent, ≤0 khóa. 401 khi chưa đến hạn → cần đăng nhập lại cho thời gian còn; 410/deadline đã qua → xin cửa sổ mới. Không revoke device khi cửa sổ hết hạn. Bộ đọc hiện trả null cho nhiều loại lỗi (`herdview/src/lib/client/session-expiry.ts:44–51`); policy D06 cần phân biệt local/unauthenticated/expired/unreachable ở biên đọc, không diễn giải null là 410.

Mượn nhãn giờ/độ dài từ `herdview/vendor/tavrix/code/components/run-window/index.tsx:9–25,39–51`, không dùng modulo đồng hồ làm giá trị thời điểm. API hiện chỉ cho expiry, không suy start để vẽ phần trăm hoặc trượt thời hạn. Hiện timestamp ISO quy đổi locale + múi giờ, nút Đăng nhập khi xác thực lỗi và còn hạn, lời hướng dẫn xin cửa mới khi hết. Đăng xuất có xác nhận tác động trong **cửa sổ này**; không Hủy Ghép hay revoke Gate.

### 3.3 Sức khoẻ fleet và chẩn đoán theo nguồn
- Tavrix: `components/latency-range`, `components/usage-meter`, `components/agent-queue`, `components/running-now`, `components/notification-stack`, `components/toaster`, `components/time-picker`, `components/switch`, `components/icon-button`, `components/dropdown-menu`
- Kit: `SectionHeader`, `Row`, `RowAction`, `Sheet`, `Menu`, `StatusPill`, `Notices`, `Toaster`, `TimeField`, `Switch`, `Loading`, `Empty`, `ErrorState`
- Mới: `FleetHealth`
- Nguồn: `herdview/src/components/MachinesView.tsx:126–144`, `herdview/src/lib/client/gateRoster.ts:32–35,139–145`, `herdview/src/components/settings/NotificationsSection.tsx:119–129`, `herdview/src/lib/client/insights-map.ts:347–354`.
- Bố cục: `SectionHeader`, `Sheet`
- Điều hướng: `RowAction`, `components/icon-button`, `Menu`, `components/dropdown-menu`
- Hiển thị: `FleetHealth`, `Row`, `components/latency-range`, `components/usage-meter`, `components/agent-queue`, `components/running-now`
- Nhập liệu: `TimeField`, `Switch`, `components/time-picker`, `components/switch`
- Phản hồi: `Loading`, `Empty`, `ErrorState`, `StatusPill`, `Notices`, `components/notification-stack`, `Toaster`, `components/toaster`
- Xác nhận: không cần: đọc lại nguồn và đặt giờ yên cục bộ không ghi host; quản lý máy ở 3.1.

```
1440×900                                     390×844
[host · Gate → adapter → hc/TUI]           [H · kết nối][Kiểm tra lại]
[lý do/mốc][việc đang chạy][chỉ số nếu có]  [từng lớp + mốc cuối]
[notice bền][giờ yên thiết bị]              [chỉ số / Giờ yên → sheet]
```
Đọc lại đúng host; lỗi Gate không biến mọi backend thành offline. Lát đầu chỉ hiện mốc roster/inventory, nhóm pane `working/blocked` theo snapshot current và trạng thái thông báo đã biết. Hàng hoạt động mở đọc, không pause/resume. Toaster chỉ báo kết quả đọc lại có người yêu cầu; mất kết nối bền ở notice, không tự mất bằng chứng. Giờ yên tái dùng pref hiện có trên thiết bị, có timezone người xem và xử lý qua nửa đêm; không đổi thời hạn host, read chỉ xem trong màn Vận hành.

D05 cần aggregate tuỳ chọn theo host / backend / source: `HealthSample{observedAt,windowMs,n,probeKind,p50Ms?,p95Ms?,quota?:{used,limit,unit},queue?:{kind,depth,bytes?}}`. Lấy từ vận chuyển/collector đã được cấp quyền, piggyback refresh hoặc đọc có chủ ý; không mở polling mới. Hiển thị độ trễ ghép/Gate riêng với round trip PTY; không hiện percentile khi thiếu N/cửa sổ hoặc sai đơn vị; đề xuất chỉ hiện p95 khi n ≥20 cho cùng probe/cửa sổ, không dùng p95 thế p50. Quota nullable khác unlimited do nguồn báo. Hàng đợi phải nói loại (transport bytes hay request), không suy concurrency, không cho cancel/promote. Mốc cuối và nguồn luôn nhìn thấy cả khi có biểu đồ.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Logout của cửa sổ cần nhãn đúng phạm vi. | Confirm, không revoke credential Gate. |
| icon-button | dùng | 3 | Kiểm tra lại từng host có CTA compact khi 390 px. | Tên kèm host, vùng chạm 44×44. |
| tooltip | không | 3 | Số mẫu và đơn vị không chỉ được thấy ở hover. | Label/tables, tooltip không là nguồn duy nhất. |
| kbd | không | 2 | Đăng xuất không cần phím tắt toàn app. | Tab tới CTA, focus Hủy. |
| separator | dùng | 2 | Phiên origin cần phân ranh khỏi host được chọn. | Heading và separator trang trí. |
| skeleton | dùng | 1 | Fleet có host trả sớm/muộn, chưa được đếm 0. | Placeholder riêng source chờ. |
| spinner | không | 3 | Host im lặng sau ngưỡng không phải tải vô hạn. | Dùng `host.state` và giờ cuối. |
| empty-state | dùng | 1 | hc rỗng không suy chưa từng ghép máy. | Empty kèm loại và bước tương ứng. |
| card | dùng | 2 | Hạn origin và backend presence phải là nhóm độc lập. | Card tĩnh, không time range chỉnh được. |
| badge | dùng | 1 | Hiện online/read/unknown bằng chữ. | Lấy đúng nguồn, không dựa chấm/0. |
| dialog | dùng | 1 | Xóa máy hc ảnh hưởng host thật và cần hỏi lại. | Chỉ act/current và đúng id; nguồn SSH read-only. |
| popover | không | 3 | Lỗi lớp nào cần giữ thấy cả khi cuộn, không giấu dưới popover. | Row/Sheet đọc mốc đầy đủ. |
| dropdown-menu | dùng | 3 | Kiểm tra host hoặc xem chẩn đoán là nhóm tác vụ riêng. | ID host ổn định, không có failover tự động. |
| context-menu | không | 1 | Kho dữ liệu fleet không cần click phải để tìm lỗi. | Table/Row có nút mở. |
| switch | dùng | 3 | Giờ yên có setting thật của thiết bị. | Không dùng để nâng scope hay đổi deadline. |
| checkbox | không | 1 | Không chọn xóa hàng loạt host/hc/SSH khác quyền. | Confirm từng đích. |
| avatar | không | 1 | Máy có thể cùng tên; avatar không phân biệt backend hoặc scope. | Nhãn lớp/runtime và ID. |
| time-picker | dùng | 3 | Pref giờ yên đã có giờ bắt đầu/kết thúc. | Hiển thị múi giờ của thiết bị, không dùng làm expiry. |
| toaster | dùng | 3 | Đọc lại bằng tay có kết quả ngắn từ Machines. | Dùng Toaster kit, reason dài/persistent ở hàng. |
| usage-meter | điều chỉnh | 3 | Không có quota/đơn vị thật trong HostSession hiện tại. | D05: HealthSample.quota{used,limit,unit,source}; không render default usage/upgrade. |
| agent-fleet | không | 1 | Cây workflow không phải tập host; đếm agents khác runtime. | Ba nhóm inventory thật, không cost. |
| agent-loop | không | 3 | FleetHealth không sở hữu lịch sử audit của loop. | Dẫn tới LoopStatus riêng ở Học. |
| agent-monitor | không | 3 | Watch health không cấp quyền Pause/Allow/Decline. | Liệt kê trạng thái nhóm hoạt động, mở đọc. |
| agent-queue | điều chỉnh | 3 | Số queue toàn trang không phải số host hay concurrency worker. | D05: HealthSample.queue{kind,depth,bytes,observedAt}, bỏ promote/cancel và pause. |
| agent-state-machine | không | 3 | Demo tăng pha khi onApprove, không có state subscription tương ứng. | Từng nguồn Gate/adapter/backend độc lập. |
| fallback-chain | không | 3 | Không tự thử một host khác khi lỗi phiên. | Nêu lớp lỗi và Retry đúng ref. |
| latency-range | điều chỉnh | 3 | Hiện roster có mốc nhận, không series percentile đáng tin. | D05: {probeKind,windowMs,n,p50Ms,p95Ms,source} theo host; không điền percentile thiếu. |
| root-cause-tree | không | 3 | Status partial không chứng minh nguyên nhân gốc. | Hiện lý do nguồn báo, không nhãn RCA confirmed. |
| run-window | dùng | 2 | Deadline từ endpoint thật, nhưng không có start hay quyền kéo. | Chỉ mượn nhãn giờ/nguồn, không slider hoặc modulo ngày. |
| running-now | dùng | 3 | Số pane working/blocked có snapshot xác nhận. | Mở pane đúng host; no pause/resume, không count stale. |
| stat-card | dùng | 1 | Machines đã có số host/đã nhớ tách mẫu số. | KPI ghi đơn vị và unknown, không CTA khi thiếu đích. |
| tool-access-map | không | 3 | Hello nói về backend, không có ma trận từng tool/user. | Scope readiness thật, không suy quyền tool. |
| data-table | dùng | 1 | Có row inventory đã lọc, cần cột host/backend/mốc. | Bảng chỉ đọc; bỏ edit/select cho hàng write. |
| notification-stack | dùng | 3 | Disconnected là cạnh real từ notifier. | Gộp theo host và mốc, dismiss không sửa trạng thái. |
| rate-limit-planner | không | 3 | Không có quyền thay quota hoặc dữ liệu dự phóng. | Nếu có quota chỉ xem aggregate, không slider. |
| agents | không | 1 | Roster agent mẫu không thể thay roster host/lớp. | MachinesTable hiện có. |
| mission-control | không | 3 | Gộp failed với waiting làm sai thống kê sự cố. | Nhóm health thật tách trạng thái. |
| filter-menu | dùng | 1 | Machines phân loại HC/TUI và layer host. | Bộ lọc chỉ đổi hiển thị, không chọn đích ghi. |
| profile-menu | dùng | 2 | Chi tiết host dùng danh tính Gate/bridge từ bản ghi, không frontend Account giả. | HostMenu chọn theo ID, tách kiểm tra và thông tin cửa sổ. |

## 4. Bảng trạng thái

| Trạng thái | Sổ máy phân lớp | Chi tiết host và cửa sổ đang xem | Sức khoẻ fleet và chẩn đoán theo nguồn |
|---|---|---|---|
| loading | Giữ slot mỗi loại; các host trả độc lập, chưa hiện tổng 0. | Giữ header host và hạn đã biết; chưa hello không có scope. | Giữ mốc đã có xem được; chưa ghi percentile hay quota. |
| empty | hc không có máy khác host chưa ghép; host/pane TUI vẫn dùng. | Local không có hạn; không hỗ trợ liệt kê SSH khác không có SSH đã lưu. | Thiếu nguồn telemetry không phải độ trễ 0; dùng trạng thái từng lớp. |
| error | Sai Gate roster không xóa hàng local; đọc lại đúng lớp. | Backend lỗi không đề nghị gia hạn Gate; 401 trước hạn dẫn login. | Nêu nguồn lỗi, đọc lại host này; không tự nối host khác. |
| offline | A có last-confirmed, không ghi; B current vẫn độc lập. | A có bản gần nhất, không read/write RPC máy tới inventory mới; origin có thể còn hạn. | Giữ mẫu cũ với giờ, không tính vào percentile hiện tại. |
| readAct | read chỉ xem; act mới quản lý hc đúng host/capability. | Cả hai xem path và hạn; logout tác động cửa sổ, không cấp/thu hồi quyền host. | Hai scope xem health; act chỉnh giờ yên cục bộ, không điều khiển queue. |
| expiry | Cửa sổ khóa mọi host, không coi đó là revoke hay rớt fleet. | 10/1 báo đúng origin; 0 che chi tiết và xin cửa mới. | Giữ lý do hết cửa sổ ngoài dữ liệu private, bỏ probe đến muộn. |

## 5. Component viết mới

Dùng cùng một projection có loại nguồn/ID/lastConfirmedAt cho Row của Explorer, Machines và số liệu Insights. Chi tiết đọc từ cache *của host ấy*; hồi đáp muộn từ A không cập nhật B. Banner dùng policy Shell; clock chỉ dựa deadline cửa sổ cuối cùng biết được, không lấy giờ từ Gate presence.

### FleetHealth
- Gốc: `components/latency-range` — `herdview/vendor/tavrix/code/components/latency-range/index.tsx:8–31,79–88` nhận p50/p95 nhưng có logic thay mốc thiếu. Không thay percentile thiếu bằng cái kia; bảng có n/scope và timestamp.
- Gốc: `components/usage-meter` — `herdview/vendor/tavrix/code/components/usage-meter/index.tsx:23–40,90–97` tách dùng/hạn/đơn vị nhưng có defaults. Không mount mẫu và không CTA quota.
- Gốc: `components/agent-queue` — `herdview/vendor/tavrix/code/components/agent-queue/index.tsx:372–394` gom hàng/đồng thời/callback; chỉ mượn nhãn nguồn và hàng quan sát, không cập nhật concurrency hay cancel.
- Props: `target: HostId`, `layers: readonly LayerObservation[]`, `samples: readonly HealthSample[] | null`, `availability: SourceState`, `onCheck?: (host: HostId) => void`. Required nếu không `?`; onCheck đọc đúng host.
- Trạng thái: đang đối chiếu; từng lớp current; một phần lỗi; không nguồn đo; mốc cũ; đang đọc lại
- A11y: tên lớp và nguồn rõ, bảng text cho chart, nút kiểm lại theo host và focus ổn định; không live mỗi sample
- i18n: `ux.ops.health`, `ux.ops.noSample`, `ux.ops.latency`, `ux.ops.quota`, `ux.ops.queue`
- Cỡ và test: 100–170 dòng UI; fixture A rớt/B còn, p50 thiếu/p95 có, quota unknown/unlimited, queue source khác và mẫu từ host trước.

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
| ux.ops.health | Sức khoẻ của {host} theo từng nguồn | Health of {host} by source |
| ux.ops.noSample | Chưa có mẫu đo từ nguồn này. | No measurements from this source. |
| ux.ops.latency | {kind} · {n} mẫu trong {period} | {kind} · {n} samples in {period} |
| ux.ops.quota | Hạn mức {kind}: {amount} | {kind} quota: {amount} |
| ux.ops.queue | Hàng đợi {kind}: {count} | {kind} queue: {count} |

Cảnh báo/hết hạn, quyền read và giờ xác nhận dùng cùng khóa của Shell. Không quảng cáo phân biệt relay/direct nếu nguồn không cung cấp (`herdview/src/components/machines/ConnectionLine.tsx:11–17`).

## 7. Phone 390 px

Giữ tên host, trạng thái, scope và giờ; backend, SSH và lựa chọn quản lý vào sheet rõ tên. Chạm 44×44, không ép bảng rộng kéo ngang để tìm lỗi; đọc thứ tự host → lớp → lý do → bước tiếp. Esc/Back về đúng host; nếu hàng bị bỏ thì về tiêu đề nhóm, không chọn ngẫu nhiên.

## 8. Hiệu năng

Lazy Machines và chi tiết; dùng subscription fleet hiện có, không socket/poll mới mỗi host/pane. Dùng host.state thay vì dựng timer 45 s trong từng hàng. Đồng hồ deadline của Shell; `prefers-reduced-motion` bỏ nháy các badge. §4: INP p75 ≤200 ms ở 4 host/1 000 pane, log pane không render lại bảng nếu metadata không đổi.

## 9. Quyết định cần chủ repo chốt

- D05: Chốt tên/mẫu số ba lớp; SSH web chỉ liệt kê/copy. Cần core cho HealthSample đọc theo host/backend, do adapter/collector cấp; chưa có thì chỉ hiện trạng thái/lần xác nhận, không đoán percentile, quota hay queue.
- D06: Phân biệt deadline, lỗi xác thực và host offline; giữ cửa sổ độc lập với quyền thiết bị Gate. Chốt trả loại nguồn/status ở reader sẵn có, không API gia hạn.
- D07: `components/stat-card`, `components/data-table`, `components/run-window`, `components/latency-range`, `components/usage-meter`, `components/agent-queue`, `components/running-now`, `components/toaster` pro là căn cứ, không nhập nếu thiếu quyền; dùng Row/bảng chữ/Toaster kit độc lập. Không SDK quản lý máy, không sửa frame terminal.

## 10. Cổng nghiệm thu UI

Firefox `s6-machines`, `s6c-machines`, `herdr-machines`, `fleet`, `share`, `feedback`, `fit` trong `herdview/test/ui/manifest.json`. Fixture A rớt, B vẫn act; 10:01/10:00/01:00/00:00, local/401/410 và resume tab lúc quá hạn. Cây accessibility đọc nguồn và đơn vị, chỉ act có nút quản lý; 44×44, chữ ≥4,5:1/focus ≥3:1. Ảnh 1440×900, 390×844, landscape, 200%, che ID nhạy cảm; frame-diff khi chuyển về pane B.
