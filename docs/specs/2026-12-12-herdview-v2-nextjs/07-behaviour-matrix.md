# 07 — Ma trận hành vi: danh sách nghiệm thu thật của herdview_v2

Q4 (UI mới hoàn toàn) làm mất D11 — "46 suite chạy không sửa". Thay bằng file này: mỗi suite cũ một
dòng, khẳng định nó đo, và cách đo lại trên UI mới. **Đây là định nghĩa "không mất gì"** của cả đợt.
Không có dòng nào trong bảng này được phép biến mất mà không có lý do viết ra.

Trạng thái cột cuối: `—` chưa đụng · `todo` phải dựng lại · `ok` đã đo lại được trên v2.

## Shell / Chrome (16)

| Suite | Đo cái gì | Màn mới đo lại bằng | |
|---|---|---|---|
| `fit` | không gì bị cắt hay không bấm được ở mọi preset size, fine và coarse | cùng preset, đo `scrollWidth > clientWidth`, phần tử ngoài viewport | todo |
| `ux-frame` | lưới shell 28/40/36 trên fine pointer, 44 trên coarse | cùng số đo, cùng preset | todo |
| `ux-overlay` | overlay và dialog | mở từng loại, đo lớp phủ + focus trap | todo |
| `ux-views` | các view của Explorer | dựng lại Explorer, cùng đường đi | todo |
| `s8-shell` | shell: tab, pane band, status bar, chrome điện thoại | dựng lại shell, cùng testid nếu giữ được | todo |
| `palette` | command palette | dựng lại trên base (dialog + list của Tavrix) | todo |
| `keybindings` | bảng phím tắt | dựng lại | todo |
| `new-dialog` | dialog New…: kinds, stepper, sheet điện thoại | dựng lại; kit Stepper mới | todo |
| `guide` | setup guide lần đầu và tips | dựng lại | todo |
| `feedback` | toast và notice away/error/expiry | dựng lại; kit Feedback mới | todo |
| `deeplink` | link pane mang host (`#host=<fp>&pane=`) | **logic ở `src/lib` — sống**, chỉ dựng lại phần hiển thị | todo |
| `cloud` | pairing và terminal cloud trên Gate + host cô lập | **logic sống**, dựng lại phần UI | todo |
| `credentials` | pairing máy nhớ, đồng bộ qua server | **logic sống**, dựng lại phần UI | todo |
| `explorer-activity` | 10 Space con mỗi host, bàn phím + chạm, activity reorder | **logic sống**, dựng lại phần UI | todo |
| `s2-reading` | công cụ đọc trên viewport điện thoại | dựng lại | todo |
| `s0-quick-wins` | đo trước/sau của các quick win | **bỏ** — nó đo một lần refactor đã xong, không phải hành vi | bỏ |

## Workbench / Terminal (9) — nhóm không được phép đỏ

| Suite | Đo cái gì | Đo lại bằng | |
|---|---|---|---|
| `terminal-real` | herdr + hc thật: grid, readline history, bracketed paste, Shift+PageDown | **cùng fixture thật**, cùng phím | todo |
| `terminal-native` | input trình duyệt với PTY có herdr TUI thật | cùng fixture | todo |
| `terminal-pi` | renderer fullscreen thật của Pi trong phiên Herdr dùng một lần | cùng fixture | todo |
| `terminal-input` | input đúng thứ tự, không retry, paste không Enter | **logic `input-queue.ts` sống**, dựng lại view | todo |
| `terminal-find` | find trên scrollback không overlay | **logic `find.ts` sống**, dựng lại view | todo |
| `ime` | bàn phím mềm qua IME thật của Chrome, tiếng Việt tới pane một lần | **logic `ime-*` sống**, dựng lại view | todo |
| `s5-workbench` | workbench: tab, split, IME, read scope | dựng lại; chạy một mình (nhạy tải) | todo |
| `s3-input` | composer: input mode, read scope, thả drag chạm | **logic `input-mode.ts` sống**, dựng lại view | todo |
| `workbench` | bridge cô lập + TUI giả: workbench cơ bản | dựng lại | todo |

## Machines / Fleet (7)

