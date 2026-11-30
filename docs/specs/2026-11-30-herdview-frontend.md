# Herdview — spec triển khai

Ngày: 2026-11-30 · cập nhật sau tích hợp Workbench, Catalog, Bridge và Cloud Gate.

## 1. Mục tiêu và phạm vi

Herdview nằm tại `herdview/`, độc lập với `frontend/ovis/` và PWA của Gate. Cùng một `HerdviewCore` phục vụ hai backend qua hai transport:

| Backend | Giao thức cục bộ | Trải nghiệm |
| --- | --- | --- |
| `hc` (herdr-core) | Unix socket, JSON-RPC + framed binary | Live terminal xterm.js, đọc inventory, gửi input nếu có `act` |
| `tui` (Herdr TUI) | Unix socket, NDJSON | Workspace/tab/pane, output từ `pane.read`, events và composer. Herdr 0.9.5/protocol 22 không có public live attach. |

Browser không mở trực tiếp socket backend. Adapter thực thi quyền, bất kể controls browser đang hiển thị gì. Dùng cá nhân không đồng nghĩa với có quyền dùng hoặc phân phối nguồn bên thứ ba (§8). Không thay adapter `herdr` mặc định.

## 2. Chạy và cấu hình

Cài dependencies và chạy lệnh trong `herdview/` (Node 22). `npm run build` tạo `dist/`; `npm run serve` phục vụ `dist/`, health ở `/herdview/health` và WebSocket ở `/ws`. `npm run start` build rồi chạy bridge. Không chạy build vào `dist/` của bridge đang phục vụ khi chỉ muốn kiểm tra.

| Env bridge (`server/main.ts`) | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `HERDVIEW_HOST` | `127.0.0.1` | Bind address. Ngoài loopback bắt buộc token và `read`. |
| `HERDVIEW_PORT` | `7474` | HTTP/WebSocket port |
| `HERDVIEW_SCOPE` | `act` | `read` hoặc `act` |
| `HERDVIEW_TOKEN` | không đặt | Token hello của bridge, khác credential Cloud |
| `HERDVIEW_BACKENDS` | `hc,tui` | Chọn backend; rỗng = không có backend |
| `HERDVIEW_DEV_ORIGIN` | không đặt | Một HTTP(S) origin tin cậy khi không dùng proxy giữ Host |

Bridge mặc định kiểm browser Origin theo Host; không tin forwarded headers. Client native không có Origin vẫn phải hello và có token nếu đã cấu hình. Token sai đóng `4003`; hello sai thứ tự đóng `1002`; timeout hello 10 s. `server/static.ts` phục vụ HTML revalidate, immutable hashed assets, gzip/Brotli với `Vary: Accept-Encoding`, cả `GET`/`HEAD`; route `/herdview/vendor/` phục vụ file nguồn dạng text (`nosniff`). Không mở trực tiếp bridge `act` ra Internet.

Trong dev, Vite `:5174` proxy `/ws` tới `HERDVIEW_URL` (mặc định `ws://127.0.0.1:7474`), `/v1` tới `HERDGATE_GATE_URL` (mặc định `http://localhost:8787`), giữ Host. Auto-connect cùng origin `/ws`, trừ `?offline`.

Host Cloud chạy ở repo root: `HERDGATE_HOST_ADAPTER=herdview npm run host`. `HERDGATE_HERDVIEW_BACKENDS` chọn `hc,tui`; `HERDGATE_ALLOW_ACT=1` cho phép host duyệt yêu cầu `act` (mặc định từ chối). `src/host/herdview.ts` lazy-load adapter core, đọc scope từ Gate link và dọn backend khi thiết bị bị xóa khỏi roster. Package root ship adapter và file protocol để host import được. Để dùng UI từ xa, serve bản build tại origin tin cậy; cung cấp URL Gate trong **Connection → Cloud Gate**. Không nhầm một link review/tunnel tới Local Bridge với Cloud pairing.

## 3. Cloud Gate pairing và reconnect

`ConnectionDialog.tsx`, `src/lib/client/cloud{Credentials,Pairing,Protocol,Transport}.ts`:

