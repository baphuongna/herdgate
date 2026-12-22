# Phân tích sâu: RustDesk self-host vs tunnel herdgate

Nguồn: `rustdesk/rustdesk@7e4f039`, `hbb_common@4aa4ed2`, `rustdesk-server@691a45e` (clone tại `/tmp/rd/`), ssh2 1.17 bundled trong herdgate, và code herdgate.

---

## 1. RustDesk dưới mức byte

### 1.1 Ba kênh, ba mức tin cậy khác nhau

**Kênh A — client ↔ hbbs/hbbr (rendezvous/relay).** Server gửi `KeyExchange{keys:[sign(eph_pk, sk)], signed_params}`; client kiểm **bằng Key đã pin** rồi `box_::seal` một session key vào `eph_pk` của server (`common.rs:2316-2370`). Nghĩa là *kênh tới server* cũng E2E và server được xác thực bởi Key — không cần TLS. **Nhưng** `secure_tcp_impl` bỏ qua khi dùng `wss://` (`common.rs:2305-2309`) → với reverse proxy, metadata rendezvous lộ cho proxy, giống hệt herdgate sau Cloudflare.

**Kênh B — peer ↔ peer (phiên thật).**
```
controller                              controlled (responder)
  │ PunchHoleRequest{id} ──▶ hbbs ──▶ PunchHole{addr} ──▶ │
  │ ◀── PunchHoleResponse{addr, pk = sign(IdPk{id, peerStaticPk}, serverSK)} ── hbbs
  │ ── TCP/UDP punch hoặc relay ─────────────────────────▶ │
  │ ◀── SignedId{ sign(IdPk{id, eph_pk, dtls_fp, kx_ver}, peerStaticSK) }
  │  kiểm bằng peerStaticPk (đã được server ký)            │   ← responder được xác thực
  │ ── PublicKey{ myEph_pk, box_::seal(sessionKey → eph_pk), kx_ver} ──▶ │
  │ ◀═════════ secretbox, subkey mỗi chiều bind transcript (KX v1) ═════▶ │
  │ ── LoginRequest{password} (bên trong kênh mã hoá) ──▶ │
```
(`client.rs:1700-1760`, `server.rs:268-350`, `common.rs:2458-2465`, `tcp.rs:355-395`)

Tính chất:
- **Forward secrecy**: cả hai bên ephemeral (`out_sk_b`, `our_sk_b`) — có. Tôi đã sửa nhận định trước đó: bản hiện tại KHÔNG dùng khoá dài hạn của responder để nhận key.
- **Responder được xác thực** bằng khoá dài hạn ed25519 **do server chứng nhận** (IdPk ký bởi hbbs) → không TOFU nếu client có Key.
- **Controller KHÔNG được xác thực bằng khoá** — chỉ password/approve/click bên trong kênh. Server không ký khoá của controller cho responder.
- **1 RTT** sau khi nối.
- **Nonce**: `secretbox` nonce = seq LE (`tcp.rs:257-260`), mỗi chiều một subkey → anti-replay theo thứ tự.

**Kênh C — relay.** `licence_key == Key` để được dùng (`relay_server.rs:493`), sau đó pipe byte thuần — relay mù với nội dung phiên.

### 1.2 Gốc tin cậy và điểm gãy

| Thuộc tính | RustDesk |
|---|---|
| Trust anchor | **một**: khoá ký của server (`id_ed25519`), pin OOB trên mọi client |
| Server bị lấy `sk` | MITM hoàn toàn (giả mạo IdPk) — không có cơ chếsecond factor |
| Không có Key (`-k` trống) | hbbs không ký (`get_pk` trả rỗng, `rendezvous_server.rs:1327-1331`) → client chạy **non-secured** (`client.rs:1690-1700`) |
| Chống chiếm id | `UUID_MISMATCH` khi cùng id/`pk` khác/IP khác (`rendezvous_server.rs:440-480`) |
| Self-host resilience | dựng lại server chỉ cần `id_ed25519` — mọi client vẫn chạy |
| Điểm yếu đã tài liệu | tin `X-Real-IP`/`X-Forwarded-For` của reverse proxy → spoof IP, vượt rate-limit (docs install) |

