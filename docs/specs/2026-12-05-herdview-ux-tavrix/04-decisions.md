# 04 — Phân tích từng quyết định D01–D13 (cho chủ repo chốt)

Mỗi quyết định: vấn đề đo được → D đề nghị gì → lựa chọn và hệ quả → chi phí/rủi ro → điều cần quyết.
Mức: **[Đ]** Cha đo/đọc code · **[T]** đề xuất · **[?]** chưa đo.

## D01 — Mọi đích đều mang host

**Một câu:** link, nút Back, thông báo, tab Git/Files, nháp, pin và bản xem trước của New… hiện chỉ nhớ *tên pane*; D01 bắt chúng nhớ thêm *host*, và khi không biết host thì hỏi, không đoán.

### 1. Hôm nay [Đ]

| Nơi | Nhớ gì | Hệ quả khi có ≥ 2 host | Dòng |
|---|---|---|---|
| Link | `#pane=<key>`; mở ở **host đứng đầu** trong `hosts.list` có key đó và inventory đã current | host nào đứng trước thắng; sau khi mở, URL bị viết lại thành `#pane=<key>` nên chép URL luôn mất host | `lib/client/back-layers.ts:436–461,479–491`; `components/BackLayers.tsx:267`; hai cửa vào: `main.tsx:20–26`, `BackLayers.tsx:221–224` |
| Thông báo hệ điều hành | sự kiện chỉ mang `terminalKey`, nhưng tầng hook đã theo host | **không mở nhầm** (sửa lại 21:10); còn sót: `Notification.tag` chỉ theo key nên hai host cùng key gộp một thông báo | `lib/client/notifier.ts:25,73`; `components/useNotifier.ts:46–83,93`; `App.tsx:476,496` |
| Tab Git/Files của pane | biến module theo `(workspaceId, key)` | pane khác host cùng key hiện chung một tab | `components/pane-tools/paneTools.tsx:34,62–63,71–76` |
| Nháp Files | `Map` theo `workspaceId\ncwd`, **chỉ trong RAM** | nháp hiện ở workspace khác cùng cwd; reload là mất sẵn | `components/files/filesMemory.ts:19–31` |
| Pin, thứ tự, mute, lock | danh sách key/id, **lưu theo namespace của host** (host cloud có tiền tố `<hostId>:`) | **không trỏ sai** (sửa lại 21:10) | `lib/client/hosts.ts:71–72,128–135`; `components/workbench/s5Prefs.ts:15–24` |
| New… xem trước | `[space, tab, pane]`, không host | tạo xong mở nhầm host | `components/NewTerminalDialog.tsx:193–209` |

Đã mang host rồi (không cần đổi): `PaneRef {host, key}` (`lib/client/hosts.ts:45–48`); palette (`hostKey`, `CommandPalette.tsx:173`); trả lời ở Agents gửi qua terminal đã chọn (`AgentsView.tsx:381`).

- HostId có hai dạng: `local` và `cloud:<encodeURIComponent(gate)>:<deviceId>` (`hosts.ts:52–55`).
- Tình trạng thực tế: hôm nay trình duyệt của chủ repo có ≥ 2 host (local và laptop qua Gate — Cha đã mở/đóng tab trên laptop từ Herdview). **[Đ] Đo 18:58, hai host TRÙNG key ngay bây giờ:** `herdr api snapshot` (local) và `herdr --machine laptop api snapshot` (qua máy SSH Herdr đã lưu) — local 8 pane, laptop 47 pane, **trùng 2 id: `w8:p1` và `wR:p1`** (`wR:p1` ở local chính là pane Phiên Cha này). Vậy link `#pane=wR:p1` chép từ laptop mở nhầm phiên Cha nếu local đứng trước.
- Mất gì: mở/nhầm đọc pane host khác; gửi nhầm nếu đi theo key; nhìn nháp ở nơi khác.

**Sửa lại 05/12 21:10 [Đ] — Cha rút hai dòng trên.** Khi soát lại code trước khi viết brief O.5a: thông báo hệ điều hành đã mở đúng host (`useNotifier.ts:78` gọi `openPaneAt(item.host.id, key)`), và các danh sách `s5.*` đã lưu theo namespace host (`hosts.ts:128`). Hai dòng gốc nói "bấm thông báo tìm theo key" và "pin trỏ tới pane sai" là **sai**; D01 còn đúng ở: link/URL/bộ tra, tab Git/Files, nháp Files, xem trước New… (và `Notification.tag`). O.5a vì vậy nhỏ hơn Cha đã báo: ~1 ngày.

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

**Bổ sung đo 05/12 20:30 [Đ]:** HostId cloud thô trong link sẽ dài ~71 ký tự (~81 sau khi mã hóa cho hash), chứa hostname Gate và device id (đo trên độ dài hostname trong `~/.cloudflared/herdgate.yml`: 18–22 ký tự + device id 32 hex); vân tay 12 hex = 12 ký tự, không đọc ra được gì. Thứ tự O.5a → O.5b giữ; D03 đã bỏ nên điều 6 chỉ còn "làm D01 trước".

**Chủ repo chốt 05/12 20:52 — vân tay.** Link dùng `#host=<vân tay 12 hex>&pane=<tên>`; bộ tra đối chiếu vân tay với gate+deviceId của các máy trong fleet (đã pair hoặc đang kết nối); không rõ thì hỏi, không tự pair.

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

**Chủ repo chọn (a) — 05/12 19:03 ("a").** Còn chờ xác nhận: E1 ngay (điều 3), E2/E3 sau O.5 (điều 4).

**Chủ repo chốt 05/12 20:58 — (c).** E1 (dịch 14 nhãn cứng ở toolbar/keybar + baseline frame-diff mới) và E3 (ô phím phone 44×44 trong frame) làm **cùng lúc trong O.5b**, một lần chạm frame, một baseline. E2 bỏ vì D03 đã bỏ. Cha lưu ý: hai thay đổi frame gộp một lát → nếu frame-diff lệch, tách commit để xác định nguyên nhân.

## D03 — "Đã gửi" nghĩa là gì; có sửa đường input không

**Một câu:** hôm nay "đã gửi" chỉ nghĩa là trình duyệt đã đẩy khung ra; không ai biết chữ đã tới pane chưa; D03 giữ nguyên cách gửi (không tự gửi lại), nói rõ 4 trạng thái cho người dùng, đặt ngân sách theo byte, và chỉ sửa đường gửi khi có trace tái lập được lỗi mất chữ.

### 1. Hôm nay [Đ]

- Phím gõ và paste đi **thẳng**: mỗi `onData` một khung `attach.input` riêng (`lib/client/attach.ts:793–798`); không qua hàng đợi.
- Hàng đợi (`lib/client/input-queue.ts:1–8,40–60`) chỉ dành cho nút composer/keybar: gom 25 ms, một lượt bay một lúc, **không retry**; một lượt lỗi thì bỏ phần còn lại của lô, không phát lại.
- `input()` trả `false` khi không có `act` / thế hệ cũ / stream chưa sẵn / > 64 KiB (`lib/client/session.ts:771–774`); `send` chỉ kiểm tra `readyState === OPEN` (`lib/client/transport.ts:33`), không nhìn `bufferedAmount`.
- Không có ack cho input. Ack chỉ có cho khung **output**, gửi sau khi xterm vẽ xong (`attach.ts:738–739`).
- Adapter giải mã rồi đưa thẳng cho backend (`adapter/core.ts:325–333`): không đếm, không xếp hàng.
- Đo duy nhất (05/12, qua cửa sổ công khai → Gate → laptop): gõ 600 ký tự một lượt mất ~95; góm từng lô 24 ký tự thì đủ. **[?]** Chưa biết mất ở chặng nào (trình duyệt → tunnel → operator → bridge → Gate → laptop → Herdr).

### 2. D03 đề nghị [T]

1. Mặc định giữ: gửi thẳng, ACK output, không retry.
2. Biên nhận 4 trạng thái, đặt **ngoài frame**: đang chờ gửi · chưa gửi vào pane · đã chuyển frame, chưa xác nhận tại pane · có thể đã gửi một phần. Chỉ dựng khi nguồn phân biệt được từng lần gửi; không tự chế ACK.
3. Ngân sách input theo byte UTF-8 và số đang bay; đầy thì báo phần chưa nhận, dừng trước Enter, không cắt thầm. Con số chốt sau trace.
4. Chỉ mở đường sửa `TerminalComposer`/`attach.ts`/`session.ts` (ngoại lệ E2 của D02) sau khi có trace tái lập mất chữ.
5. Không chứng minh được đúng chữ thì không mở nút ghi mới (trả lời, gửi kèm Enter).

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | D03 như thiết kế: giữ, biên nhận, ngân sách sau trace | không làm mờ nguyên nhân; mỗi sửa đổi có số trước/sau | mất chữ còn tới khi trace xong |
| (b) | Sửa ngay: đưa phím gõ vào hàng đợi như composer (gom 25 ms), kiểm `bufferedAmount` | 600 khung → ít khung hơn; có thể giảm mất chữ | chưa biết mất ở đâu nên có thể sửa nhầm chỗ; chạm frame trước khi có số |
| (c) | Để nguyên, chỉ thêm chữ cảnh báo | 0 công | người dùng không biết chữ có tới không |

### 4. Chi phí, rủi ro, cần đo

- **[T] Trace mất chữ** — thí nghiệm 600 ký tự × 10 lượt, cỡ lô 1/24/200/600, ở ba tầng: (i) trình duyệt → bridge local → Herdr local; (ii) thêm Gate giả (`test/fixtures/cloud-local.ts` đã có); (iii) qua Gate thật tới laptop — tầng này cần bộ đếm ở publisher trên laptop, tức cài và restart: **phải chủ repo duyệt**. (i)+(ii) làm trong sandbox, ước nửa đến một ngày.
- Rủi ro của biên nhận: cho cảm giác "đã tới" khi mới chỉ "đã chuyển frame" → nhãn bắt buộc "chưa xác nhận tại pane".
- Rủi ro của (b): đổi hành vi gõ trong frame khi chưa có số đo thì không biết sửa gì có hiệu lực.

### 5. Khuyến nghị [T]

Chọn (a); làm trace (i)+(ii) ngay trong O.5 cùng D01, vì nếu mất ở bridge/Gate thì sửa ở trình duyệt vô ích. Cần chủ repo nói có/không với 4 điều:

1. Giữ cách gửi hiện tại (không retry, ACK output) tới khi có trace.
2. Biên nhận 4 trạng thái ngoài frame; không thêm ACK giả.
3. Làm trace tầng cục bộ + Gate giả ngay, không đụng hạ tầng thật.
4. Tầng thật (đếm ở publisher laptop): duyệt hay để sau.

**Câu hỏi của chủ repo (19:10):** sao cần trace 600 ký tự khi terminal đã cuộn xem được lịch sử như terminal thật?
**Trả lời của Cha [Đ]:** màn hình mirror là của PTY nên *có mất hay không* thì nhìn là biết (khi chương trình có echo); trace chỉ trả lời *mất ở đâu*, chỉ cần khi định sửa. Số đo 95/600 là ở tốc độ tự động hoá — mỗi phím một khung `attach.input`, ước 30–60 phím/giây; gom ~18 phím/giây thì đủ. Paste là **một** sự kiện (`attach.ts:233` → `onPaste`, Herdr đóng khung) → một khung; "Gửi kèm Enter" cũng một khung qua hàng đợi; gõ tay ≤ ~12 phím/giây. Vậy chưa có bằng chứng mất chữ ở tốc độ người.
**[T] Thu hẹp D03:** bỏ trace ba tầng, bỏ InputReceipt 4 trạng thái, bỏ ngân sách byte (chưa có số). Giữ: không gửi lại; nhãn trung thực "Đã gửi tới host · chưa xác nhận tại pane" + "Xem pane"; lỗi khi `input()` trả `false` (đã có). Làm một phép đo 15 phút ở tốc độ người (10 và 20 phím/giây × 600) qua bridge local; mất 0 thì đóng D03, chỉ mở lại khi có báo cáo mất chữ thật.
**Chủ repo: "bỏ đi" (19:12)** → D03 đóng, không làm gì: giữ cách gửi hiện tại, không trace, không đo, không đổi nhãn, không biên nhận. Mở lại chỉ khi có báo cáo mất chữ thật ở tốc độ người; khi đó đo ở tốc độ người trước khi định sửa. (Cha hiểu "bỏ đi" là bỏ cả D03, kể cả phép đo; nếu chỉ bỏ phép đo thì báo lại.)

## D04 — Trên điện thoại: làm việc qua sheet/menu ngoài frame

**Một câu:** mọi việc mới trên điện thoại (Explorer, Cần bạn, Subagents, New…, trả lời) đi bằng sheet hoặc menu **ngoài** frame terminal; không đổi bố cục frame; Đích và Cần bạn phải với tới được.

### 1. Hôm nay [Đ]

- Dưới 768 px nút chuyển Board/Danh sách/Subagents bị ẩn (`styles/agents4.css:46`, ba lựa chọn ở `components/agents/AgentsToolbar.tsx:30–34`) → điện thoại **không có lối vào Subagents**.
- Ở ≤ 560 px hoặc cao < 500 px: thanh tab ẩn, thao tác pane gom vào một menu ⋯, chat dock và chip trạng thái dời vào ô header (`lib/client/use-phone.ts:14`; `workbench-ops/StatusBar.tsx:66–68`; `chat/ChatDock.tsx:79–81`) — ngoại lệ 03/12.
- Hàng phím terminal cao 18 px, rộng tối thiểu 40 px (`styles/phone-compact.css:29–33`) — trong frame, thuộc E3.
- Thân pane chiếm 783/844 px [K, ảnh nghiên cứu].

### 2. D04 đề nghị [T]

1. Subagents có mục riêng trên điện thoại (menu Ứng dụng), không phụ thuộc nút chuyển đang ẩn.
2. Explorer là sheet; Cần bạn đứng trước pin và gần đây.
3. New… dùng cùng một form, một sheet, một nút chính.
4. Đích + quyền luôn với tới; tên dài gập vào sheet.
5. Mọi control ngoài frame ≥ 44×44, không hover, không gesture riêng; bàn phím mềm không che nút chính.
6. Không thêm nút New, không đổi split trong frame, không lấy hàng từ terminal. Trong frame chỉ có E3 (hàng phím 44×44), làm sau O.5.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Sheet/menu ngoài frame như thiết kế | không đụng frame; làm được ngay | sheet nhiều tầng; mỗi việc thêm một chạm |
| (b) | Bố cục phone riêng trong frame (hàng Đích/Cần bạn/New trong pane header) | ít chạm hơn | 3–4 ngoại lệ frame cùng lúc; chậm O.5 |
| (c) | Không làm phone vòng này | 0 công | P1 phone nguyên: không vào Subagents được |

### 4. Chi phí, rủi ro