1. Chuẩn hóa `wss://<gate>/v1/device/ws`. Chỉ chấp nhận `ws://` khi ghi rõ và endpoint là loopback. Không chấp nhận credential, query, fragment trong URL.
2. Owner socket gửi envelope `hello` với `accountToken`, hiển thị danh sách room, rồi `pair.begin`. Mặc định `read`; `act` cần host phê duyệt. Chấp nhận `pair.granted` hoặc hiển thị từ chối/timeout. Xóa input token và đóng owner socket khi có grant hoặc hủy.
3. Socket mới dùng `device` + `deviceSecret`, không dùng lại owner token. Nếu user chọn lưu, chỉ lưu credential thiết bị theo Gate endpoint đã chuẩn hóa + device ID trong localStorage của origin UI. Mặc định chỉ ở bộ nhớ; thiết bị đã lưu kết nối lại **thủ công** sau reload. **Forget** xóa bản sao trong browser (và ngắt thiết bị đó nếu đang dùng); **revoke** là thao tác riêng ở Gate. LocalStorage không phải kho bí mật chống script cùng origin.
4. Gate hello chỉ xác thực thiết bị/room. Browser chờ host online, gửi `hv hello.ask` và chỉ báo adapter online khi nhận `hv hello` hợp lệ. `Session` vẫn cần đồng bộ inventory trước khi cho ghi.
5. Reconnect có thể gửi cursor `{room, gen, seq}` tới Gate. Khi hello trả watermark, bỏ tail cũ tới watermark; room seq có thể nhảy vì frame dành cho thiết bị khác. Resume gap hoặc generation khác đều lấy inventory mới. Không replay RPC ghi hay attach cũ, không báo đã khôi phục terminal output bị lỡ. RPC Cloud có ID prefix riêng từng lần xác thực adapter để loại kết quả cũ. Scope đổi xác thực lại; thiết bị bị thu hồi thì dừng retry và xóa bản lưu nếu có thể.

Gate route `frame.payload` như dữ liệu opaque; **không phải mã hóa đầu-cuối**. Gate hiện có bộ đệm resume giới hạn trong RAM. Không ghi log raw payload, owner token hay device secret. Snapshot/output vẫn có thể chứa dữ liệu nhạy cảm.

## 4. Envelope và giao thức ứng dụng

Nguồn chuẩn: `src/protocol/envelope.ts` (re-export trong `herdview/src/lib/protocol/`), `herdview/src/lib/protocol/hv.ts`. Envelope version `v:1`, JSON text, tối đa **262 144 byte UTF-8**, rate **60 msg/s**, burst **120**. Local Bridge trả adapter hello trực tiếp trong envelope `t:"hello"`; Cloud dùng adapter hello riêng bên trong `t:"frame"`. Mọi message `hv` ngoài hello trực tiếp ở bridge nằm trong `frame.payload`.

| Hướng | `hv:1 kind` | Dữ liệu chính |
| --- | --- | --- |
| Device → adapter | `hello.ask` | Xin adapter hello (Cloud) |
| Device → adapter | `rpc` | `backend`, `id`, `method`, `params?` |
| Device → adapter | `subscribe` / `unsubscribe` | `backend`, `events?` (rỗng = mặc định) |
| Device → adapter | `attach.open` | `backend:"hc"`, `terminal`, `streamId?`, `cols`, `rows`, `history?` |
| Device → adapter | `attach.resize` / `attach.focus` / `attach.input` | `terminal`, `streamId?`, `cols`/`rows` hoặc `focused` hoặc `data` base64; chỉ `act` |
| Device → adapter | `attach.ack` / `attach.close` | `terminal`, `streamId?`; ACK thêm `seq` tích lũy |
| Adapter → device | `hello` | `scope`, `backends[]` (`backend`, `online`, `detail?`), `limits`, `attachStreamIds?` |
| Adapter → device | `rpc.result` / `error` | `id`, `ok`, `result` hoặc `error {code,message?,backend?}`; lỗi payload ngoài RPC có `message`, `id?` |
| Adapter → device | `attach.data` / `attach.end` | `terminal`, `streamId?`, `seq` + `chunk` base64 hoặc `reason` |
| Adapter → device | `event` | `backend`, `type`, `terminal?`, `pane?`, `machine?`, `seq?`, `data?` |

`hv` version/shape không nhận diện được → `kind:"error"`; tên RPC ngoài allow-list → `unknown_method`; backend không cấu hình → `backend_unavailable`; ghi dưới `read` → `act_required` trước khi gọi backend. Backend có thể trả code riêng hoặc `backend_error`. Subscription lỗi báo event `subscribe_failed`; mất event báo `events_lost` để refresh lại.

**Allow-list `hc` (7 read / 8 write):**