---

## 2. So sánh định lượng với tunnel herdgate

| Tiêu chí | RustDesk | herdgate (SSH leg) | herdgate (web leg) |
|---|---|---|---|
| Mã hoá phiên | NaCl secretbox, ephemeral‑ephemeral | SSH (curve25519 KEX) — **chấm dứt ở Gate** | Noise_XX, ephemeral + static hai bên |
| Forward secrecy | ✓ | ✓ *tới Gate* | ✓ |
| Relay/server thấy gì | ciphertext | **plaintext** (`ssh.data`) | ciphertext *sau* handshake; host vẫn nhận plaintext (H-1) |
| Danh tính host | server-certified pk | **không có** — client pin **một** host key cho cả gate (`HostKeyAlias herdgate-<cloudKey>`, `accept-new`) | TOFU (`e2efp.<room>`), không OOB |
| Danh tính device | khoá ed25519 đăng ký hbbs | publickey/password **tại Gate**; host tin `device` do Gate đặt | G2 sign-in key (non-extractable) |
| Controller/device xác thực với host | password/approve **ở endpoint** | host tin Gate (Gate = kẻ đưa `device`) | Noise `s_dev` (host ghi fp nhưng không pin) |
| Server bị compromise | MITM mọi phiên | MITM + mạo danh `act` device với mọi host | MITM lần đầu; đọc plaintext bằng cách hỏi host |
| Fallback không bảo mật | có (non-secured) | có (plaintext path) | có (chưa pin → plaintext) |
| Relay admission | `licence_key == Key` (khoá public — yếu) | bridge = **owner token** (quá mạnh) | — |
| Chống chiếm id | UUID_MISMATCH | device id do Gate cấp, secret hashed ✓ | ✓ + `host-key-changed` |
| Uỷ quyền sau khi nối | ở controlled side (password/approve, Pro: control role) | ở host bridge (`READ_METHODS` allowlist) ✓ — **nhưng argv `hc <verb>` không lọc (C-1)** | per-op check ✓ (trừ `attachment.upload`) |
| RTT handshake | 1 | SSH KEX + auth (~3–4 tới Gate) | 2 (Noise 3 msg) |
| P2P trực tiếp | có (UDP/TCP punch, KCP), relay chỉ khi thất bại | **không** — luôn qua Gate | luôn qua Gate |

**herdgate mạnh hơn RustDesk ở:** Noise_XX có static hai bên + FS (RustDesk chỉ responder có static); G2 khoá non‑extractable; secret thiết bị hashed, per-device revocable; exec-only không shell; pacer/byte budget; CSP strict.

**herdgate yếu hơn ở đúng 3 thứ:** (1) Gate **chấm dứt SSH** thay vì relay mù; (2) **không có khoá Gate** để chứng nhận danh tính host → không có gì thay thế "Key"; (3) **fail-open** (plaintext fallback) trong khi RustDesk fail-open chỉ khi không cấu hình Key.

---

## 3. Những gì KHÔNG nên clone từ RustDesk

1. **Sealed box + secretbox** — Noise_XX của herdgate đã chặt hơn (static hai bên, AD = handshake hash, nonce strict). Giữ.
2. **`licence_key == Key` làm admission relay** — Key là khoá public, ai biết cũng dùng được relay; herdgate cần token *thật nhưng scope hẹp* cho bridge.
3. **Non-secured fallback** — phải fail-closed.
4. **P2P hole punching** — host sau NAT/CGNAT, cần rendezvous + punch + KCP; lợi ích không đáng với mục tiêu bảo mật, và relay vẫn là đường chính.
5. **Single trust anchor** — herdgate có thể làm tốt hơn (xem §4.2).

---