- **[T]** 2–3 ngày công cho 4 lối (Subagents, Explorer sheet, Cần bạn, New…) + suite Firefox 390 px với fixture touch.
- Rủi ro: sheet chồng sheet làm mất con trỏ soạn thảo; bàn phím mềm che CTA — thiết kế đã nêu "chân sheet nâng theo bàn phím".
- **[T] Một chỗ cần anh chọn:** Đích + quyền trên điện thoại đặt ở đâu — (i) một hàng riêng phía trên pane (~40 px, bớt của terminal), hay (ii) vào **chip trạng thái đã có** trong ô header (`StatusBar` đã gập vào đó, không tốn chiều cao). Cha nghiêng về (ii); cần chụp thử xem chip đủ chỗ cho "H · P · read" không.

### 5. Khuyến nghị [T]

Chọn (a), với (ii) cho Đích. Cần chủ repo nói có/không với 3 điều:
1. Duyệt mô hình sheet/menu ngoài frame cho mọi việc mới trên điện thoại.
2. Đích + quyền: chip header sẵn có (ii), hay hàng riêng (i).
3. Không đổi frame cho phone trong vòng này; E3 để sau O.5.

**Chủ repo chọn (a) — 05/12 19:20 ("a").** Còn chờ: Đích trên phone theo (ii) chip header sẵn có hay (i) hàng riêng.

**Bổ sung đo 05/12 20:30 [Đ] (ảnh phone 390×844@2x chụp 15:01, `/tmp/hv-d01d04/phone-header.png`, thân pane đã che):** header cao **39 px**, chứa logo, khối tiêu đề (tiêu đề pane + ▾, mực chữ rộng 78 px), chip trạng thái (vòng tròn 34 px, chỉ một chấm), và 5 nút icon với **bước 34 px** → các nút header hiện **nhỏ hơn 44×44** (việc 5 của D04). chỗ trống ngang: 28 px (giữa ▾ và chip) + 32 px (giữa chip và nút thứ nhất). Kết luận: chữ "H · P · read" (~75–85 px ở cỡ 13) **không vừa** vào chip như hiện có; (ii) chỉ khả thi nếu chip thành pill ngắn "● act"/"● read" (~60 px tính cả khoảng bên phải) và dời 1–2 nút icon vào menu … để đạt bước 44 px.

**Chủ repo chốt 05/12 20:52 — (ii).** Đích + quyền trên phone vào ô header: chip trạng thái thành pill ngắn "● act"/"● read", host · pane ở khối tiêu đề sẵn có (▾ để đổi), dời 1–2 nút icon vào menu … để mọi nút header ≥ 44×44; không thêm hàng riêng, không lấy chiều cao của terminal.

## D05 — Một từ vựng cho trạng thái, kết quả và các con số

**Một câu:** pane "rảnh", request "đã có phán quyết" và máy "herdr-core/SSH" là ba thứ khác nhau; D05 chốt tên và mẫu số cho từng thứ, cấm gộp hoặc suy số 0, và phần đo sức khoẻ (latency/quota/queue) để sau vì cần core.

### 1. Hôm nay [Đ]

- **Pane:** mọi trạng thái khác `blocked`/`working` thành `idle` (`lib/client/agents-board.ts:88–91`); lane của `idle` là `done` (`:96–100`); kit đổi `idle → "done"` cho vendor (`components/kit/AgentBoard.tsx:55`); nhãn `agents4.lane.idle` = "Done"/"Xong" (`lib/i18n.ts:1384,2853`).
- **Insights** dùng bảng khác: `done → done`, `idle → stopped` (`lib/client/insights-map.ts:49–57`) → cùng lúc Agents "Xong 6", Insights "Xong 0" (ảnh nghiên cứu).
- **Máy:** Insights đếm `input.machines` (chỉ herdr-core), bằng 0 thì vẫn gợi ý "Add a machine" (`insights-map.ts:347–354,401–426`); Agents nói "3 online"; Machines có ba thẻ: host đang mở / đã lưu / không tới được (`components/MachinesView.tsx:156–192`). Máy SSH của Herdr chỉ liệt kê + chép lệnh (`components/machines/HerdrMachinesSection.tsx:98–116`).
- Không có nguồn latency/quota/queue theo host trong `HostSession`.

### 2. D05 đề nghị [T]

| Thứ | Từ vựng (vi) | Quy tắc |
|---|---|---|
| Trạng thái pane | đang chạy · cần bạn · xong việc (Herdr báo `done`) · rảnh (`idle`) · chưa biết | "xong việc" và "rảnh" là hai làn riêng; không gọi cả hai là "Xong" |
| Kết quả request của worker | đang chạy · chờ nhận · đã giao tin · đã kiểm · phán quyết (chấp nhận / từ chối / cần bằng chứng / hoãn) | đây không phải trạng thái pane; "đã giao tin" ≠ "đã duyệt" |
| Số có mẫu số | host kết nối n/N · máy herdr-core n · máy SSH do Herdr lưu n | thiếu mẫu số → "chưa xác nhận", không ghi 0; không cộng các đơn vị |

Phần cần core (để sau): `HealthSample` (latency p50/p95 theo loại probe, quota, hàng đợi) do adapter/collector cấp; chưa có thì chỉ hiện trạng thái và lần xác nhận cuối.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Cả D05: từ vựng + HealthSample | đủ dữ liệu cho Vận hành/Sức khoẻ | 2–3 ngày core (adapter/collector/protocol) trước khi có giá trị dùng ngay |
| (b) | D05a từ vữngng bây giờ; D05b HealthSample để lát sau | sửa P1 "Xong" và "0 Machines" trong ~1 ngày, chỉ frontend | sức khoẻ fleet chưa có số đo |
| (c) | Chỉ đổi nhãn "Xong" → "Rảnh" | 1 dòng + test | Insights và Agents vẫn hai bảng; "0 Machines" vẫn gợi ý thêm máy |

### 4. Chi phí, rủi ro

- **[T] D05a ≈ 1 ngày:** `agents-board.ts` (thêm trạng thái `done` riêng), kit `AgentBoard`, `insights-map.ts` (dùng chung một bảng), i18n, bỏ gợi ý "Add a machine" khi host đang online, số có mẫu số ở Insights/Machines/Agents; test `agents-board`, `insights-map`, Firefox `s4-agents`, `fleet`.
- Rủi ro: anh quen nhãn "Xong"; suite `s4-agents` đang kiểm chữ này → cập nhật; không đụng frame.
- **[T] D05b ≈ 2–3 ngày core** + quy định đơn vị/cửa sổ; chưa cần cho P0/P1.

### 5. Khuyến nghị [T]

Chọn (b). Cần chủ repo nói có/không với 3 điều:
1. Từ vựng ở bảng trên (năm trạng thái pane; "xong việc" ≠ "rảnh").
2. Làm D05a ngay trong O.6 (sau O.5), chỉ frontend.
3. D05b (HealthSample) để lát sau, không chặn gì.

**Chủ repo chọn (a) — 05/12 19:27 ("a"): cả từ vựng lẫn HealthSample.** Cha giữ thứ tự đề xuất: từ vựng trước (O.6), HealthSample ngay sau (cần adapter/collector); từ vựng coi như chấp nhận theo bảng trên trừ khi anh sửa.

## D06 — Hết cửa sổ HTTPS không phải mất host

**Một câu:** cửa sổ công khai có hạn riêng (tối đa 2 giờ, do chủ host mở); D06 bỏ nút "Gia hạn" chỉ đăng nhập lại, báo đúng 10/1/0 phút, và khi hết thì khoá kèm lời "xin chủ host mở cửa sổ mới", không đụng quyền thiết bị đã ghép.

### 1. Hôm nay [Đ]

- Banner chỉ hiện khi còn hạn: `expiryView` trả `off` cả khi chưa biết hạn lẫn khi **đã quá hạn** (`lib/client/session-expiry.ts:6–32`) → hết hạn là banner biến mất, trông như mất kết nối (nguyên nhân sự cố 12:50 hôm nay).
- Nút "Gia hạn"/"Extend" (`i18n.ts:1471,2934`) chỉ làm `location.assign("/__operator/login")` (`App.tsx:635–640`), tức đăng nhập lại.
- Server: 410 khi hết (`server/operator.ts:99`); cấp lại cookie cho **thời gian còn lại**, không có API gia hạn, trần 2 giờ (`:145–149`).
- Bộ đọc trả `null` cho mọi lỗi (`session-expiry.ts:44–51`) nên trang không phân biệt được local / chưa đăng nhập / hết hạn / không tới được.
- Biểu tượng cảnh báo: 10 phút (`warn`), 1 phút (`urgent`), hỏi lại mỗi 60 s (`:5–11`).

### 2. D06 đề nghị [T]

1. Bỏ nút "Gia hạn". Thay bằng hai lối: 401 **trước** hạn → "Đăng nhập lại cho thời gian còn lại"; đã quá hạn hoặc 410 → khoá toàn cửa sổ, "Cửa sổ đã hết hạn. Hãy xin chủ host mở cửa sổ mới", không còn nút ghi.
2. Bộ đọc trả loại trạng thái: `local` / `unauthenticated` / `expired` / `unreachable` / `{expiresAt}` — không diễn giải `null` là 410.
3. Hết cửa sổ không thu hồi thiết bị, không đổi trạng thái từng host: ghi rõ "cửa sổ hết, host vẫn online".
4. Không làm API gia hạn cho người xem. Muốn dài hơn: chủ host mở lại cửa sổ (như hiện nay).

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Như thiết kế: bỏ "Gia hạn", đọc đúng loại, khoá khi hết | hết hạn không còn trông như mất host; không đổi server | người xem phải xin cửa sổ mới khi hết 2 giờ |
| (b) | Thêm API gia hạn thật (chủ host cho phép kéo dài) | khỏi xin lại | đổi `operator.ts` + soát bảo mật; trần 2 giờ là giới hạn có chủ đích |
| (c) | Giữ nguyên | 0 công | lặp lại hiểu nhầm 12:50 |

### 4. Chi phí, rủi ro

- **[T] (a) ≈ nửa đến một ngày:** `session-expiry.ts` (kiểu trạng thái), `ExpiryBanner` (chữ và hành vi), test `operator.test.ts`, `session-expiry`, Firefox `share`, `feedback`. Không đụng frame, không đổi server.
- Rủi ro: đồng hồ máy khách lệch → thiết kế đã ghi "deadline của origin, tính lại lúc foreground và ngay trước khi ghi".
- (b) cộng 1–2 ngày và một lần rà bảo mật; không khuyến nghị lúc này.

### 5. Khuyến nghị [T]

Chọn (a). Cần chủ repo nói có/không với 4 điều:
1. Bỏ "Gia hạn"; hai lối: đăng nhập lại khi 401 trước hạn, xin cửa sổ mới khi hết hạn.
2. Không làm API gia hạn cho người xem.
3. Bộ đọc trả loại trạng thái thay vì `null`.
4. Hết hạn không thu hồi thiết bị đã ghép.

**Chủ repo chọn (a) — 05/12 19:33 ("a").**

## D07 — Quyền phân phối TavrixUI: 110 mục `pro` đã nằm trong bản công khai

**Một câu:** cờ `pro` của catalog không nói giấy phép; phải đọc đầu file từng component. 36 có header MIT, 54 là "reconstructed" từ bundle demo công khai và 20 không có header — hai nhóm sau **không có giấy phép**, đã được phát hành công khai trên web lẫn npm, và cả phần MIT cũng chưa kèm notice.

### 1. Sự thật đo được [Đ]

- Nguồn上游 (README TavrixUI tại commit ghim): "193 entries are marked Pro… their source is not in this repository and they are not installable"; "Free items are adapted from an MIT-licensed registry; keep the MIT notice… Local demos carry the source headers used in their files." → demo địa phương **lấy giấy phép theo đầu file của chúng**.
- `herdview/vendor/tavrix/UPSTREAM.md:6`: "TavrixUI has no root LICENSE/COPYING file and states no license for this material; public visibility is not permission to redistribute."
- **Đọc đầu file 110 component `pro` mà `herdview/src` đang import:**

| Nhóm | Số | Ví dụ |
|---|---|---|
| Header "Adapted from Affect UI …, MIT. See /catalog/AFFECTUI-LICENSE.txt." | 36 | agent-inbox, trend-chart, stepper-form, review-center, stat-card |
| "Reconstructed from the public affectUI demo bundle" — không ghi giấy phép | 54 | agent-tree, agent-recap, agent-time-split, decision-card, handoff-swimlanes |
| Không có header | 20 | agent-fleet, agent-monitor, agent-loop, plan-vs-actual |

- **Đang dùng ở bề mặt sản phẩm (không chỉ Lab):** Agents board ← `agent-inbox` (MIT ✓); Subagents ← `agent-tree` (reconstructed); Insights ← `agent-fleet`, `agent-monitor` (không header), `agent-recap`, `agent-time-split` (reconstructed); `kit/insights/Everyday.tsx` ← `stepper-form` (MIT ✓).
- **Phát hành công khai:** `herdview/dist` (603 asset) chứa chunk của các mục này; dist của cửa sổ công khai giống hệt (cùng 603 asset); **gói npm `@bom0792/herdgate` là public** (`npm view` không cần auth trả 0.16.8) và `files` gồm `herdview/dist/**` → 0.16.8 đã phát tán 74 component không giấy phép, và sẽ lặp lại với 0.16.9.
- **Notice MIT chưa được ship:** không có file licence/notice nào trong `herdview/dist` (gốc và 2 cấp) và không có trong danh sách file của gói npm (`npm pack --dry-run` tại HEAD) → chưa đúng điều kiện MIT ngay với 51 mục `free` + 36 mục có header.
- **[?] Chưa đo:** Affect UI (tác giả Florian Höller / adfects) bán các mục Pro dưới điều khoản gì; trang không lấy được trong lượt này.

### 2. D07 trong thiết kế nói gì

12 vùng đều ghi: mục `pro` **chỉ là căn cứ thiết kế**, không nhập mã cho tới khi xác minh quyền; giữ recipe kit hoặc viết độc lập; không thêm dependency; trước khi ship công khai phải có căn cứ cấp phép và giữ notice, hoặc thay độc lập (`UPSTREAM.md:3–7`). 13 component mới của thiết kế đều là bản viết độc lập. Thiết kế **không biết** tới 110 mục pro đã có trong sản phẩm.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | **Theo header từng file:** 36 MIT + 51 free được dùng, kèm notice; 74 mục không giấy phép bị loại khỏi bản phát hành (Lab/Catalog chỉ hiện mục có giấy phép; thay 5 chỗ dùng trong sản phẩm bằng bản độc lập) | đúng luật ngay với mọi thứ đang ship; không phụ thuộc bên thứ ba | Lab thu nhỏ (~150 → ~87 mục); thay Subagents tree + 4 panel Insights: ước 2–4 ngày |
| (b) | Hỏi tác giả TavrixUI/Affect UI xin tuyên bố giấy phép cho nhóm "reconstructed"; chờ trả lời, trong lúc đó làm (a) với nhóm không header | có thể giữ được 54 mục nếu được phép | thời gian không kiểm soát; câu trả lời có thể là "không" |
| (c) | Giữ nguyên | 0 công | rủi ro khiếu nại bản quyền với 74 mục, trên web công khai và npm; MIT chưa kèm notice |

### 4. Chi phí, rủi ro

