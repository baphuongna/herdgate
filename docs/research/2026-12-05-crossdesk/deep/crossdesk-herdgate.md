# CrossDesk × herdgate — đối chiếu và hướng tích hợp (nghiên cứu, **chưa phải spec**)

Kèm theo [`crossdesk.md`](crossdesk.md) (kỹ thuật CrossDesk). Neo phía CrossDesk tại các commit ghi ở tầng 1;
neo phía herdgate tại `herdgate@65f8e4b7` (2026-12-05). Ký hiệu bằng chứng như tầng 1. Mọi "nên" dưới đây là
**đề xuất chờ spec**, không phải quyết định đã chốt.

## 0. Mục đích

Trả lời một câu hỏi: *CrossDesk cung cấp gì mà herdgate chưa có, và nối nó vào ở đâu với chi phí nhỏ nhất mà
không phá mô hình tin cậy của herdgate?* Kết luận ngắn: **(1)** GUI/pixel + computer-use có cấu trúc + unattended
là phần herdgate không có; **(2)** điểm nối rẻ nhất là **Herdview backend thứ ba `"desk"`** dùng protocol
`bridge` của `crossdesk-cli`, chạy dưới dạng tiến trình con do publisher spawn; **(3)** license GPL chặn vendor
code — chỉ spawn binary và nói protocol đã tài liệu hoá.

## 1. Hai hệ cạnh nhau

| Trục | herdgate | CrossDesk | Hệ quả |
|---|---|---|---|
| Đối tượng điều khiển | PTY / Herdr pane / fleet / agent (chữ) | màn hình, chuột, bàn phím, cửa sổ, accessibility tree (pixel + cấu trúc) | **bổ sung**, không chồng lấn |
| Mô hình tin cậy | Gate mù (Noise_XX, `plugin/server/e2e.mjs:21`), rekey (`:31`), sshd cục bộ (`src/cloud/sshd.ts:50`); device leg từ chối `ssh.*` (`gateway.ts:1061`) | ID mode: **server thấy password** (giữ hash) + telemetry (`peer_connection.cpp:734/:750/:1406`); SRTP có nhánh fallback rõ | Không bao giờ proxy password CrossDesk qua Gate như một "secret của herdgate" |
| Vận chuyển | WS text ≤ 256 KiB (`envelope.ts:15`), 60 msg/s (`:21`), ssh 16 MiB/s · 64 MiB burst (`:35`) | MiniRTC: SRTP/KCP/SCTP, FEC, BWE, hole punch | Hai vận tải khác nhau; không ghép |
| Điều khiển từ Agent | Pi qua MCP (`experiments/pi-worker/mcp.mjs:86`), `herdgate agents` delegate (`plugin/agents/server/delegate.mjs:289`) | MCP 31 tool, `desktop_*`, `_wait_ui`, pause/take-over | Hai MCP server song song, cùng một Pi |
| Tương tác người | Herdr pane, Herdview (`hc`/`tui`, `hv.ts:28`) | desktop/web/mobile app + **CLI ANSI/Kitty/Sixel** | CLI là cầu: frame chữ → Herdview |
| License | chưa khai (`package.json` không có `license`) | GPL-3.0-only (CLI/MCP), LGPL-3.0 (MiniRTC/server/web) | **Chỉ spawn + nói protocol**; không copy mã |
| Quy mô duy trì | nhiều plugin, spec SDD | 1 maintainer, fork Slint + 8 patch libnice | Rủi ro bus-factor; pin version CLI |

## 2. Ba đường nối — và chọn đường nào

