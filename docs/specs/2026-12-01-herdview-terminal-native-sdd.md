# Herdview — Terminal: điều khiển Herdr native, cuộn, padding, kích thước PTY

| | |
|---|---|
| **Base** | `herdview` `4e01ae14` (trước đó `8ff83820` đưa native control vào) |
| **Trạng thái** | **Tạm ổn** theo người dùng (01/12 18:50 +07). Đã deploy `https://herdview.phuongnb.io.vn/` lúc 18:43:46, phiên review đến 20:43:46 +07 |
| **Chủ sở hữu code** | `herdview/adapter/{core,tui-backend,tui-terminal}.ts`, `herdview/src/lib/client/{attach,session,find-keys}.ts`, `herdview/src/components/terminal/{XtermView,TuiTerminalView}.tsx`, `herdview/test/ui/terminal-{native,pi,find,real}-firefox.mjs` |
| **Không đổi** | `frontend/ovis/`, inventory/checksum vendor, dependency, quyền operator |
| **Tài liệu liên quan** | [Explorer redesign](./2026-12-01-herdview-explorer-redesign.md) (đoạn *Native terminal*), [UX redesign SDD](./2026-12-01-herdview-ux-redesign-sdd.md), [Remaining features SDD](./2026-12-01-herdview-remaining-features-sdd.md) (A12/A14/A16), `herdview/AGENTS.md` (mục *Native Herdr control is opt-in per host*) |

Tài liệu này ghi **đầy đủ** lát cắt terminal đã làm trong ngày 01/12 để ngày sau không phải đào lại:
native control là gì và chạy thế nào, tại sao bỏ nút "Jump to bottom", tại sao chỉ báo của Pi
click được mà chuột thì không, lỗi padding và cách sửa, và hạn chế kích thước PTY của Herdr 0.9.5
cùng bản phân tích các hướng xử lý (người dùng đã bảo *tạm chấp nhận, phân tích sau*).

---

## 1. Ba chế độ hiển thị terminal

| Chế độ | Khi nào | Ai vẽ, ai giữ scrollback | Kích thước lưới |
|---|---|---|---|
| **hc live** (`XtermView`, backend `hc`) | terminal của herdron-core, `terminal.attachable` | xterm vẽ stream của PTY hc; xterm giữ scrollback | web quyết định qua `attach.resize` |
| **TUI snapshot — mirror** (`TuiTerminalView`, mode `viewport`/`history`) | mọi host Herdr, mọi scope (`read` lẫn `act`), host không có native | xterm vẽ frame `pane.read format:"ansi"` (poll 120 ms focus / 700 ms không focus); **Herdr không bị đụng** | đúng `cols`×`rows` của pane, không bao giờ resize pane |
| **TUI native** (`XtermView` với `native`) | host cấu hình `HERDVIEW_HERDR_BIN` **và** scope `act` **và** terminal có dạng `tui:w…:p…` | **Herdr vẽ, Herdr giữ scrollback, Herdr quyết định cuộn**; xterm chỉ là mặt sân bày | web fit rồi gửi `terminal.resize`; **Herdr resize PTY thật** |

Điều kiện mở native ở client (`TerminalPane.tsx`, `session.ts` `attach`): `hello.scope === "act"`
và `hello.backends` có `tui` với `online && nativeTerminal`. Thiếu một điều kiện → mirror, và nếu
client vẫn cố attach thì nhận `attach.end reason:"native_pane_unavailable"` (bridge từ chối ngay ở
`core.ts #attachOpen` khi scope ≠ `act`, thiếu `streamId`, hoặc id không khớp regex).

Quyết định nền: **native là opt-in theo host, không bao giờ takeover**, nhả quyền khi đổi tab hoặc
ngắt kết nối. Một controller cho một pane — không phải "mỗi thiết bị một kích thước riêng của cùng
một PTY".

## 2. Luồng native control

```
XtermView (native)  ──attach.open{backend:"tui", streamId}──►  bridge/core.ts
   ▲                                                            │ scope act? streamId? /^tui:w…:p…$/?
   │ attach.data (bytes base64)  ◄── Pump (coalesce 40 ms khi bận, flush ngay khi rảnh) │
   │                                                            ▼
   │                                              tui-backend.ts openAttach
   │                                                            │ pane regex, !observe, HERDVIEW_HERDR_BIN, socket,
   │                                                            │ limit 24 controller/device, 48 tiến trình toàn cục
   │                                                            ▼
   └── TuiTerminalControl: spawn `herdr terminal session control <pane> --cols C --rows R`
        env: HOME, PATH, XDG_*, HERDR_SOCKET_PATH=socket client đi kèm (không bao giờ tự start Herdr)
        stdout NDJSON:  terminal.frame {bytes base64}  → stream.push → Pump → attach.data
                        terminal.closed               → fail("Herdr pane closed or already controlled")
        stdin  NDJSON:  terminal.resize {cols, rows}   (attach.resize, debounce 90 ms sau khi lưới ổn định)
                        terminal.scroll {direction, lines, source, column, row, modifiers}
                        terminal.input  {bytes base64}  (phím, dán, Ctrl+End)
                        terminal.release                (khi đóng)
```