- **[T] Ngay lập tức, nửa ngày:** thêm `THIRD-PARTY-NOTICES.txt` (gồm `AFFECTUI-LICENSE.txt` và `INTER-LICENSE.txt`) vào `herdview/dist` và gói npm; thêm một đường dẫn `/licenses` tĩnh. Nên làm **trước khi phát hành 0.16.9**.
- **[T] (a) 2–4 ngày:** lọc Lab/Catalog theo giấy phép (đọc header lúc build); thay `agent-tree` trong `kit/SubagentTree.tsx` bằng danh sách Row phân cấp (thiết kế Giao đã chuẩn bị phương án); thay `agent-fleet`/`agent-monitor`/`agent-recap`/`agent-time-split` trong `kit/insights/AgentPanels.tsx` bằng panel độc lập; suite `catalog-imports`, `s4-agents`, `kit-firefox`.
- Rủi ro (c): nếu tác giả Affect UI khiếu nại, npm có thể gỡ gói; mức phạt pháp lý tùy quy mô — không phải Cha đánh giá được, nhưng hiện trạng là **phân phối công khai không giấy phép**.
- Thiết kế mới không làm vấn đề xấu đi (13 component mới độc lập), nhưng đang dựa vào 43 mục pro làm căn cứ — hợp lệ, vì căn cứ ≠ nhập mã.

### 5. Khuyến nghị [T]

(a) bây giờ, và (b) song song để cố giữ 54 mục "reconstructed". Cần chủ repo nói có/không với 5 điều:
1. Thêm notice MIT vào dist và gói npm **trước khi phát hành 0.16.9**.
2. Loại 74 mục không giấy phép khỏi bản phát hành (Lab/Catalog chỉ hiện mục có giấy phép).
3. Thay 5 chỗ dùng trong sản phẩm bằng bản độc lập (Subagents tree + 4 panel Insights).
4. Gửi câu hỏi lên TavrixUI/Affect UI về giấy phép nhóm "reconstructed".
5. Trong thiết kế: giữ nguyên "mục pro chỉ là căn cứ"; 13 component mới viết độc lập.

**Chủ repo chọn (c) — 05/12 19:40 ("c"): giữ nguyên, chấp nhận rủi ro.** Ghi nhận để sử dụng sau: 74 mục không giấy phép và thiếu notice MIT vẫn tiếp tục trong dist và gói npm public; việc rẻ nhất nếu đổi ý là thêm notice (nửa ngày), không phụ thuộc việc nào khác.

## D08 — Nhớ pairing ở đâu: trình duyệt hay máy phục vụ

**Một câu:** mặc định không nhớ (như hiện nay); khi tích "nhớ trên máy phục vụ" thì cảnh báo và xác nhận riêng, vì mọi trình duyệt mở trang đó — kể cả cửa sổ công khai — dùng được pairing, với cả quyền act; Quên có xác nhận và không thu hồi ở Gate.

### 1. Hôm nay [Đ]

- `remember` mặc định `false` (`components/ConnectionDialog.tsx:86`); nơi nhớ khi tích là "trình duyệt" hoặc "máy phục vụ" theo chế độ hiện có (`:132`), hoặc "không nhớ được" (`machines.remember.readonly`).
- "Máy phục vụ" = file riêng 0600 do tiến trình phục vụ trang giữ (`server/device-store.ts:1–15`): "**hai server dùng chung một file** (herdgate view local và cửa sổ công khai của cùng máy)"; mọi trang nó phục vụ đọc từ đó. Đã đo trong phiên: Cha dùng laptop qua Gate từ cửa sổ công khai mà không phải pair.
- Chữ cảnh báo hiện có: browser — "…accessible to scripts on this site. Avoid on shared browsers."; machine — "…every browser that opens this page can use it. Do not pair for act on a machine others can sign in to." (`lib/i18n.ts:1445–1446`).
- Quên: "Device forgotten on this browser / on this machine — for every browser… To revoke it on the Gate, use Gate administration." (`ConnectionDialog.tsx:286–288`).

### 2. D08 đề nghị [T]

1. Giữ mặc định không nhớ.
2. Tích "nhớ trên máy phục vụ": hiện cảnh báo đủ nghĩa + `ConfirmDialog` riêng (nêu: mọi trình duyệt mở trang này, kể cả cửa sổ công khai, đều dùng được, kể cả act).
3. Quên: xác nhận, nêu rõ không thu hồi tại Gate; quên trên máy ảnh hưởng mọi trình duyệt mở trang.
4. Không đổi quy tắc cấp quyền của Gate.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Như thiết kế: cảnh báo + xác nhận riêng, quên có xác nhận | ~2–3 giờ, dùng `ConfirmDialog` sẵn có | người có mật khẩu cửa sổ công khai vẫn dùng được pairing act nhớ trên máy |
| (b) | (a) + cửa sổ công khai chỉ dùng pairing nhớ trên máy ở `read`, muốn `act` phải pair riêng trong trình duyệt đó | tách bạch ai được act | mất cách dùng hiện nay (anh dùng laptop qua cửa sổ công khai không cần pair); + nửa ngày (`server/operator.ts`, `device-store`, test `operator-credentials`) |
| (c) | Giữ nguyên | 0 công | chỉ dựa vào một dòng chữ nhỏ |

### 4. Chi phí, rủi ro

- **[T] (a) ≈ 2–3 giờ:** copy, `ConfirmDialog`, test `credentials-firefox`, `herdr-machines-firefox`, đơn vị `operator-credentials`. Không đụng frame.
- **[T] (b) + nửa ngày.**
- Rủi ro của (a): nếu mật khẩu cửa sổ công khai lộ, kẻ đó có quyền act trên mọi host nhớ trên máy. Anh từng báo lộ token trong ảnh chụp (tuỳ anh xoay); đây là lớp thứ hai cần ý thức.

### 5. Khuyến nghị [T]

(a) bây giờ; cân nhắc (b) nếu cửa sổ công khai sẽ cho người khác dùng. Cần chủ repo nói có/không với 3 điều:
1. Mặc định không nhớ (giữ).
2. Cảnh báo + xác nhận riêng khi nhớ trên máy phục vụ; xác nhận khi Quên; nêu rõ không thu hồi Gate.
3. Cửa sổ công khai có tiếp tục dùng pairing nhớ trên máy với quyền act (như hiện nay) không — hay chỉ read / pair riêng ((b))?

**Chủ repo chọn (a) — 05/12 19:47 ("a")**: cảnh báo + xác nhận riêng, quên có xác nhận; cửa sổ công khai tiếp tục dùng pairing nhớ trên máy với act như hiện nay.

## D09 — Ai có quyền giao việc và phán quyết; web được làm gì

**Một câu:** web không bao giờ spawn/verdict/retire thay cha; báo cáo và "đã giao tin" chỉ là bằng chứng đầu vào, phán quyết thuộc cha gốc, accept không tự merge. Trong D09 có ba thứ cần core (quyết định có cấu trúc, lịch sử bàn giao) và một thứ chỉ là frontend (chip trả lời).

### 1. Hôm nay [Đ]

- Giao thức web của Agents: 4 lệnh đọc, 5 lệnh điều khiển (`send`, `interrupt`, `close`, `hold`, `unhold`) — **không có** start/restore/verdict/retire (`herdview/src/lib/protocol/subagents.ts:18,23`).
- `agents.history` là dòng thời gian ghép từ registry: hành động của cha qua CLI + report từng request (`plugin/agents/README.md:170–171`); event không mang `requestId` (`subagents.ts:284–313`) nên không gắn được mốc vào đúng request.
- `delivery.phase = accepted` nghĩa là Pi cha đã ghi message vào hội thoại, chưa chứng minh cha đã phân tích (`README.md:286–287`).
- Quyết định có cấu trúc **chưa có**: thẻ câu hỏi chỉ dựng tối đa 3 chip từ mẫu reply (`components/agents/AgentDetail.tsx:65–66`); `agent-inbox` của vendor đổi trạng thái local khi thiếu callback (`vendor/.../agent-inbox/index.tsx:346–366`) — thiết kế loại.
- Chip trả lời ở Agents gửi thẳng vào pane (`components/AgentsView.tsx:381`).

### 2. D09 đề nghị

| Phần | Nội dung | Cần gì |
|---|---|---|
| P1 · chính sách | Web không spawn/verdict/retire; brief là văn bản chép cho cha | không code |
| P2 · chính sách | Report/delivery là bằng chứng đầu vào; verdict của cha gốc; accept ≠ merge | không code |
| P3 · chip Agents | Đổi từ gửi thẳng sang chèn nháp, xác nhận gửi ở màn trả lời | frontend, 2–3 giờ |
| C1 · DecisionRecord | `{decisionId, revision, paneRef, issuer, permittedActor, consequences, options, expiresAt}`; web chỉ hiện lựa chọn do nguồn xác nhận; chọn là ghi có revision, không phải verdict | core: tool cho agent hỏi + registry + RPC adapter + UI; **[T] 3–5 ngày** |
| C2 · HandoffEvent | `{eventId, workflowId, workerId, requestId, fromId, toId, phase, at, origin}`; vẽ làn theo cạnh đã xác nhận | core: từ log registry + from/to tường minh qua `agents.history`; **[T] 1–2 ngày** |

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Cả D09: P1–P3 + C1 + C2 | đủ hạ tầng cho câu hỏi có cấu trúc | C1 làm ra chưa có agent nào phát DecisionRecord → hạ tầng chưa có người dùng |
| (b) | P1–P3 + C2; C1 để sau khi có tool agent hỏi | HandoffLanes có cạnh thật sớm; không làm thừa | câu hỏi có cấu trúc vẫn là chữ |
| (c) | Chỉ P1–P3 | nhanh nhất | không có lịch sử bàn giao theo request |

### 4. Chi phí, rủi ro

- P3: thêm một chạm cho mỗi trả lời nhanh (đánh đổi an toàn/tốc độ — anh quyết).
- C2 phụ thuộc registry ghi from/to lúc handoff/resume; nếu log cũ thiếu thì chỉ vẽ "chưa xác nhận liên kết".
- C1 cần cả hai đầu (tool agent trong Pi + RPC web) — anh làm chủ cả hai nên khả thi, nhưng thứ tự nên sau O.7.

### 5. Khuyến nghị [T]

(b). Cần chủ repo nói có/không với 4 điều:
1. Chính sách: web không spawn/verdict/retire; accept ≠ merge.
2. Chip Agents đổi sang chèn nháp (thêm một chạm).
3. C2 làm trong O.7 cùng bằng chứng.
4. C1 để sau, khi có tool agent hỏi.

**Chủ repo chọn (a) — 05/12 19:53 ("a")**: cả DecisionRecord lẫn HandoffEvent; thứ tự Cha đề xuất: chính sách + chip → HandoffEvent → DecisionRecord (sau O.7).

## D10 — Bằng chứng kiểm chứng gắn với đúng request, đúng SHA

**Một câu:** bảng "Đã xác minh" chỉ được sáng khi có bản ghi kiểm gắn đúng request, đúng HEAD, có hash của `report.json`, exit code, từng suite pass/fail/skip kèm lý do; thêm hai bản ghi nữa: dòng thời gian lượt chạy và chỉ số token/chi phí. Cả ba đều lấy từ dữ liệu đã có, chưa có đường đưa vào web.

### 1. Hôm nay [Đ]

- Runner đã có: `herdview/scripts/verify.mjs` ghi `report.json` (jobs, `summary` pass/fail/timeout/refused/skipped, `exit`), `hash` = SHA-256 của đúng file `report.json` đã lưu (`:402–417`). **Chưa ghi** HEAD/dirty của repo lúc chạy (không có trường git nào trong report).
- CLI của cha: `results --verify` cho `request.verify` (`match` khi khớp `workflowId/workerId/requestId` với registry), `status`, `source` registry|transcript, `unverified` kèm chữ chưa xác minh (`plugin/agents/README.md:156–160`).
- Web: `agents.report` chỉ có `requestId, phase, outcome, reply (≤ 4 000 ký tự), truncated, errorClass, progress (≤ 2 000), verdict, source…` (`herdview/src/lib/protocol/subagents.ts:262–300`) — **không có** hash, HEAD, exit, suite. Vì vậy web không thể hiện "đã xác minh tại SHA" từ nguồn; chỉ hiện được "chưa xác minh".
- Transcript của Pi ghi `usage` từng lượt (`input, output, cacheRead, cacheWrite, reasoning, totalTokens, cost{…}`) — đo trên phiên của Cha: 9 596 bản ghi usage → token/chi phí **có nguồn** (do Pi tự tính theo bảng giá của nó, không phải hoá đơn).

### 2. D10 đề nghị [T]

| Bản ghi | Nội dung | Lấy từ | Công |
|---|---|---|---|
| VerifyProof | `requestRef, reportHash, headSha, dirty, exit, suites[{name,status,reason}], findings, ranAt, runner` | `verify.mjs` (+ thêm HEAD/dirty lúc bắt đầu), registry, RPC `agents.report` mở rộng | 2–3 ngày |
| RunUsage | `contextUsed/limit, inputTokens, outputTokens, cost (minor + currency), complete, source` | transcript Pi của worker (plugin đã biết file: `transcript.mjs`) | 1–2 ngày |
| RunEvent | `eventId, kind, toolName, status, startAt, endAt, parentEventId, detailRef` | transcript Pi → sự kiện có lọc (không log thô) | 3–5 ngày |

Thiếu bản ghi nào thì ô đó hiện "chưa có nguồn", không suy; chi phí chỉ hiện khi nguồn báo; web không tự chấm theo input tự do.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Cả ba bản ghi | hồ sơ bằng chứng đầy đủ (thiết kế EvidencePanel + RunTimeline + RunMetrics) | 6–10 ngày core trước khi O.7 có thứ gì |
| (b) | VerifyProof + RunUsage trước; RunEvent sau | có "đã xác minh tại SHA" và token sớm (~4 ngày) | dòng thời gian chưa có |
| (c) | Chỉ VerifyProof | tối thiểu cho "bằng chứng trước nút duyệt" (~3 ngày) | không có token, không có timeline |
| (d) | Để sau toàn bộ | 0 | O.7 không có gì để现 |

### 4. Chi phí, rủi ro

- Mọi bản ghi đều đi qua adapter (allow-list RPC) + plugin; không đụng frame.
- Rủi ro: hash/HEAD đúng nhưng runner chạy ở worktree khác với cái cha gộp → VerifyProof phải mang `worktreeRef`; thiết kế đã nêu.
- Chi phí từ Pi là *ước tính theo bảng giá*, không phải hoá đơn — nhãn "chi phí được nguồn báo".

### 5. Khuyến nghị [T]

(b). Cần chủ repo nói có/không với 3 điều:
1. VerifyProof (thêm HEAD/dirty vào `verify.json`, mở rộng `agents.report`) — làm trong O.7.
2. RunUsage từ transcript — làm cùng O.7.
3. RunEvent (timeline) — sau O.7.

**Chủ repo chọn (a) — 05/12 19:59 ("a")**: cả VerifyProof, RunUsage, RunEvent (Cha đề xuất thứ tự: VerifyProof → RunUsage → RunEvent, cùng O.7).

## D11 — Duyệt và gộp: hàng chờ theo request, diff theo SHA, guard gộp ở host

