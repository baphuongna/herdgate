# CrossDesk — kỹ thuật sâu (bằng chứng `file:line` tại commit đã ghi ở tầng 1)

Kèm theo: [`crossdesk-herdgate.md`](crossdesk-herdgate.md). Ký hiệu bằng chứng như tầng 1:
**[đọc]** đọc trực tiếp mã; **[tự-khai]** tài liệu dự án tự tuyên bố, chưa tái hiện; **[chưa-kiểm]**.

## 0. Phạm vi, phương pháp, giới hạn

- Đọc toàn bộ cây source của 4 repo (~200k dòng) theo từng subsystem; mọi hằng số nêu dưới đây đều đã
  grep lại vị trí dòng. Không build, không chạy binary, không có máy Windows/macOS/điện thoại để tái hiện
  các tuyên bố về unattended/virtual display/Pi TUI.
- Nhưng gì có trong tài liệu dự án (`docs/validation.md`, `DEVELOPMENT.md`, `OPERATIONS_EN.md`) được gắn
  nhãn **[tự-khai]**, kể cả khi có số đo kèm theo.

## 1. Quy mô và bản đồ

| Phần | Kích thước | Ghi chú |
|---|---|---|
| `apps/desktop/src` | 577 file; toàn repo **183.864** dòng `.cpp/.h/.mm` | `gui_application.cpp` một file 8.983 dòng |
| `libs/wire`, `libs/controller`, `libs/terminal` | nhỏ (headers + vài cpp) | hợp đồng dùng chung bởi 5 platform |
| `apps/cli` | 4.3k C++ + `plugins/pi` TS | `agent.cpp` 1.276 dòng |
| `apps/mcp` | 3.7k TS | UI panel JS nhúng |
| `apps/ios` | **11.378** Swift | + ObjC++ `bridge/` bọc `ControllerSession` |
| `apps/android` | **10.466** Java | + JNI `native/rtc_bridge.cpp` |
| `apps/harmony` | **6.329** ArkTS | parity 25 hàng với Android |
| Slint | **12.735** dòng `.slint` | 12 patch trong `deps/thirdparty/slint/patches` |
| `minirtc` | 83.6k | media 21k / transport 16k / qos 14k (87 file) / ice 5k / fec |
| `crossdesk-server` | 11.8k C++ + 2 dashboard HTML | |
| `crossdesk-web-client` | 6.9k JS | không build |

## 2. MiniRTC — RTC stack tự viết

### 2.1 API bề mặt — 44 hàm C PascalCase `MiniRtc*` (`src/api/minirtc.h`, 1.105 dòng) [đọc]
- Vòng đời: `MiniRtcInit`, `CreatePeer` (+`WithLogDirectory`/`WithVideoCodec`), `DestroyPeer`, `JoinConnection`,
  `LeaveConnection`, `DisconnectPeerConnection`, `ReconnectSignal`, `VerifySignal`, `ParseJoinFailure`,
  `ParseSignalServerAddress`.
- Stream/Frame: `AddVideoStream`/`AddAudioStream`/`AddDataStream`, `SendVideoFrame`/`SendAudioFrame`/`SendDataFrame`/
  `SendReliableDataFrame` (mỗi cái có biến thể `…ToPeer`), `SendSignalMessage`, `RequestVideoKeyFrame`/
  `RequestAllVideoKeyFrames`, `SetAudioSendPaused`/`SetVideoSendPaused`.
- Điều khiển: `UpdateConnectionParams`, `UpdateConnectionSettings`(+`WithCodec`), `UpdateVideoBitrateLimit`,
  `UpdateVideoResolution`, `UpdateVideoSettings`, `ConfigureLogging`, `SetAnnouncementCacheDirectory`.
  **`MiniRtcParams` là struct ABI của `CreatePeer`** → đổi struct này phải build lại CLI + MiniRTC cùng lúc.