Chi tiết đáng nhớ trong `adapter/tui-terminal.ts`:

- **Fail-closed.** Mọi lỗi đều đi qua một `#fail(reason)`: trước frame đầu thì reject `ready`, sau
  đó thì `stream.end(reason)` rồi `close()`. Lý do: "Herdr terminal did not open" (deadline 4,5 s),
  "Herdr terminal disconnected", "Could not start the Herdr terminal client", "Herdr terminal input
  closed", "Invalid Herdr terminal frame", "Herdr terminal frame is too large" (dòng > 4 MiB).
- **Credit 256 KiB** trên đường về: cộng số byte đã push, khi vượt ngưỡng thì `stdout.pause()`,
  `credit(bytes)` từ Pump (sau khi client ack) trả lại và `resume()` — một pane bỗng đổ 10 MB không
  làm bridge phình RAM.
- **Ghi vào stdin cũng fail-closed**: `!writable || writableLength >= 256 KiB` → `#fail("Herdr
  terminal stopped accepting input")`. Không có đường ghi nào im lặng rơi byte.
- Kích thước kẹp vào `[2, 512]`, bỏ qua resize trùng; `close()` gửi `terminal.release` rồi
  `SIGKILL` sau 700 ms nếu tiến trình không tự thoát.
- `tui-backend.ts status()` chỉ quảng bá `nativeTerminal: true` khi binary tồn tại **và**
  `accessSync(X_OK)` và có socket; sai một cái là host vẫn online nhưng client rơi về mirror.

## 3. Bàn phím, chuột, cuộn — ai quyết định gì

| Sự kiện ở web | Xử lý trong `attach.ts` (`mountXterm`, nhánh `native`) | Herdr làm gì |
|---|---|---|
| **Wheel** (capture, `passive:false`) | gộp delta theo pixel (32 px = 1 bước, nhân tốc độ wheel đã lưu), bỏ khi Ctrl/Meta; gửi `attach.scroll {source:"wheel", lines ≤ 128, column, row, modifiers}` | `attach_scroll_action` → `runtime.wheel_routing()`: app đang bật mouse reporting thì mã hoá SGR chuột gửi cho app; không thì cuộn scrollback của Herdr |
| **Page Up/Down** | **bắt ở capture-phase `keydown` của container**, chỉ khi `target === term.textarea` và không có modifier; `preventDefault + stopPropagation`; gửi `attach.scroll {source:"page_key", lines = rows − 1}` | `apply_terminal_attach_scroll`: nếu `plain_page_keys_use_host_scrollback()` (không alt-screen, không mouse reporting, không app-cursor) → cuộn scrollback; **không thì chuyển đúng phím cho app** |
| Phím thường, mũi tên, Ctrl+C… | xterm mã hoá như thường → `attach.input` → `terminal.input` | ghi vào PTY |
| **Dán** | `paste` bắt ở capture → `session.sendPaste` (không cho xterm tự gửi từng ký tự) | Herdr đóng bracketed paste khi app yêu cầu; "Paste without Enter" vẫn là `keys: []` |
| Kéo divider / đổi cửa sổ | `ResizeObserver` → `fit()` → `onResize` → `onGrid` (hộp chạy theo chuột mỗi frame) → **hủy timer cũ, gửi `terminal.resize` sau 90 ms** | resize PTY thật (`stty size` đổi theo) |
| Kéo ngón trên lưới (touch) | `dragScrollsGrid(term, scroll)` mang số dư giữa các lần | như wheel |

Tại sao Page Up/Down phải bắt ở container chứ không dùng `customKeyEventHandler` của xterm: ở
xterm 6, trả `false` từ handler đó không còn chặn đáng tin việc xterm mã hoá phím thành input PTY;
khi phím lọt vào PTY, Herdr không còn cơ hội "cuộn hay chuyển tiếp". Bắt ở capture-phase của
container (trước xterm) và tự gửi `page_key` cho Herdr là cách duy nhất kiểm được bằng test.

Modifier gửi theo bit của crossterm: Shift = 1, Control = 2, Alt = 4 (validate 0..7 ở `hv.ts`).
Validation `attach.scroll`: `direction ∈ {up, down}`, `lines ∈ [1, 128]`, `source ∈ {wheel,
page_key}`, `column`/`row` vắng mặt hoặc `∈ [0, 1023]`.