- Read: `hello`, `server.status`, `doc.get`, `terminal.list`, `terminal.get`, `terminal.read`, `machine.list`.
- Write: `doc.set`, `terminal.run`, `terminal.kill`, `terminal.label`, `terminal.rm`, `terminal.send`, `terminal.keys`, `machine.exec`.

**Allow-list `tui` (19 read / 30 write):**

- Read: `ping`, `session.snapshot`, `workspace.list`, `workspace.get`, `tab.list`, `tab.get`, `pane.list`, `pane.current`, `pane.get`, `pane.layout`, `pane.read`, `pane.process_info`, `pane.wait_for_output`, `agent.list`, `agent.get`, `agent.read`, `agent.explain`, `layout.export`, `worktree.list`.
- Write: `workspace.create`, `workspace.focus`, `workspace.rename`, `workspace.move`, `workspace.close`, `tab.create`, `tab.focus`, `tab.rename`, `tab.move`, `tab.close`, `pane.split`, `pane.close`, `pane.focus_direction`, `pane.resize`, `pane.swap`, `pane.move`, `pane.zoom`, `pane.rename`, `pane.send_text`, `pane.send_keys`, `pane.send_input`, `pane.clear_agent_authority`, `pane.release_agent`, `layout.apply`, `layout.set_split_ratio`, `agent.prompt`, `agent.send_keys`, `agent.rename`, `agent.focus`, `agent.start`.

## 5. Vòng đời và giới hạn hc attach

- Adapter mới quảng bá `attachStreamIds: true`. Browser tạo `streamId` ngẫu nhiên (32 ký tự hex) cho **mỗi lần open** và đính vào mọi attach control; adapter echo trên data và end. Hai chiều đối chiếu terminal + ID, không dùng lý do `reopened` hay `closed_by_device` để đoán stream. Sequence bắt đầu lại ở 0 cho mỗi ID. Cloud transport cũng lọc theo đúng ID, không loại frame của stream mới khi end cũ tới muộn.
- **`attachReady` (hiệu lực từ vòng Terminal):** adapter quảng bá `attachReady: true`; browser gửi `attach.open {notifyReady: true}` và adapter trả `attach.ready` (cùng `streamId`) chỉ khi backend attach **đã mở xong**. Trước đó browser giữ `disableStdin`, không resize/focus, bỏ qua mọi `attach.input`; quá **15 s** không có `ready` thì đóng và báo "Timed out opening the live stream". Adapter cũ không có capability → browser vẫn mở như trước (không có tín hiệu ready). Control gửi sớm tới adapter vẫn bị bỏ qua vì `backendStarted` chỉ set sau `openAttach` thành công.
- **Tương thích khi nâng cấp:** RPC, TUI và envelope vẫn là `hv:1`. Browser mới không mở live hc khi host/bridge cũ không quảng bá capability, và hiển thị hướng dẫn cập nhật. Adapter mới vẫn phục vụ browser cũ dùng stream không gắn ID; với client cũ, reopen không có bảo đảm phân biệt lifetime. Control không ID không tác động lên stream đã gắn ID. Hãy cập nhật bridge/host và trình duyệt cùng đợt nếu cần live terminal.
- Pump giữ tối đa **1 MiB** chưa ACK; chunk raw mục tiêu tối đa **192 KiB** nhưng bị cắt nhỏ theo window và budget base64. Budget lấy overhead JSON/UTF-8 lớn nhất của Local Bridge, host → Gate (device ID), và Gate → browser (room seq), kể cả escape và ID stream. Reserve chữ số tối đa tới `Number.MAX_SAFE_INTEGER`. Đây là giới hạn **attach output**, không phải chunking chung cho mọi RPC/snapshot.
- Coalesce khoảng **40 ms**; `Pacer`/`Outbox` mặc định **50 msg/s, burst 100** cho event/attach, RPC result và hello trả trực tiếp. xterm chỉ ACK sau callback `term.write`; `HcBackend.creditAttach` nạp lại đúng số byte mới ACK, không nạp lại nếu ACK cũ hoặc ACK tương lai. Reopen đóng backend handle cũ trước khi mở handle mới; write/control không được trỏ nhầm vào handle đang đóng. Adapter đóng backend khi teardown.
- Scope `read` mở với `observe: true`, không resize/focus/input. Resize trái quyền bị bỏ qua; input/focus tới đúng stream `read` kết thúc stream với `act_required`. End khác: `closed_by_device`, `device_left`, `reopened`, `backend_unavailable`, lỗi mở từ backend, `exit N` hoặc `connection_lost:<kind>`. Reconnect mở stream mới; nội dung hiện lại phụ thuộc history trả từ hc.

