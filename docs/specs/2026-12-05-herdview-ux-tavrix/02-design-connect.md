# Kết nối — vào đúng host với quyền đã cấp

## 1. Mục tiêu và việc của người vận hành

Biết mình đang dùng cầu local, một cửa sổ HTTPS hay một thiết bị ghép qua Gate. Đây không phải ba loại máy: cửa sổ là cách vào **cùng ứng dụng**, có hạn riêng. Nghiệm thu: tài khoản có hai room không tự chọn room nào; đổi room trả scope yêu cầu về read; sau hello của thiết bị read, không có control gửi lệnh. Ghép host B không ngắt host A.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-máy`, `P1-hết-hạn`.
- `herdview/src/components/ConnectionDialog.tsx:131–159` tách preset bridge/Gate, chế độ nhớ credential và ba bước; `herdview/src/components/ConnectionDialog.tsx:250–262` chỉ chọn sẵn khi đúng một room. `herdview/src/components/ConnectionDialog.tsx:390–420` đổi room reset scope, chặn act khi room không online. Không thay các quy tắc này bằng wizard demo.

## 3. Màn và bề mặt đích

### 3.1 Chọn đường kết nối
- Tavrix: `components/profile-menu`, `components/badge`, `components/card`, `components/setup-guide`, `components/dropdown-menu`
- Kit: `HostMenu`, `Segmented`, `Dialog`, `Sheet`, `Row`, `StatusPill`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/App.tsx:583–592`, `herdview/src/components/ConnectionDialog.tsx:131–146`, `herdview/src/components/ConnectionDialog.tsx:430–445`.
- Bố cục: `Dialog`, `Sheet`, `components/card`
- Điều hướng: `HostMenu`, `components/profile-menu`, `components/dropdown-menu`, `Segmented`
- Hiển thị: `Row`, `StatusPill`, `components/badge`, `components/setup-guide`
- Nhập liệu: không cần: lựa host theo danh sách có sẵn; endpoint và mã ở màn Ghép.
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: không cần: chọn host không sửa credential; quên thiết bị xác nhận ở màn Ghép.

```
1440×900                                390×844
[HostMenu ▾] [đang xem host nào]         [Host ▾]
  [local / host đã ghép / ghép host]     [sheet: host hiện tại rồi danh sách]
  [nguồn trang · hạn nếu HTTPS]          [nguồn trang · hạn] [Ghép thiết bị]
```
Menu ưu tiên host đang xem, host đã lưu (đúng Gate + device ID), sau đó Kết nối. Chọn host online chỉ đổi view; kết nối từ bản nhớ phải đợi hello và inventory. Local: hiển thị endpoint cầu trên máy đó; không gợi ý loopback của điện thoại là máy tính của chủ. HTTPS: hiển thị origin và hạn đã lọc; vào qua link của chủ host, không biến URL cửa sổ thành endpoint ghép. `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:11–18` có id/label/onSelect; `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:71–85` hỗ trợ phím mũi tên/Home/End. Qua HostMenu, truyền danh sách tường minh; không lộ token/email hay item mẫu.