## 4. Thiết kế clone chi tiết cho herdgate

### 4.1 B1 — chặn RCE (độc lập, làm ngay)
Như đã trình bày: `HC_READ_ARGV`/`HC_ACT_ARGV` = `connect` (+ probes) tại `ssh.mjs:470-477`; mọi verb khác → `ssh.denied`. Không đổi wire.

### 4.2 B2 — Danh tính có chữ ký (thay thế "Key", mạnh hơn RustDesk một bậc)

RustDesk: *server ký danh tính peer* → server là trust anchor duy nhất. herdgate nên dùng **hai neo độc lập**:

```
identity = {
  v: 1, roomId, hostName,
  sshHostPub,        // nửa public của sshd chạy trên host (B3)
  e2ePub,            // đã có trong e2e-host.json
  caps, issuedAt
}
selfSig   = ed25519(hostSK_e2e, identity)      // host tự ký — neo 1
certSig   = ed25519(gateSK, identity)          // gate chứng nhận — neo 2
```

- **Gate Key**: `gate_ed25519.json` (0600, cạnh state; `HERDGATE_GATE_KEY_FILE` để tách backup). `herdgate setup/status` in `Gate key: <b64>`; admin page hiển thị; **không** đi qua kênh nào khác — đây là tương đương "Key" của RustDesk, pin OOB.
- Host `hello.info` mang `identity` + `selfSig`. Gate lưu, ký `certSig`, trả qua `GET /v1/room/:id/identity` (device auth). **Thay đổi `sshHostPub`/`e2ePub`** → `pending` cho tới khi owner duyệt (`/v1/admin/identity/approve`) — hoặc tốt hơn: duyệt **trên host** (`herdgate status` hỏi "host key mới, duyệt?").
- Device kiểm **cả hai** chữ ký: `certSig` chống substitution/định tuyến sai (bridge `advertise`, Gate bị MITM); `selfSig` chống **Gate bị lấy `sk`**: kẻ tấn công có `gateSK` vẫn không giả được `hostSK` → không MITM được. Lần đầu: fp hiện ở `herdgate status` để so trên màn hình host (OOB thật); sau đó tự động.
- **Roster ký cho host**: Gate ký `rosterSig = ed25519(gateSK, {roomId, devices:[{id, scope, sshKeys, secretHash?}]})` trong `room.update` → host xác thực device bằng chữ ký thay vì tin mù `device` trong frame. Đây là tương đương `IdPk` của RustDesk nhưng **đảo chiều** (host cần chứng nhận device, không phải controller cần chứng nhận host).
- **Chống chiếm id** kiểu UUID_MISMATCH: identity mới cho `roomId` đã có identity → bắt buộc owner duyệt; device gặp `selfSig` đổi mà `certSig` cũ → cảnh báo + từ chối.

### 4.3 B3 — SSH leg end‑to‑end (Gate thành relay mù như hbbr)

```
phone/TUI ──SSH(TCP/edge/ProxyCommand)──▶ Gate ── ssh.raw{sid, b64} ──▶ host sshd (injectSocket) ──▶ createSshBridge.handle() (B1)
                                          ▲                                        ▲
                               admission: caps, tuỳ chọn key-proof      rosterSig để biết device nào, scope gì
```
- Host chạy ssh2 `Server` **không listener** — `injectSocket(duplex)` như Gate làm hôm nay (`sshd.ts:416-430`); Windows cũng đi qua duplex, không cần pipe/port.
- Wire: `ssh.raw.open{sid, device?}`, `ssh.raw{sid, b64}`, `ssh.raw.close{sid}`; host trả `ssh.raw.ready{sid}` sau KEX để Gate biết admission thành công.
- Device auth **tại host** bằng `sshKeys`/`secretHash` từ roster đã ký. Host key **per host** (0600) → `HostKeyAlias herdgate-<roomId>` thay cho `<cloudKey>` (`bin/herdgate.mjs:490`), known_hosts seed từ `identity` đã ký → **không còn TOFU** trên TUI. Herdr app: không đổi (plain SSH; lần đầu so fp với `herdgate status`).
- Gate `sshd.ts` → relay mode; giữ đường cũ khi host không có capability `ssh-host-sshd`.
- Kết quả: SSH protocol đóng vai `create_symmetric_key_msg` của RustDesk (KEX ephemeral + chữ ký host), Cloudflare/Gate chỉ thấy ciphertext; **C-1 vẫn được chặn ở host** vì `handle()` dùng lại.