`adapter/hc-backend.ts`: hc hello JSON-RPC `generation:1, framed:true`; frame binary `[channel u32 LE][kind u8][len u32 LE][payload]`, max payload **16 MiB** ở hc (khác Gate). Channel 0 cho RPC; các channel riêng cho attach/events. DATA/CREDIT/CLOSE/RESIZE/FOCUS/FACTS/AUTOMATIC_INPUT = 0–6. Manual credit ban đầu 256 KiB; history mặc định 2000 dòng. Frame đến trước reply được transport chuyển lại khi có channel. Nguồn transport MIT, giữ `adapter/hc/OVIS-LICENSE.txt`. Manifest hc đang ghi checksum upstream; `connection.ts` có patch ES2023 `deferred<T>` từ trước vòng tích hợp, nên checksum bản copy khác upstream; `hc-api.generated.ts` vẫn khớp. Không có thay đổi mới ở copy hc hay `frontend/ovis/` trong vòng này.

## 6. Herdr TUI, discovery và Workbench

- **Nhập terminal:** Herdr pane nhận `pane.send_input {pane_id, text, keys}` — text trước, `Enter` là key riêng (Herdr bọc bracketed paste đúng cách); không ghép `\r` vào text. Nút **Paste without Enter** gửi `keys: []`. hc dùng `terminal.send` (hc tự chờ draft/yên tĩnh rồi Enter). Composer giới hạn 32 KiB; `attach.input` 64 KiB. Draft lưu theo pane, sống qua chuyển view, xóa khi đổi host; Send chặn khi đang gửi, giữ draft khi lỗi, chặn `agent.prompt` khi pane `blocked` trừ khi chọn rõ Shell Text. Đóng pane/terminal luôn hỏi xác nhận. Rename có dialog riêng; split right/down; tạo tab/workspace → tự chọn pane mới.

- `adapter/ndjson.ts`: một RPC mỗi connection, match ID, timeout mặc định 10 s. Subscription giữ connection. `adapter/tui-backend.ts` tách event toàn session khỏi `pane.agent_status_changed`/`pane.scroll_changed` cần `pane_id` thật; đọc snapshot để lấy ID, debounce 300 ms khi pane tạo/đóng. Không subscribe `pane.output_matched` mặc định (cần `source` và `match`). Sau `events_lost` mới dựng lại state từ snapshot. `eventOfLine` hiểu `{event,data,seq?}`, lấy pane từ `data.pane_id`.
- Socket discovery (`adapter/discovery.ts`): `HC_SOCKET` → `socket` trong config hc → runtime socket theo `HC_SESSION` (mặc định `default`) → state path kiểu macOS. TUI: `HERDR_SOCKET_PATH` → `HERDR_SESSION` named session → config socket mặc định. Không tìm thấy thì báo offline; test chạy được với HOME/XDG trống mà không cần server thật. Chưa có Windows named-pipe discovery.
- `Session` phân biệt status socket và `syncStatus`. Sau adapter hello, subscribe và đọc inventory (`terminal.list`/`doc.get` cho hc, `session.snapshot` cho tui). RPC có deadline 15 s. Reconnect hủy pending/generation cũ và đủ readiness mới bật ghi; nếu write chưa rõ kết quả, người dùng cần kiểm tra trước khi retry. Refresh theo backend có event, gộp đợt refresh; `events_lost` hạ readiness và yêu cầu snapshot mới.
- Một cây Workbench responsive: desktop có Explorer và so sánh hai pane, màn hình hẹp dùng picker thay vì mount bản terminal ẩn. Đổi breakpoint không remount primary; giữ selection, focus cơ bản. Close/kill xác nhận; lỗi mutation hiện tại chỗ. Backend thật `Split Herdr pane right` khác với mở so sánh cục bộ.
- TUI Viewport đọc `pane.read` `source:"visible", lines:200`; History `source:"recent", lines:600`. Một request đang chờ mỗi pane, gộp invalidation cho đúng target; Viewport hiển thị poll sau **3 s kể từ khi request xong**, History và view ẩn không poll. TUI không được báo là live attach.
- **Needs you** chỉ tổng hợp trạng thái blocked mà backend báo. Mở pane không gửi gì. Đọc output rồi chọn **Shell Text** để gửi draft vào pane hoặc bấm phím cụ thể. Không đặt mặc định mode gửi khi blocked, không tự dùng `agent.prompt` hoặc suy diễn nút approve/reject. Draft giữ lại khi gửi lỗi; Enter khi IME đang compose không gửi; double-submit chặn lúc pending.
- Explorer hiển thị layout `doc.get("ovis-layout")` nếu có; chưa có UI sửa `doc.set`. Backend `hc` tạo bằng `terminal.run`; TUI tạo tab nếu có workspace, nếu chưa có thì gọi `workspace.create`.

