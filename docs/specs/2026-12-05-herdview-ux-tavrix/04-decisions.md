# 04 — Phân tích từng quyết định D01–D13 (cho chủ repo chốt)

Mỗi quyết định: vấn đề đo được → D đề nghị gì → lựa chọn và hệ quả → chi phí/rủi ro → điều cần quyết.
Mức: **[Đ]** Cha đo/đọc code · **[T]** đề xuất · **[?]** chưa đo.

## D01 — Mọi đích đều mang host

**Một câu:** link, nút Back, thông báo, tab Git/Files, nháp, pin và bản xem trước của New… hiện chỉ nhớ *tên pane*; D01 bắt chúng nhớ thêm *host*, và khi không biết host thì hỏi, không đoán.

### 1. Hôm nay [Đ]

| Nơi | Nhớ gì | Hệ quả khi có ≥ 2 host | Dòng |
|---|---|---|---|
| Link | `#pane=<key>`; mở ở **host đứng đầu** trong `hosts.list` có key đó và inventory đã current | host nào đứng trước thắng; sau khi mở, URL bị viết lại thành `#pane=<key>` nên chép URL luôn mất host | `lib/client/back-layers.ts:436–461,479–491`; `components/BackLayers.tsx:267`; hai cửa vào: `main.tsx:20–26`, `BackLayers.tsx:221–224` |
| Thông báo | chỉ `terminalKey` | bấm thông báo tìm theo key | `lib/client/notifier.ts:25,73` |
| Tab Git/Files của pane | biến module theo `(workspaceId, key)` | pane khác host cùng key hiện chung một tab | `components/pane-tools/paneTools.tsx:34,62–63,71–76` |
| Nháp Files | `Map` theo `workspaceId\ncwd`, **chỉ trong RAM** | nháp hiện ở workspace khác cùng cwd; reload là mất sẵn | `components/files/filesMemory.ts:19–31` |
| Pin, thứ tự, mute, "pane cuối của cửa sổ" | danh sách key/id trong prefs thiết bị | pin trỏ tới pane sai | `components/workbench/s5Prefs.ts:15–24` |
| New… xem trước | `[space, tab, pane]`, không host | tạo xong mở nhầm host | `components/NewTerminalDialog.tsx:193–209` |

Đã mang host rồi (không cần đổi): `PaneRef {host, key}` (`lib/client/hosts.ts:45–48`); palette (`hostKey`, `CommandPalette.tsx:173`); trả lời ở Agents gửi qua terminal đã chọn (`AgentsView.tsx:381`).

- HostId có hai dạng: `local` và `cloud:<encodeURIComponent(gate)>:<deviceId>` (`hosts.ts:52–55`).
- Tình trạng thực tế: hôm nay trình duyệt của chủ repo có ≥ 2 host (local và laptop qua Gate — Cha đã mở/đóng tab trên laptop từ Herdview). **[Đ] Đo 18:58, hai host TRÙNG key ngay bây giờ:** `herdr api snapshot` (local) và `herdr --machine laptop api snapshot` (qua máy SSH Herdr đã lưu) — local 8 pane, laptop 47 pane, **trùng 2 id: `w8:p1` và `wR:p1`** (`wR:p1` ở local chính là pane Phiên Cha này). Vậy link `#pane=wR:p1` chép từ laptop mở nhầm phiên Cha nếu local đứng trước.
- Mất gì: mở/nhầm đọc pane host khác; gửi nhầm nếu đi theo key; nhìn nháp ở nơi khác.

### 2. D01 đề nghị (gom từ 4 vùng) [T]