| Đường | Cách | Được gì | Mất gì | Kết luận |
|---|---|---|---|---|
| **A. Vận tải** — Gate làm signaling cho MiniRTC | Gate relays `offer/answer/ice` | video thật tới iPhone | Gate phải hiểu SDP/ICE; telemetry của MiniRTC vẫn về `api.crossdesk.cn`; password qua server CrossDesk; SRTP fallback rõ; **mâu thuẫn mô hình Gate-mù** | **Bỏ** (không đáng) |
| **B. Agent** — spawn `crossdesk-cli` dưới publisher, expose qua Herdview backend `"desk"` + vài RPC `desk.*` | NDJSON bridge (`bridge-protocol.md`), JSON-RPC agent (`agent.cpp`) | frame chữ trong Herdr pane; `desktop` snapshot cho computer-use; tái dùng pacer/scope/redaction hiện có | Chỉ text, không video; một process CLI mỗi phiên | **Mặc định** |
| **C. Host capability** — chạy CrossDesk host trên máy cần GUI, dùng CLI/MCP của CrossDesk để *đi tới máy đó* | `crossdesk_connect` alias trong MCP CrossDesk; Pi của herdgate dùng tool đó như dùng SSH | Không viết gì trong herdgate | Nằm ngoài Gate; quyền do CrossDesk server cấp | Hợp lệ **ngay**, chỉ cần cấu hình |

Nếu sau này cần video thật: **self-host `crossdesk-server` + `crossdesk-web-client` cạnh Gate** (LGPL, không
sửa), và chấp nhận rằng đó là một miền tin cậy riêng — không phải "qua Gate".

## 3. Thiết kế backend `desk` cho Herdview (đề xuất)

### 3.1 Điểm chạm trong herdgate

| File | Dòng | Việc cần làm |
|---|---|---|
| `herdview/src/lib/protocol/hv.ts` | `:28` `Backend = "hc" \| "tui"` | thêm `"desk"`; `BACKENDS` |
| `herdview/adapter/index.ts` | `:23` `buildCore()` | đăng ký `DeskBackend` khi CLI có mặt (`crossdesk-cli --version` probe) |
| `herdview/adapter/types.ts` | `:43` `BackendHandler` | hiện thực `openAttach/resizeAttach/inputAttach/scrollAttach/focusAttach/creditAttach/dropDevice/close` |
| `herdview/adapter/core.ts` | `:304` scope `read` chặn `attach.input/focus/scroll` → `act_required` | **không sửa** — đúng hành vi mong muốn |
| `herdview/adapter/core.ts` | `:351` `redactArgv` | thêm che `--password-fd`, không bao giờ cho password vào argv |
| `herdview/adapter/pacer.ts` | `:2` `Pacer`, `:42` `MAX_QUEUED_EVENTS` | dùng nguyên; `desk` chỉ là nguồn sự kiện mới |
| `plugin/server/ssh.mjs` | `:36-57` FLUSH 20 ms/64 KiB, `QUEUE_PAUSE_CHARS` 16 MiB, `BULK_CHARS` 16 KiB | **mẫu** cho pacer hai lane của `desk` (nhỏ: input/ack; lớn: frame) |
| `plugin/server/e2e.mjs` | `:21`, `:31` | không đụng |

### 3.2 Ánh xạ `bridge` v1 ↔ `BackendHandler`

| Bridge (NDJSON, `apps/cli/docs/bridge-protocol.md`, 43 dòng) | Herdview | Ghi chú |
|---|---|---|
| `viewport {columns,rows,colors,utf8,fps,cell_aspect,detail,quality,zoom,native}` (`:13`) | `AttachParams` → `openAttach` | columns 1..240, rows 1..100, colors 8/24/256, fps 1..30 |
| frame `lines` (SGR + block quadrant, `:33`) | `attach.data` (bytes UTF-8) | **1 frame bridge ≤ 1 frame Gate** — xem §3.3 |
| yêu cầu **ACK frame** (`:41`) | `attach.ack` → `creditAttach(…, bytes)` | bridge đếm **frame**, Gate đếm **byte** → bộ đổi trong backend |
| `input {data}` | `inputAttach(bytes)` | read scope đã bị chặn ở `core.ts:304` |
| resize viewport | `resizeAttach` → gửi `viewport` mới | giữ `zoom`/`native` ở phía client |
| kết thúc / EOF | `attach.end` + `closeAttach` | mất kết nối: release input chỉ best-effort (`:41`) |
| `Ctrl+]` command mode | **cục bộ trong CLI**, không qua bridge | không lộ lên Gate |

Hai điểm bridge **không** có: screenshot/audio/file/clipboard (ra `:13` phạm vi) và scroll — bridge là
"live view", không có scrollback. `scrollAttach` với `desk` nên là no-op hoặc đổi `zoom/center`.

### 3.3 Ngân sách frame — ràng buộc số

