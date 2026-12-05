# Kết nối — vào đúng host với quyền đã cấp

## 1. Mục tiêu và việc của người vận hành

Biết mình đang dùng cầu local, một cửa sổ HTTPS hay một thiết bị ghép qua Gate. Đây không phải ba loại máy: cửa sổ là cách vào **cùng ứng dụng**, có hạn riêng. Nghiệm thu: tài khoản có hai room không tự chọn room nào; đổi room trả scope yêu cầu về read; sau hello của thiết bị read, không có control gửi lệnh. Ghép host B không ngắt host A.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-máy`, `P1-hết-hạn`.
- `herdview/src/components/ConnectionDialog.tsx:131–159` tách preset bridge/Gate, chế độ nhớ credential và ba bước; `herdview/src/components/ConnectionDialog.tsx:250–262` chỉ chọn sẵn khi đúng một room. `herdview/src/components/ConnectionDialog.tsx:390–420` đổi room reset scope, chặn act khi room không online. Không thay các quy tắc này bằng wizard demo.

## 3. Màn và bề mặt đích

### 3.1 Chọn đường kết nối
- Tavrix: `components/profile-menu`
- Kit: `HostMenu`, `Segmented`, `Dialog`, `Sheet`, `Row`
- Mới: —

```
1440×900                                390×844
[HostMenu ▾] [đang xem host nào]         [Host ▾]
  [local / host đã ghép / ghép host]     [sheet: host hiện tại rồi danh sách]
  [nguồn trang · hạn nếu HTTPS]          [nguồn trang · hạn] [Ghép thiết bị]
```
Menu ưu tiên host đang xem, host đã lưu (đúng Gate + device ID), sau đó Kết nối. Chọn host online chỉ đổi view; kết nối từ bản nhớ phải đợi hello và inventory. Local: hiển thị endpoint cầu trên máy đó; không gợi ý loopback của điện thoại là máy tính của chủ. HTTPS: hiển thị origin và hạn đã lọc; vào qua link của chủ host, không biến URL cửa sổ thành endpoint ghép. `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:11–18` có id/label/onSelect; `herdview/vendor/tavrix/code/components/profile-menu/index.tsx:71–85` hỗ trợ phím mũi tên/Home/End. Qua HostMenu, truyền danh sách tường minh; không lộ token/email hay item mẫu.

### 3.2 Ghép thiết bị Gate
- Tavrix: `components/form-field`
- Kit: `Stepper`, `Field`, `TextField`, `Select`, `Checkbox`, `ErrorState`
- Mới: —

```
1440×900                                390×844
[1 Mã / 2 Chọn và duyệt / 3 Đã ghép]     [2/3 · Chọn và duyệt]
[Gate · mã] [room / scope / nhớ ở đâu]   [room ▾][scope ▾][nhớ: nơi lưu]
[Hủy]                    [Ghép thiết bị] [Hủy] [Ghép thiết bị]
```
Mã chỉ dùng để liệt kê/ghép; credential của device dùng cho kết nối tiếp. Không ghi mã vào URL, notice, log, nháp hay clipboard tự động. Một room có thể chọn sẵn nhưng luôn hiện tên/ID; nhiều room có placeholder bắt buộc. Chờ duyệt act hiển thị host cần thao tác, không tự hạ về read để báo thành công. Xong nêu **scope thực nhận**, nơi nhớ và bước mở host. FormField nối hint/error vào control (`herdview/vendor/tavrix/code/components/form-field/index.tsx:60–84`); Stepper kit dùng `aria-current=step` (`herdview/src/components/kit/Stepper.tsx:46–55`).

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
- D07: Hai căn cứ trực tiếp là free; giữ notice, không thêm dependency hoặc sửa frame.

## 10. Cổng nghiệm thu UI

Firefox `cloud`, `credentials`, `share`, `fleet`, `fit` trong `herdview/test/ui/manifest.json`: hai room cùng tên, mất room lúc chờ, từ chối act, nhớ browser/machine/không cho lưu. Tìm trong cây accessibility: tên room, bước hiện tại, lý do lỗi và focus an toàn; read không có nút ghi. Ảnh fixture 1440×900, 390×844 (che mã/địa chỉ riêng), 360 px, landscape, zoom 200%, hai theme; chữ ≥4,5:1, focus ≥3:1. Frame-diff theo Shell: mở/đóng kết nối không remount terminal khác.