1. Link mới: `#host=<hostId>&pane=<key>`, mỗi giá trị encode riêng, parse một lần, thiếu/trùng trường là từ chối.
2. Link cũ `#pane=`: tự mở chỉ khi **chắc chắn một host** (fleet một host, hoặc chỉ một host có key và host khác đã loại trừ được, kể cả host offline); còn lại mở trình chọn. Không bao giờ "host đầu tiên".
3. Back/Forward, thông báo, Cần bạn, pin, gần đây: mang `(host, key)`; chép URL ra mang host.
4. Tab công cụ, nháp Files: khóa theo `(host, workspace, key hoặc worktree/cwd, file)`.
5. Dữ liệu cũ: pin cũ → coi "chưa rõ host", hỏi một lần rồi ghi lại kèm host; nháp Files cũ → bỏ (chỉ trong RAM nên không mất gì).
6. New…: xem trước ghi host; mở đúng host sau tạo; không rõ kết quả → xem Explorer của host đó, không có nút Thử lại.
7. Mọi lệnh ghi kiểm lại host/scope ngay trước khi gửi; đổi đích giữa chừng thì gỡ lệnh chưa gửi, không mang nháp sang.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | D01 như thiết kế | P0-đích đóng cho 6 lối vào; link dùng lại được giữa thiết bị | ~2–3 ngày công gồm test; link cũ nhiều host cần thêm một chạm |
| (b) | Chỉ làm link + Back + thông báo (1–3), để khoá tool/nháp/pin/New… sau | nhanh (~1 ngày) | pin và tab vẫn trỏ sai; phải làm nốt trong O.5b |
| (c) | Giữ nguyên | 0 công | P0-đích nguyên; O.5 "đúng đích" không làm được |

### 4. Chi phí, rủi ro, cần đo

- **[T] Công:** lát O.5a (link, resolver thuần, Back, thông báo) ≈ 1 ngày; lát O.5b (khoá tool/nháp/pin, New…) ≈ 1–2 ngày. Test: resolver thuần (bảng: 1 host / 2 host trùng key / host offline / link hỏng) + fixture Firefox hai host trùng key.
- **Rủi ro 1 — link lộ định danh:** HostId cloud chứa địa chỉ Gate và device id (không có credential). Link của cửa sổ công khai chép đi sẽ cho thấy Gate. **[T]** dùng `host=<vân tay 12 hex của gate+deviceId>` thay vì chuỗi gốc; roster đã biết gate+deviceId nên tra được.
- **Rủi ro 2 — link tới host chưa ghép:** không tự ghép/kết nối; chỉ báo "chưa có host này trong fleet" và cho chọn tay (thiết kế đã ghi).
- **Rủi ro 3 — đoán "chắc một host":** host offline không loại trừ được → phải hỏi; chấp nhận thêm một chạm.
- **[?] Cần đo trước khi chốt:** (1) local và laptop có trùng key không — 5 phút, đọc inventory hai host (chỉ đọc); (2) chủ repo có link `#pane=` nào đã lưu (shortcut điện thoại, bookmark) không.

### 5. Khuyến nghị [T]

Chọn (a), chia hai lát O.5a → O.5b, thêm `host=<vân tay>`. Cần chủ repo nói có/không với 6 điều:

1. Cú pháp link `#host=…&pane=…` (vân tay thay chuỗi Gate), không đưa pane vào route `#/…` (tránh mỗi lần chọn pane thành một bước lịch sử).
2. Link cũ nhiều host → hỏi, không tự mở.
3. Pin cũ hỏi một lần; nháp Files cũ bỏ.
4. New… xem trước có host; không rõ kết quả thì xem Explorer, không Thử lại.
5. Đổi đích giữa chừng → gỡ lệnh chưa gửi.
6. Làm D01 trước (O.5), cùng D03.

**Chủ repo chọn (a) — 05/12 18:57 ("a").** Còn chờ xác nhận 2 điểm thêm của Cha: vân tay thay chuỗi Gate trong link (điều 1) và thứ tự làm O.5a → O.5b cùng D03 (điều 6).

## D02 — Giữ frame terminal đã duyệt

**Một câu:** phần terminal đã duyệt ngày 02/12 được giữ nguyên từng byte; 12 vùng thiết kế không đụng vào nó, và việc gì muốn đụng thì phải xin ngoại lệ riêng, kèm phép đo trước/sau.

### 1. Frame là gì [Đ]

- Là bản pre-redesign giữ nguyên byte: `TerminalPane.tsx`, `terminal/{KeyBar,PaneToolbar,TerminalComposer,TuiTerminalView,XtermView}.tsx`, `lib/client/{attach,session}.ts`, protocol, adapter và các suite `terminal-*`, `s2-reading`, `s3-input` (`herdview/AGENTS.md:18–21`).
- CSS của shell chạm vào các class đó bị trung hoà trong `src/styles/terminal-frame.css`, phạm vi `#hv-terminal`.
- Đo: `node test/ui/frame-diff-firefox.mjs <dist đã duyệt> <dist>` — computed style + text metric của mọi phần tử frame, 8 tổ hợp (390×740 coarse/fine, 640×360, 844×390, 1440×900 fine, 768×1024 coarse, 1024×768 coarse/fine).
- Hai ngoại lệ đã có, đều theo chỉ đạo của chủ repo: 03/12 (input gõ thẳng, chrome phone) và 05/12 (fleet, không còn `session` singleton).