- Gate: `MAX_FRAME_BYTES = 256 KiB` text (`envelope.ts:15`); ssh bucket 16 MiB/s, 64 MiB burst (`:35`) chỉ
  cho **plugin leg**, device leg không nhận `ssh.*` (`gateway.ts:1061`).
- Bridge: 1 message ≤ 64 KiB, 1 frame ≤ 2 MiB, **1 MiB/s**, một frame chờ ACK (`:41`).
- Ước lượng **byte/frame ở đường chữ** (SGR truecolor ≈ 41 B/cell, 256 màu ≈ 23, 8 màu ≈ 11 — vòng đo trước,
  chưa lưu script): truecolor **≈ 100×40**, 256 màu **≈ 120×45**, 8 màu tới **160×60** để nằm dưới 256 KiB.
  → Backend phải **chọn `viewport.colors` và kích thước theo budget**, không để CLI mặc định.
- Hệ quả: `creditAttach` nhận byte từ Herdview → backend đổi ra "được gửi frame tiếp" (≥ 1 frame khi byte ≥ frame
  cuối). Pacer hai lane như `ssh.mjs`: lane nhỏ (input, ack) không bao giờ bị lane lớn (frame) chặn.
- Preview PNG của agent (`screenshot`/`preview`) ≤ 256 KiB → base64 ≈ 341 KiB **vượt** `MAX_FRAME_BYTES`;
  bridge preview ≤ 2 MiB còn vượt xa hơn. → Không đưa ảnh qua `attach.data`; nếu cần thumbnail thì làm **sau**,
  qua lớp `media.*` chưa tồn tại (spec `2026-12-01-herdview-images-through-gate.md` cho thấy bytes ảnh qua Gate
  nguyên vẹn ở mức 10 MiB × 1 / 6 MiB × 2, nhưng đó là chiều device→gate và không phải frame attach).

### 3.4 Generation, thứ tự, mất sự kiện
- Herdview đã có luật `events_lost` (`tui-backend.ts:5`) và `predict.mjs:9` `CONFIRM_THRESHOLD = 2` — `desk`
  chỉ cần gắn `generation` của attach vào mỗi frame bridge; frame bridge không mang sequence → backend tự đánh
  số thứ tự frame (monotonic) để phát hiện frame trễ sau `resize`.
- Một frame chờ ACK nghĩa là **hễ Herdview chưa credit thì CLI đứng** — không có hàng đợi phình to; mất ACK =
  CLI giữ một frame + một NV12 + một cache vẽ lại gần nhất (`:41`).

### 3.5 RPC `desk.*` và chính sách
- `desk.status` (CLI version, id, renderer, fps), `desk.viewport`, `desk.zoom`, `desk.release` (nhả phím/chuột
  đang giữ — tương ứng agent `release_inputs`, `agent.cpp:918`). Mọi RPC đi qua `rpc(method, params, scope)`
  của `BackendHandler` — core đã kiểm allow-list + scope.
- **Không** thêm RPC `desk.connect(password…)`. Password chỉ qua fd 3 (§4).
- **Read scope không bao giờ được chuyển thành `control {enabled:true}`**: CLI "read-only" là công tắc local
  (`validation.md:27`), không phải quyền phía host; nếu `desk` nhận `control enabled` từ phía client thì phải
  do **phía host** quyết định theo scope, không do client khai.

### 3.6 Đường pixel (sau, không phải pha 1)
- `crossdesk-cli <id> --renderer kitty|sixel --fps 2 --zoom native` chạy trong **một Herdr pane** → Herdview
  attach như một TUI thường. Herdview **chưa có** renderer Kitty/iTerm/Sixel: SDD `A09/A10` "Chưa"
  (`2026-12-01-herdview-remaining-features-sdd.md:180-181`); `@xterm/addon-image` **chưa** có trong
  `package.json` nào (grep). → Pha 1 chỉ `--renderer ansi`.
- Xem GUI của **chính máy publisher**: IP direct chặn loopback (`connection-architecture.md:314`) → phải dùng
  ID mode qua signaling, hoặc LAN IP. Đây là lý do đường C (host trên máy khác) tự nhiên hơn.