**Một câu:** gộp từ web chỉ bật khi có ba thứ — hàng chờ duyệt theo request, bằng chứng diff theo cặp SHA, và guard gộp nguyên tử theo SHA ở host. Riêng nút Merge đang có trong tab Branches là **một chạm, theo tên nhánh, không xác nhận, không ff-only** — rủi ro hiện hữu, không chờ thiết kế mới.

### 1. Hôm nay [Đ]

- Tab Branches: nút "Merge vào nhánh hiện tại" gọi thẳng `git.merge { branch }` (`components/git/BranchesTab.tsx:75`, `:65–66`): **không** `ConfirmDialog` (xóa nhánh thì có, `:81–97`), **không** `ffOnly`, **không** SHA.
- Adapter: `git merge --no-edit [--ff-only] <tên nhánh>` (`adapter/git.ts:135–136`) — không kiểm HEAD đích, không kiểm nhánh nguồn đã dịch; `git.merge` trong giao thức chỉ `{path, branch, ffOnly}` (`lib/protocol/git.ts:154`).
- `git.diff` chỉ có bản làm việc/staged theo file (`lib/protocol/git.ts:145`); không có diff `baseSha → candidateSha`.
- `agents.list` chỉ mang request hiện tại của worker; registry có verdict/report của mọi request nhưng web chưa có RPC đọc theo host.

### 2. D11 đề nghị [T]

| Phần | Nội dung | Công |
|---|---|---|
| C1 · ReviewSummary | RPC đọc mới (theo host, cursor): `requestRef, asOf, delivery, verdict?, proofRef?, candidateSha?, worktreeRef?, sourceState` | 1–2 ngày |
| C2 · DiffProof | RPC đọc mới `git.diffRange { path, baseSha, candidateSha }` với cờ `truncated`, adapter cap kích thước | 1 ngày |
| C3 · Guard gộp | `git.merge` nhận `expectedTargetSha` + `expectedSourceSha`; adapter kiểm cả hai **trong một lệnh** rồi gộp theo SHA nguồn; mặc định `ff-only`; nút Merge ở Branches đi qua cùng guard + `ConfirmDialog` nêu đích, nguồn, hai SHA | 1–1,5 ngày |

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Cả ba ngay (3–4 ngày) | web merge đủ điều kiện bật ngay khi có VerifyProof | làm hàng chờ trước khi có bằng chứng (D10) để lấp nó |
| (b) | C3 ngay; C1 + C2 trong O.9 sau O.7 | đóng rủi ro một-chạm hiện nay trong hơn một ngày; hàng chờ làm khi đã có proof | web merge bật trễ hơn O.7 một lát |
| (c) | Để sau toàn bộ | 0 | nút Merge một chạm, theo tên, tiếp tục |

### 4. Chi phí, rủi ro

- C3 không đụng frame (tab Git là công cụ của pane, ngoài frame terminal).
- Guard phải nằm trong **một** lệnh ở host; đọc lại SHA trong UI trước khi bấm không đủ (race ở host — thiết kế đã nêu).
- `ff-only` mặc định làm một số merge thất bại thay vì tạo merge commit — đúng ý "không tự tạo lịch sử".

### 5. Khuyến nghị [T]

(b). Cần chủ repo nói có/không với 3 điều:
1. Nút Merge ở tab Branches: thêm xác nhận (đích, nguồn, hai SHA) và mặc định ff-only — làm ngay.
2. Guard SHA nguyên tử cho `git.merge` ở host — làm ngay cùng (1).
3. ReviewSummary + DiffProof — làm trong O.9, sau O.7.

**Chủ repo chọn (a) — 05/12 20:04 ("a")**: cả ReviewSummary, DiffProof và guard gộp; Cha đề xuất làm guard gộp trước (đóng rủi ro một chạm), rồi DiffProof, rồi ReviewSummary.

## D12 — Phát hành: kiểm thứ đang phục vụ, không chỉ tag đã tạo

**Một câu:** checklist phát hành (bump → tag → package → registry → deploy → probe) trong web chỉ đáng tin khi mỗi bước có **chứng từ do nguồn ghi** (git, npm, runner, probe) gắn theo releaseId/commit; hôm nay các phép chứng minh phát hành là script rời ngoài repo, web chỉ đọc được mốc Git.

### 1. Hôm nay [Đ]

- Trong repo: `herdview/scripts/{deploy,verify,verify-public}.mjs`, `operator-run.sh`; **không có** bước nào ghi một bản ghi phát hành (`ReleaseRecord`) hay chứng từ từng bước (`StepProof`).
- Ngoài repo: các phép chứng minh phát hành 0.16.7/0.16.8 nằm ở `/tmp/hv-rel/*` (smoke, proof theo file, proof không rò env,…) — dùng một lần rồi thôi, không đọc lại được từ web.
- Giao thức Git của web có `git.log/show/branches` (`lib/protocol/git.ts:18–21`) → mốc Git và tag → commit đọc được; **không có** gì cho npm registry, tarball, deploy, bytes đang phục vụ (`:18–34` không có bump/tag/package/registry/deploy/probe).
- Server của web không được gọi URL tuỳ ý (thiết kế: "không cho người dùng nhập URL để server probe").

### 2. D12 đề nghị [T]

| Phần | Nội dung | Công |
|---|---|---|
| Bộ thu chứng từ (script/plugin trên host) | chạy 6 bước: version tại commit, tag → commit, `npm view` integrity + cài tarball sạch + suite bắt buộc, registry lan truyền, đối chiếu artifact/nhóm tiến trình sẽ restart + phê duyệt owner, hash bytes đang phục vụ so manifest; ghi `ReleaseRecord` + `StepProof[]` vào kho riêng (kiểu `device-store`, 0600) | 2–3 ngày |
| RPC đọc | bridge đọc kho, trả theo `releaseId`/cursor; không có RPC chạy | 1 ngày |
| UI | `ReleaseChecklist` + `ReleaseHistory` (thiết kế Phát hành); thiếu chứng từ → "chưa có nguồn" | 1–2 ngày |

Chính sách đi kèm: owner duyệt phát hành riêng; `accept` của cha hoặc push thành công **không** chứng minh đã deploy; rollback phải có bản ghi và probe mới.

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Đủ D12: bộ thu + RPC + UI (4–6 ngày) | hồ sơ phát hành đọc lại được từ web; không dựa script `/tmp` | nhiều ngày cho một việc chỉ owner dùng |
| (b) | Tối thiểu: một script ghi `release-proof.json` vào một thư mục chuẩn; bridge phục vụ file đó chỉ-đọc; web checklist hiện "có/không chứng từ" (1–2 ngày) | hết script rời; checklist có nguồn | không có cursor/lịch sử chuẩn, không probe tự động |
| (c) | Để sau | 0 | chứng từ phát hành tiếp tục nằm ngoài repo |

### 4. Rủi ro

- Bộ thu gọi npm registry từ host: cần giới hạn đầu ra (tên gói cố định), không URL tuỳ ý.
- "Đã deploy" chỉ khi đối chiếu được nhóm tiến trình/nhóm cgroup sẽ restart — nếu không chứng minh được thì dừng ngoài web (thiết kế đã ghi).

### 5. Khuyến nghị [T]

(b) trước (O.9), (a) chỉ khi anh muốn lịch sử phát hành đọc lại từ web cho nhiều máy. Cần chủ repo nói có/không với 3 điều:
1. Chính sách: owner duyệt phát hành riêng; accept/push không phải deploy.
2. Làm (b) tối thiểu trong O.9, hay (a) đủ.
3. Không bao giờ có RPC chạy release từ web.

**Chủ repo chọn (a) — 05/12 20:08 ("a")**: đủ D12 (bộ thu chứng từ + RPC đọc + UI); không RPC chạy release từ web.

## D13 — Học: tìm lại lý do theo ID, trạng thái vòng lặp, xu hướng

**Một câu:** "Học" cần bốn thứ — chỉ mục mốc (để reload vẫn tìm lại verdict/release theo ID), trạng thái vòng lặp đọc riêng cho Herdview, chuỗi số liệu theo thời gian, và chính sách ghi chú cá nhân. Hai thứ đầu rẻ, hai thứ sau phụ thuộc D10/D12.

### 1. Hôm nay [Đ]

- `loop.status` chỉ là op của Gate PWA (`src/web/app.js:1828`; handler ở `plugin/server/index.mjs:960–998`) — đọc `state.json` của plugin vòng lặp (`plugin/loop/server/index.mjs:15–64`) + đuôi log có giới hạn; Herdview không có đường đọc này.
- Insights là ảnh chụp trong phiên: `useInsights.ts:77–105`, `away-summary.ts`, `agent-clock.ts` — không có chuỗi theo thời gian; reload là mất.
- Ghi chú: prefs thiết bị, cắt theo `MAX_NOTES` (`NotesTab.tsx:60–82`); chưa có consent/namespace; ở cửa sổ công khai mọi người xem dùng chung một kho của origin.
- Mốc: registry của plugin Agents đã lưu request/verdict/report (SQL) — nhưng web chỉ đọc được request hiện tại của từng worker.

### 2. D13 đề xuất [T]

| Phần | Nội dung | Công | Phụ thuộc |
|---|---|---|---|
| LoopSnapshot | RPC đọc riêng cho Herdview, dùng lại trình đọc `state.json` (status, cycles, lastAudit, logTail **không** đưa thô); `auditError` khác `auditUnknown` | 0,5–1 ngày | — |
| Chỉ mục mốc | RPC đọc gộp registry Agents (+ ReleaseRecord của D12): `{hostId, workflowId, workerId, requestId, kind, releaseId?, sourceRef, at}` theo cursor | 2–3 ngày | D12 để có mốc release |
| MetricSeries | mẫu có `observedAt`, phạm vi, `complete`; lấy từ VerifyProof (D10) và StepProof (D12); retention/cursor | 2–3 ngày | D10, D12 |
| Ghi chú | opt-in, chỉ trên thiết bị, trần 200 [T] với xác nhận khi đẩy bớt; cửa sổ công khai chưa có namespace người dùng → chỉ nháp trong RAM | 2–3 giờ (UI) | — |

### 3. Lựa chọn

| | Nội dung | Được | Mất |
|---|---|---|---|
| (a) | Cả bốn | đủ "Học" như thiết kế | MetricSeries phải chờ D10/D12 mới có mẫu |
| (b) | LoopSnapshot + ghi chú ngay; chỉ mục và chuỗi số liệu sau D10/D12 | vòng lặp và ghi chú có ngay (~1 ngày); không làm chuỗi rỗng | lịch sử theo ID trễ hơn O.7 |
| (c) | Chỉ ghi chú | tối thiểu | Insights vẫn là ảnh chụp |

### 4. Rủi ro

- `logTail` của vòng lặp có thể chứa dữ liệu riêng → chỉ đưa `status`, số chu kỳ, lý do tạm dừng, kết quả audit; không đưa log.
- Ghi chú ở cửa sổ công khai: nếu sau này có namespace người dùng thì mới bật kho bền; hiện tại RAM-only.

### 5. Khuyến nghị [T]

(b). Cần chủ repo nói có/không với 3 điều:
1. LoopSnapshot (đọc riêng, không log thô) — làm ngay.
2. Ghi chú: opt-in, chỉ thiết bị; cửa sổ công khai chỉ nháp RAM.
3. Chỉ mục mốc + MetricSeries — sau D10/D12.

**Chủ repo chọn (a) — 05/12 20:11 ("a")**: cả bốn phần; Cha đề xuất LoopSnapshot + ghi chú trước, chỉ mục và chuỗi sau D10/D12.

**Sửa mục Ghi chú — 06/12 01:05 (chủ repo chọn (a) sau khi thấy hệ quả):** "opt-in" nghĩa là *tắt mặc định* làm ghi chú, đánh giá, phản ứng người dùng đã lưu **biến mất khỏi màn hình** cho tới khi bật công tắc. Chốt lại: **mặc định BẬT trong app cá nhân; chỉ nháp RAM ở cửa sổ chia sẻ** (vẫn đạt mục tiêu riêng tư — chưa có namespace người dùng ở cửa sổ công khai). Tắt công tắc phải xác nhận và xoá kho đã lưu. Triển khai: O5b-2b, commit `27c29094`.

## Tổng hợp (05/12 20:15) và thứ tự đề xuất

| Quyết | Anh chọn | Việc sẽ làm | Công [T] |
|---|---|---|---|
| D01 | (a) | link `#host=<vân tay>&pane=`, bộ tra, URL mang host, `Notification.tag` mang host; khoá tab tool/nháp Files/New… theo host (pin và thông báo đã theo host sẵn — sửa lại 21:10) | ~2 ngày |
| D02 | (a) + (c) | frame giữ; E1 dịch nhãn toolbar/keybar và E3 ô phím 44×44 hàng phím phone **cùng làm trong O.5b**, một baseline; **E2 bỏ** (D03 đã bỏ) | E1 0,5 ngày; E3 0,5–1 ngày |
| D03 | bỏ | không làm | 0 |
| D04 | (a) | Subagents entry, Explorer sheet, Cần bạn trước, New… sheet, 44×44 ngoài frame | 2–3 ngày |
| D05 | (a) | từ vựng 5 trạng thái pane / kết quả request / số có mẫu số; HealthSample (core) | 1 ngày + 2–3 ngày |
| D06 | (a) | bỏ "Gia hạn", bộ đọc trả loại, khoá khi hết hạn | 0,5–1 ngày |
| D07 | (c) | không làm (rủi ro ghi nhận) | 0 |
| D08 | (a) | cảnh báo + xác nhận nhớ trên máy; xác nhận Quên | 2–3 giờ |
| D09 | (a) | chính sách; chip → chèn nháp; HandoffEvent (core); DecisionRecord (core, sau O.7) | 2–3 giờ + 1–2 ngày + 3–5 ngày |
| D10 | (a) | VerifyProof → RunUsage → RunEvent (core) | 6–10 ngày |
| D11 | (a) | guard gộp SHA + xác nhận nút Merge (làm sớm); DiffProof; ReviewSummary (core) | 3–4 ngày |
| D12 | (a) | bộ thu chứng từ phát hành + RPC đọc + UI | 4–6 ngày |
| D13 | (a) | LoopSnapshot; ghi chú opt-in; chỉ mục mốc; MetricSeries | 1 ngày + 4–6 ngày |

**Tổng ước tính:** ~35–40 ngày công, trong đó core (plugin/adapter/runner) ~25 ngày.

**Thứ tự đề xuất [T] (đổi so với roadmap cũ ở chỗ kéo guard gộp lên sớm vì là rủi ro hiện hữu):**
1. **O.5a — đúng đích (3–4 ngày):** D01 link/resolver/Back/thông báo; D06; D11 guard gộp + xác nhận nút Merge; sửa Enter-IME ở New…; fixture hai host trùng key.
2. **O.5b — đúng chữ/đủ đích (5–7 ngày):** D01 khoá tool/nháp/pin/New…; D02 E1 + E3 (một baseline); D05 từ vựng; D04 phone (Đích vào chip header); D08; D09 chip; D13 LoopSnapshot + ghi chú.
3. **O.7 — bằng chứng (10–12 ngày, core):** D10 VerifyProof → RunUsage → RunEvent; D09 HandoffEvent.
4. **O.8 — đo và tối ưu (3 ngày):** D05 HealthSample; ngân sách §4.
5. **O.9 — duyệt, phát hành, học (12–15 ngày, core):** D11 DiffProof + ReviewSummary; D12; D13 chỉ mục + MetricSeries; D09 DecisionRecord.

