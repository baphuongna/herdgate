# RustDesk self-host: cơ chế thật (đọc từ code)

Nguồn: clone shallow `rustdesk/rustdesk@7e4f039` (20/12/2026) và `rustdesk-server@691a45e` (05/12/2026) tại `/tmp/rd/`, cộng docs chính thức.

## 1. Ba lớp bảo mật của RustDesk

**① Danh tính thiết bị + chống chiếm ID** — mỗi thiết bị có cặp khoá ed25519 (`Config::get_key_pair()`), đăng ký `register_pk{pk, uuid}` với **hbbs** (ID server). Cùng id mà `pk` khác từ IP khác → `UUID_MISMATCH`, client hợp pháp đặt lại `key_confirmed` (`rendezvous_server.rs:440-480`).

**② Khoá server = "Key" (điểm cốt lõi của self-host)** — `-k` cho hbbs một cặp `id_ed25519(.pub)`; client nhập **public key** làm `Key` (docs: "In order to establish an encrypted connection to your self-hosted server, you need to enter its public key"). Khoá này làm 3 việc:
- hbbs **ký** `IdPk{id, pk}` của từng peer bằng `sk` (`rendezvous_server.rs:1327-1345`); client kiểm bằng Key → *danh tính peer do server chứng nhận, không phải TOFU* (`common.rs:2428-2450`).
- relay **chỉ nhận** client biết Key (`relay_server.rs:493` `licence_key != key → refuse`).
- kênh tới server/relay được **mã hoá bằng chính Key** khi cần (`secure_tcp_required`, `rendezvous_mediator.rs:767`) — metadata (id, địa chỉ, SDP) không lộ ra đường mạng.

**③ Khoá phiên E2E, relay mù** — sau khi có pk peer đã ký, controller `box_::seal` một `secretbox::Key` mới vào pk peer bằng cặp **tạm** X25519 (`common.rs:2458-2465`); peer mở bằng `sk` của mình; peer chứng thực endpoint bằng `SignedId{id,pk}` kiểm với pk server đã ký (`client.rs:1700-1735`); mọi byte sau đó là NaCl secretbox (bản mới có KX tạm → forward secrecy). hbbr chỉ pipe byte (`relay_server.rs:542+`), **không thấy plaintext**.

Hệ quả: *gốc tin cậy duy nhất là khoá server* — có `sk` server mới MITM được; **không có Key thì rơi về "non-secured"** (`client.rs:1690-1700`) — fallback mở, cùng bệnh với herdgate H-1. Và chính docs RustDesk cảnh báo tin header `X-Real-IP` của reverse proxy → spoof IP, vượt rate-limit — **đúng lớp lỗi M-3** của herdgate.

## 2. Ánh xạ sang herdgate

| RustDesk | herdgate hôm nay | Nếu clone |
|---|---|---|
| hbbs ký `IdPk{id,pk}`; client pin Key | Gate **không có khoá danh tính**; TLS chấm dứt ở Cloudflare; client tin mọi thứ Gate nói (bridge `advertise` tuỳ ý, TOFU lần đầu) | Gate có cặp ed25519 dài hạn; **ký bản ghi danh tính host** `{roomId, sshHostKey, e2ePub}`; client pin "Gate Key" khi `herdgate setup` |
| `register_pk` + `UUID_MISMATCH` | `sshKeys`, sign-in keys (G2), `e2e-host.json` đã có — nhưng **không ký, không công bố** | đưa `e2ePub` + ssh host key vào `hello.info` → Gate ký → device kiểm; "host key changed" chặn cứng |
| `box_::seal` khoá phiên → relay mù | Web leg: Noise_XX ✓ (đã tốt hơn sealed box: FS mỗi handshake) · **SSH leg: chấm dứt ở Gate ✗** | sshd chạy trên **host** (`injectSocket`, không mở port), Gate chỉ pipe byte; SSH KEX + host key đã ký đóng vai `create_symmetric_key_msg` |
| Relay `licence_key == Key` | Bridge giữ **owner token** (quá quyền) | token riêng, scope `bridge.*` |
| Non-secured fallback | plaintext fallback ở host, PWA chưa pin gửi plaintext | **fail closed** (`e2e-required`) |

## 3. Clone gì — không clone gì

**Clone:** (1) Gate là *tổ chức chứng nhận* cho danh tính host, client pin khoá Gate out-of-band; (2) relay mù cho SSH leg; (3) fail-closed; (4) danh tính host không đổi trừ khi owner xác nhận.
**Không clone:** sealed box bằng khoá dài hạn (Noise_XX đã có FS — giữ); P2P hole punching (host sau NAT, relay luôn cần); admission bằng khoá public (yếu về bản chất — giữ token thật nhưng scope hẹp).

## 4. Kế hoạch triển khai

| Bước | Việc | File |
|---|---|---|
| **B1 – hôm nay** | argv allowlist `hc connect`-only cho `ssh.open` (chặn RCE từ device `read`) | `plugin/server/ssh.mjs:470-477` + test |
| **B2 – 2–3 ngày** | **Gate Key**: `src/cloud/gate-key.ts` (ed25519, `gate_ed25519.json` 0600 cạnh state); host `hello.info` thêm `e2ePub`, `sshFp`; Gate ký `hostIdentity` và trả qua `GET /v1/room/:id/identity` (device auth); `herdgate setup/status` in `Gate key:`; PWA lưu Gate key lúc pair; `herdgate-via` ghi `HostKeyAlias herdgate-<room>` + known_hosts từ bản ghi đã ký | `gateway.ts`, `main.ts`, `plugin/server/index.mjs:721`, `app.js`, `bin/herdgate.mjs`, `templates/herdgate-via.mjs` |
| **B3 – 1–2 tuần** | **sshd về host**: ssh2 `Server` + `injectSocket` (Duplex, không listener); frame `ssh.raw.open/raw/close`; host key 0600; device auth tại host bằng roster (`sshKeys` + `secretHash`); Gate `sshd.ts` → relay mode (caps); compat qua capability `ssh-host-sshd`, host cũ đi đường cũ | `plugin/server/ssh.mjs` (tái sử dụng `handle()` 100%), `sshd.ts`, `protocol/agent.ts` |
| **B4** | `e2e-required` (H-1), bridge token scoped, per-IP caps + `trustedProxy` mặc định (M-3/M-4), `attachment.upload` act + quota | như báo cáo |

## 5. Sau khi clone

| Đối thủ | Hiện tại | B1–B2 | +B3 |
|---|---|---|---|
| Device `read` ác ý | **RCE** | chặn | chặn |
| Cloudflare/Gate thấy nội dung SSH | thấy hết | thấy hết | **chỉ ciphertext** |
| Gate/edge chủ động thay host key, bridge `advertise` giả | không phát hiện | **client kiểm chữ ký Gate Key → từ chối** | idem |
| Gate bị đánh cắp khoá | — | MITM được (giống RustDesk mất `sk`) | idem — nhưng host key changed vẫn báo |

RustDesk chấp nhận "server là gốc tin cậy"; herdgate nên đi thêm một bước: host key mới/đổi **phải được owner duyệt trên admin** (đã có cơ chế `pair.request`) trước khi Gate ký — điều RustDesk không có.

Bạn muốn tôi bắt đầu **B1 ngay** (chặn RCE, ~20 dòng + test) và mở spec `docs/specs/2026-12-21-gate-key-ssh-e2e/` cho B2–B3 theo đúng quy trình issue-tracker của repo?