### 3.7 Agent mode (JSON-RPC) — khi nào
Dùng `agent` thay `bridge` khi cần: `desktop` snapshot (UIA/AX/AT-SPI, ≤ 48 KB, 30 s stale), `system`, `files`,
`wait_frame`, `video_open` (WS loopback H.264 cho panel). Một process mỗi kết nối, `connect` trả ngay → poll
`status` tới `ready` (`agent.cpp:858–:1221`). Đây là nguồn cho **computer-use có cấu trúc** mà herdgate chưa có,
nhưng cần một `DeskSession` riêng (không phải `attach`), đi qua RPC `desk.*`.

## 4. Credential: biến môi trường **không**, fd 3 **có**

| Cách | CrossDesk hỗ trợ | Rủi ro với worker herdgate |
|---|---|---|
| MCP `credential: "environment"` | có (MCP đọc biến env) | **Loại** — mọi tiến trình con của worker kế thừa env; `env` trong bash tool → password vào context model |
| argv `--password …` | không (chỉ `--password-fd`) | **Loại** — lộ qua `ps`, `redactArgv` chỉ che sau khi đã lộ |
| **`--password-fd 3`** từ file 0600 của publisher | có (`native.ts:117-130`, `bridge-protocol.md:5`) | **Chọn** — shim spawn `crossdesk-cli bridge --password-fd 3` với `stdio: ['pipe','pipe','ignore',<fd file>]`, kiểu `experiments/pi-worker/mcp.mjs` |

Shim (dựng trong publisher, Node): đọc file 0600 do người dùng đặt qua lệnh host (không qua Gate), mở như fd 3,
spawn CLI, **đóng fd ở cha ngay sau spawn**, xoá buffer. Không dùng `@napi-rs/keyring` (MCP dùng) vì publisher
chạy headless trên máy host — keyring cần phiên GUI.

## 5. Ràng buộc và bẫy (checklist cho spec)

1. **License**: CLI/MCP GPL-3.0-only → không vendor, không copy `libs/terminal`; chỉ spawn binary + protocol
   đã tài liệu hoá. `package.json` herdgate không có `license` — quyết định license phải làm trước khi thêm
   dependency mới.
2. **Distribution**: npm chỉ glibc (`platforms.json:4`); không musl/Alpine → publisher Docker Alpine không chạy
   được CLI; cần build từ source hoặc Debian-based.
3. **Outbound hardcode**: host gọi `version.crossdesk.cn` kể cả self-host (`PRIVACY.md:121`); client CLI
   mặc định `api.crossdesk.cn:9099` — cần `--server` (nếu có) hoặc chấp nhận gọi ra.
4. **Server thấy password** ở ID mode; SRTP có nhánh fallback rõ (`connection-architecture.md:209-213`) —
   ghi rõ trong tài liệu người dùng rằng "desk" **không** kế thừa mô hình Gate-mù.
5. **ABI**: `MiniRtcParams` là struct của `CreatePeer` → CLI và MiniRTC phải build cùng version; pin CLI version
   trong `desk.status`.
6. **Trusted device** chặn CLI (CLI không có trusted-device auth, `validation.md:25`) → máy host bật "chỉ thiết bị
   tin cậy" sẽ từ chối `desk`.
7. **Wayland** không có `restore_token` → mỗi phiên phải duyệt portal trên máy host; headless cần Xvfb.
8. **Loopback** IP direct bị chặn (§3.6).
9. **Issue policy** CrossDesk: 7 ngày tự đóng, yêu cầu số đo — PR upstream phải kèm đo.
10. **Preview PNG** vượt `MAX_FRAME_BYTES` (§3.3) — không đưa vào `attach.data`.

## 6. Bài học trả ngược cho herdgate (không cần CrossDesk để áp dụng)

- **Capability negotiation trong hello**: Herdview có `BACKENDS` tĩnh; CrossDesk quảng bá ~20 cờ trong `HostInfo`
  → Herdview `hello` nên mang cờ năng lực backend (`desk:kitty`, `desk:desktop-tree`) thay vì client đoán.
- **ACK là frame-credit lẫn byte-credit**: Gate đếm byte, bridge đếm frame, ssh.mjs đếm chars — ba đơn vị;
  `BackendHandler.creditAttach(bytes)` đang là điểm hội tụ đúng, giữ nguyên.
