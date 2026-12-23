# Đồng bộ 1:1 Herdr TUI ↔ Herdr app trên một máy

Viết 2026-12-23 để trả lời câu hỏi của chủ dự án: *"có cách nào đồng bộ 1:1 Herdr TUI với Herdr app trên máy này
không"*. Chỉ nghiên cứu và thử nghiệm tách biệt: không đổi gì trên app, core hay TUI đang chạy (mục 3).

## 1. Trả lời ngắn

- **Không có cầu nối chính thức nào** giữa hai sản phẩm. TUI `herdr` 0.9.5 không nhắc tới `herdr-core` hay
  `herdr-app` ở đâu trong binary; tài liệu của app (`AGENTS.md` trong home của app, changelog tới 0.1.21) không có
  tính năng nào cho TUI — chỉ một ví dụ palette mở một mod tên `tui-sessions` (`AGENTS.md:1135`).
- **Có cách, và phần nặng đã có sẵn trong repo**: adapter Mobile TUI (`plugin/server/mobile-tui-core.mjs`) vốn dựng
  tài liệu `herdr-app` cho app trên điện thoại. Cắm nó vào app desktop như **một machine cục bộ**
  (`hc machine add --via`) thì TUI hiện ra trong app thành space/tab/pane. Đã chứng minh với client `hc` chính hãng
  trên một core tạm: thêm machine → `connected` → `hc get`, `hc read` trả đúng pane của TUI (mục 3).
- **"1:1" tới đâu** (mục 2): cấu trúc 1:1 hai chiều; nội dung có màu và gõ được khi attach ghi; attach chỉ đọc là
  chữ trắng, trễ ~1,25 s; trạng thái agent mới chỉ nhận `working`; tiêu điểm và vị trí cuộn **không** đồng bộ (đúng
  mô hình của Herdr: mỗi màn hình giữ tiêu điểm riêng).
- **Chưa kiểm**: trên cửa sổ app thật — mới chỉ client `hc`. Thử thật là một lệnh của chủ dự án, gỡ được bằng một
  lệnh (mục 5).

## 2. Hai thế giới trên máy này (đo 23/12, 12:45–13:08)

| | Herdr TUI | Herdr app |
|---|---|---|
| Tiến trình | `herdr` 0.9.5 (ELF tĩnh), server pid 9894 | `herdr-app` 0.1.21 (pid 861261) + `herdr-core` 0.1.23 |
| Nơi giữ terminal | server TUI: `~/.config/herdr/herdr.sock`, protocol 22 | core (`hc-serve-*.service`), API JSON-RPC công khai (`hc schema`, `hc connect`) |
| Đang có | 10 pane trong 7 workspace (`w2 w3 w5 w8 w9 wA`, `wR` × 4); agent: 3 working, 1 idle, 1 done, 5 unknown | `hc machine ls` → `{"machines":[]}`; mọi space là space cục bộ |
| API | 102 method: cấu trúc (`workspace/tab/pane.*`, `layout.export`), nội dung (`pane.read`), input (`send_keys`), sự kiện (`events.subscribe`) | `space.new`, `tab.*`, `pane.*`, `terminal.*`; machine qua ssh hoặc `--via <lệnh>` |

Một pty chỉ có một chủ: server TUI sở hữu pty của TUI, core sở hữu terminal của core. Hai cửa sổ cùng hiện một
terminal thì phải cùng nói một giao thức, hoặc lồng nhau, hoặc có cầu nối.

Tài liệu chính thức của TUI có sẵn hai cửa cho cầu nối (CLI reference 0.9.5, "Direct terminal attach"):

- `herdr terminal session observe <pane> --cols --rows` — luồng JSON, khung ANSI base64, **chỉ đọc**, nhiều người xem
  cùng lúc, không chiếm input, resize hay cuộn.
- `herdr terminal session control <pane> [--takeover] --cols --rows` — ghi được: `terminal.input`, `terminal.resize`,
  `terminal.mouse`. **Một controller mỗi terminal**, controller sở hữu input và kích thước; `--takeover` thay thế
  controller cũ.