| Suite | Đo cái gì | Đo lại bằng | |
|---|---|---|---|
| `s6-machines` | Machines + tìm host trên Gateway + host cô lập | dựng lại; ticket 06 dựng đúng màn này | todo |
| `s6c-machines` | fleet herdr-core: thêm, đổi tên, xoá với câu hỏi thứ hai | dựng lại — **nhớ lỗi đã sửa `2f471ce5`**: dialog đóng trước khi menu kịp đóng | todo |
| `herdr-machines` | máy SSH đã lưu của Herdr TUI, ở section riêng | dựng lại; `adapter/herdr-machines.ts` sống | todo |
| `fleet` | bridge local + mọi host đã pair cùng lúc, card đổi host | dựng lại; `fleet-*` logic sống | todo |
| `fleet-health` | HealthSamples đọc một lần khi mount và khi Check again | dựng lại; **nhạy tải, chạy một mình** | todo |
| `roster` | roster chỉ đọc: stale, recovery, pane chính xác | dựng lại; `roster.ts` sống | todo |
| `s6-explorer-move` | di chuyển pane không dùng chuột cạnh sibling | dựng lại — **nhớ `28ed3b02`**: phải mở tree trước khi click p1 | todo |

## Agents (5)

| Suite | Đo cái gì | Đo lại bằng | |
|---|---|---|---|
| `s4-agents` | inbox Agents: filter, row, reply chip, handled/retry | dựng lại; **nhạy tải** | todo |
| `evidence` | evidence mỗi request: report, verification, metrics | dựng lại; suite lớn nhất (912 dòng, 121 testid) | todo |
| `review-queue` | hàng đợi review, một dòng mỗi request, pending trước | dựng lại; **nhạy tải** | todo |
| `release` | bằng chứng release: proof store trên commit list | dựng lại | todo |
| `decision-card` | decision card native | dựng lại; **nhạy tải** | todo |

## Catalog / Base (3)

| Suite | Đo cái gì | Đo lại bằng | |
|---|---|---|---|
| `catalog` | catalog vendor trên preview server thật, không backend | **mạnh hơn ở v2**: 269/269 thay vì 216 | todo |
| `kit` | trang fixture tĩnh của kit (build riêng) | thay bằng `/base` + `/kit` mới (ticket 03, 04) | todo |
| `share` | app giống hệt từng byte, Catalog/Source, Lab, pairing, PWA ở loopback và HTTPS có xác thực, không cache | dựng lại; quan trọng với tính năng "share" | todo |

## Insights (3)

| Suite | Đo cái gì | Đo lại bằng | |
|---|---|---|---|
| `insights-trends` | Verify/Release đọc `metric.series` một lần khi mount, mỗi lần đổi period | dựng lại; **nhạy tải** | todo |
| `insights-milestones` | một lần đọc khi mount không cursor, cursor trang kế, dedupe overlap | dựng lại; `protocol/milestones.ts` sống; **nhạy tải** | todo |
| `insights-notes` | Notes và nơi lưu: công tắc mặc định bật | dựng lại; `notes-store.ts` sống | todo |

## Chat / Composer (3)

| Suite | Đo cái gì | Đo lại bằng | |
|---|---|---|---|
| `s7-chat` | chat sheet | dựng lại; sheet của Tavrix làm nền | todo |
| `s7b-composer` | các hàng nâng cao của composer | dựng lại | todo |
| `ux-chat-sheet` | bố cục chat sheet | dựng lại | todo |

## Tổng

| | Số |
|---|---|
| Suite phải dựng lại | **45** |
| Suite bỏ có lý do | **1** (`s0-quick-wins`) |
| Suite nhạy tải, phải chạy một mình | **7** (`s5-workbench`, `fleet-health`, `s4-agents`, `review-queue`, `decision-card`, `insights-trends`, `insights-milestones`) |
| Suite phụ thuộc fixture thật (herdr/hc/Chrome IME) | **5** (`terminal-real`, `terminal-native`, `terminal-pi`, `ime`, `s6c-machines`) |

## Luật dùng bảng này

1. Một dòng chỉ được chuyển `ok` khi có **ảnh chụp + lệnh chạy lại được** ở commit message. Không
   chấp nhận "đã dựng lại, chắc là được".
2. Dòng nào **không** làm được thì đổi cột cuối thành `bỏ: <lý do>` và phải có lý do cụ thể — không
   phải "không cần thiết".
3. 45 dòng là 45 lần phải mở trình duyệt thật. Đây là lý do Q4 đắt: nó nhân đôi khối lượng, không
   chỉ chuyển chỗ.
4. `s0-quick-wins` bị bỏ vì nó không đo hành vi người dùng — nó là bản ghi một lần refactor. Nếu
   chủ dự án muốn giữ, nói ra.