- **Re-check quyền lúc thi hành** (`automation_runtime.cpp:55`): Herdview kiểm scope lúc nhận (`core.ts:304`)
  nhưng **không** kiểm lại lúc gửi tới backend — với backend có độ trễ (2 s queue) cần kiểm lại.
- **Không replay qua transition** (`desktop_transition_policy.h:52`): tương tự luật `events_lost` +
  `generation` của Herdview — cùng triết lý, nên viết thành nguyên tắc chung trong DESIGN.md.
- **Verify-trước-parse** (`update_core.cpp:87`): herdgate chưa có updater; nếu thêm, theo mẫu này.
- **MCP credential env là rủi ro chung** — nguyên tắc "secret qua fd, không qua env" nên áp dụng cho mọi MCP
  server do worker spawn, không riêng CrossDesk.

## 7. Phép đo và bước tiếp (chưa làm)

| Bước | Đo gì | Chứng cứ cần |
|---|---|---|
| M1 | `crossdesk-cli bridge` NDJSON fixture (không máy thật): byte/frame ở 80×24 / 100×40, colors 24/256/8, 10 frame tĩnh + 10 frame scroll | bảng byte/frame, max, p95 → chọn `viewport` mặc định |
| M2 | `DeskBackend` prototype chạy fixture M1 qua `buildCore()` → `attach.data`; kiểm `attach.ack` ↔ frame credit, `events_lost`, `generation` | log e2e, không rò password (grep transcript) |
| M3 | `crossdesk-cli <id> --renderer kitty --fps 2 --zoom native` trong Herdr pane, xem qua iPhone Safari + Android Chrome | ảnh chụp, FPS trạng thái, bytes/phút |
| M4 | agent mode `desktop` snapshot trên một app thật (UIA/AX) → computer-use từ Pi herdgate | snapshot JSON, số node, độ trễ |
| Sau | spec `docs/specs/2026-12-xx-herdview-desk-backend.md` theo SDD (critic-block), chỉ khi M1–M2 đạt | |

## 8. Câu hỏi mở cho chủ repo

1. Có bao giờ muốn **video thật** qua herdgate không? Nếu không → bỏ đường A vĩnh viễn.
2. `package.json` herdgate nên khai license gì trước khi thêm bất kỳ dependency/protocol GPL nào?
3. "desk" có thuộc **phạm vi sản phẩm** (đi tới máy → chạm máy) hay chỉ là thí nghiệm?
4. Có chấp nhận một miền tin cậy thứ hai (CrossDesk server) tồn tại song song, với tài liệu nói rõ?

## 9. Tham chiếu

- Bản clone tham chiếu (đầy đủ, ngoài herdgate): `/home/bom/source/source-refs/{crossdesk,minirtc,crossdesk-server,
  crossdesk-web-client}` — commit cite và cách đọc đúng bản xem `source-refs/README.md`. Trong đó:
  `docs/connection-architecture.md`, `docs/PRIVACY.md`, `apps/mcp/src/native.ts`, `libs/wire/include/*`,
  `apps/desktop/src/common/desktop_automation.cpp`, `gui/runtime/automation_runtime.cpp`,
  `platform/windows/service/*`, `deps/thirdparty/slint/patches/`.
- MiniRTC: `src/api/minirtc.h`, `src/ice/punch_*`, `src/qos/`, `src/fec/`, `src/pc/peer_connection.cpp`,
  `thirdparty/libnice/patches/`.
- crossdesk-server: `docs/OPERATIONS_EN.md`, `src/credential_queue.h`, `src/session_recovery.h`.
- herdgate: `DESIGN.md`, `README.md`, `src/protocol/envelope.ts`, `src/cloud/gateway.ts`, `src/cloud/sshd.ts`,
  `plugin/server/{ssh.mjs,e2e.mjs}`, `herdview/adapter/{types,index,core,pacer,tui-backend}.ts`,
  `herdview/src/lib/protocol/hv.ts`, `plugin/mirror/server/predict.mjs`, `experiments/pi-worker/mcp.mjs`,
  `plugin/agents/server/delegate.mjs`, `docs/specs/2026-12-01-{ssh-stream-rate,herdview-images-through-gate,
  herdview-remaining-features-sdd}.md`.