## 3. Đã thử (tách biệt, đã dọn sạch)

**3.1 Tầng giao thức — adapter đọc TUI đang sống.** Cho adapter chạy ở chế độ chỉ đọc (không `--interactive`:
từ chối mọi input) và gọi như app vẫn gọi:

```sh
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"hello","params":{"framed":false}}' \
  '{"jsonrpc":"2.0","id":3,"method":"doc.get","params":{"name":"herdr-app"}}' \
  '{"jsonrpc":"2.0","id":4,"method":"terminal.list","params":{}}' \
  '{"jsonrpc":"2.0","id":5,"method":"terminal.send","params":{"terminal":"x","text":"hi"}}' \
  | node plugin/server/mobile-tui-core.mjs connect
```

Kết quả: `doc.get herdr-app` → **7 space, 7 tab, 10 terminal** = đúng 10 pane / 7 workspace của TUI; mỗi terminal
mang nhãn `herdr.space`/`herdr.tab` (app ngồi terminal vào đúng chỗ nhờ hai nhãn này); `terminal.send` →
`-32601 This pairing is read-only`.

**3.2 Hợp đồng `--via`.** Core tạm (`HOME`, `XDG_RUNTIME_DIR`, `HC_SESSION=poc` riêng — core id khác, app không
biết), `--via` trỏ tới một script chỉ ghi lại tham số. `hc machine add --via … --name tui-poc` gọi script **đúng hai
lần, mỗi lần một đối số** là dòng shell: mẫu posix trước (`sh -c 'p=$(command -v herdr-core) …; exec "$p" connect'`),
mẫu Windows sau. Đó là đúng hai mẫu mà `translateBootstrap()` của herdgate đã nhận diện
(`plugin/server/ssh.mjs:110-121`, xuất qua `src/host/ssh.ts:3`).

**3.3 Client `hc` thật đọc qua adapter.** Wrapper 9 dòng sh: mẫu posix đúng từng ký tự → thay bằng
`node …/mobile-tui-core.mjs --interactive connect`; bất kỳ dòng nào khác → thoát 127 (không bao giờ chạy dòng shell
được giao).

```text
hc machine add --via /tmp/hc-poc/tui-via.sh --name tui-poc
  → {"host":"home-tui-mobile","id":"057ca6ba7bd61458c19a1175bc32146b","name":"tui-poc","version":"0.1.21","via":true}
hc machine ls        → "state":"connected"
hc get tui-poc/t0952bf20bbf2
  → {"address":"tui-poc/t0952bf20bbf2","cwd":"/home/bom/source/my_pi","cols":233,"rows":69,
     "labels":{"herdr.space":"sp93715cae…","herdr.tab":"tb3964f5…","where":"w2"},"state":"live", …}
hc read tui-poc/t0952bf20bbf2   → màn hình pane đó (một prompt shell)
```

**3.4 Không cần file wrapper.** `hc machine add --via 'sh -c "exec node …/plugin/server/mobile-tui-core.mjs connect"' --name
tui2` cũng chạy (bỏ `--interactive` = chỉ đọc, thêm = gõ được): hc nối thêm dòng bootstrap làm đối số cuối, `sh -c`
nhận nó làm `$0` nên adapter chỉ thấy `connect` (adapter gộp `args.join(" ")`). Đo trên core tạm C: nhận machine,
`terminal.list` → 10 terminal `tui2/…`. Đã dọn. Entry thật vẫn nên qua đường cài đặt cố định (không trỏ checkout).

**3.5 Dọn.** `hc machine rm tui-poc`, `hc server stop` (core tạm). Sau đó: 7 tiến trình `herdr-core` như trước,
6 unit `hc-*` như trước, 0 tiến trình adapter, `hc machine ls` của app vẫn rỗng, app vẫn pid 861261.

## 4. "1:1" từng tầng, theo đường adapter