## 4. Ba quyết định UI ngày 01/12

### 4.1 Bỏ nút "Jump to bottom" của Herdview (A14)

Trước đây cả mirror lẫn hc live có nút phủ hiện khi người dùng cuộn lên. Bỏ hẳn:

- Native: Herdr là chủ scrollback; wheel, vuốt, Page Down về cuối **như terminal thật** (GoTTY,
  Herdr TUI đều không có nút riêng). Herdview cũng không đọc được offset native đủ rẻ để biết lúc
  nào hiện nút.
- Mirror (snapshot): chỉ còn **Back to live** (`.hv-back-to-live`, `aria-label="Back to live"`) để
  rời màn History về viewport — đây là chuyển *chế độ xem*, không phải "cuộn xuống".
- hc live: xterm giữ scrollback, cuộn về cuối bằng wheel/Page Down/Shift+PageDown (test
  `terminal-real-firefox.mjs` chạy vòng Shift+PageDown và khẳng định về đúng dòng cuối).
- `attach.ts` không còn `scrollToBottom()`/`onScrollState()` trong API của `mountXterm`;
  `find-keys.ts` không còn `isScrolledUp`; `styles.css` đổi `.hv-jump-bottom` → `.hv-back-to-live`.
  Bundle public không còn chuỗi "Jump to bottom" (smoke kiểm).

### 4.2 Chỉ báo của Pi thành link bấm được

Pi ở chế độ fullscreen (`TuiAltScreen`) vẽ dòng `↓ Jump to latest message · Ctrl+End` và **tự bắt
chuột** qua mouse reporting (SGGR 1006). Frame ANSI Herdr gửi cho web **không mang chế độ chuột**
của app, nên web không thể "chuyển tiếp sự kiện chuột" đúng nghĩa (không có SGR 1006 nào để
chuyển). Cách làm:

- `linkPiLatest(term, enabled, send)` đăng ký một xterm link provider cho đúng chuỗi đó, mỗi hàng,
  chỉ khi `enabled()`; map offset UTF-16 → cột lưới bằng `line.getCell(x).getWidth()`/`getChars()`
  (trước chỉ báo có thể có emoji/rộng).
- Click chuột trái thuần (không Shift/Alt/Ctrl/Meta, kiểm lại `range(y)` lúc kích hoạt) →
  `send()` = **Ctrl+End `\x1b[1;5F`** — chính phím Pi quảng báo, đi đường `terminal.input`
  (native) hoặc `onData({kind:"text"})` (mirror). Pi tự cuộn về cuối.
- Gate: `piLatest()` chỉ true khi Herdr báo `agentName === "pi"`, ở viewport mode, và `canAct`.
  `matchesKey("\x1b[1;5F","ctrl+end")` = true ở cả hai chế độ kitty.
- Test `terminal-pi-firefox.mjs` chạy **`TuiAltScreen` thật** của Pi (không agent, không model)
  trên pane dùng một lần (`pane.report_agent {source:"herdview-e2e", agent:"pi"}`), bấm thật bằng
  BiDi ở cả mirror và native, khẳng định về dòng cuối và không có nút Herdview.

### 4.3 Padding: lưới ăn mất padding phải/dưới (báo "mất vài px")

Triệu chứng: thiếu padding trái và dưới (đo ra là **phải 0,8 px và dưới 0,2 px** thay vì 6 px và
4 px), mép ký tự bị cắt. Nguyên nhân: `FitAddon.proposeDimensions()` lấy `clientWidth/Height` của
**cha phần tử `.xterm`** rồi trừ **padding của chính `.xterm`** và scrollbar — nó **không trừ padding
của cha**. Ở native, `px-1.5 py-1` nằm đúng trên hộp mà xterm mount vào, nên lưới chiếm trọn hộp
rồi tràn vào padding và bị `overflow-hidden` cắt. Mirror đo đúng chỉ vì cấu trúc hộp khác.

Sửa (`XtermView.tsx`): tách thành **hộp cắt có padding** `h-full overflow-hidden px-1.5 py-1` và
bên trong là **hộp mount không padding** `h-full` mang `ref` và `data-testid="herdr-native-terminal"`.
Đo lại sau sửa: trái 6,00 · trên 4,00 · phải 8,82 · dưới 17,20 px (phần dư là ô nguyên).

Quy tắc cho sau này (có trong `AGENTS.md`): **không bao giờ đặt padding trên cha trực tiếp của
`.xterm`**. `terminal-native-firefox.mjs` đo `screen − pane` và khẳng định ≥ [5, 3, 5, 3] px
(trái, trên, phải, dưới — trừ 1 px biên) ở cả hai pane của tab layout và ở `.hv-term-body` 390 px.