### 4.4 B4 — Fail-closed + admission
`e2e-required` (H-1); bridge token scope `bridge.*`; `trustedProxy` mặc định khi có `PUBLIC_HOST` + per‑IP caps (M-3); `attachment.upload` act + quota.

### 4.5 Sau clone — đối thủ

| Đối thủ | RustDesk | herdgate sau B1–B4 |
|---|---|---|
| Mạng/edge thụ động | ciphertext | ciphertext |
| Edge/Gate chủ động thay host key | client kiểm IdPk → chặn | kiểm `certSig` + `selfSig` → chặn |
| **Gate bị lấy `sk`** | **MITM được** | **không** (thiếu `hostSK`) — trừ khi host cũng bị lấy |
| Gate bị takeover hoàn toàn (sk + admin + routing) | MITM + đọc mọi phiên | **không đọc được** SSH leg; có thể DoS/định tuyến sai; web leg vẫn đọc được qua plaintext path nếu chưa bật `e2e-required` |
| Device `read` ác ý | password/approve ở endpoint | argv allowlist + upload act + rosterSig |
| Bridge VPS bị compromise | (relay) chỉ DoS | token scoped; định tuyến sai bị `certSig` bắt |

### 4.6 Compat & migration
- Host cũ + Gate mới: không gửi `identity` → Gate không ký, device thấy "chưa chứng nhận" → cảnh báo, vẫn chạy (hoặc fail-closed theo cờ).
- Gate cũ + host mới: host gửi `identity`, Gate bỏ qua; device không lấy được bản ký → rơi về hành vi hôm nay (TOFU) — chỉ khi cả hai lên mới có đầy đủ.
- B3 cần host plugin ≥ mới và Gate ≥ mới; rollout theo room, có cờ `HERDGATE_SSH_MODE=relay|terminate`.

### 4.7 Test plan
- B1: bảng verb (đã có probe) → denied; test hiện có xanh.
- B2: ký/kiểm identity; đổi key → pending; device từ chối `certSig` sai / `selfSig` đổi; fixture "Gate ác ý" có `gateSK` nhưng không có `hostSK` → device từ chối.
- B3: sshd‑on‑host qua duplex (giống `ssh.test.ts` nhưng auth tại host); MITM fixture (Gate thay host key) → client báo mismatch; pacer/rate test giữ nguyên.
- Live: Herdr 0.9.5 + Pi thật qua `herdgate-via`; Herdr app trên điện thoại nếu có.

---

## 5. Kết luận

RustDesk giải bài "self-host" bằng **một khoá server pin OOB** làm gốc tin cậy và **relay mù**; đổi lại chấp nhận server-compromise = MITM và fallback không bảo mật. Tunnel herdgate hiện thiếu cả hai ý nguyên thuỷ (không có khoá Gate, Gate chấm dứt SSH), nhưng lại có nền crypto tốt hơn ở web leg và một điểm mà RustDesk không có: **host có thể tự ký danh tính của chính nó** → hai neo độc lập. Đó là lý do tôi đề xuất clone *cơ chế* (identity record + relay mù + fail-closed) chứ không clone *giao thức*.

Bạn muốn tôi mở spec `docs/specs/2026-12-21-gate-identity-ssh-e2e/` với ticket theo `docs/agents/issue-tracker.md` (B1 `ready-for-agent`, B2–B3 `needs-triage` kèm thiết kế §4), hay bắt tay B1 ngay?