- LAN direct: `InitDirectPeer`, `StartDirectSession`, `CloseDirectSession`, `ReceiveDirectSignal`,
  `NormalizeDirectAddress`, `IsDirectAddressPair`.
- Hạ tầng: `SetAndroidJavaVm`, `GetSystemTimeMicros`.
- **Không có** hàm C riêng cho mouse/keyboard/ack: toàn bộ `RemoteAction` (kể cả `input_ack`, `disconnect_peer`)
  đi qua `SendDataFrame`/`SendReliableDataFrame`; logic nằm ở `libs/wire` và `libs/controller` (C++).

### 2.2 Transport và data channel
- Data channel dùng SCTP (usrsctp) khi đi P2P và **KCP** khi relay qua TURN (có chế độ chọn).
- `transport/datachannel_transport.cpp:647` gắn nhãn `crossdesk-qos-v1` cho message feedback; `:308`
  `decode_scale` — feedback mang hệ số thu nhỏ (decode scale) để bên gửi điều chỉnh.
- `transport/web_input_router.h:22` `kMaxControlMessageBytes = 60000`; `:46` `_input_epoch` — mỗi epoch
  input mới làm message cũ bị bỏ, chống input trễ từ controller đã mất quyền.
- FEC Reed–Solomon cho video khi loss cao (`src/fec/`); bên nhận báo BWE qua data frame nhãn `crossdesk-qos-v1`.
- *Sau commit cite* (minirtc `4106356`, PR #30): thêm `src/ice/ice_route.h` `IsOnLinkIceRoute()` — nhận diện đường
  LAN on-link bằng route của OS để **nới pacer burst khi RTT thấp**; route unknown giữ pacer thường. [đọc]

### 2.3 UDP hole punching "PoolWide"
`src/ice/punch_config.h:23` `pool_size = 128` socket, `:24` `target_port_count = 1024` cổng;
`punch_protocol.h:23` header 44 byte, `:67` `class ReplayWindow` (chống replay); `punch_coordinator.h:19`
state machine. Ý nghĩa: mở 128 socket cùng lúc, bắn probe tới 1024 port ứng viên để tìm cặp NAT
symmetric — kỹ thuật giống Tailscale/ZeroTier hơn là ICE chuẩn. Hiệu quả thật trên cặp NAT nào là
**[chưa-kiểm]**.

### 2.4 Tám patch libnice (`minirtc/thirdparty/libnice/patches/*_0.1.24.patch`, 8 file, 2.073 dòng) [đọc]
`relay_upgrade` (`xmake.lua:9` — phiên relay → P2P khi đủ candidate), `udp_punch` (hook cho PoolWide punch),
`direct_peer`, `multi_stun`, `relay_ready`, `relay_diagnostics`, `turn_close_receive`, `desktop_wired_preference`
(`:51` `include_virtual_interfaces` — nhận interface ảo docker/VPN). Tương tự có patch libdatachannel,
libsrtp, websocketpp, gupnp, usrsctp.


### 2.5 WebRTC-lineage QoS
Thư mục `qos/` 14.485 dòng, **87 file**, tên giữ nguyên gốc WebRTC: `delay_based_bwe.cc`, `loss_based_bwe_v2.cc`,
`aimd_rate_control.cc`, `remote_bitrate_estimator_abs_send_time.cc`, `congestion_window_pushback_controller.cc`,
`inter_arrival.cc`, `overuse_detector.cc`, `trendline_estimator.cc`, `nack_requester.cc`, `pacing_controller.cc`,
`alr_detector.cc`, `probe_controller.cc`, `send_side_bandwidth_estimation.cc`, `receive_side_congestion_controller.cc`…
tức nhánh congestion-control của WebRTC được port nguyên, không phải giả lập. FEC riêng ở `src/fec/`
(`rtp_fec.cpp`, `fec_encoder.cpp`, `fec_adaptation_controller.cc`).

### 2.6 Signaling, TLS, reconnect
- `pc/peer_connection.cpp`: `disconnect_peer` `:659`, `join_first_frame` `:734`, `session_route` `:750`,
  `join_receipt` `:1406` — bốn message telemetry mà MiniRTC **gửi lên server** (không chỉ nhận).
- `ws/ws_client_tls.cpp:212` dùng `SecTrust` (macOS) và OpenSSL; `ws/ws_client.h:175`
  `enum class ReconnectPhase { Idle, Waiting, ReplacingEndpoint, Connecting }` — reconnect là **thay endpoint
  rồi nối lại**, không phải resume phiên.

## 3. Giao thức ứng dụng (host ↔ controller)

### 3.1 Wire
- 21 `ControlType` (`remote_action.h:21`). Mỗi `ControlType` đi trên stream riêng khi có
  (`stream_names.h`, 13 stream; `kControlStream` `:20`). Tách stream cho phép ưu tiên scheduler:
  mouse > keyboard > cursor > control > file.
- `HostInfo` mang capability: `supports_deskhub_preview` (`:194`), `supports_remote_execution`,
  `supports_multi_display`, `supports_secure_desktop`, `supports_microphone`, `supports_headless`,
  `supports_sas`, v.v. Controller **không được** gọi feature khi cap=false.
- `KeyboardState` (top/bottom/glyph) tối đa 32 phím (`:98`), `TouchFrame` tối đa 10 điểm (`:72`),
  `CursorState` có `render_mode` (local/remote/hidden) và `hidden_reason` (privacy/secure/app-fullscreen).

### 3.2 ControllerSession — thư viện controller headless
`libs/controller/include/controller_session.h`: `Connect(id,pw)` non-blocking → `Tick()` → `TakeFrame()`
(RGBA) / `TakeEncodedVideo()` (H.264) / `TakeAudio()` (Opus). `RequestRemote(method,args)` (`:91`) là
JSON-RPC tới host; `InputAcknowledged()` (`:98`) cho biết frame input cuối đã được host ack. Bốn embedder:
CLI `agent`, CLI `bridge`, iOS bridge, Android JNI — cùng một lớp, bốn cách dùng.

### 3.3 RPC host (control_data)
`gui/runtime/automation_runtime.cpp`: method `capabilities | input | desktop | system`; queue ≤ 32
(`:51`), deadline 2 s (`:52`), **re-check `IsAuthorizedController` tại thời điểm thi hành** (`:55`) —
nếu giữa chừng controller bị thu quyền, action đã xếp hàng vẫn bị bỏ. Kết quả snapshot có `STALE_UI_SNAPSHOT`
(`desktop_automation.cpp:37`), payload ≤ 48.000 byte (`:59`), `SECURE_ELEMENT` (`:74`).

### 3.4 Input dispatcher
`gui/features/input/remote_input_dispatcher.h:43` `kMaxPendingPerController = 128`; coalesce mouse move;
retry release phím/nút khi mất packet; `input_ack` là cơ chế **exactly-once click** (đã ghi ở vòng trước).

## 4. Bảo mật và identity

| Đường | PAKE/KDF | Mã hoá | Giới hạn | Nguồn |
|---|---|---|---|---|
| LAN IP direct | Argon2id `m=19456,t=2,p=1` | DTLS-SRTP bắt buộc (không SRTP → từ chối) | bucket theo **IP nguồn: 20 lần sai**, theo **credential đích: 5 lần**; cửa sổ 900 s, cooldown 900 s; mDNS discovery | `connection-architecture.md:147/:230` [đọc] |
| ID mode (server) | Server giữ Argon2id hash, verify password | SRTP (DTLS) | credential queue, budget lỗi | server `OPERATIONS_EN.md` |
| Trusted device | Ed25519 challenge `crossdesk.device-login.v1` | | chỉ thiết bị đã pair | `device_login.cpp:52` |
| Reconnect | `reconnect_token` 30 ngày | | không replay SDP | server `session_recovery.h:19` |

- **Bảng đàm phán SRTP của `NegotiateSrtp()`** (`connection-architecture.md:209-213`) — điểm cần nhớ nhất:

  | SDP của peer | ID mode xử lý |
  |---|---|
  | có DTLS fingerprint **và** khai báo SRTP audio/data | video + audio + data SRTP |
  | có DTLS fingerprint, **không** khai báo audio/data SRTP | *tương thích cũ*: video SRTP, **audio + data KHÔNG mã hoá** |
  | **không** có DTLS fingerprint | **tắt SRTP** cho transport đó, vẫn cho nối |

  Tài liệu tự nói rõ: "yêu cầu SRTP không có nghĩa là mọi data cuối cùng đều được mã hoá" (`:83`).
  Chỉ IP direct mới từ chối khi thiếu SRTP (`:23`). Web (`DataChannelConnection`) không theo bảng này.
  Đây là khác biệt căn bản với herdgate: Noise_XX không có nhánh rõ. [tự-khai, chưa đọc mã crypto]
- **Loopback bị chặn** ở IP direct (`connection-architecture.md:314`): host không nhận kết nối từ
  chính nó — vì vậy để xem GUI của **chính máy publisher** phải đi qua signaling với ID (LAN IP vẫn được).
- **Server thấy gì**: password (hash), ID, IP, thời gian, `join_receipt`, `join_first_frame`,
  `session_route` (relay/P2P/LAN), telemetry. Khác mô hình herdgate "cloud mù" — Gate của herdgate
  không bao giờ thấy password vì Noise_XX và sshd cục bộ.
- **Version service**: host gọi `version.crossdesk.cn/version.json` **luôn**, kể cả self-host (`PRIVACY.md:121`).

## 5. crossdesk-server

- Credential queue (`credential_queue.h`, `signal_server.cpp:154`): **2 worker Argon2id** mặc định, **4.096 job outstanding**
  (đang chạy + chờ commit), **256/source**; job đang chờ không chiếm worker; hash không giữ khoá DB; completion
  **kiểm lại identity + credential snapshot** để job cũ không ghi đè password vừa đổi. Source budget 60 start/phút.
  Budget lỗi cho client cũ/Web/CLI (chưa verify): **IP→ID 5 lần, IP tổng 20 lần** (`OPERATIONS_EN.md:49-63`).
  Password hash **không bao giờ** fallback SHA-256 (`device_password.h:14`); bản ghi SHA-256 cũ migrate sau khi
  verify thành công. Password ID **6 ký tự** — độ mạnh hạn chế, dựa vào slow-hash + cooldown.
- Session recovery lưu offer/answer đã mã hoá, **không replay SDP** (`session_recovery.h:19`).
- Admin dashboard (HTML tĩnh) + API token; announcement catalog v2; retention: log **185 ngày**, device/presence
  **180 ngày** offline (`OPERATIONS_EN.md:138-142`); budget lỗi đã-verify theo controller với backoff 1 → 240 phút (`:61`);
  11.8k dòng C++ + SQLite.
- Trusted devices: Ed25519 challenge → device key; device leg chỉ được dùng khi host bật "trusted device".

## 6. Kỹ thuật nền tảng host

### 6.1 Windows
- Service SYSTEM (`platform/windows/service/`, 34 file) + session helper; UIPI (UI Privilege Isolation)
  policy: chặn khi secure desktop (UAC) hoặc transition; `desktop_transition_policy.h:52` "never replay it".
- Virtual display: **Amyuni usbmmidd_v2** (`virtual_display/usbmmidd_policy.h:19`) — driver IDD của bên thứ ba
  (driver có chữ ký, được policy kiểm tra), bật/tắt theo `display_resolution`.
- Capture: DXGI Desktop Duplication + GDI fallback; virtual display on/off theo `display_resolution`.
- SAS (`send_sas`) qua service; unattended trước sign-in; `windows_unattended_security_test`.

### 6.2 Linux
- Input: XTest/XInput2 → uinput (Wayland). RandR cho display. `platform/linux/privacy/privacy_guard.cpp`
  (874 dòng) che màn hình khi privacy mode.
- FUSE clipboard (mount `~/CrossDeskClipboard`) để clipboard file hoạt động trên Wayland.
- Headless console + Xvfb/Xfce (`platform/linux/headless/*`, `docs/HEADLESS_EN.md`).
- Wayland portal capture PipeWire (`screen_capturer_wayland_portal.cpp:798`), **không lưu `restore_token`**
  → người dùng duyệt lại mỗi phiên (grep âm tính, [đọc]).

### 6.3 macOS
- Metal renderer; virtual display headless từ mã **Snug 2.8.0 (MIT)** (`platform/macos/virtual_display/headless_display.mm:1`);
  mic ảo AudioServerPlugIn; ScreenCaptureKit; AX trust (`AXIsProcessTrusted`, `platform/macos/desktop_automation.mm:35`).

### 6.4 HarmonyOS PC
`apps/harmony/desktop-port/` compile **nguyên** UI Slint của desktop cho PC; engine file dùng chung; mobile
ArkTS parity 25 hàng với Android (bảng parity trong `apps/harmony/README`).

### 6.5 Slint patches (12 file `deps/thirdparty/slint/patches/`, 1.340 dòng) [đọc]
`relative-mouse`, `relative-mouse-handoff` (chuyển chuột giữa host và remote), `mouse-button-grab`, `native-file-drop`,
`per-window-xdg-app-id`, `video-redraw`, `windows-show-redraw`, `windows-font-fallback` (CJK), `winit-caps-lock`,
`winit-right-alt`, `local-winit` (winit bundled), `0.30.13-wayland-keyboard-observer`. Tức **maintainer fork cả UI
toolkit** để làm remote desktop — chi phí duy trì rất lớn, và là chỗ dễ vỡ mỗi lần Slint lên version.

### 6.6 Audio
WASAPI loopback (Windows), CoreAudio tap (macOS, ScreenCaptureKit), PipeWire (Linux); Opus
`OPUS_SET_INBAND_FEC` (`audio_encoder.cpp:42`), bitrate tuỳ chọn; micro lên host qua `microphone` stream.

### 6.7 Bàn phím
Scancode vs unicode, layer layout theo nền tảng, Mac Option/Command swap, Ctrl+Alt+Del → `send_sas`;
`KeyboardState` 32 phím giữ; terminal gửi một lần nhấn-nhả nên không đảm bảo giữ phím (`validation.md:27`).

## 7. Controller surfaces

### 7.1 CLI interactive / bridge / agent
- **Interactive** (`main.cpp`): `crossdesk-cli doctor|view|bridge`, renderer `kitty|sixel|ansi`,
  `--fps`, `--zoom`, `--mode` (view/control), `--terminal-size`; Ctrl+] vào command mode; `Ctrl+]q` thoát.