## 7. Kiến trúc source

| Vị trí | Trách nhiệm |
| --- | --- |
| `herdview/adapter/{core,pacer,types,index}.ts` | Core, scope, Pump, Pacer/Outbox, `buildCore` |
| `herdview/adapter/{hc-backend,tui-backend,ndjson,transport,discovery}.ts` | Backend I/O và tìm socket |
| `herdview/server/{main,bridge,static}.ts` | Local Bridge, kiểm hello/Origin, static HTTP |
| `src/host/{main,herdview}.ts` | Chọn adapter host, bọc cùng core để đi qua Gate |
| `herdview/src/lib/protocol/{hv,envelope,index}.ts` | Hợp đồng chung, import tương đối `.ts` cho Node |
| `herdview/src/lib/client/` | Local/Cloud transport, session, coalesced reads, xterm mount |
| `herdview/src/{App.tsx,components/,lib/model.ts}` | Workbench, Agent queue, Catalog, view model |

Adapter/server chạy bằng Node 22 type stripping: không parameter property/`enum`, import `.ts` tương đối, không alias Vite trên server. Không sửa vendor để đổi theme/hành vi; wrap/props/token `--aui-*` ở app.

## 8. Catalog và hiệu năng tải

- Giữ nguyên 268 mục Confluence: 162 component, 51 screen, 16 block, 31 illustration, 8 motion; 186 có code không rỗng. 75 MIT/free (giữ notices); 193 Pro **chưa xác minh quyền sử dụng/phân phối**. `vendor/confluence/{UPSTREAM.md,SOURCE-MANIFEST.sha256}` lưu nguồn và 450 checksum. Không mặc định quyền từ mục đích cá nhân; kiểm grant/terms trước khi đưa code vào bản phân phối. Các catalog khác có thông báo riêng — không gộp thành MIT.
- `vendor/catalogs.json` giữ 9 inventory bổ sung (2.645 bản ghi, 2.611 có file, gồm variants/demo chứ không phải số component duy nhất); chỉ inventory có file mới đưa vào trình duyệt Catalog và là **source-only**. Không chỉnh sửa các bản copy và không bỏ mục khỏi 268 Confluence. Item có file không đồng nghĩa có demo chạy được.
- Catalog chia trang 32, search/filter trên cả inventory; một list/inspector, mobile list → chi tiết → Back khôi phục focus/scroll. Chỉ render demo/fixture có trong index (`scripts/catalog-vite.ts`), còn lại phân biệt source-only/no-source/preview-error/retry. Manifest vendor thêm và file nguồn tải khi cần, chia sẻ cache qua remount. Code và stylesheet của demo không nhập thô vào startup; `src/catalog.css` lazy-load utilities riêng. Agent view, Catalog và xterm tách chunk.

## 9. Verification và những việc còn lại

Lệnh chạy lại và smoke Firefox trong `herdview/AGENTS.md`. Suite `npm test` là `node --test "test/*.test.ts"`: core/protocol, model/discovery/NDJSON, bridge HTTP/WS, Session/workbench và Cloud. Test write/attach dùng fake backend hoặc socket synthetic. Test Cloud dùng Gate + agent loopback thật: pairing, read/duyệt/từ chối act, đổi scope/thu hồi, reconnect và resume gap không replay write. Case attach gửi burst 192 KiB đi đủ qua cả hai leg, ACK trả đúng và mở lần hai cùng socket; test độ dài UTF-8 tính cả ID/seq/escape. Browser Firefox kiểm Workbench và Catalog desktop/mobile viewport, Cloud pairing/save/reload/Forget trên loopback.

Chưa xác nhận bàn phím trên điện thoại thật. Kiểm tra không restart `:7474`.

### Vòng Terminal (30/11): quyền điều khiển qua Cloudflare