| Tầng | Hiện tại | Ở đâu |
|---|---|---|
| Cấu trúc: workspace → space, tab → tab, pane → terminal, split, tên, thứ tự | **1:1**; cây split dựng lại từ hình chữ nhật thật của pane; đổi trong TUI hiện ra trong app sau một lần quét (~1,25 s, `HERDGATE_TUI_POLL_MS`) | `mobile-tui-core.mjs:198-253`, `pumpEvents` |
| Sửa cấu trúc từ phía app (`doc.set`) | Có, chỉ khi bật interactive: thêm/bớt/đổi tên space, tab, đóng pane, kéo ngăng → lệnh TUI | `:437-478` |
| Nội dung, attach ghi | Khung ANSI do chính Herdr đẩy (`terminal session control --takeover`): **có màu**, không quét | `:705-717`, `mobile-tui-stream.mjs:38` |
| Nội dung, attach chỉ đọc | Chữ trắng, vẽ lại cả màn hình mỗi lần quét | `paint()`, `poll()` |
| Input | Chỉ interactive: text, phím, ctrl+c qua `herdr pane send-keys` | `:528-545` |
| Kích thước | Controller sở hữu resize: cỡ khung trong app thành cỡ pty của pane | `:711-712` |
| Trạng thái agent | Chỉ `working`; idle/blocked/done/unknown hiện là "không có" | `:78` |
| Tiêu điểm, zoom, cuộn | Không đồng bộ — mỗi màn hình giữ của mình | mô hình app |
| Files, Changes, worktree, menu "+" của app với space thuộc TUI | Không có: adapter từ chối `exec`/file RPC | `:668` |

## 5. Chưa kiểm và rủi ro (phải đo trên cửa sổ app thật)

1. **Pane trong TUI trông thế nào khi app đang điều khiển**: cỡ pty theo cỡ khung của app; gõ vào pane trong TUI
   còn chạy không khi đã có controller (tài liệu: controller sở hữu input và resize).
2. **Tranh chấp với entry điều khiển trên điện thoại** (`herdgate-mobile-tui-control.service`): cả hai đều
   `--takeover`, người xem ghi sau thay người trước.
3. **Đóng trong app là đóng trong TUI**: tắt một tab của space TUI trong app → `tab close` ở TUI → pane của agent
   kết thúc. Chế độ chỉ đọc từ chối, nên entry **chỉ đọc phải là mặc định**, interactive là lựa chọn (cùng chính sách
   với Mobile TUI read/control hôm nay).
4. **App gọi RPC adapter chưa có**: kiểm tra agent đã cài (`knownAgents`) → menu "+" lỗi với machine này; panel
   Files/Changes trống với space của TUI.
5. **Khóa theo phiên bản lõi**: adapter nhắm wire 0.1.21, app 0.1.21, core 0.1.23; app/core ra bản hằng tuần — thêm
   RPC bắt buộc thì adapter phải theo (gánh này đã mang từ lúc làm entry điện thoại).
6. **Tài nguyên**: một tiến trình con `herdr terminal session control` cho mỗi pane đang mở (tối đa 16), cộng các lần
   spawn `herdr` CLI mỗi lần quét.

## 6. Các đường đi