**Đã chốt thêm (05/12 20:52):** D01 link dùng vân tay 12 hex; D04 Đích trên phone theo (ii) chip header thành pill.

**Chốt nốt 05/12 20:58:** D02 E1 + E3 cùng làm trong O.5b (một baseline). **D01–D13 chốt sạch; không còn điểm chờ.**

## Bắt đầu O.5a (05/12 21:10)

**Chủ repo:** "viết brief cho O.5a rồi bắt đầu ngay; tận dụng subagent **glm-5.4 max** cho các công việc nặng, nếu chỉ impl theo mô tả có sẵn thì dùng **gpt-6.1-terra high**."

- Brief `briefs/O5a-1-target.md` (việc nặng: vân tay, bộ tra, link, fixture hai host) → `zai/glm-5.4 --thinking max`.
- Brief `briefs/O5a-2-guard.md` (impl theo mô tả: guard gộp SHA, Enter-IME, hết hạn) → `openai-codex/gpt-6.1-terra --thinking high`.
- Baseline frame-diff cho worker: `/tmp/hv-baseline/package/herdview/dist` (tarball npm 0.16.5, 603 asset).
- Model id đo từ `~/.pi/agent/models-store.json`: `zai/glm-5.4` (thinking low/high/max), `openai-codex/gpt-6.1-terra` (low…max).
- **Diễn biến:** `195bb365` giao 21:09:36 (glm-5.4 max, checkout hiện tại). 21:22 một lệnh bash heredoc không có timeout treo 46 phút; 22:08:41 chủ repo tự ngắt (request `6658dc1e` kết thúc `interrupted`, không có `CANDIDATE`) rồi nhắn thẳng vào pane worker "hãy luôn có timeout". Tại 22:12 checkout có thay đổi chưa commit: `lib/client/host-fingerprint.ts` (131 dòng), `back-layers.ts` (+200/−39), `notifier.ts` (+9), `test/deep-link.test.ts` (392 dòng); Cha chạy file test đó trong env sạch với trần 90 s: không chạy xong, test 14 `not ok` — là ảnh chụp lúc worker đang sửa, chưa nghiệm thu. Luật mới cho mọi brief: lệnh bash phải có `timeout`.

### O.5a — phần D01 nghiệm thu (05/12 22:50, commit `915eb038`)

- Worker `195bb365` trả `CANDIDATE` 22:33 trong lượt trả lời tin nhắn trực tiếp của chủ repo (vì vậy không có callback). Cha kiểm lại trong chính checkout này, env sạch: `tsc` sạch; `node --test` 823 / 820 pass / 2 fail / 1 skipped — 2 fail **y hệt ở HEAD** (worktree tách rời, cần herdr-core thật); vân tay = `node:crypto` trên vector cố định và quét độ dài (script của Cha); suite mới `deeplink` (desktop + phone) và `fleet`, `workbench`, `s8-shell` pass trên build Cha tự dựng; frame-diff với dist 0.16.5 **identical ở 8 cỡ**.
- Đã có: link `#host=<vân tay>&pane=<tên>` (12 hex; `local` muối theo id bản cài), bộ tra thuần, trình chọn (Dialog/Sheet + Row), URL ghi dạng mới, `Notification.tag` mang host, 9 khóa i18n vi/en.
- Sửa kèm hai lỗi có sẵn: `applyPaneDeepLink` treo trang khi theo link tới pane không tồn tại và một host đổi trạng thái; `main.tsx` văng lúc boot với `#pane=%E0`.
- Còn cho O.5b: tab Git/Files, nháp Files, xem trước New… vẫn theo (workspace, pane/cwd) không host.
- Ghi chú nhỏ: `Notification.tag` dùng id host thô (dài, chứa chuỗi Gate) — chỉ là nhãn nội bộ, không hiển thị; có thể đổi sang vân tay ở O.5b.

### O.5a — phần 2 nghiệm thu, O.5a xong (05/12 23:25, commit `7249d590`)

- Worker `5bc576d5` (gpt-6.1-terra high) request đầu **từ chối**: chỉ đọc code rồi "nhường lại toàn bộ phần triển khai" không nêu lý do. Cha gửi request mới với ba làm rõ (2 test fail có sẵn; AGENTS.md chỉ cấm protocol/adapter của frame; "không commit" = viết code để chưa commit). **Model đổi trong pane lúc 23:02:55 sang `zai/glm-5.4` max** — không phải Cha (lần thứ hai trong ngày, như 16:52); câu trả lời cuối do glm-5.4 viết sau ~13 phút của terra.
- Đã có: `git.merge` bắt buộc hai SHA 40 hex, `ffOnly` mặc định true; adapter kiểm và gộp **trong một lệnh shell ở host** qua shell alias của git rồi gộp theo SHA nguồn; lỗi có kiểu `targetMoved` / `sourceMoved` / `guardFailedAfterMerge` kèm SHA thực; nút Merge qua `ConfirmDialog` (đích, nguồn, hai SHA, ô "cho phép merge commit" tắt mặc định). Enter không tạo lúc IME compose. `readShareExpiry` trả kiểu có dấu; bỏ "Gia hạn"; hết hạn (hạn đã qua hoặc 410/401) khoá cả cửa sổ bằng một thông báo, không nút, không đụng pairing.
- Cha kiểm trong checkout này (env sạch): `tsc` sạch; herdview 827 / 824 pass / 2 fail có sẵn / 1 skipped; 4 file test đổi 38/38; suite gốc 618 / 602 / 0 fail / 16 skipped. **Probe riêng của Cha** qua adapter thật + git thật: nhánh không tồn tại → `sourceMoved`; chèn lệnh qua tên nhánh → `invalid_params`; SHA ngắn → `invalid_params`; mặc định ff-only; không ff được → `git_failed`, HEAD nguyên, không để trạng thái merge; `ffOnly:false` → merge commit có cha đầu là đích; xung đột → giữ trạng thái merge để huỷ. Firefox trên build Cha tự dựng: `new-dialog`, `feedback`, `workbench`, `s8-shell`, `share` pass; frame-diff identical 4 cỡ.
- Suite `feedback-firefox.mjs` **đỏ** khi Cha chạy (bước D còn assert nút "Extend" đã bỏ) — Cha sửa bước D theo hành vi đã chốt và thêm bước D2 (hạn ở quá khứ → khoá cả cửa sổ). Worker không chạy suite này.
- Lệch brief / việc còn lại: (1) thông báo khoá là `div` inline style, chưa ghép recipe kit — làm ở O.5b; (2) guard dùng shell alias cần `sh` trên host — chưa đo trên host Windows; (3) `npm run dev` trả SPA fallback cho `/__operator/session` nên trang dev hiện "không đọc được hạn phiên" — phiền nhỏ khi phát triển; (4) `readShareExpiry` coi 404 là "không có hạn" (bridge cục bộ), 401 là hết hạn.
- **O.5a xong đủ 5 mục:** link mang host (D01), hết hạn (D06), guard gộp + xác nhận (D11), Enter-IME, fixture hai host trùng key. Chưa deploy, chưa phát hành: ba lỗi có sẵn đã sửa (treo trang theo link hỏng, văng boot `#pane=%E0`, Merge một chạm) vẫn còn trong bản 0.16.8 đang chạy và trong 0.16.9 đã tag chưa phát hành.

## Bắt đầu O.5b (05/12 23:35)

**Chủ repo (22:58):** "viết brief O.5b rồi giao tiếp ngay; xong O.5b rồi mới bump."

Thứ tự giao, tuần tự trong checkout hiện tại (mỗi worker một lượt, Cha nghiệm thu rồi mới giao tiếp):
1. `briefs/O5b-1-host-keys.md` → `openai-codex/gpt-6.1-terra` high — tab Git/Files và nháp Files theo host, New… kiểm đích trước khi gửi, thẻ thông báo dùng vân tay, xác nhận nhớ pairing/Quên (D08), chip Agents chèn nháp (D09-P3), `/__operator/session` trả HTML ở dev server.
2. `briefs/O5b-2-words-loop-notes.md` → `zai/glm-5.4` max — từ vựng 5 làn + kết quả request + số có mẫu số (D05), `loop.status` đọc riêng không log thô + thẻ LoopStatus (D13), ghi chú opt-in/trần 200/RAM ở cửa sổ chia sẻ (D13).
3. `briefs/O5b-3-phone-frame.md` → `zai/glm-5.4` max — phone: Subagents entry, Explorer sheet, New… sheet, Đích vào chip header (ii), nút header ≥ 44×44 (D04); dịch 14 nhãn frame + phím 44×44, một baseline, ghi ngoại lệ vào AGENTS.md (D02 E1/E3).

Luật trong mọi brief: lệnh bash phải có `timeout`; không heredoc dài. Sau O.5b: bump 0.16.10 (gộp O.5a + O.5b), baseline frame-diff mới lấy từ dist gói 0.16.10.

### O5b-1 nghiệm thu (06/12 00:05, commit `1e419e0b`)

- Worker `6989df84` (terra high) hai lượt: lượt 1 tự dừng sau 3 phút với 2/7 mục (hoãn); lượt 2 làm nốt. Một chỗ Cha bắt sửa: `paneToolItems` gọi hook `useHost()` trong hàm thường — đổi thành tham số, `TerminalPane.tsx:254` đổi đúng một dòng, frame-diff vẫn identical.
- Đã có: tab Git/Files và nháp Files theo host; New… ghi host lúc mở, kiểm host/online/act ngay trước khi gửi, đổi đích thì bỏ form (`create.targetChanged`), lỗi tạo thì mở Explorer của host đó, không Thử lại; nhớ pairing trên máy phục vụ có cảnh báo + ConfirmDialog riêng; Quên có xác nhận nêu không thu hồi tại Gate; chip Agents chèn nháp (kể cả `read`), bỏ đường gửi thẳng; thẻ thông báo dùng vân tay; dev server trả HTML coi là không có hạn.
- Cha kiểm: `tsc` sạch; herdview 830 / 827 pass / 2 fail có sẵn / 1 skipped; 9 suite Firefox trên build Cha tự dựng pass (`cloud` đỏ vì bước Forget chưa có xác nhận — Cha sửa); frame-diff identical 8 cỡ.
- **Lệch brief, chuyển sang O5b-3:** chip chèn nháp nhưng chưa mở composer; người dùng còn bấm Reply… rồi Gửi.

### O5b-2 nghiệm thu (06/12 00:55, commit `070e78c8`) và O5b-2b (06/12 01:35, commit `27c29094`)

- Worker `1cd4aae7` (glm-5.4 max), brief `briefs/O5b-2-words-loop-notes.md`, 23:51 → 00:45, một lượt trả `CANDIDATE` đầy đủ.
- Đã có: **một từ vựng** (`src/lib/client/pane-lane.ts`) — đang chạy · cần bạn · xong việc · rảnh · chưa biết — đọc ở explorer, bảng/list Agents (5 từ treo lên bảng 3 làn của vendor qua biến CSS, không sửa `vendor/`), kit Row/TabStrip/PaneSummary/WorkspaceTree/AgentDetail, báo động; kết quả request qua `request-outcome.ts` + `request-words.ts`; **mẫu số được đếm** (`fleet-counts.ts`): "Host kết nối n/N", "Máy herdr-core n", chưa xác nhận thì ghi "chưa xác nhận", không bao giờ thành 0; máy herdr-core không còn cộng vào "Host kết nối". **`loop.status`** (D13): RPC chỉ đọc ở `src/lib/protocol/loop.ts` + `adapter/loop-status.ts`, đọc `state.json` của plugin vòng lặp trên host, trần 64 KB, không sửa `plugin/**`, không đọc `logTail`; thẻ `LoopStatus` trong Insights vẽ chữ không chỉ màu. **Ghi chú** (D13): `notes-store.ts` thuần, trần 200 có hỏi, cửa sổ chia sẻ luôn chỉ RAM, poll vòng lặp 30 s.
- Cha kiểm (env sạch): `tsc` sạch; 869 test / 866 pass / 2 fail có sẵn ở HEAD / 1 skipped. `npm run verify` đầy đủ **đỏ 2 suite mà worker không báo**: `s6c-machines` "DOM timeout: table remove confirmation" — chạy riêng pass, chuỗi `removeTitle` không đổi → flake dưới tải; `cloud` "the roster's Machines row" — test đòi chữ "online", dòng giờ là "Hosts connected n/N" → Cha sửa `cloud-firefox.mjs:62`. Frame-diff với dist 0.16.5 identical 8 cỡ.
- Việc mở Cha bắt được khi đọc code: tắt công tắc **xoá kho đã lưu không hỏi**; mặc định tắt **ẩn dữ liệu cũ**. Worker được hold, chủ repo chọn **(a)** (xem D13 §5), request tiếp theo `briefs/O5b-2b-consent.md` (00:58 → 01:25): consent mặc định BẬT, `"0"` mới là tắt; tắt → `ConfirmDialog` (ghi chú, đánh giá, phản ứng), Hủy giữ nguyên, xác nhận xoá 3 pref và giữ nội dung làm nháp RAM; `carryOver`/`carryOverRecord` mang nháp vào prefs khi đổi nhà ram → prefs; bỏ chữ "saved" lặp ở `herdr.notice.count`; bỏ key không dùng `ux.learn.auditError`.
- Cha kiểm O5b-2b: `tsc` sạch; 872 / 869 pass / 2 fail có sẵn; `npm run verify` đầy đủ **34 pass / 0 fail / 3 skipped**, gồm suite mới `insights-notes` (dữ liệu cũ hiện mà không đụng công tắc; tắt có hỏi; bật lại carry-over, tải lại còn; cửa sổ chia sẻ không ghi; rời cửa sổ chia sẻ mang nháp về prefs); frame-diff identical 8 cỡ. Verdict `accept` 01:37, worker đóng.
- Chấp nhận hai điểm còn lại: chuỗi rỗng "tắt" của bản `070e78c8` (chưa phát hành) đọc thành bật; bỏ đánh giá lúc ở RAM không để tombstone — chỉ chạm được ở cửa sổ chia sẻ, nơi đánh giá đã lưu của chủ phải còn nguyên.
- Chưa kiểm: hiển thị thật của `LoopStatus` với `state.json` thật của host; bản dịch trên màn hình (Cha chỉ đọc chuỗi i18n).

### O5b-3 nghiệm thu tạm; bump 0.16.10 (06/12 08:20, commit `445b5e54`, release `41efa12a`, tag `v0.16.10`)