- **Bridge** (`docs/bridge-protocol.md`): NDJSON qua stdin/stdout, không cần TTY; password qua **fd 3**
  (`:5`); frame `lines` SGR + block quadrant (`:33`); **một frame chờ ACK** (`:41`); limits 64 KiB
  (message), 2 MiB (frame), 1 MiB/s; viewport fps 1..30; không screenshot/audio/file/clipboard.
- **Agent** (`agent.cpp`): JSON-RPC, một connection mỗi process; `connect` trả ngay → poll `status` cho
  tới `ready`; methods `:858–:1221`; `terminal_frame` (`:1013`), `desktop` (`:923`), `video_open` (`:1205`).
  `video_server.cpp` mở WS loopback H.264 Annex-B (`h264-annexb/1`) hoặc NV12 (`nv12/1`) cho panel MCP.
- **Pi plugin** (`apps/cli/plugins/pi`): lệnh `/crossdesk <id>`, view *human-only*, không gửi input.

- `validation.md` [tự-khai]: Kitty/Sixel qua SSH, Pi TUI thật, full build trên Linux/Windows; dòng `:27`
  nói rõ **"read-only" là local switch**.

## 8. Release engineering

- Updater (`update_core.cpp`): envelope Ed25519 **verify trước parse** (`:87`), SHA-256 artifact, ghim
  host tải `downloads.crossdesk.cn`; VERSIONING.md quy tắc CalVer-ish `MAJOR.MINOR.PATCH`.
