# Nghiên cứu kunkundi/crossdesk (CLI/MCP 0.2.0; C++17 + Slint, Swift, Java, ArkTS, TS; GPL-3.0-only — MiniRTC/server/web LGPL-3.0)

Nguồn đọc: bản clone đầy đủ tại **`/home/bom/source/source-refs/`** (xem `README.md` ở đó) — tài liệu cite
`crossdesk@99d12c3`, `minirtc@6850839`, `crossdesk-server@f75b82a`, `crossdesk-web-client@645a81c` (2026-12-03).
Mọi `file:line` dưới đây là của các commit đó; đọc đúng bản: `git -C source-refs/crossdesk show 99d12c3:<path>`.
Upstream đã chạy tiếp lúc clone (crossdesk `1e3d63e0`, minirtc `4106356`) nhưng không file nào đã cite bị đổi
(trừ `.github/workflows/build.yml`) — chi tiết ở `source-refs/README.md`. Tầng 2: [`deep/crossdesk.md`](deep/crossdesk.md) (kỹ thuật) và
[`deep/crossdesk-herdgate.md`](deep/crossdesk-herdgate.md) (đối chiếu với herdgate, thiết kế backend `desk`).

Phân loại bằng chứng dùng chung cho cả ba file: **[đọc]** = đọc trực tiếp mã nguồn;
**[tự-khai]** = tài liệu dự án tự tuyên bố, chưa tái hiện; **[chưa-kiểm]** = dự án tự nói chưa kiểm hoặc
mình chưa kiểm. Không gì dưới đây là spec; không gì đã được chạy trên máy thật.

## Nó là gì (một đoạn)

Remote desktop mã nguồn mở, đa nền tảng, tự chủ hoá được: host (Windows/macOS/Linux, cả
HarmonyOS PC đang phát triển) chụp màn hình → H.264/H.265/AV1 → vận chuyển bằng **MiniRTC**, một RTC
stack tự viết (ICE/libnice + patch, SRTP, FEC, KCP, congestion control gốc WebRTC) qua **crossdesk-server**
(WSS signaling + coturn, LGPL) hoặc **IP direct** trên LAN không cần server. Controller: desktop, web
(WebRTC qua libdatachannel), iOS/Android/HarmonyOS native, **terminal CLI** (ANSI/Kitty/Sixel + hai
protocol nhúng `bridge` và `agent`) và **MCP** (31 tool cho Agent, có lớp accessibility UIA/AX/AT-SPI).
Với herdgate: đây là **nửa GUI** của bài toán "đến máy rồi chạm vào máy" — herdgate có PTY/Herdr/fleet/receipt,
CrossDesk có pixel, computer-use có cấu trúc, unattended/headless.

## Kiến trúc cốt lõi (file-level)

- **`libs/wire/include/remote_action.h`** — hợp đồng wire host↔controller: `enum ControlType` 21 loại
  (`:21`): mouse/keyboard/text_input, audio_capture/microphone_request, host_infomation, display_id,
  service_status/command (send_sas, lock), keyboard_state, cursor_state/cursor_image, privacy_command/status,
  video_settings/codec_status, display_resolution/status, touch_frame. `HostInfo` quảng bá ~20 capability
  (`supports_deskhub_preview` `:194`…): mọi feature đều **đàm phán**, không giả định. `KeyboardState` tối đa 32
  phím đang giữ (`:98`), `TouchContact` tối đa 10 điểm (`:72`), `CursorState` có `render_mode`/`hidden_reason`.
- **`libs/wire/include/stream_names.h`** — 13 stream ứng dụng tách nhau (`control_audio`, `microphone`,
  `mouse`, `keyboard`, `cursor_image`, `control_data` `:20`, `file`, `file_feedback`, `clipboard`,
  `clipboard_files`…); chunk file 64 KiB.
- **`libs/wire/include/file_transfer_format.h`** — header nhị phân `JNTM`/`JNTC` 31/28 byte (`:18`),
  ACK **cumulative offset**, cancel đi cùng reliable stream; **không có hash cả file**.