- Worker `6912e341` (glm-5.4 max) bị cắt 02:08:31 bởi **lỗi billing của zai** (không phải lỗi worker) sau 45 phút, để lại 26 file sửa dở; Cha `send` lại trên cùng phiên (`briefs/O5b-3-resume.md`) 06:54, nhận `CANDIDATE` ~07:50. Chủ repo nói "bump" 08:1x sau khi đọc báo cáo nghiệm thu tạm.
- Đã có: **D02 E1** mọi nhãn frame qua `t()` (23 khóa vi/en; Cha kiểm bằng script riêng: 16/16 nhãn cứng được thay đọc đúng từng byte chữ Anh ở HEAD; suite tìm nút theo testid). **D02 E3** ô chạm 44×44, mặt vẽ vẫn pill 18 px (`::before`); khung ngắn (< 500 px cao) giữ dải mỏng. **D04**: Subagents vào menu ⋯ ứng dụng (trước phone không có lối); Explorer thành kit Sheet, "Cần bạn" đứng trước; New… chân sheet theo `visualViewport`; pill "● act"/"● read"; mọi nút header 44×44 (band 40 → 44 px); "Reading tools" thành hàng đầu ⋯ pane, gập thanh trạng thái thành mục ⋯ ứng dụng. **D09** (chuyển từ O5b-1): chip trả lời mở luôn composer.
- Số đo 390×844 (worker, Cha xem ảnh before/after): header 40 → 44 px; nút header 32×32 → 44×44 (tâm + 4 góc); thân pane **783 → 753 px** (−4 header, −26 hàng phím); hàng phím 21 → 47 px; **phím nhìn thấy không cần lướt: 8 → 6 trọn + ↑ cắt một phần, ↓ phải lướt** (⌨ gọi bàn phím cũng rộng 28 → 44) — hệ quả tất yếu của 44 px trên màn 390; chủ repo đổi được thứ tự trong "Chỉnh thanh phím".
- Cha kiểm (env sạch): `tsc` sạch; 872 / 869 pass / 2 fail có sẵn / 1 skip. **frame-diff vs dist 0.16.5:** identical 1440×900 fine, 1024×768 fine; khác 50 thuộc tính ở 390×740 coarse/fine, 49 ở 768×1024 coarse và 1024×768 coarse (39 trên ô phím, còn lại biến kế thừa `--hv-bottom-stack` 19 → 45 px); 2 thuộc tính ở 640×360, 844×390 — đúng ngoại lệ D02, ghi ở `herdview/AGENTS.md`.
- `npm run verify` đầy đủ: 33 pass / **1 fail `s5-workbench`** (chờ write `pane.zoom`, `:368`). Chạy riêng xen kẽ trên cùng máy: bản mới 2 fail / 13, bản cũ 0 / 12 — chưa đủ kết luận (p ≈ 0,23). **Lượt khép lại đang chạy** (`briefs/O5b-3b-close.md`, request `131dccad`): đo A/B ≥ 20 mỗi bên, tìm nguyên nhân; sửa câu sai trong AGENTS.md (nút chiếm chỗ là ⌨ gọi bàn phím, không phải "Edit key bar"); đo hit-test ↓/→ sau khi kéo hàng phím. Ba câu của worker Cha đã chốt: band theo `--hv-frame` (đồng ý), dời 2 nút vào menu (đồng ý), kéo 44×44 ra 561–767 px (chưa — follow-up).
- **Bump 0.16.10** theo lời chủ repo ("bump" ≠ "phát hành"): `41efa12a` đổi `package.json` + `package-lock.json`; tag annotated `v0.16.10`; push 42 commit + tag (repo public; Cha quét: không ảnh, không chuỗi giống bí mật). Root code không đổi từ v0.16.9. **Chưa phát hành npm, chưa deploy.** Commit khép cuối của O5b-3 nằm sau tag (chỉ test/tài liệu dự kiến).
- **Phát hành npm** (chủ repo: "phát hành", 06/12 08:42): `npm pack` trong worktree detached tại tag `v0.16.10` (prepack chạy `build:cloud` + `build:view`) → `bom0792-herdgate-0.16.10.tgz`, 850 file, 2,7 MB; `herdview/dist` của tarball trùng tên 603 asset + `index.html` với baseline; so với 0.16.8 chỉ **thêm 4 file** (`adapter/loop-status.ts`, `src/lib/protocol/loop.ts` và hai bản `view-runtime`), không bỏ file nào. `npm publish <tarball>` — PUT **202** 08:42:31 (npm báo "being processed"), registry có 0.16.10 lúc 08:48:41 (`latest`). Cha kiểm: packument `dist.shasum` `0a93861bdf09c42ca979b1a5ab9c23ae19ad8b62` và `integrity` sha512 `Cg0t09QYEo5i3…` = tarball local; cài vào prefix sạch **từ registry**: `diff -rq` 850 file identical tarball, `herdgate --version` → `0.16.10`. Chưa mở cửa sổ công khai, chưa `herdgate update` máy nào — chờ lời chủ repo. Ghi nhận: `curl` thẳng URL tarball bị 404 trong vài phút đầu (cache âm của CDN sau các lần hỏi trước khi xử lý xong), còn npm tải bình thường.
- **O5b-3 khép lại (06/12 09:45, commit `c3b8b3f5`, verdict `accept`):** flake `s5-workbench :368` truy ra — **có sẵn từ trước**, không phải do O5b-3: sau một pick ghi, `mutate()` của Explorer giữ `busy` tới khi snapshot trả về (`WorkspaceTree.tsx:312–325`), mọi hàng ghi `disabled: busy` (`:385–573`); suite mở menu kế tiếp 27–46 ms sau pick trong khi cửa sổ `busy` dài 26–49 ms → hàng "Zoom this pane" `aria-disabled` lúc click, vendor bỏ qua. Giả thuyết "menu đang đóng" của Cha sai (trace bác). Số đo gộp: bản mới 5/99, bản cũ 2/62 (p = 0,71); chứng minh tất định: fixture trả chậm 250 ms → suite cũ 15/15 fail, suite sửa 15/15 pass. Sửa chỉ ở suite: `menu()` đợi menu cũ đóng; `item()` đợi hàng hiện **và không `aria-disabled`**, sau pick đợi menu đóng. Cha kiểm: suite sửa × build `445b5e54` 10/10; `npm run verify` đầy đủ **34 pass / 0 fail**; `tsc` sạch; node 869/872.
- **Sửa số của Cha:** brief ghi "trước 8 phím trọn kể cả ↓" — sai. Cha chạy lại script của worker trên ba dist (0.16.5, build `445b5e54`, tarball đã phát hành; ba kết quả khớp): trước **7 phím trọn + ↓ cắt** (≈20–26/40 px); sau **6 phím trọn + ↑ cắt còn 32/44 px, ↓ phải lướt**; kéo 294 px thì ↓ và → trúng tâm + 4 góc (touch lẫn mouse), không gửi rpc. `AGENTS.md` đã sửa đúng đối tượng (⌨ gọi bàn phím mềm rộng 28 → 44 px là thứ chiếm chỗ; "Edit key bar" nằm cuối hàng cuộn).
- Follow-up (có sẵn cả hai bản, chưa sửa): **mouse bấm vào khe 4 px giữa hai phím làm focus rời terminal** (`main` nhận focus; touch không bị); sửa một dòng ở `KeyBar.tsx` — làm ở lát sau kèm frame-diff. Follow-up khác: 44×44 cho dải 561–767 px (chưa làm theo lời Cha).
- **Baseline frame-diff mới:** `/tmp/hv-baseline-0.16.10/package/herdview/dist` — `vite build` từ worktree detached tại tag `v0.16.10` (`/tmp/hv-baseline-0.16.10/tree`), 603 asset, tên asset + `index.html` trùng khớp build Cha đã nghiệm thu; so với baseline 0.16.5: identical ở 2 cỡ desktop fine, khác đúng hàng phím ở cỡ touch/phone; tự so với chính nó identical. Khi phát hành sẽ đối chiếu với dist trong tarball npm.

## Bắt đầu O.7 (06/12 09:30, chủ repo: "2" = bắt đầu O.7)

- **Đo lại trước khi giao — ba chỗ lệch:** (1) D10 §1 nói "verify.mjs chưa ghi HEAD/dirty" — **sai**, runner đã ghi `head`/`dirty`/`at` (`verify.mjs:293–298`); thiếu thật: `worktree`, `runner`, `finishedAt`, lý do skip dạng máy, `reason` cho fail. (2) Plugin **tin** `report.hash`, không tính lại (`readEvidence`, `control.mjs:294–304`). (3) Callback gửi ngay lúc có câu trả lời (`return.mjs:61,72–80`) → lần verify chạy **sau** câu trả lời không bao giờ nằm trong callback của request đó; cha đọc ở `results`/`report`.
- Hậu quả thực tế: mọi worker của phiên này làm trong thư mục cha → `verify <id>` từ chối (`:1693`) → verify cha chạy tay không gắn được vào request nào. Đó là lỗ chính O7-1 bịt.
- Viết `O7-evidence-core.md` (hợp đồng lõi: RequestTree, VerifyProof 5 trạng thái, RunUsage/RunEvent, HandoffEvent, thứ tự O7-1→4, triển khai bundle) và `briefs/O7-1-verify-proof.md` (bản đầu 14,3 KB bị CLI từ chối: giới hạn 12 KiB → 9,5 KB). Baseline đo: 3 file agents test 102/102 trong 282 s; protocol/adapter/verify-runner 50/50 trong 2 s.
- Triển khai [Đ]: CLI `herdgate agents` và adapter chạy **bundle đã đăng ký với Herdr** (`bundle-b441…`, cài 04/12 11:23, trùng HEAD cho mọi file plugin), không phải checkout → code O.7 có hiệu lực trên máy này sau `node bin/herdgate.mjs agents install` (việc của chủ repo).

### O7-1 nghiệm thu (06/12 11:25, commit `3e663dc0`; kèm sửa `verify-public` `7279b420`)

- Worker `643e15f3` (glm-5.4 max, request `065452c5`, 09:50 → 10:36; cờ `request_too_long` chỉ là nhãn ≥ 30 phút, không tự ngắt). Nhận `CANDIDATE` với bảng cổng: trio 104/104, verify-proof 9/9, install 6/6, tsc sạch, herdview 878/881 (2 fail có sẵn), build OK, `s4-agents` + `fleet` pass.
- Cha đo lại (env sạch): agents 5 file **121/121** (377 s, gồm 2 test Cha thêm); herdview tsc sạch, focused 74/74, full **881/878 pass/2 fail có sẵn/1 skip**; Firefox `--only s4-agents` pass 32 s, `--only fleet` pass 22 s (report runner mới: `worktree`, `runner`, 36 job `skipKind: selected`).
- **Trên bản sao registry thật** (`workers.sqlite` + `reports`, không `pi/`; wrapper `herdr` trả `plugin list` trỏ vào checkout, `config-dir` trỏ tới bản sao — registry thật không đổi: history thật không có "verify attached", sha file report thật như cũ): attach gate O5b-3b (`/tmp/hv-o5b3-verify/out2`, exit 0, runner cũ) vào request lịch sử `131dccad` của worker đã đóng `6912e341` → `partial` (3 job skip không có `skipKind` — report runner cũ không bao giờ `verified`), `headMatch: null`; `report --request` có verification 37 suite (10,9 KB JSON); gắn report mới runner vào `643e15f3` → `partial` (36 `selected`), "HEAD matches"; sửa `report.json` một dòng trắng → `unbound`, exit 1, hai hash hiển thị; `--request` sai → "has no request … on record; nothing was changed", exit 1; `results -a` có dòng gọn.
- **Hai lỗi Cha tìm ra và sửa trong lúc nghiệm thu (test red→green):** (1) request gửi **trước** khi có tree bị `withTreeEnd` đọc bù tree hiện tại: `131dccad` (kết thúc ở HEAD `396590fd…`) bị ghi `headAtEnd 595dceb1` → "HEAD differs" — sai; giờ request không có `tree` thì giữ không biết. (2) `transcriptEvents()` trả `[]` khi không có transcript nhưng `history()` đọc `.events` → `history` of worker không transcript chết "transcript.events is not iterable" (có từ `57d8c1eb`, cả trong bundle đang bật).
- Số đo thêm: hash tính lại == hash ghi ở 4/4 report thật; proof 37 suite 7,4 KB pretty, dạng gọn 300–490 B; file report thật lớn nhất 6,8 KB → `MAX_REPORT_BYTES` 512 KiB là trần xấu nhất (worker nói "37 suite vượt 64 KiB" — không đúng về số, nhưng trần mới hợp lệ).
- Chấp nhận lệch: runner ghi `finishedAt` epoch ms (proof ISO); lần gắn sau nhất thắng kể cả `unbound` (log giữ từng lần); `verify <id> -- cmd` + `--request` bị từ chối.
- **Bug ngoài phạm vi, sửa luôn (`7279b420`):** `deploy.mjs` thoát 0 sau 6 s không in verify, không in deadline (đo lúc mở cửa sổ 09:57): vòng warm-up của `verify-public.mjs` đợi bằng `setTimeout(...).unref()` → GET đầu lỗi/530 thì event loop rỗng, Node thoát mã 0. Chứng minh: preload làm GET đầu fail 1 lần → `exit 0, 0 dòng`; đối chứng 13 dòng OK. Sửa: giữ một `setInterval` ref'd tới `finish()`. Test mới với sleep mặc định trong tiến trình con: trước thoát 13, sau 7/7.
- Còn: `agents install` (bundle mới) để O7-1 có hiệu lực thật; O7-2 `briefs/O7-2-run-usage.md` (đã viết, 7,4 KB); report runner cũ luôn `partial` (nếu muốn: map lý do skip chữ → skipKind); `travels with the next result and callback` hơi lệch cho worker đã đóng.
- Bộ test gốc `node --test test/*.test.ts` (env sạch, các file chạy song song): lần 1 **631/613 pass/2 fail** — hai test `loop-status-op` (`.test.ts:109`, `:140`) treo "no loop.status reply within 30000ms"; chạy riêng 6/6 trong 2 s; lần 2 **631/615 pass/0 fail/16 skip** (cùng test 278 ms). Flake do tải của chính bộ test (trần 30 s spawn), không đổi theo O7-1.

### O7-2 nghiệm thu (06/12 11:55, commit `b3fec557`)