- CI 13 workflow (`build*.yml`, `release-cli/mcp/mobile`, `sign-android`, `check-versions`, `close-issue`,
  `update-version-json`): build 5 platform, tests C++, Python tests cho iOS, npm publish 5 package (Linux chỉ glibc —
  `platforms.json:4`).
- Issue policy: `close-issue.yml:24` cron đóng issue không label sau **7 ngày**; `validation.md` yêu cầu
  số đo kèm mọi báo lỗi/PR.
- Localization: `localization/catalog.json` **12 ngôn ngữ** (zh-Hans, en, ru, zh-Hant, ja, ko, de, fr, es, pt-BR, tr, he),
  đổ ra cả Slint (`@tr`) lẫn platform.
- LICENSE: repo chính **GPL-3.0-only**; MiniRTC/server/web **LGPL-3.0**.

## 9. Đã kiểm vs chưa kiểm

| Mục | Trạng thái |
|---|---|
| Vị trí hằng số/enum/protocol trong source | **đã kiểm** (grep dòng) |
| Hành vi bridge/agent protocol | đọc spec + mã; **chưa chạy** binary |
| UDP punch hiệu quả trên NAT thật | chưa-kiểm |
| Unattended/secure desktop/IDD trên Windows thật | tự-khai |
| Kitty/Sixel qua SSH, Pi TUI thật | tự-khai (validation.md) |
| Wayland portal không restore_token | đọc (grep âm tính) |
| SRTP negotiation table | tự-khai |
| Server budget/backoff/retention | đọc OPERATIONS + mã |
| Web client QoS | đọc web_client.js |
| HarmonyOS build | chưa build |
| License file | đọc LICENSE các repo |