### 3.2 Ghép thiết bị Gate
- Tavrix: `components/form-field`, `components/text-field`, `components/select`, `components/checkbox`, `components/stepper-form`, `components/spinner`, `components/empty-state`, `components/button`, `components/dialog`, `components/permission-request`
- Kit: `Stepper`, `Field`, `TextField`, `Select`, `Checkbox`, `Spinner`, `Empty`, `ErrorState`, `ConfirmDialog`, `RowAction`, `Sheet`
- Mới: —
- Nguồn: `herdview/src/components/ConnectionDialog.tsx:177–210`, `herdview/src/components/ConnectionDialog.tsx:271–285`, `herdview/src/components/ConnectionDialog.tsx:376–428`.
- Bố cục: `components/stepper-form`, `Sheet`
- Điều hướng: `Stepper`
- Hiển thị: `components/permission-request`
- Nhập liệu: `Field`, `TextField`, `Select`, `Checkbox`, `components/form-field`, `components/text-field`, `components/select`, `components/checkbox`
- Phản hồi: `Spinner`, `components/spinner`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`, `RowAction`, `components/button`

```
1440×900                                390×844
[1 Mã / 2 Chọn và duyệt / 3 Đã ghép]     [2/3 · Chọn và duyệt]
[Gate · mã] [room / scope / nhớ ở đâu]   [room ▾][scope ▾][nhớ: nơi lưu]
[Hủy]                    [Ghép thiết bị] [Hủy] [Ghép thiết bị]
```
Mã chỉ dùng để liệt kê/ghép; credential của device dùng cho kết nối tiếp. Không ghi mã vào URL, notice, log, nháp hay clipboard tự động. Một room có thể chọn sẵn nhưng luôn hiện tên/ID; nhiều room có placeholder bắt buộc. Chờ duyệt act hiển thị host cần thao tác, không tự hạ về read để báo thành công. Xong nêu **scope thực nhận**, nơi nhớ và bước mở host. FormField nối hint/error vào control (`herdview/vendor/tavrix/code/components/form-field/index.tsx:60–84`); Stepper kit dùng `aria-current=step` (`herdview/src/components/kit/Stepper.tsx:46–55`).

Đối chiếu trạng thái setup với hello và credential nhớ được, không đọc từ danh sách tích tay (`herdview/vendor/tavrix/code/components/setup-guide/index.tsx:33–40`). Mượn tách ba bước và lỗi promise của `herdview/vendor/tavrix/code/components/stepper-form/index.tsx:203–215`, **không** lấy `onComplete` chạy sẵn: Stepper kit lấy trạng thái từ flow Ghép, không chấm đạt trước ack. Thẻ scope mượn phần chia rủi ro/phạm vi ở `herdview/vendor/tavrix/code/components/permission-request/index.tsx:94–97`, nhưng chỉ hiển thị read/act, deadline nếu Gate có và người duyệt host; không dùng Once/Always hoặc nút approve local.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Ghép cần một CTA rõ, tách Quên khỏi Ghép. | Busy và guard flow, không xin hai lần. |
| icon-button | không | 2 | Nút chỉ có icon không diễn giải được hậu quả Quên trên máy. | CTA có chữ. |
| tooltip | không | 2 | Nơi lưu credential là thông tin trước submit, không nhốt trong hover. | Hint luôn thấy cạnh Checkbox. |
| kbd | không | 2 | Không quảng cáo Enter tắt bước chọn room. | Nút Ghép rõ tên; giữ IME. |
| separator | không | 1 | Các tuyến local/Gate đã phân nhóm bằng tiêu đề, không chia thêm phone. | Segmented và text nguồn. |
| skeleton | không | 2 | Room đến cùng bước đã biết, không dùng hàng giả như danh sách sẵn. | Spinner có trạng thái và nút Hủy. |
| spinner | dùng | 2 | Đang tải room khác đang chờ host duyệt. | Một label cho đúng phase, không chạy khi error. |
| empty-state | dùng | 2 | Room list có thể thực sự rỗng. | Một bước xin chủ host thêm room rồi đọc lại. |
| card | dùng | 1 | Nguồn kết nối và hello cần nhóm thông tin cùng đích. | Card tĩnh, không giả toàn thẻ là button. |
| badge | dùng | 1 | Scope nhận được phải tách khỏi scope đang yêu cầu. | Badge chỉ theo hello nêu dữ liệu thực. |
| dialog | dùng | 2 | Quên trên máy tác động các trình duyệt dùng chung. | ConfirmDialog tập trung Hủy, không gọi revoke. |
| popover | không | 1 | Chọn host dài và có chi tiết scope, không giới hạn mini peek. | HostMenu hiện có và Sheet khi coarse. |
| dropdown-menu | dùng | 1 | Host đã nhớ và Ghép thêm là các lựa chọn khác nhau. | Menu entry theo ID ổn định, không vị trí. |
| context-menu | không | 1 | Hành động kết nối phải hiện, không cần click phải để tìm. | HostMenu có nút rõ tên. |
| switch | không | 2 | Read/act không phải một toggle nâng quyền. | Select và phần xem quyền yêu cầu/đã nhận. |
| checkbox | dùng | 2 | Nhớ là opt-in thật tùy nơi lưu. | Không tự check và không enable nếu storage readonly. |
| avatar | không | 1 | Avatar tài khoản không biết host room nào được chọn. | Tên room/host bằng chữ. |
| select | dùng | 2 | Hai room thật không được auto-pick. | Controlled `roomId` nullable; đổi room reset read. |
| text-field | dùng | 2 | Gate/thiết bị có tên và validation thật. | Không bật copy cho token; secret ô password riêng. |
| otp-input | không | 2 | Token Gate không có contract số hoặc độ dài cố định. | Password field chuẩn, không chia sáu ô. |
| stepper-form | dùng | 2 | Flow code/approve/done đã có sự kiện thật. | Chỉ mượn chuyển bước sau kết quả, kit Stepper. |
| fallback-chain | không | 1 | Ghép đang có đích rõ, tự thử endpoint khác có thể sai host. | Báo đúng đường hỏng, retry theo lựa chọn. |
| form-field | dùng | 2 | Lỗi token/room phải gắn được vào control đúng. | ID, hint và error; không đọc token. |
| integration-picker | không | 1 | Capability adapter đã qua hello, không có app catalog liên kết. | HostMenu không hiện toggle giả đã ghép. |
| permission-request | dùng | 2 | Có scope read/act và chờ host thật trong form hiện tại. | Chỉ mượn mô tả quyền và đích; bỏ scope Always và mọi handler approve. |
| profile-menu | dùng | 1 | Chọn thiết bị theo ID đã lưu chứ không email. | Giữ host được chọn khi room list refresh. |
| setup-guide | dùng | 1 | Người mới cần biết đang vướng bước bridge hay Gate. | Nhóm việc và số bước từ hello/pairing, không lưu trạng thái tích riêng. |
| frost-cloud | không | 2 | Room offline vẫn có thể pair read, tranh không nói rõ quyền. | Empty/StatusPill và câu giải thích. |
| integration-beam | không | 1 | Nét sync không chứng minh bridge hoặc Gate thông. | Nguồn và thời điểm đã xác nhận. |
| integration-grid | không | 1 | Số slot logo không bằng số host và che nhiều room. | Danh sách tên thật. |

## 4. Bảng trạng thái

| Trạng thái | Chọn đường kết nối | Ghép thiết bị Gate |
|---|---|---|
| loading | Giữ hàng host và nhãn đang kết nối; cho hủy hoặc chuyển về host khác, không mở pane theo cache. | Giữ bước và mã trong form khi tải room; chỉ Hủy, tránh hai lần ghép. |
| empty | Không có bản nhớ: chỉ local nếu dùng được và lối ghép mới; không tính là 0 host đang chạy. | Danh sách room xác nhận rỗng: hướng dẫn chủ host tạo room rồi tải lại. |
| error | Nêu lỗi bridge/đăng nhập/Gate đúng nguồn; thử lại đúng endpoint, không fallback sang host khác. | Sai mã/không được duyệt: đứng ở bước lỗi, sửa hoặc hủy; không in mã trong lỗi. |
| offline | Gắn mốc cuối của host, vẫn chuyển sang host khác online được; không gửi lệnh. | Room vắng: chỉ ghép read nếu Gate cho phép; chờ host, không suy ra act hay hello. |
| readAct | read chỉ xem inventory và ai có quyền cấp; act vẫn phải có inventory mới. Việc ghép ban đầu không phải lệnh trên pane. | Mặc định read; yêu cầu act là yêu cầu phê duyệt cho pairing mới, không phải nâng quyền của kết nối read hiện tại. |
| expiry | Chặn truy cập ở cửa sổ hết hạn; host/Gate có thể vẫn online. | Hủy luồng của cửa sổ, xóa mã; không revoke device và không tự ghép lại. |

## 5. Component viết mới

Không thêm. HostMenu chọn host, Stepper chỉ biểu diễn phase từ pairing, Field giữ lỗi cạnh control; chủ của luồng hủy flow/join cũ khi form đóng. Dùng ConfirmDialog hiện có nếu quên credential trên máy ảnh hưởng các trình duyệt khác. Quên không phải revoke ở Gate.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.connect.origin | Cửa sổ do {origin} phục vụ | Window served by {origin} |
| ux.connect.bridge | Cầu local trên máy mở trang | Local bridge on the machine opening this page |
| ux.connect.room | Chọn room của host | Select a host room |
| ux.connect.wait | Chờ {host} duyệt quyền thao tác. | Waiting for {host} to grant act access. |
| ux.connect.granted | Quyền nhận được: {scope} | Granted scope: {scope} |
| ux.connect.noRooms | Chưa có room. Hãy tạo room trên host rồi tải lại. | No rooms yet. Create one on the host, then reload. |
| ux.connect.shared | Nhớ trên máy phục vụ; người đăng nhập khác có thể dùng. | Remember on the serving machine; other signed-in users may use it. |
| ux.connect.forget | Quên ở {place}; không thu hồi tại Gate. | Forget on {place}; this does not revoke the Gate device. |

Tên bước, mã, Hủy, lựa host và các nơi nhớ còn lại dùng `machines.pair.*`, `machines.cancelPair`, `machines.remember.*`; dùng chung khoá hạn và quyền của Shell.

## 7. Phone 390 px

Đích và scope không cuộn khỏi bước xác nhận; 1 cột, một CTA chính. Bàn phím mềm nâng footer trong sheet, còn cuộn tới lỗi được. Chạm 44×44, mọi lựa chọn có label; Tab qua control, Esc hủy, focus trả host menu. Không tự submit khi IME đang chốt tên thiết bị.

## 8. Hiệu năng

Lazy nội dung ghép lần đầu mở; đóng thì dừng subscription của form, không ngắt host đã ghép. Không socket/poll mới ngoài pairing người dùng đã yêu cầu. `prefers-reduced-motion`: bước nhảy trực tiếp; shell ≤300 KiB nén, mở menu INP p75 ≤200 ms (§4).

## 9. Quyết định cần chủ repo chốt

- D08: Giữ tạm thời mặc định; duyệt lời cảnh báo và xác nhận riêng cho nhớ/quên trên máy phục vụ, không thay quy tắc cấp quyền Gate.
- D06: Cửa sổ HTTPS là lớp xác thực, không phải lựa chọn backend thứ ba hay API gia hạn.
- D07: `components/stepper-form`, `components/setup-guide`, `components/permission-request` là tham chiếu pro; giữ Stepper/Row/Field tương đương nếu chưa có quyền. Giữ notice của phần free, không thêm dependency hoặc sửa frame.

## 10. Cổng nghiệm thu UI

Firefox `cloud`, `credentials`, `share`, `fleet`, `fit` trong `herdview/test/ui/manifest.json`: hai room cùng tên, mất room lúc chờ, từ chối act, nhớ browser/machine/không cho lưu. Tìm trong cây accessibility: tên room, bước hiện tại, lý do lỗi và focus an toàn; read không có nút ghi. Ảnh fixture 1440×900, 390×844 (che mã/địa chỉ riêng), 360 px, landscape, zoom 200%, hai theme; chữ ≥4,5:1, focus ≥3:1. Frame-diff theo Shell: mở/đóng kết nối không remount terminal khác.