- **`libs/wire/include/preview_subscription.h`** — DeskHub: tier fps 0/1/8/15/60, v2 bound pixel,
  `max_bitrate_bps` per-peer (`:31`).
- **`libs/controller/include/controller_session.h`** — **thư viện controller headless** dùng chung bởi CLI
  `agent`/`bridge`, iOS bridge và Android JNI: `Connect(id,pw)` → `Tick()` → `TakeFrame/TakeEncodedVideo/
  TakeAudio`; `RequestRemote(method,args)` JSON-RPC (`:91`); `InputAcknowledged()` (`:98`). Bốn embedder
  → ổn định để nhúng.
- **`libs/terminal/`** (1.7k) — renderer ANSI: `Cell{top,bottom,glyph}`, glyph quadrant U+2596–259F,
  `Viewport{zoom,center,native,pixel_mode}`, đo cell bằng `CSI 16t;14t;18t`, Kitty (inline zlib RGB +
  shared memory khi local) và Sixel.
- **`apps/cli/`** (4.3k C++) — `main.cpp` (CLI tương tác: `doctor`, `view`, `bridge`), `agent.cpp` (protocol
  tự động hoá: `connect/status/screenshot/preview/action/desktop/system/files/clipboard/wait_frame/unlock*/
  audio*/control/viewer_*/video_settings/display/video_open/cancel` — `:858–:1221`), `video_server.cpp`
  (WS loopback H.264 Annex-B/NV12 cho panel MCP, `video_server.h:22`), `automation_protocol.cpp` (validate
  action → step input thuần). Hai protocol tài liệu hoá: `docs/bridge-protocol.md` (NDJSON, không TTY, password
  fd 3, frame `lines` SGR+block, **một frame chờ ACK**, `:5/:33/:41`) và `docs/automation-protocol.md`
  (JSON-RPC; PNG ≤ 2 MiB/256 KiB `:98`; observation 30 s `:106`; cache 128 operation `:131`).
  **`plugins/pi/`** — extension Pi (`/crossdesk <id>`), dùng bridge, view *human-only*.
  npm: 5 platform package, **Linux glibc-only** (`npm/platforms.json:4`).
- **`apps/mcp/`** (3.7k TS) — server MCP stdio; 31 tool model + 11 tool panel-only (`DEVELOPMENT.md`);
  chính sách panel `auto|apps|browser|terminal|off` (`:158`); model chỉ `crossdesk_connect` theo **alias đã
  authorize** (`:265`); credential qua `@napi-rs/keyring` (`package.json:45`) hoặc biến môi trường; spawn
  `crossdesk-cli agent --stdio --password-fd 3 --video-ws` với `stdio: ['pipe','pipe','ignore','pipe']`
  (`native.ts:114–:130`), xoá secret khỏi bộ nhớ (`:172`). Tích hợp DeepSeek Harness là plugin Cordis.