- Cùng worker `643e15f3` (mở lại trên phiên đã lưu, request `094d87fc`, 11:13 → 11:40; 106 lượt, 19,0 M token, $5,57 theo Pi). Nhận `CANDIDATE`: trio 108/108, run-trace 13 + install 6 + verify-proof 9, tsc sạch, herdview 884/887 (2 fail có sẵn), build OK, `s4-agents` + `fleet` pass; số liệu thật của transcript `1cd4aae7`: request 1 301 lượt $14,52, request 2 80 lượt $2,57.
- Cha đo lại (env sạch): agents 6 file **136/136** (395 s); herdview tsc sạch, full **887/884 pass/2 fail có sẵn/1 skip**; Firefox `--only s4-agents` pass 32 s, `--only fleet` pass 22 s.
- **Trên bản sao registry thật + transcript hardlink** (giữ inode của proof; `cp` thường → `lineage` vì proof ghi dev/ino): request `0d0f45dd` của `1cd4aae7` → 80 lượt, 8.795.304 token (in 88.862, out 43.402, cache read 8.663.040, reasoning 19.831), $2,5678, context 56.608 / 1.000.000, 79 tool call, 2 lỗi, 1 compaction, 00:58:55 → 01:13:12 — **trùng từng số** với script độc lập của Cha (tách đoạn theo dòng user, cộng `usage`). Request `094d87fc` → 106 lượt, context 254.400. Con trỏ: trang sau đúng (`10cd8b85#1 tool read | 746dbfe4 message`); cursor lạ → exit 1 "Unknown cursor"; sai dạng → từ chối; `--request` cũ hơn proof → `no_proof` (exit 0); `--request` không tồn tại → exit 1. `report` in dòng `usage`. JSON của trace chỉ có khoá `detailRef,durationMs,endAt,eventId,kind,parentEventId,request,role,startAt,status,tokensBefore,toolName` — không có `text`/`content`/`arguments`, không có chữ của request.
- Refactor `transcript.mjs` (`forwardLines` + `entryGate` dùng chung): đọc từng dòng — luật nhài/khớp prompt/tool_result giữ nguyên; bộ test transcript (không đổi) xanh.
- Chấp nhận lệch (ghi vào hợp đồng §3): `kind: "thinking_change"` (theo interface đã định kiểu; chữ "cùng tên" của Cha sai); `startAt` có thể `null`; `tool` có `role: "toolResult"`; `file`/`edge` → `no_file`/`lineage`, đọc lúc Pi ghi → `busy`; `trace` exit 0 ngay cả khi có `reason`.
- Ghi chú vận hành: worker chạy `npm run build` làm mới `herdview/dist` (gitignored; `herdgate view` cục bộ phục vụ từ đó) — sau commit `b3fec557` dist khớp HEAD; brief sau phải ghi lại luật "build ra /tmp".


### Cài bundle mới, push, `docs/research/…crossdesk` (06/12 11:56–12:05, chủ repo: "được theo khuyến nghị", "push")

- **`node bin/herdgate.mjs agents install` 11:56:26** → `bundle-8b73faee289d4071c911c063c57e0b9a`, `enabled: true`, Herdr xác nhận đúng `plugin_root`; **21/21 file của bundle khớp từng byte với `git show HEAD:plugin/agents/…`** (`6ad0299f`; `herdr-plugin.toml` chỉ khác ở đường dẫn node tuyệt đối, đúng `install.mjs:49–52`); `verify-proof.mjs` + `run-trace.mjs` có trong bundle; loader Pi inbox được làm mới (`piReloadRequired: true` — phiên Pi đang chạy giữ loader cũ tới khi reload; `pi-inbox.mjs` không đổi giữa hai bundle). Không shim (chưa từng có).
- O7-1/O7-2 có hiệu lực thật: `agents trace 643e15f3` đọc được (23 lượt lúc 11:56, $1,7246, context 286.977); **`agents verify 6912e341 --attach /tmp/hv-o5b3-verify/out2 --request 131dccad…` → `partial`, exit 0** (34 pass / 0 fail / 3 skipped, sha256 `88632936…`, dòng log sống 11:56:38) — gate chạy bằng runner cũ nên đúng luật là không bao giờ `verified`.
- **Bài học C28 (suýt sai):** worker O7-3 ghi file đầu tiên lúc **11:56:29–11:56:38**, tức 3–12 giây *sau* khi install copy checkout (11:56:26). Chạy muộn hơn vài giây là code chưa duyệt thành bundle. Luật: `agents install` chỉ khi cây sạch, hoặc từ worktree sạch tại commit đã nhận; sau install so bundle với `git show <sha>:…` (không so với checkout — checkout có thể đã đổi).
- **Push `595dceb1..6ad0299f`** (`3e663dc0`, `7279b420`, `974fdd8f`, `b3fec557`, `6ad0299f`): pre-check 0 file nhị phân, quét secret chỉ trúng fixture test; `origin/main = 6ad0299f`, ahead/behind 0/0.
- **`docs/research/2026-12-05-crossdesk/`** (untracked): chủ repo trả lời — của **đội nghiên cứu tối ưu và nâng cấp bảo mật cho gate cloud**. Cha không commit, không xóa, không đụng; ngoài phạm vi của luồng này.

### O7-3 nghiệm thu (06/12 12:58, commit `4341d2b7`)