### 2. Thiết kế muốn gì mà chạm frame [Đ]

| Việc | Thiết kế xử lý | Nếu muốn làm thật |
|---|---|---|
| Biên nhận gửi / ngân sách input (D03) | đặt ngoài frame; mở lại phạm vi sửa sau khi có trace | sửa `attach.ts`, `session.ts`, `TerminalComposer.tsx` → ngoại lệ |
| Hàng phím trên phone | không sửa; thêm đường tương đương bằng menu ngoài frame (D04) | `phone-compact.css:29–33`: cao `1.125rem` (18 px), rộng tối thiểu `2.5rem` (40 px) → chưa đạt 44×44 |
| Nhãn toolbar/keybar tiếng Việt | "giữ tên hành động, chỉ dịch khi được duyệt cho frame" | `PaneToolbar.tsx`: 0 lời gọi `t()`, 9 nhãn tiếng Anh cứng ("Find in pane", "Re-read pane", "Keyboard"…); `KeyBar.tsx`: 0 và 5; `TerminalComposer.tsx` đã dùng `t()` (62) |
| Renderer canvas/WebGL (spec §8) | không tự làm | đổi renderer → ngoại lệ + A/B đo |
| New… đổi chữ ký tạo / cách chọn pane sau tạo | dùng kết quả hiện có | ngoại lệ + suite New/Workbench |

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Giữ frame; mỗi việc trong frame là một ngoại lệ xin duyệt riêng | rủi ro nhỏ, đo được mỗi bước | chi phí tích lũy; một số suite shell "dừng theo thiết kế" ở bước chạm terminal (`AGENTS.md:28–30`) |
| (b) | Mở một lần "frame v2": gộp D03 + dịch nhãn + 44×44 (+ renderer nếu muốn) rồi chốt baseline mới | một vòng thay ba; hết test lai | rủi ro dồn một lúc; baseline mới phải do chủ repo duyệt |
| (c) | Đóng băng tuyệt đối, không ngoại lệ | không phải đo | D03 chỉ làm được vỏ UI; nhãn toolbar vẫn tiếng Anh; phím phone vẫn 40×18 |

### 4. Chi phí, rủi ro

- **[T]** Mỗi ngoại lệ: chạy frame-diff 8 tổ hợp trước/sau, cập nhật suite liên quan, ảnh đã che; nửa ngày đến một ngày công. Baseline mới = quyết định của chủ repo, không tự lấy ảnh mới làm chuẩn (thiết kế đã ghi ở cổng).
- Rủi ro của (a): lệch dần khỏi baseline 02/12 vì cộng dồn ngoại lệ → cần chốt baseline mới sau mỗi 외 lệ được duyệt.
- Rủi ro của (c): P1 phone và P2 "control hứa nhiều hơn dữ liệu" không bao giờ đóng được trong frame.

### 5. Khuyến nghị [T]

Chọn (a), nhưng đặt hàng trước ba ngoại lệ theo thứ tự thay vì chờ từng cái: **E1** dịch nhãn toolbar/keybar qua `t()` (chỉ chữ, rủi ro thấp, đổi text metric → chốt baseline mới ngay sau O.5); **E2** D03 sau khi có trace tái lập sai chữ; **E3** 44×44 cho hàng phím phone, cùng D04. Không chọn (b) trừ khi chủ repo muốn đổi renderer.

Cần chủ repo nói có/không với 4 điều:
1. Giữ frame đã duyệt cho toàn bộ 12 vùng.
2. Ngoại lệ xin riêng; bằng chứng tối thiểu: frame-diff 8 tổ hợp trước/sau, suite `terminal-*`/`s2-reading`/`s3-input` xanh, ảnh 1440/390 đã che.
3. Duyệt E1 (dịch nhãn toolbar/keybar) ngay, kèm baseline mới.
4. E2 (D03) và E3 (44×44) xếp sau O.5.