- **`apps/desktop/src/`** (577 file; ~160k dòng C++/mm) —
  - `common/desktop_automation.*` — **lớp accessibility**: `windows/tree/activate/press/focus/set_value/
    launch/open_url`, snapshot 30 s, ≤128 node/48 KB (`desktop_automation.cpp:59`), `STALE_UI_SNAPSHOT`
    (`:37`), `SECURE_ELEMENT` (`:74`); hiện thực **Windows UIA** (`CUIAutomation8`, `platform/windows/
    desktop_automation.cpp:40`), **macOS AX** (`AXIsProcessTrusted`, `platform/macos/desktop_automation.mm:35`),
    **Linux AT-SPI/X11** (`CROSSDESK_HAS_ATSPI`, `platform/linux/desktop_automation.cpp:18`).
  - `gui/runtime/automation_runtime.cpp` — RPC host `automation` trên `control_data`: `capabilities|input|
    desktop|system`; queue ≤ 32 (`:51`), deadline 2 s (`:52`), **re-check `IsAuthorizedController` lúc thi hành**
    (`:55`).
  - `gui/features/input/remote_input_dispatcher.h` — ≤128 pending/controller (`:43`), coalesce move, retry release.
  - `gui/runtime/device_login.cpp` — challenge Ed25519 `crossdesk.device-login.v1` (`:52`).
  - `gui/runtime/preview_subscriptions.h` — capture fps = request cao nhất (`:48`).
  - `gui/application/gui_application.cpp` — **8.983 dòng**, shell Slint.
  - `network/lan/` (3.1k) — TLS 1.3 + websocketpp subprotocol `crossdesk.lan.v2`, Argon2id, limiter, mDNS.
  - `platform/windows/service/` (34 file) — service SYSTEM + session helper, UIPI/desktop-transition policy
    ("never replay it" `desktop_transition_policy.h:52`), IDD **Amyuni usbmmidd_v2** (`usbmmidd_policy.h:19`).
  - `platform/linux/` (8k) — XTest/XInput2/uinput, RandR, `privacy_guard.cpp` 874, FUSE clipboard, headless
    console + Xvfb/Xfce; `platform/macos/` — Metal, virtual display (Snug 2.8.0), AudioServerPlugIn mic.
  - `updater/update_core.cpp` — envelope **Ed25519 verify-trước-parse** (`:87`), SHA-256, ghim host tải.
- **`apps/ios`** (11.4k Swift + bridge ObjC++) — `PrivacyInfo.xcprivacy` **không khai báo collected data**;
  Xcode Cloud; 7 test Python. **`apps/android`** (10.5k **Java**, JNI `native/rtc_bridge.cpp`) — PiP,
  foreground service, Keystore. **`apps/harmony`** — `desktop-port/` compile **nguyên** UI Slint cho PC;
  mobile ArkTS parity 25 hàng với Android, dùng chung engine file.
- **`deps/thirdparty/`** — Slint 1.19.1 (**12 patch, 1.340 dòng**: relative mouse + handoff, mouse grab,
  native file drop, per-window xdg-app-id, video redraw, font fallback, caps lock, right alt, local winit,
  wayland keyboard observer), SDL3 3.2.26 (1 patch), cpp-httplib, OpenSSL 3.3.2, Rust 1.92.0.
- **`docs/`** (15 file) — `connection-architecture.md` (Argon2id `m=19456,t=2,p=1` `:147`; IP direct **không
  nhận loopback** `:314`), USER_GUIDE, HEADLESS, SELF_HOSTING, PRIVACY (**host luôn gọi version service của
  vendor kể cả self-host**, `PRIVACY.md:121`), UPDATER, VERSIONING, FAQ.
- **`.github/workflows/close-issue.yml`** — cron hằng ngày **tự đóng issue không label sau 7 ngày** (`:24`).

## Hệ sinh thái (repo ngoài, cùng tác giả)

| Repo | Vai trò | License | Ghi chú |
|---|---|---|---|
| `minirtc` (83.6k dòng C++) | RTC stack: media 21k, transport 16k, **qos 14k gốc WebRTC** (87 file: `delay_based_bwe.cc`, `loss_based_bwe_v2.cc`, `aimd_rate_control.cc`…), ICE 5k + **punch** tự viết, FEC `src/fec/` | LGPL-3.0-only | **44 hàm C PascalCase `MiniRtc*`** trong `src/api/minirtc.h` (1.105 dòng) — data frame generic mang wire protocol, không có hàm riêng cho mouse/keyboard; **8 patch libnice** (2.073 dòng) + patch libdatachannel/libsrtp/websocketpp/gupnp/usrsctp |
| `crossdesk-server` (11.8k dòng, SQLite) | WSS signaling, presence, credential queue Argon2id (2 worker, 4096/256), budget lỗi theo controller với backoff 1→240 phút (`OPERATIONS_EN.md:61`), Ed25519 challenge, reconnect token 30 ngày, session recovery không replay SDP (`session_recovery.h:19`), retention 180/185 ngày, admin dashboard, announcement catalog v2 | LGPL-3.0 | Nhìn thấy **password** (giữ hash) — khác mô hình "cloud mù" |
| `crossdesk-web-client` (6.9k JS) | WebRTC controller tĩnh, không build (`README.md:28`), `file_download_sw.js` stream download, QoS feedback `web_qos_status` (`web_client.js:531`) | LGPL-3.0 | Cấu hình `window.CROSSDESK_CONFIG` cho server tự host |