## 5. Hạn chế: Herdr 0.9.5 khoá kích thước PTY theo controller (resize-hold)

**Cơ chế trong Herdr** (`source-refs/herdr`): khi một client `terminal session control` attach,
server thêm terminal vào `app.state.direct_attach_resize_locks` (`server/headless.rs`, gỡ khi client
ngắt — test `terminal_attach_disconnect_restores_app_pane_size`); `ui/panes.rs resize_tab_panes`
**bỏ qua `rt.resize`** với mọi terminal đang trong tập đó (dòng 185, 202, 245, 277) — cả khi zoom
lẫn khi chia pane; popup cũng kiểm (`app/popup.rs:26`). Hệ quả: trong lúc web mở một tab, Herdr TUI
vẽ pane đó trong ô của TUI nhưng PTY vẫn giữ kích thước **theo trình duyệt**; đổi cửa sổ TUI không
resize lại, kể cả khi trình duyệt **không focus**. Người dùng xác nhận hiện tượng ("web mở tab của
space nào thì nó hold size đó") và **tạm chấp nhận**, yêu cầu phân tích sau.

**Xác minh lại 02/12 2026 20:08 +07 trên binary `herdr 0.9.5` đang cài** (nguồn tham chiếu local
`my-herdr/source-refs/herdr` chỉ có 0.7.4; đã clone upstream `github.com/herdrdev/herdr` vào `~/source/herdr` (master
`e8d7d97` ngày 20/11/2026, đủ lịch sử; về sau `git -C ~/source/herdr pull` trước khi đọc mã Herdr), Cargo `0.9.5`, tag preview mới nhất 14/10 — binary cài ngày 15/10 là bản
mới nhất; khối khóa `terminal attach client connected…` **giống hệt** 0.7.4, không có cờ tắt khóa,
`handle_terminal_attach_scroll` vẫn chỉ nhận `TerminalAttach`, observe không thể nâng cấp thành
control tại chỗ — test `terminal_observe_rejects_later_attach_upgrade`): probe
[`resize-hold-probe.mjs`](./2026-12-01-herdview-terminal-native/resize-hold-probe.mjs) mở một Herdr TUI
thật trong tmux riêng trỏ vào fixture `/tmp/hv-real.*`, đọc `stty size` từ trong pane:

| Bước | Trạng thái | PTY (rows×cols) | Kết luận |
|---|---|---|---|
| A | TUI 126×42 | 41×99 | TUI sở hữu |
| B | TUI phóng 154×50 | 49×127 | không ai giữ → TUI resize được |
| C | **control attach 100×30 mở** (đúng lệnh Herdview dùng) | 30×100 | PTY đổi ngay theo lưới trình duyệt, chưa cần tương tác |
| D | TUI đổi 110×32 trong lúc control mở | **30×100** | **bị giữ** — TUI không resize được |
| E | control đóng | 31×83 | TUI lấy lại đúng kích thước ô của nó |
| F | observe attach 100×30 mở | 31×83 | observe **không** resize, vẫn nhận stream (5 kB) |
| G | TUI đổi 126×42 trong lúc observe mở | 41×99 | TUI vẫn sở hữu |

Chuỗi nguyên nhân (đã đọc mã): Herdview mở `herdr terminal session control <pane> --cols --rows`
ngay khi tab được hiển thị và cho mọi pane của tab (`adapter/tui-terminal.ts:24`, `tui-backend.ts:277`
từ chối `observe`; `attach.ts` chỉ `close()` khi unmount/đổi tab/ngắt kết nối — không nhả theo
blur/visibility/idle); Herdr 0.9.5 với control thì `runtime.resize` theo client **và** thêm terminal vào
`direct_attach_resize_locks` đến khi client ngắt (`server/headless.rs` nhánh TerminalAttach,
`remove_client`; upstream mới nhất: `headless.rs:1832`/`:977`), nên `resize_tab_panes`
(`ui/panes.rs:330, 354, 397, 435`) và popup (`ui/panes.rs:541`) bỏ qua pane đó.
Đo trên phiên thật lúc 20:03 +07 (chỉ metadata): hai tiến trình `terminal session control wR:p1 /
wR:p24 --cols 133 --rows 83` của operator, PTY hai pane 133×83 (cell px 0×0 — dấu hiệu do attach đặt)
trong khi TUI 289×99 và các tab khác 289×99.

### 5.1 Những gì Herdr 0.9.5 đã có sẵn (đọc từ nguồn, chưa dùng ở Herdview)

| Chế độ client | Lệnh | Frame | Input | Resize | Scroll |
|---|---|---|---|---|---|
| **control** (`TerminalAttach`) | `herdr terminal session control <pane> --cols --rows` | `render_terminal_virtual(runtime, area)` theo `terminal_size` của client | ghi vào PTY (`apply_terminal_attach_input`) | **resize PTY thật + khoá** | nhận `terminal.scroll` (host scrollback hoặc SGR chuột cho app) |
| **observe** (`TerminalObserve`) | `herdr terminal session observe <pane> --cols --rows` | cùng nhánh render ảo theo size của client, nhiều client cùng lúc, **không ownership, không khoá** (test `terminal_observe_allows_multiple_clients_without_attach_ownership`) | **không** vào PTY — là sự kiện UI của Herdr (như thin client) | chỉ đổi `terminal_size` của chính client đó, PTY không đổi | **không nhận** `terminal.scroll` (chỉ Attach) |

Hai hệ quả quan trọng cho bài toán resize: (1) Herdr **đã có** mô hình "nhiều kích thước ảo cho một
PTY" ở phía đọc — frame render theo size người xem, không đụng PTY; (2) control là chế độ duy nhất
vừa ghi vừa cuộn, và cũng là chế độ duy nhất khoá. Herdview hiện chỉ dùng control (`tui-backend.ts
openAttach` từ chối `params.observe`), vì thế mở tab là khoá.

### 5.2 Bản mẫu đã làm và gác (chưa merge)

Hook `useWebTerminalSizing(available, connection, target)` (29 dòng, trong
[`2026-12-01-herdview-terminal-native/useWebTerminalSizing.ts`](./2026-12-01-herdview-terminal-native/useWebTerminalSizing.ts)):
**không lease → vẽ mirror (`TuiTerminalView`), không mở controller nên không khoá**; người dùng bấm
"Resize in browser" trên toolbar pane → `lease` cho đúng `(connection, target)` → vẽ `XtermView`
native; nhả khi `window.blur`, `pagehide`, `visibilitychange → hidden`, đổi target, hoặc bấm
"Use Herdr size". Đã nối qua `TerminalPane.tsx`, `PaneToolbar.tsx`, `TabLayout.tsx`,
`TuiTerminalView.tsx`, `XtermView.tsx`; `terminal-native-firefox.mjs` được mở rộng host một
**Herdr TUI thật trong tmux** (socket riêng) để đo `stty size` từ phía TUI.

Kết quả đo (Firefox 152 + Herdr 0.9.5 thật): **TUI sở hữu kích thước mặc định và sau khi web mất
focus: PTY 29×49, trình duyệt vẫn mở** — tức là mô hình lease hoạt động về kỹ thuật.

Patch đang dở (58 KB, chụp trên cây làm việc trước commit `4e01ae14`, nên **các hunk bỏ Jump/Pi/padding
đã có trong `4e01ae14`**, chỉ còn đáng lấy `TerminalPane.tsx`, `PaneToolbar.tsx`, `TabLayout.tsx`,
và `terminal-native-firefox.mjs` phần tmux):
[`2026-12-01-herdview-terminal-native/sizing-lease.in-progress.patch`](./2026-12-01-herdview-terminal-native/sizing-lease.in-progress.patch).
Áp lại bằng `git apply --3way` trên `4e01ae14`, bỏ các hunk trùng.

### 5.3 Bốn hướng và đánh đổi

| Hướng | Cách | Được | Mất |
|---|---|---|---|
| **1. Lease theo focus** (bản mẫu) | nút bật/tắt trên toolbar; không lease = mirror; nhả khi blur/hidden | TUI resize lại ngay khi trình duyệt rời đi; người dùng kiểm được; đã chạy thật | Phải bật tay; không lease thì chỉ có mirror poll (120 ms); hai người cùng mở giành lease |
| **2. Observe mặc định, control khi tương tác** | mở tab = `terminal session observe` (push, render theo size trình duyệt, **không khoá**, không poll); phím/wheel/Page đầu tiên → lên control (lease), nhả khi blur/hidden/idle N s | Mặc định không phá TUI; live stream đúng size; vẫn gõ được; không cần sửa Herdr | Khi đang observe không cuộn được scrollback (Herdr chỉ nhận scroll từ control) → wheel/Page Up phải mượn lease hoặc chờ; nhiều trạng thái hơn |
| **3. Sửa upstream Herdr (nhỏ)** | (a) chấp nhận `terminal.scroll` từ observe khi là **host scrollback** (không gửi SGR cho app); và/hoặc (b) control không vào `direct_attach_resize_locks` khi client khai báo `--no-resize-lock` | Gỡ gốc cho hướng 2 (observe + cuộn = đọc thuần); (b) cho lease không khoá | Phải sửa Rust + phát hành Herdr mới; (b) đổi ngữ nghĩa control cho mọi client khác |
| **4. Nhiều kích thước thật cho một PTY** | reflow nội dung theo từng client | Mơ ước "mỗi thiết bị một size" | Terminal không reflow được về sau; Herdr cũng không làm — **loại** |

Khuyến nghị khi làm tiếp: **2 trước, 3(a) sau**. Hướng 2 dùng đúng những gì Herdr 0.9.5 đã có
(observe render ảo, không khoá) và biến control thành lease ngắn chỉ khi người dùng tương tác —
đúng hành vi người dùng mong đợi ("web mở tab nào thì hold size đó" chỉ còn đúng khi đang gõ).
3(a) là một `if` trong `handle_terminal_attach_scroll` để observe được cuộn scrollback, cắt nốt
lý do phải mượn lease để cuộn. Hướng 1 giữ làm công cụ gỡ lỗi ("Resize in browser"), không mặc định.

### 5.4 Đọc mã upstream mới nhất (`~/source/herdr` master `e8d7d97`, 20/11/2026) — cho thiết kế lease

| Câu hỏi | Trả lời từ mã | Hàm ý cho Herdview |
|---|---|---|
| Control đặt size PTY và khóa ở đâu? | `server/headless.rs` `attach_terminal_client`: `terminal_attach_owners.insert(pane, client)` → `direct_attach_resize_locks.insert(terminal)` → `runtime.resize(rows, cols, cell_px)`. Khóa chỉ gỡ trong `remove_client` (`:977`), sau đó `remove_client_and_resize_if_needed` → `resize_tabs_for_only_shell_client` trả pane về size TUI | Mở control là chiếm ngay, không có "mở nhưng chưa chiếm" |
| `terminal.release` có nhả khóa mà giữ stream không? | Không. `client/terminal_sessions.rs` map `terminal.release` → `ClientMessage::Detach` → `ServerEvent::ClientDetach` → `remove_client_and_resize_if_needed` (tháo hẳn client) | Lease phải **đóng control và mở lại observe** (socket local, rẻ) |
| Observe và control cùng mở một pane được không? | Được: test `terminal_observe_can_coexist_with_terminal_control`; observe **không** nâng cấp tại chỗ (`terminal_observe_rejects_later_attach_upgrade`) | Nâng cấp không hở frame: mở control song song, đóng observe sau frame đầu của control |
| Observe nhận `terminal.resize` thì sao? | Chỉ đổi `terminal_size`/`cell_size` ảo của client và `request_repaint` — không đụng PTY, không khóa | Lưới trình duyệt vẫn đúng size, TUI không bị ảnh hưởng |
| Observe có cuộn được không? | Không: `handle_terminal_attach_scroll` chỉ match `TerminalAttach`. Nhưng frame của observe vẽ qua `render_terminal_virtual` → `runtime.render(frame, area, true)`, **đã theo trạng thái cuộn của runtime** (`ui::pane_is_scrolled_back`) | Cho observe gọi scroll là nối đúng chỗ: frame đã phản ánh viewport |
| Cuộn từ web ảnh hưởng TUI? | Có, cả control lẫn TUI dùng chung một runtime: `apply_scroll` → `runtime.scroll_up/down` (host), hoặc gửi SGR chuột/`AlternateScroll` **cho app** khi app bật mouse mode | Observe chỉ được phép nhánh **host** (`wheel_routing() ∈ {None, HostScroll}`; `PageKey` chỉ khi `plain_page_keys_use_host_scrollback()`), không được gửi input |
| Hai thiết bị cùng mở một pane? | `terminal_attach_owners`: controller thứ hai phải `--takeover`, kẻ trước nhận `ServerShutdown("terminal attach taken over")` | Giữ nguyên hành vi today; Herdview chưa truyền `--takeover` |
| TUI vẽ pane bị khóa ra sao? | `ui/panes.rs resize_tab_panes` bỏ qua `rt.resize` với terminal trong tập khóa (`:330, 354, 397, 435`), popup `:541`; render dùng lưới PTY (theo web) trong ô của TUI → cắt phải / đệm trống | Đúng hiện tượng người dùng mô tả |

**Thiết kế đề xuất (thay lựa chọn §5.3): lease tự động, hai lớp**

1. **Herdr (patch nhỏ, ~15 dòng, có thể gửi upstream)** — `handle_terminal_attach_scroll` nhận cả
   `TerminalObserve`: với observe, chỉ chạy khi `wheel_routing()` là `None|HostScroll` (nhánh
   `runtime.scroll_up/down`), bỏ qua `MouseReport`/`AlternateScroll`; `PageKey` chỉ khi
   `plain_page_keys_use_host_scrollback()`. Test mới cạnh
   `terminal_observe_allows_multiple_clients_without_attach_ownership`. Nhờ đó **cuộn trên web không
   cần lease**.
2. **Herdview** — mở tab = `observe` cho mọi pane (push, không poll, không khóa); **control** chỉ cho
   pane người dùng đang gõ/dán/click chuột: mở control song song (`terminal_observe_can_coexist…`),
   đóng observe sau frame đầu; nhả control (đóng, mở lại observe) khi `blur`, `visibilitychange →
   hidden`, `pagehide`, đổi tab, hoặc nhàn rỗi N giây. Trước khi có patch Herdr, cuộn wheel/Page cũng
   phải mượn lease (như SDD cũ); sau patch thì không. Giữ nút "Resize in browser / Use Herdr size"
   của bản mẫu làm công cụ gỡ lỗi, không mặc định.
3. Đo bằng `resize-hold-probe.mjs` + `terminal-native-firefox.mjs` (mở rộng phần TUI-trong-tmux):
   mở tab không đổi `stty size`; gõ → đổi theo lưới web; blur → TUI lấy lại trong < 1 s.

### 5.5 Đã làm (02/12 2026 21:00 +07, nhánh `hv/focus-lease` = `519ac615`, deploy `index-DZfe0C9E.js`): pane chiếm resize theo focus thật

Quy tắc: **pane nào được người dùng thật sự focus trên web thì pane đó chiếm size; các pane khác và
khi không focus, Herdr TUI giữ size.**

| Lúc | Chế độ Herdr | PTY | Ai gây ra |
|---|---|---|---|
| Mở tab / mở web | `observe` cho mọi pane (push, không poll, không khóa) | theo TUI | — |
| Click / chạm / gõ / cuộn / dán vào một pane; hoặc focus event mà code của Herdview không tự tạo | `control` cho đúng pane đó, mở song song rồi đổi sau frame đầu | theo lưới trình duyệt | người dùng |
| Autofocus khi mở tab, nút focus của pane (code gọi `term.focus()`) | vẫn `observe` | theo TUI | không tính là focus |
| Blur, ẩn tab, rời trang, focus sang pane khác | nhả `control` → `observe` | TUI lấy lại (đo < 1 s) | — |
| Thiết bị khác đang giữ pane (`--takeover` không dùng) | `attach.lease: denied` + lý do, vẫn `observe` | theo TUI | — |

Đo thật (Firefox 152, Herdr 0.9.5, TUI thật trong tmux 126×42): mở tab `39×47 / 39×47` (đúng TUI);
click pane trái → `40×68`; focus sang pane phải → trái `39×47`; kéo divider chỉ pane được focus
theo (`47→51→42`), pane observed theo layout TUI; điện thoại: chạm → lease; ẩn tab → `39×59` (TUI);
trở lại → `observe`, click → lease. Trên deploy công khai (probe cấu trúc, không đọc nội dung pane):
mở → `observe,observe`, PTY `143×97`; click → `control`, PTY `68×40`; ẩn tab → `observe`, PTY `143×97`.

Hệ quả cần biết: Herdr 0.9.5 chỉ cuộn được với controller, nên **cuộn/Page Up/Down trên pane chưa
focus cũng tính là focus** (lease và focus pane đó). Pane observed được vẽ từ góc trên-trái của màn
hình theo size TUI trong lưới trình duyệt: lưới trình duyệt **ngắn hơn** TUI (điện thoại) thì mất
các dòng cuối cho tới khi người dùng chạm vào. Đo thử với xterm headless: client `58×37` của PTY
`39` dòng chỉ thấy tới dòng 159/160. Patch Herdr (§5.4, observe cuộn host) vẫn đáng làm để cuộn
không phải chiếm size.

## 6. Vận hành

- **Bật native trên một host**: `Environment=HERDVIEW_HERDR_BIN=/home/bom/.local/bin/herdr` qua
  drop-in `~/.config/systemd/user/herdview-operator.service.d/native-terminal.conf`; binary phải
  hỗ trợ `terminal session control` (0.9.5) và socket client đi kèm. **Tắt**: bỏ drop-in, restart.
- **Quyền operator không đổi**: cổng mật khẩu, cookie `__Host-`, **trần 2 h** (`systemctl --user
  show herdview-operator.service -p ExecMainStartTimestamp` → cộng 2 h), `machine.exec` và
  `layout.apply` bị từ chối (`operator_method_denied`), không in mật khẩu
  (`~/.config/herdview-operator/password`).
- **Rollback**: mỗi deploy để `~/.local/share/herdview-operator/.<tên>.XXXXXX/previous` (bản gần
  nhất `.no-jump.G4bAeA`, trước đó `.native-terminal.AFwoC5`); khôi phục = đổi lại `dist/` +
  `systemctl --user restart herdview-operator.service`. Restart làm phiên review hết hạn sớm hơn
  nếu đang mở — đây là hành vi đúng.
- **Smoke public** (mẫu trong ledger `/tmp/hv-workers.md`): đăng nhập 303 → cookie `__Host-` → so
  byte `/assets/index-*.js` với build operator → `hello` có `scope:"act"`, `attachStreamIds`, một
  backend `tui` với `nativeTerminal === true` → `machine.exec`/`layout.apply` denied → logout thu
  hồi socket và asset (401).

## 7. Kiểm thử

| Test | Chứng minh |
|---|---|
| `test/core.test.ts` *"native TUI attach requires act; resize, wheel and close stay with the owning backend"* | scope `read` → `native_pane_unavailable`; resize/scroll/đóng đi đúng backend sở hữu |
| `test/hv.test.ts` | validate `attach.scroll`: lines 0/129/1,5 · source `key` · column −1 · modifiers 8 đều sai |
| `test/session.test.ts` | attach TUI dùng `terminal.key`; thiếu điều kiện → "Live attach is not available for this terminal" |
| `test/find.test.ts` | không còn `isScrolledUp`; phím find còn đúng |
| `test/ui/terminal-native-firefox.mjs` | Herdr 0.9.5 thật: `stty columns` trái 68→84→70, phải 68→51 khi kéo/thu; offset scroll của Herdr 90→0 khi wheel xuống, pane bên cạnh không đổi; Page Up/Down và touch tại 390 px; **padding ≥ 6/4 px mỗi cạnh** |
| `test/ui/terminal-pi-firefox.mjs` | `TuiAltScreen` thật của Pi: click chỉ báo về cuối ở mirror và native; không có nút Herdview |
| `test/ui/terminal-find-firefox.mjs` | wheel về hết scrollback mà không có nút phủ; find còn đúng trên viewport/History/hc live |
| `test/ui/terminal-real-firefox.mjs` | Herdr + hc thật: lưới 120×40, readline history, bracketed paste, Shift+PageDown về đúng dòng cuối |
| `test/ui/{s5-workbench,terminal-input,s7-chat,workbench}-firefox.mjs` | không hồi quy tab/split/IME/read-scope |

Lệnh (từ `herdview/`, fixture `/tmp/hv-real.XXXXXX` là **session dùng một lần**, không đụng
session thật):

```sh
npm run typecheck && npm test                                   # 379/379 tại 4e01ae14
out=$(mktemp -d); npm run build -- --outDir "$out/web"
node test/ui/terminal-native-firefox.mjs "$out/web" /tmp/hv-real.XXXXXX "$HOME/.local/bin/herdr"
node test/ui/terminal-pi-firefox.mjs "$out/web" /tmp/hv-real.XXXXXX "$HOME/.local/bin/herdr" \
  "$HOME/.pi/agent/install/releases/1.7.0/node_modules/@earendil-works/pi-tui/dist"
```

Đường hiệu năng phải giữ: `Pump.push` coalesce 40 ms chỉ khi đang có chunk bay, rảnh thì flush
ngay (`test/perf/terminal-perf.mjs`); mirror vẽ đúng `cols`×`rows`, không resize pane; subscriber
phối hợp chia sẻ lần đọc; xterm cần `fontFamily` viết đầy đủ.

## 8. Việc còn lại

- [ ] **Resize-release**: chọn hướng §5.3 (khuyến nghị 2 trước, 3a sau), dựng slice riêng, cần
      người dùng duyệt UX trước khi merge.
      → 09/12: hướng 1 (lease theo focus) đã chạy (§5.5); hướng 2 + 3(a) **chờ người dùng duyệt UX** — `2026-12-09-herdview-spec-audit.md`.
- [x] Explorer E3 (`ExplorerActionDialog`, kiểm lại cascade, chọn anh em) và E4 (picker `pane.move`).
      → 09/12: **xong** — E4 `385820e6`, E3 `884a35fb`, E3b `63d5218b` (brief S6; suite `s6-explorer-move`, unit
      `explorer-model`; cascade 3 nấc + từ chối tab cuối đối chiếu **source** Herdr 0.9.5, chưa chạy server sống).
- [x] UX4/5/6/8/9, UX7b follow-up, dọn "Needs you · 1" (G63), hàng KeyBar trên điện thoại.
      → 09/12: xong, bằng chứng từng mục trong `2026-12-09-herdview-spec-audit.md`.
- [x] Nhật ký học (learning log) và vòng review round 4 (độc lập đọc diff trước khi deploy public).
      → 09/12: learning log `2026-12-05-herdview-ux-tavrix/02-design-learn.md` + DEV-LOOP; trước mỗi deploy: `verify` clone sạch (C43) + Cha đọc diff/bắn mutant độc lập.
- [ ] Chấp nhận trên máy thật của người dùng (tách khỏi kiểm tự động): cuộn, phím, padding, Pi.
      → 09/12: **chờ người dùng** — không thay được bằng kiểm tự động.