## 10. Những nguyên tắc thiết kế đáng học

1. **Capability negotiation tất cả các nơi** — `HostInfo` ~20 cờ; không có feature nào mặc định "có".
2. **Input ack là cơ chế lõi** (`input_ack` là một `ControlType` trên data frame, `InputAcknowledged` trên
   session, dispatcher ≤128 pending) — exactly-once click không dựa vào TCP.
3. **Re-check quyền lúc thi hành** (`automation_runtime.cpp:55`) — quyền được đánh giá lại sau khi action
   đã xếp hàng 2 s.
4. **Không bao giờ replay** input qua transition desktop / không replay SDP — replay là nguồn lỗi bảo mật.
5. **Phiên bản envelope ký, verify trước parse** (`update_core.cpp:87`).
6. **Mọi thứ đều qua library headless** (`ControllerSession`) rồi mới có UI — CLI, mobile, MCP dùng chung.
7. **Tách stream** để ưu tiên scheduler (mouse trước file).
8. **Tự viết FEC/BWE** thay vì giả lập; port WebRTC congestion-control nguyên (87 file).
9. **Một người bảo trì** — bus factor 1; 8 patch libnice + 12 patch Slint = chi phí duy trì rất lớn.
10. **License khác nhau** theo repo (GPL cho app, LGPL cho thư viện) — giúp nhúng được (LGPL cho phép
    link), nhưng CLI/MCP GPL → với herdgate chỉ spawn binary, không vendor.
11. **Telemetry lên server là mặc định** (`join_receipt`/`join_first_frame`/`session_route`) và version
    service vendor hardcode — không thể tắt bằng cấu hình self-host.
12. **Policy issue 7 ngày** + yêu cầu số đo: văn hoá "không bằng chứng, không merge".