- **Đã xác nhận live hc thật** (hc 0.1.21 + Herdr 0.9.5, cả hai là server **biệt lập** dưới `/tmp/hv-real.*`, không phải phiên người dùng): `test/ui/terminal-real-firefox.mjs` chạy trên Firefox — giữ draft khi đổi view, tạo tab/workspace và tự chọn, paste không Enter vs Enter cho output thật, rename, split down, đóng có xác nhận, và xterm hc gõ lệnh → `attach.input` → output stream về. Server biệt lập đã dừng sau kiểm.
- **Operator endpoint** (`server/operator.ts`, `server/operator-main.ts`): bản build `VITE_HERDVIEW_OPERATOR=1` (không Catalog/connection dialog) sau mật khẩu riêng trên **HTTPS origin chính xác** qua Cloudflare Tunnel, loopback-only, TTL ≤ 2 h. Allow-list chỉ method terminal (`terminal.*`, `pane.*`, `tab.*`, `workspace.create`, `session.snapshot`, `doc.get ovis-layout`, `agent.prompt`); từ chối `machine.exec`, `doc.set`, `layout.apply`, `terminal.run --on`. Cookie `__Host-herdview_operator` (Secure/HttpOnly/Strict); login mới thu hồi socket cũ; logout/hết hạn thu hồi tất cả; CSP chặn cả beacon Cloudflare Insights. Bridge `act` tại `:7474` **không** bị expose; endpoint review chỉ-đọc vẫn tách riêng, mật khẩu riêng. `test/operator.test.ts` phủ login gate, cookie, WS origin/cookie, deny method, logout revoke.
- **Đã kiểm qua Cloudflare công khai**: HTTP→HTTPS 308, đăng nhập, WSS hello `act` + `attachReady`, inventory thật (8 TUI pane, hc online), composer không có thanh read-only, phím/Send bật, 0 lỗi ứng dụng (CSP chặn analytics là mong muốn). Chưa kiểm: gõ lệnh thật từ trình duyệt công khai vào **phiên thật** của người dùng — chỉ mới xác nhận quyền và đường truyền; người dùng tự thao tác.
- **Pane Herdr là terminal thật (phản chiếu màn hình)**: Herdr 0.9.5 không có luồng live cho pane TUI (không event output push; `pane.output_matched`/`pane.scroll_changed` chỉ báo chuyển trạng thái), nên `mountTuiTerminal` (`src/lib/client/attach.ts`) vẽ lại **toàn bộ viewport** qua `pane.read {source:"visible", format:"ansi"}` (ghostty `read_ansi_viewport`, các dòng nối bằng `\r\n`, màu 256 SGR) vào xterm có kích thước đúng `cols`×`rows` của pane (từ `pane.layout`, fallback 120×40; **không bao giờ resize pane thật**), một lần `write` (`ESC[0m ESC[H ESC[2J ESC[3J + ansi`) để không nháy; poll 200 ms khi focus / 700 ms khi không, đọc lại ngay sau mỗi lần gửi. Số dòng của viewport ANSI khác lưới → tự `resize` xterm theo (layout cũ không làm mất dòng cuối). Phím giải mã (`keys.ts`) thành tên phím Herdr (`parse_key_combo`: enter/tab/esc/backspace/arrows/f1–f12, ctrl/shift/alt) hoặc byte thô → `pane.send_text`; văn bản và paste → `pane.send_input` (Herdr tự bọc bracketed paste); hàng đợi có thứ tự, một gửi đang bay, không retry (`input-queue.ts`). Font: xterm đo ô bằng canvas `ctx.font` **không hiểu `var()`** → chuỗi font phải ghi rõ (`MONO` trong `attach.ts`), `lineHeight: 1` (hàng = hộp font ~1.3 em như terminal thật), cỡ vừa khung 7–13 px đo từ `.xterm-screen`; dưới 7 px thì container cuộn ngang (mobile 390 px với 120 cột). Con trỏ vẽ ở cuối dòng cuối — API không trả vị trí con trỏ (chỉ `pane.copy_motion` tính theo văn bản). Đã kiểm thật (Firefox 152, Herdr 0.9.5 + hc 0.1.21 biệt lập): lưới 120×40, màu, gãy dòng đúng cột 120, ArrowUp gọi lịch sử readline, bracketed paste, ảnh chụp desktop 1440×900 (13 px) và mobile 390×740; `npm test` 123/123, operator đã build lại (`index-BNdeDHtV.js`) và phục vụ qua `https://herdview.phuongnb.io.vn/`.