| | Cách | Độ "1:1" | Công việc | Rủi ro |
|---|---|---|---|---|
| **A** | Adapter làm machine cục bộ trong app (`herdgate tui-via` + `hc machine add --via`) | Cấu trúc, màu, input (bảng mục 4) | Wrapper ~80 dòng + test; adapter: ánh xạ đủ trạng thái agent, dùng `observe` của Herdr cho attach chỉ đọc để có màu; thử trên cửa sổ thật. **~2 ngày** | Mục 5; gỡ bằng `hc machine rm` |
| **B** | Chạy TUI lồng trong app: một tab chạy `herdr` | Vẽ đúng từng pixel (đó chính là TUI), màu, dấu agent | 0 dòng, một lệnh: `herdr-app do tab.new --name "Herdr TUI" --argv '["herdr"]'` | TUI trong cửa sổ: hai lớp khung, panel riêng của app không thấy agent của TUI; là client TUI thứ hai (tiêu điểm riêng) |
| **C** | B + một mod `tui-sessions` của app: sidebar liệt kê space/tab/agent của TUI (poll `herdr api snapshot` qua `exec`) | Danh sách và trạng thái là của app; nội dung vẫn qua B | ~1 ngày (mod JS/gpui-kit) | Poll sinh tiến trình `herdr` mỗi vài giây; hai nguồn sự thật cạnh nhau |
| **D** | Chiều ngược: terminal của app hiện trong TUI (`hc attach t<N>` trong một pane) | — | 0 dòng, từng pane | Không phải câu hỏi này |
| **E** | Dồn về một lõi: chuyển agent sang core của app, port plugin `herdgate agents` sang API core | 1:1 vì chỉ còn một thế giới | Nhiều tuần, đổi cách vận hành | Ngoài phạm vi |

## 7. Đề xuất

- **A, làm hai bước**: (1) entry **chỉ đọc** — wrapper `herdgate tui-via` (dịch đúng hai mẫu bootstrap đã biết thành
  argv của adapter, không bao giờ chạy dòng shell), `hc machine add`, chủ dự án mở app và đo mục 5.1–5.4;
  (2) sau khi (1) ổn: entry interactive (tự chọn), ánh xạ đủ trạng thái agent, `observe` cho màu ở chế độ chỉ đọc.
- **B ngay bây giờ** nếu chủ dự án muốn thấy TUI trong app hôm nay: một lệnh, không cần code, không dính gì tới A.

Chờ chủ dự án: chọn A (chỉ đọc trước) hay chỉ dùng B; tên hiển thị trong sidebar (đề xuất `Herdr TUI`); có muốn làm C
không. Chưa mở ticket nào.

## 8. Máy khác nối vào core thấy gì (đo 23/12, hai core tạm A ← B)

Dựng core A (tạm) thêm machine `tui-poc` bằng `--via` hướng adapter; core B (tạm) thêm A bằng machine `laptop` — đúng
kiểu một máy khác dùng core A. Đo:

| Câu hỏi (client của B) | Kết quả |
|---|---|
| `machine.list` của B | Chỉ `laptop` (= core A), **không** có `tui-poc` — `machine.list` là "machines this core has added" (schema `hc schema`), không đệ quy |
| `terminal.list` của B | Chỉ terminal **của riêng A** (`laptop/t1`; A thử tạo 1 terminal), **không** có 10 terminal của `tui-poc` — core chỉ gộp một tầng |
| `doc.get on=laptop` (herdr-app) | Tài liệu `herdr-app` **của riêng A** (`null` ở A tạm vì không có app viết), không phải của adapter |
| `doc.get on="laptop/tui-poc"` | `machine_unknown "laptop/tui-poc"` (hint: machines: laptop) — `on` nhận một tên máy |
| `hc get laptop/tui-poc/<addr>`, `hc read …` | **Chạy được** — địa chỉ sâu đọc thẳng được nếu biết địa chỉ; nhưng liệt kê/app thì không thấy |
| Client nối **trực tiếp** vào core A | Thấy `tui-poc` trong `machine.list`, 10 terminal `tui-poc/…`, `doc.get on=tui-poc` → 7 space |

Nghĩa là: wrapper là machine **của core nơi nó được thêm vào**. Client dùng core đó làm core của mình (app trên chính máy
này) thì thấy; máy khác chỉ *kết nối đến* core đó như một machine thì không thừa hưởng machines của nó. Muốn điện thoại
hay máy khác thấy TUI thì phía core của máy đó phải thêm machine trỏ **thẳng vào adapter** — đúng mô hình entry
`herdgate-mobile-tui-control` qua gate hôm nay; wrapper cục bộ chỉ phục vụ app trên chính máy này.