## Bảng năng lực ↔ bằng chứng

| Năng lực | Bằng chứng | Loại |
|---|---|---|
| Computer-use có cấu trúc (UIA/AX/AT-SPI) | `common/desktop_automation.cpp`, 3 platform impl, MCP `crossdesk_desktop/_action/_wait_ui` | đọc |
| 31 tool MCP, quan hệ pause/take-over/unlock | `apps/mcp/src/server.ts`, `DEVELOPMENT.md` | đọc + tự-khai |
| CLI nhúng không TTY, password fd 3, frame ACK | `bridge-protocol.md`, `agent.cpp`, `native.ts:130` | đọc |
| Unattended Windows trước sign-in, secure desktop, SAS | `platform/windows/service/*`, tests `windows_sas_guard_test`, `windows_unattended_security_test` | đọc; chạy thật: tự-khai |
| Virtual display Windows (IDD Amyuni), macOS (Snug) | `usbmmidd_policy.h`, `headless_display.mm` | đọc |
| Headless Linux console + Xvfb/Xfce | `platform/linux/headless/*`, `docs/HEADLESS_EN.md` | đọc |
| UDP hole punching PoolWide | `minirtc/src/ice/punch_*` (`pool_size = 128`, `target_port_count = 1024`) | đọc; hiệu quả thật: chưa-kiểm |
| Relay → P2P upgrade | patch `relay_upgrade_0.1.24.patch` | đọc |
| Updater ký Ed25519 | `update_core.cpp:87` | đọc |
| Kitty/Sixel qua SSH, Pi TUI thật, CLI Linux/Windows full build | `apps/cli/docs/validation.md` | **chưa-kiểm** (dự án tự khai) |
| Wayland không có `restore_token` → duyệt lại mỗi phiên | grep âm tính trong `screen_capturer_wayland_portal.cpp`; cờ `wayland_share_ended` | đọc |

## Miền tin cậy — ba điểm phải nhớ khi đặt cạnh herdgate

1. **Chế độ ID: password đi qua server** để verify (server giữ Argon2id hash); server nhận telemetry
   `join_receipt`, `join_first_frame`, `session_route` (`minirtc/src/pc/peer_connection.cpp:734/:750/:1406`).
   Chỉ IP direct mới là "host là điểm quyết định cuối" như Gate của herdgate. Hơn nữa `NegotiateSrtp()`
   giữ **nhánh tương thích cũ**: peer không khai báo SRTP audio/data → **audio + data đi rõ** (chỉ video
   SRTP); peer không có DTLS fingerprint → **tắt SRTP** (`connection-architecture.md:209-213`). herdgate
   không có fallback rõ nào (Noise_XX bắt buộc).
2. **"Read-only" của CLI là công tắc local, không phải quyền phía server** (`validation.md:27`).
3. **Host luôn gọi `version.crossdesk.cn`** kể cả khi self-host server (`PRIVACY.md:121`); hardcode trong
   client (`version_checker`), không có công tắc.

## Vì sao herdgate quan tâm (3 dòng) → tầng 2

Bridge protocol khớp gần từng field với `BackendHandler` của Herdview (`attach.data` ↔ `lines`,
`attach.ack` ↔ `ack`, `attach.lease` ↔ `control`), pacer hai lane của publisher đã có sẵn chỗ cho một
tiến trình con NDJSON, và `docs/specs/2026-12-01-herdview-images-through-gate.md` cho thấy bytes ảnh đã
qua Gate nguyên vẹn. Chi tiết, budget frame, credential fd 3 vs env, và những bẫy: `deep/crossdesk-herdgate.md`.