- Cùng worker `643e15f3` (request `0743c100`, 11:53:01 → 12:21:12, 28 phút; 80 lượt, 9.945.134 token, $2,9296 theo Pi, 1 compaction; tự retire 12:24:16). Nhận `CANDIDATE`: `handoffs.mjs` thuần (8 pha, `at` ISO|null, `eventId` ổn định, không chữ) nối vào `history()` JSON/văn bản/`--since`, web `toSubagentHandoffs` + biên, README, 15 test mới; cổng của worker: trio 109/109, khác 38/38, tsc sạch, herdview 888/891 (2 fail cũ), Firefox s4-agents + fleet pass.
- Cha đo lại (env sạch): agents 7 file **147/147** (400,6 s); herdview tsc sạch, full **891 = 888 pass / 2 fail có sẵn (#196, #529) / 1 skip**; Firefox `--only s4-agents` pass 26 s, `--only fleet` pass 16 s; `herdview/dist` không đổi (mtime 11:39). Root `npm run check` (tsc) không phải cổng và chưa từng xanh: 239 lỗi / 40 file, đều có sẵn — slice này thêm 0 (`agents-handoffs` 0, `subagents` 0).
- **Bản sao registry thật (173 worker, transcript hardlink), bundle cũ (HEAD trước O7-3) so với checkout:** 97 worker của terminal cha — `worker` và `events` trùng từng byte, cũ không có `handoffs`, diff văn bản = chỉ khối `handoffs:` (0 dòng bị bỏ); 76 worker của terminal khác bị từ chối như thiết kế. **Script độc lập** (đọc thẳng sqlite + file report): trùng module cho **173/173** worker (843 cạnh), trùng JSON của CLI cho **97/97**; chạy CLI lần hai trùng. `--since` đúng luật. Registry sống không đổi (sha256 trước/sau).
- Lệch đã nhận (ghi vào hợp đồng §4): adapter phải bọc `{ events, handoffs }` (brief ghi "adapter không đổi" — sai); `at: string | null` (hợp đồng ghi `string` — đã sửa); `delivery_waiting` cần `result` (mọi request đều `pending` lúc gửi, `control.mjs:675`); `taken_over` mang `workflowId` của worker cũ vì worker thay thế có `workflowId` mới (`control.mjs:1096,1118` — Cha đo lại, chữ "cùng workflow" sai); thêm `outcome`/`reason`/`forced` (chỉ mã ≤ 40 ký tự).
- Chưa kiểm: `taken_over`, `delivery_waiting`, `delivery_uncertain` không có mẫu thật (0 trên registry) — chỉ test; CLI qua bundle đã cài chưa có khối `handoffs` (cần `agents install` sau commit này — chờ chủ repo).

### O7-4a nghiệm thu (06/12 13:52, commit `db94c85b`) — bằng chứng theo request trong panel Subagents

- Cùng worker `643e15f3` (mở lại trên phiên đã lưu, request `d1ad29e0`, 12:51:11 → 13:19:02, 28 phút; 100 lượt, 19.088.000 token, $5,5387 theo Pi). Nhận `CANDIDATE`: bộ chọn request, `useReport` theo `{id, requestId}` với hai lớp chặn kết quả muộn, `evidence-model.ts` thuần (9 trạng thái, hash/sha so đầy đủ, HEAD hai phía, suite bỏ qua bắt buộc), `EvidencePanel` + `RunMetrics`, phone `Segmented [Báo cáo | Kiểm chứng]`, i18n vi/en, `evidence.css`, suite Firefox `evidence` mới (desktop + phone) + 8 test node; cổng của worker: tsc sạch, herdview 896/899 (2 fail cũ), Firefox evidence/s4-agents/fleet pass, mutant chứng minh test race nhạy.
- Cha đo lại (env sạch): herdview tsc sạch; node **902 = 899 pass / 2 fail có sẵn (#199, #532) / 1 skip**; Firefox `--only evidence` pass 12 s, `--only s4-agents` pass 26 s, `--only fleet` pass 16 s; `herdview/dist` không đổi. Đọc ảnh 1440×900 và 390×740: đúng bố cục thiết kế (một cột trên panel bên 18–22 rem; phone: trạng thái → bộ chọn → tab).
- **Dữ liệu thật qua biên web + mô hình:** report thật của `d1ad29e0` → 100 lượt, 19.088.000 token, $5,5387, context 259.378/1.000.000, 99 tool call, 2 lỗi — **trùng từng số với dòng `trace` của CLI**; `131dccad` (gate thật O5b-3b gắn bằng `--attach`) → `partial`, 34 suite chạy, 3 bỏ qua không rõ loại (runner cũ), HEAD không biết (request trước thời có cây) — đúng luật.
- **Lỗi Cha tìm và sửa (red → green, cùng commit):** xem một request cũ, hàng Model/Nhánh hiện model và nhánh của request **hiện tại** (`Facts` đọc `worker.request.model`/`worker.branch` cho mọi request) — trái đúng mục tiêu của lát. Sửa: `requestFacts` thuần (request cũ chỉ lấy model/thinking của lượt cuối trong usage, model ở mốc `request` của history, nhánh trong cây của report; không biết thì nói "không biết"); 3 test node (đỏ trước sửa) + assert Firefox với R2 ở nhánh và model riêng; **mutant** đọc dữ kiện của worker cho request cũ → suite fail đúng dòng đó (`zai/glm-5.4 · low`, `main`), bản sửa pass.
- Lệch đã nhận: `evidenceOf` nhận thêm `request`/`current`/`workerId` (để so hash gọn–đầy đủ, bắt "cùng requestId khác worker", đánh dấu request cũ); "bản cũ" là cờ `historical`, "bị cắt" là cờ hiển thị riêng (hash là của report.json, không phải reply); desktop một cột thay hai cột (panel bên chỉ 18–22 rem); bộ chọn là `<select>` native; chi phí không kèm ký hiệu tiền (type không có currency); fixture Firefox trả thẳng dạng phẳng đã lọc (adapter do node test `subagents-adapter` đảm nhiệm).
- Chưa kiểm: nút copy chưa được bấm trong suite (clipboard headless không ổn định — chỉ đo mã); chưa chạy `fit`/`ux-views`/frame-diff (panel Subagents chưa có trong `fit` có worker); danh sách request trước không tươi cho tới khi mở lại panel (history đọc một lần theo brief). Lát tiếp: **O7-4b** RunTimeline (`agents.timeline`, con trỏ) + HandoffLanes (`history.handoffs`).
- Bài học vận hành của Cha (C29): vòng chờ `while pgrep -f "<tên script>"` **tự khớp chính lệnh của mình** → không bao giờ thoát, lỡ 22 phút của chủ repo dù các cổng đã xong từ 13:21; lần sau không chờ bằng `pgrep -f` cùng tên, và mọi lệnh chờ vẫn phải có timeout ngắn.

### O7-4b nghiệm thu (06/12 15:45, commit `code 711a1cb3`) — dòng thời gian request + lanes bàn giao trong panel Subagents

- **Lần gửi 1 dừng vì provider:** `7ebbe0bd` (13:58:55) chết sau 41 giây — `provider_error` lớp `billing` (429 "insufficient balance or quota", nhà cung cấp nói hồi phục 22:41); 7 lượt chỉ đọc file, **chưa dòng code nào** (Cha đo: cây sạch). Chủ repo: "usage đã restart rồi" → Cha gửi tiếp trên cùng phiên bằng `briefs/O7-4b-continue.md` (nói rõ lần trước dừng vì provider, giữ nguyên ràng buộc), 15:00:40; 86 giây sau đọc trace của request mới: 6 lượt, 0 lỗi → hạn ngạch thật sự hồi phục. Không đặt `--on-error` tự retry: cạn nữa thì dừng và báo, không tự đốt hạn ngạch.
- Cùng worker `643e15f3`, request `4e3dd377` (15:00:44 → 15:26:45, 26 phút; 123 lượt, 12.995.157 token, $4,2722 theo Pi, 122 tool call, 4 lỗi, 1 nén). Nhận `CANDIDATE`: `timeline-model.ts` thuần (gộp trang, cha trước con, trần 500), `RunTimeline` (đọc lười, "Thêm" theo con trỏ, git là chữ), `handoffs-model.ts` thuần + `HandoffLanes` (lane Cha | worker | nhận bàn giao, cờ không giờ, takeover lạ = chưa đối chiếu), `SubagentDetail` nhúng desktop + phone 3 tab, 62 khoá i18n vi/en, `timeline.css`, 19 test node, suite `evidence` mở rộng (desktop + phone); worker tự mutant guard "trace lạ". Cổng của worker: tsc sạch, herdview 918/921, Firefox evidence/s4-agents/fleet pass.
- Cha đo lại trên cây cuối (env sạch, `/tmp/hv-o74b-accept/run.sh`): herdview tsc sạch; node **923 = 920 pass / 2 fail có sẵn (#202, #535) / 1 skip**; Firefox `--only evidence` pass 16 s, `--only s4-agents` pass 26 s, `--only fleet` pass 15 s; `herdview/dist` không đổi (13:54:58). Ảnh 1440×900 + 390×740 (`final2/shots/`): desktop một cột — chỉ số → dòng thời gian → lanes; phone 3 tab, mốc là chữ, lane xếp chồng.
- **Dữ liệu thật qua biên web + mô hình** (`/tmp/hv-o74b-accept/real.mjs`: `trace --json` theo con trỏ của nguồn → `toRunTrace` → `readRunTrace` → `timelineOf`; `history --json` → `toSubagentHandoffs` → `readSubagentHandoffs` → `lanesOf`): `d1ad29e0` 4 trang/200 mốc (101 lời, 99 tool), `4e3dd377` 5 trang/247 mốc (1 nén, 1 mốc không thời lượng → "không biết"), `7ebbe0bd` 14 mốc, `065452c5` (trước O7-1) → `noSource`/`no_proof`; không mốc nào mang chữ (0 trường text/args/kết quả); cha luôn đứng trước con, gốc và con theo giờ; 200 thanh thời lượng, 0 thanh sai; cùng dữ liệu → cùng kết quả. Handoffs: **29 cạnh thật = 29 qua biên**; mỗi request 4 cạnh riêng + 5 `resumed` cấp worker = 9 cạnh vẽ, đúng ước độc lập cho 6/6 request; trạng thái `closed`; 1 cạnh không giờ ở request cũ.
- **Lỗi Cha tìm và sửa (đỏ trước, xanh sau, kèm mutant, cùng commit):**
  1. **Con trỏ trang không thuộc về request.** Đọc hết trang của A (con trỏ `null`), sang B, quay lại A → treo "Đang đọc…" mãi (suite đỏ: DOM timeout); đang đọc trang sau mà rời request rồi quay lại → chỉ còn trang sau đứng một mình. Sửa: con trỏ nằm trong cùng bản ghi với các trang đã tải (`useTimeline`), đổi request là đọc lại từ trang đầu. Mutant giữ con trỏ cũ theo key → suite fail đúng bước "trang đầu đọc lại".
  2. **"Thêm" thất bại khi đã có mốc thì im lặng.** Nguồn không còn biết con trỏ (plugin bảo "đọc lại từ đầu") → lỗi chỉ hiện khi chưa có mốc; nút Thêm còn nguyên mà bấm vô ích. Sửa: lỗi đọc được nói với mọi lần đọc, mốc giữ nguyên, nút Thêm biến, "Đọc lại" từ trang đầu; không hiện "Đang đọc…" cạnh lỗi. Chữ của backend ở lại log herdview theo chính sách của adapter (`core.ts:29`) — ghi nhận.
  3. **Lý do dừng của trang sau bị nuốt.** Plugin trả `reason` kèm trang rỗng cho **bất kỳ** lần đọc nó dừng (`run-trace.mjs` `refused`), không chỉ trang đầu; mô hình lấy lý do của trang đầu → mốc đã có thì lý do mất, nút biến, tưởng đã đủ. Sửa: `reason` = lý do của trang có lý do cuối (`timeline-model.ts:77`) + dòng `ux.timeline.stopped`. Unit (đỏ: `null`) + Firefox (R1 trang 2 `busy`) + mutant bỏ dòng.
  4. **Chạm trần 500 mà nguồn còn con trỏ** → nút Thêm còn, bấm đọc trang bị bỏ toàn bộ. Sửa: `moreAvailable(state, failed)` thuần (`:54`); unit + mutant bỏ `!capped`.
  5. **Takeover tới/từ worker lạ in cùng một chiều** ("bàn giao tới <id>" cả khi worker đang xem là người nhận). Sửa: `ux.lanes.to` / `ux.lanes.from` (`HandoffLanes.tsx:88`); fixture thêm cạnh đến; test mô hình cho chiều.
  Sửa kèm không cần test hành vi: suite tự tạo thư mục ảnh (trước đó hỏng `ENOENT` khi chạy với `HV_EVIDENCE_SHOTS` mới); `data-testid` của wrapper tab phone khi ở tab Dòng thời gian là `detail-tab-none` (trước gán nhãn `detail-tab-evidence` cho một khung rỗng).
- Lệch đã nhận: không có Prev (con trỏ nguồn chỉ đi tới); `HandoffLanes` 97 dòng (dưới khung 120–180 của brief); **mỗi cạnh hiện ở cả hai lane** — khi lane xếp chồng (panel bên 18–22 rem và phone) mỗi cạnh hiện hai lần theo hai chiều (thiết kế §5: "ordered list thay SVG trên phone") — ghi nhận để chủ repo quyết, chưa đổi; thụt lùi tối đa 1 cấp (dữ liệu thật: mốc depth 2 chỉ 1–2/request); Git của request chỉ là chữ (sự kiện không mang SHA, `tree` web không có đường dẫn — không mở `git.show` được); fixture `busy`, takeover, `delivery_waiting` là dựng tay (chưa có mẫu thật); fixture Firefox trả dạng phẳng đã lọc (adapter do test node O7-2/O7-3).
- Chưa kiểm: UI với dữ liệu thật qua bridge thật (chỉ fixture + dữ liệu thật qua mô hình/biên); reader màn thật; hiệu năng ở 500 mốc; nút copy, `fit`/`ux-views`/frame-diff (như O7-4a).
- **Bài học vận hành của Cha (C30):** lệnh khởi động cổng trong nền ghép vào chuỗi `&&` sau một `grep -c` trả 0 → không chạy, trong khi lệnh sau vẫn in "started"; 90 giây sau mới phát hiện vì không có file log. Khởi động nền đứng một mình, chỉ tin khi thấy file log + dòng `== start`.

### O8-0 + O8-1 nghiệm thu (06/12 17:20, commits `docs 6755ace9`, `code 07918839`) — hợp đồng lõi HealthSample và phần core

- **O.8 bắt đầu 06/12 16:17** (chủ repo: "rồi làm tiếp 0.8"). Việc xoay token herdview bỏ: domain đã sau Cloudflare Zero Trust (đo: `herdview.phuongnb.io.vn` → 302 `dellred.cloudflareaccess.com`). Đo trước khi cắt lát: thiết kế Vận hành §3.3 chưa có gì trong mã (0 khoá `ux.ops.*`; không `FleetHealth`/`HealthSample`/`LayerObservation`), và **0 đồng hồ đo độ trễ** trong `server/`, `adapter/`, `src/lib/client/` — chỉ có móc (`adapter/core.ts:350`, `src/lib/client/session.ts:514`, `adapter/hc/connection.ts:301/:335`) và bộ đếm lệnh không thời lượng (`adapter/transport.ts:39`). Không có nguồn quota cấp host; refresh fleet không định kỳ (0 `setInterval` trong `session.ts`) → loại phương án "gắn vào lần refresh".
- **O8-0 — hợp đồng lõi (request `d6fb268a`, worker `643e15f3`, 16:17:48 → 16:32:14, 86 lượt, $5,1786 theo Pi):** `O8-health-core.md` (hình `HealthSample`, bảng nguồn đo được/không đo được kèm `file:dòng`, vận chuyển `health.ask` + `hello.health`, luật thu thập, kế hoạch test), `O8-plan.md` (O8-1 core → O8-2 `FleetHealth` → O8-3a harness → O8-3 ngân sách §4; số đo harness local: phím→echo V p50 40 / p95 78 ms n=90, H chưa đo vì selector `terminal-perf.mjs:526`, entry JS 324 692 B gzip -9 so với ngân sách [T] ≤ 210 KiB), `briefs/O8-1-health-core.md`. Cha kiểm lại 19 `file:dòng` tại `654d3c01` — khớp. Cha sửa 4 điểm trước khi nhận: `subject.host` không đi trên dây từ adapter (brief cũ để `host: "adapter"`); mẫu `gate.hello` mang `subject.gate`; `gate.hello` của Gate sống đo ở hello của `cloudOpener`, **không mở socket thứ hai** (socket cùng device làm Gate thay thế kết nối fleet — `gateRoster.ts`, chú thích trên `rosterStore`); trần gói 16 mẫu/4 KiB → 29/8 KiB (13 họ đo được × 2 backend + 2 status + 1 hàng đợi); `queue.input.items` không phát trong O8-1 (số của cả thiết bị không gán cho một host).
- **O8-1 — core (request `471cc296`, cùng worker, 16:38:39 → 16:59:28, 86 lượt, 1 nén, $2,4625):** 14 file +1441/−20. `src/lib/protocol/health.ts` (230 dòng, thuần): `SampleRing` (64 mẫu/khoá, giữ 120 000 ms, ≤ 32 khoá/namespace), `sampleOf` (cửa sổ 60 000 ms; p50 khi n ≥ 5, p95 khi n ≥ 20; lỗi/timeout tính vào `n` và `failed`), `readHealthSamples` (biên giới). `adapter/health.ts` (105): khoá `${device}\0${backend}\0${probeKind}\0${family}`, `samplesFor` (status trước, rpc theo n giảm, hàng đợi cuối; ≤ 29 mẫu, khung ≤ 8 192 B đo trên 3 chân). `adapter/core.ts` +39/−6: hai mốc quanh `backend.rpc` và `backend.status()`; lệnh adapter tự trả (`busy`, `act_required`, `unknown_method`, `backend_unavailable`, `frame_too_large`) không vào mẫu; `health.ask` mọi scope không chạm backend; hello của device mang `health`; `dropDevice` xoá ring. `src/lib/client/session.ts` +70: ring `device.rpc` của trình duyệt (không gửi đi đâu), `health()` hỏi đúng một lần. `gateRoster.ts`/`cloudTransport.ts`: dấu `gate.hello` ở cả hai đường. `cloudProtocol.ts`: cho `health` qua đường Cloud. `hosts.ts`: `healthHost`.
- **Cha đo lại trên cây cuối** (env sạch, `/tmp/hv-o81-accept/run.sh`, 17:05:16 → 17:07:41): herdview tsc sạch; node **964 = 961 pass / 2 fail có sẵn (#202 `hc-backend-robust`, #576 `s6-rpc-count`) / 1 skip**; Firefox `terminal-input` pass 11 s, `s3-input` 14 s, `s6-machines` 8 s, `fleet` 15 s (4/4); frame-diff với dist 0.16.10 ở 390×740, 1440×900, 1024×768, 844×390, 640×360: **5/5 identical**; dist mà suite chạy và dist mà frame-diff dùng trùng sha (612 file). `herdview/dist` không đụng (vẫn bản 15:48:39 của `82b86577`).
- **Lỗi Cha tìm và sửa (đỏ trước, xanh sau, mutant từng lỗi — backup → sed → test → phục hồi, diff với bản giữ = 0):**
  1. **Khoá im hai cửa sổ vẫn được báo `n = 0` mãi.** Hợp đồng §4.2 "không giữ lâu hơn" → `sampleOf` trả `null` khi lần ghi cuối cách quá `KEEP_MS`; im một cửa sổ vẫn báo `n = 0`.
  2. **Biên giới tin `host`/`gate` trên dây.** Mẫu từ adapter mang cái nào → bỏ, không sửa; dấu host chỉ của `Session` trả lời. (Test cũ của worker kiểm điều ngược lại — đổi theo luật mới.)
  3. **Mẫu hàng đợi (`probeKind: null`) có thể mang percentile.** → p50/p95 phải null.
  4. **`queue.kind` nhận chuỗi bất kỳ, `max` không nhận `null`.** → tập đóng `QUEUE_KINDS` (`transport.events`, `input.items`), `max: number | null`.
  5. **Dấu hello của Gate sống không có test.** → `test/health-gate-hello.test.ts` (hello tới = 1 dấu ok; không hello = 1 dấu lỗi, không lặp; 4001 hello timeout = 1 dấu; Gate từ chối ở cả hai nhánh = không dấu). Mutant đầu của Cha (nhánh từ chối chung) không giết được test vì test chỉ phủ nhánh credentials → mở rộng test, mutant thứ hai giết đúng test.
- Lệch của O8-1 đã nhận: khoá ring 4 đoạn; `core.hello(scope, device?)` (hello bridge tự gọi không mang `health`); 2 file brief không nêu (`cloudProtocol.ts`, `hosts.ts`) — bắt được nhờ typecheck.
- Chưa kiểm: nhánh timeout `rpc()` của trình duyệt ghi `failed` (deadline 15 s, chưa test — suy theo code); chạy với adapter/herdr thật (chỉ backend giả); chưa có UI — O8-2; hiệu năng của chính `health.ask` (worker đo 21 mẫu 4 622 B, Cha không đo lại).
- Kế tiếp: **O8-2** (`FleetHealth` + nhúng Machines, i18n `ux.ops.*`, suite Firefox) → O8-3a (sửa harness perf) → O8-3 (đo ngân sách §4).

### O8-2 nghiệm thu (06/12 18:20, commit `code 894c1052`) — `FleetHealth`: sức khoẻ một host theo từng nguồn, trong trang máy

- **Request `df53978b`** (cùng worker, 17:13:17 → 18:11:02, 58 phút, 176 lượt, 1 nén, $7,9635 theo Pi): 10 file +1358/−1. `machines/health-model.ts` (219 dòng, thuần): `layersOf` — Gate → adapter → backend, mỗi lớp một mốc, không lớp nào suy từ lớp khác (Gate không trả lời không biến backend thành offline); `rowsOf` — chỉ mẫu có `subject.host === target`, p50/p95 chỉ khi khác null, `n = 0` không thành hàng, mẫu cũ giữ `observedAt`, hàng đợi là dòng riêng (loại, độ sâu, trần hoặc "không biết trần"), dòng "Chưa có nguồn quota" (không "vô hạn"); `stateOf` — một từ cho cả section. `machines/useHostHealth.ts` (132): `host.health()` đúng host, một lần khi mount và khi bấm "Kiểm tra lại"; trả lời muộn bỏ theo số request; lỗi giữ mốc cũ + `role="alert"`, toast chỉ khi người dùng chủ động; host offline không hỏi; giữ mốc cuối mà adapter đã trả trong bộ nhớ trình duyệt. `machines/FleetHealth.tsx` (140): kit + HTML thường (D07; `Button` tavrix là mục `free/ready`), bảng chữ có caption và cột `scope`, đúng một `role="status"`, nút kiểm tra mang tên host; nhúng ở `MachinePage.tsx` (chỉ node herdr — desktop lẫn phone). `styles/health.css` (167, token, không hoạt ảnh). i18n +113 dòng vi/en.
- **Cha đo lại trên cây cuối** (env sạch, `/tmp/hv-o82-accept/run.sh`, 18:11:58 → 18:14:38): tsc sạch; node **978 = 975 pass / 2 fail có sẵn (#202, #590) / 1 skip**; Firefox `fleet-health` pass 78 s, `s6-machines` 8 s, `s6c-machines` 7 s, `herdr-machines` 4 s, `fleet` 15 s (5/5); dist suite chạy = dist build riêng (612 file trùng sha). **Mutant 6 lỗi ở `health-model.ts`** (bỏ lọc host; cho hàng n = 0; bỏ stale; tính hàng Gate là của host; bỏ ngưỡng few; bỏ dòng none) — test của worker giết đúng cả sáu.
- **Ảnh:** 1440×900 và 390×844 (và ảnh host rớt): lớp Gate/adapter/hc/tui mỗi lớp một mốc; B còn — hàng 30 mẫu có p50 + p95, 8 mẫu chỉ p50, 2 mẫu "chưa đủ để nói về p50/p95", hàng đợi "trần 4000", "Chưa có nguồn quota"; A rớt — pill "Mốc cũ", mọi hàng "Mốc cũ" với giờ đo cũ, adapter "không trả lời", backend "chưa xác nhận", không số 0. Ảnh của worker chụp nhãn nút bị mờ: hoạt ảnh vào của nút (tavrix `ui-buttonc-label-in`, 480 ms) bị chụp đông ở khung đầu trong Firefox headless — không phải lỗi UI; Cha thêm `settle` (2 khung hình + 600 ms) trước mỗi ảnh trong suite → nét.
- **Lệch của O8-2 đã nhận:** (1) một `setTimeout` một lần ở hook, đúng lúc mốc mới nhất vượt cửa sổ 60 s để pill chuyển "Mốc cũ" — không đọc, không socket, đã xoá khi đổi host/thoát; brief cấm `setInterval` (polling), đây không phải polling và là điều cần để trang mở yên tĩnh không gọi mốc cũ là hiện hành; (2) nhúng ở `MachinePage` (nơi render `MachineDetail` cho cả hai cỡ) thay vì sửa `MachineDetail`; (3) sửa `test/verify-runner.test.ts` cho suite mới đọc input `cloud`; (4) `stateOf` không tính hàng Gate (chung cho mọi host) — host rớt không được biến thành "Hiện hành" vì Gate còn tươi; (5) khoá i18n thêm ngoài brief (`ux.ops.quota` có khoá, chưa có hàng dùng); (6) mốc lớp backend = `snapshotAt` chung của session (không có mốc từng backend trong `SessionState`, lát này không được sửa `src/lib/client/**`).
- Chưa kiểm: UI với dữ liệu thật qua bridge thật (chỉ fixture); reader màn thật; case UI cho quota, `input.items`, "không có lệnh nào" (chỉ test thuần); hiệu năng với 28 khoá.
- **Kế tiếp:** O8-3a (sửa harness perf) → O8-3 (ngân sách §4). Song song, hướng riêng của Gate: xác thực bằng khoá trên điện thoại (G2 — xem `docs/specs/2026-12-06-gate-device-key/`).
