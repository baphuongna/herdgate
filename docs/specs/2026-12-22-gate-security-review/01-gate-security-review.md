# Phân tích herdgate: tính năng chính, bảo mật Gate và truyền thông

Đã đọc toàn bộ code Gate (`src/cloud/*`, 4.6k dòng), protocol (`src/protocol/*`), E2E (`plugin/server/e2e.mjs` ↔ `src/web/e2e.js`), phần host liên quan (`plugin/server/index.mjs`, `ssh.mjs`, `attachments.mjs`) và DEPLOY.md. Review **chỉ đọc** — không sửa code.

---

## 1. Tính năng chính dưới góc nhìn tin cậy

Herdgate là relay: `Herdr ──local── publisher ──WSS──▶ Gate ◀──WSS── browser/PWA/SSH`. Mọi tính năng đều quy về 4 câu hỏi: *ai là ai*, *ai được làm gì*, *ai thấy gì*, *ai làm đổ được gì*.

| Tính năng | Cơ chế | Ranh giới tin cậy |
|---|---|---|
| **3 định danh** account / room / device | token 256-bit; room token & device secret lưu **hashed** (sha256), account token plaintext trong env/file | Gate là IdP duy nhất — không dựa vào Cloudflare Access (đúng: `gateway.ts:24-26`) |
| **Pairing host** (device-flow) | `POST /v1/agent/code` (không auth) → owner duyệt → host poll `status` nhận room token **một lần** | Room token = toàn quyền host. Code 8 ký tự/32 alphabet = **40 bit**, TTL 10 phút |
| **Pairing device** (3 luồng) | owner `pair.begin` (`read` ngay, `act` hỏi host); **G2** sign-in key ES256 (challenge 1 lần, non-extractable); **G2-3** phone duyệt bằng code 8 ký tự | `act` luôn cần host chấp thuận ✓ |
| **Scope** `read`/`act` | Gate **không kiểm** scope khi chuyển frame device→host (`gateway.ts:1261-1270`); scope được ép **ở host từng op** | Đúng tinh thần "payload opaque", nhưng mỗi op mới ở host phải tự nhớ kiểm → xem M-2 |
| **SSH leg** | sshd **chấm dứt SSH tại Gate** (ssh2), exec-only, không shell/sftp/forward; host nhận `ssh.open{cmd}` dịch sang argv | Gate thấy **plaintext** phiên herdr-core (DEPLOY.md thừa nhận: "Noise does not cover the separate SSH leg") |
| **Bridge / TCP edge** | Front door TCP → WSS; bridge dùng **account token** (owner-level) và tự khai báo `advertise` | VPS bridge = vị trí MITM cho SSH leg, xem M-4 |
| **E2E (Noise_XX)** | `plugin/server/e2e.mjs` — реализация Noise_XX_P256_AESGCM_SHA256 đúng spec, rekey 2²⁴ msg / 24 h, nonce strict anti-replay | Chỉ host kiểu **Herdr plugin**; `src/host/*` (SDK) không có E2E. Host vẫn nhận plaintext song song → H-1 |
| **Push (VAPID + RFC 8291)** | Endpoint chỉ từ nhà cung cấp allowlist, loại dải private (chống SSRF) ✓ | Tốt |
| **Admin/PWA** | CSP strict (`script-src 'self'` + hash), `frame-ancestors 'none'`, static qua `realpath` | Tốt |

---

## 2. Bề mặt tấn công của Gate (ai với tới được gì)

| Endpoint | Xác thực | Ai với tới | Giới hạn abuse |
|---|---|---|---|
| `POST /v1/agent/code` | **không** | Internet | 10/10 phút/**key**, 256 pending toàn cục |
| `GET /v1/agent/code/:code/status` | **không** | Internet | chỉ `blocked()` — **không strike khi 404** |
| `/v1/device/ws` hello | token/secret/key | Internet | 5 fail → block 60 s/**key** |
| `/v1/device/ws` proposer (G2-3) | **không** (chứng minh khoá mới) | Internet | 256 socket, 4/IP, 256 offer |
| `/v1/ssh/ws` | SSH bên trong | Internet | 6 tunnel/**key**, 64 toàn cục |
| `/v1/bridge/ws` | account token | Internet | — |
| TCP SSH (nếu bind 0.0.0.0) | SSH | Internet | 128 peer, 32 pending, 12/IP |
| `/v1/device/*`, `/v1/admin/*` | secret / key-proof / token | device, owner | `blocked()` |

**"key" ở đây là gì** là mấu chốt: `clientKeyOf` (`gateway.ts:479-490`) — khi request đến qua loopback (cloudflared, dạng triển khai được tài liệu hoá) mà **không** bật `HERDGATE_TRUSTED_PROXY=1`, mỗi connection nhận một key **ngẫu nhiên riêng**. DEPLOY.md (khối "First install", dòng 218–228) **không** bật biến này. Hệ quả: mọi giới hạn theo IP ở bảng trên **hiệu lực = 0** trong cài đặt mặc định.

---

## 3. Phát hiện (sắp theo ưu tiên)

### HIGH-1 · Host nhận plaintext song song E2E → gate/edge chủ động đọc được tất cả
** where:** `plugin/server/index.mjs:475` ("the plaintext path stays the compat fallback"), `:795` `const payload = unwrapped?.inner ?? m.payload;`
**Category:** Information disclosure (STRIDE) — kiểm soát bảo mật không bị ràng buộc
**Exploit:** Gate (hoặc Cloudflare — TLS chấm dứt ở edge) là router: nó gửi `frame{device, payload:{op:"view"}}` **plaintext** tới host thay vì chuyển tiếp ciphertext. Host trả `view` snapshot (nội dung terminal), `file.read`, `term.read`, `receipt.body`… plaintext trở lại. PWA đã pin fingerprint chỉ **từ chối gửi** plaintext (`app.js:3260`) — nhưng đó là phía client; không gì buộc host phải từ chối.
**Reachability:** Kiểm soát Gate/edge hoặc khả năng chèn frame tại Gate (không phải Internet thường).
**Impact:** Data breach toàn bộ — E2E chỉ chống nghe thụ động.
**Remediation:** Host policy: một device đã có session `e2e` **chỉ** được gửi `e2e`/`e2e.*` frames, khác thì refuse; thêm `HERDGATE_REQUIRE_E2E=1` để plaintext chỉ còn `ping`. Có thể đi kèm cờ trong `hello` của host (`capabilities: ["e2e-required"]`) để PWA cũ báo lỗi rõ ràng thay vì im lặng.

### MEDIUM-2 · Device `read` ghi được file lên host + không có quota
**Where:** `plugin/server/index.mjs:1076-1115` (`attachment.upload` không có `scope !== "act"`), test chính `test/attachments.test.ts:199` pair device **read** và upload thành công — tức hành vi được "chốt" bằng test.
**Category:** Elevation of privilege + DoS
**Exploit:** Device `read` (pair bằng `pair.begin` không cần host duyệt) gửi `attachment.upload` liên tục: mỗi file ≤ 192 KiB (frame ≤ 256 KiB base64), 60 msg/s → ~11 MB/s ≈ 40 GB/giờ vào `stateDir/attachments/`, không có giới hạn số file/ tổng dung lượng/ rate. Nội dung bị `sniffType` giới hạn ở png/jpg/gif/webp (`attachments.mjs:31-39`) → không code-exec, nhưng planted image có thể được device `act` yêu cầu agent mở.
**Reachability:** Device đã pair (`read`) —_authenticated user.
**Remediation:** Thêm check `scope === "act"` (hoặc tối thiểu `allowAct`), giới hạn số file/ngày/device và tổng dung lượng thư mục.

### MEDIUM-3 · Mọi abuse limit vô hiệu sau proxy theo cài đặt mặc định
**Where:** `gateway.ts:488`, `main.ts:138` (`trustedProxy` opt-in), DEPLOY.md 218–228 không bật.
**Category:** DoS + brute-force không khoá
**Exploit:** (a) `POST /v1/agent/code` không auth, key ngẫu nhiên mỗi lần → lấp 256 slot pending (`pairing.ts:48`) → host thật nhận 429 "too many pending pairing codes" suốt 10 phút, lặp lại vô hạn. (b) `/v1/ssh/ws`: per-key 6 → vô hạn, chỉ còn tổng 64 → chiếm hết 64 tunnel (mỗi 12 s mở lại). (c) Hello sai 5 lần không bao giờ bị block. (d) 256 offer slot → pairing-by-phone "busy". Dù bật `trustedProxy`, 26 địa chỉ IP × 10 vẫn lấp 256.
**Reachability:** Internet, không xác thực.
**Remediation:** Mặc định `trustedProxy=true` khi `HERDGATE_PUBLIC_HOST` được set (chỉ deployment sau edge mới set); thêm **cap pending theo IP** (không chỉ rate) cho code và offer; cân nhắc tăng 256 pending hoặc giảm TTL code.

### MEDIUM-4 · Bridge giữ account token (owner-level) và tự khai báo địa chỉ cho mọi device
**Where:** `gateway.ts:923` (nhận chính account token), `:933-935` (`advertise` tuỳ ý), `:1466` (bridge `advertise` **thắng** địa chỉ thật cho mọi device hello), `:952` (mọi phiên bridge dùng chung strike key `"bridge"`), `sshd.ts:262, 420`.
**Category:** Spoofing / MITM + DoS
**Exploit:** (a) VPS bridge bị compromise → kẻ tấn công có owner token (pair device `read` vào mọi room, revoke, xoá room) **và** khai báo `advertise:{host:attacker}` → PWA mọi device được bảo dial SSH tới attacker; chỉ host-key verification trên điện thoại còn cản (TOFU). (b) Bất kỳ ai tới được cổng TCP của bridge: 5 lần auth sai → **mọi** điện thoại qua bridge đó bị block 60 s (strike key chung); hoặc giữ 12 pending → connection của người dùng hợp lệ bị destroy (`sshd.ts:420`).
**Reachability:** (a) compromise bridge VPS; (b) Internet với cổng bridge.
**Remediation:** Credential riêng cho bridge (`HERDGATE_BRIDGE_TOKEN`, scope chỉ `bridge.*`, **không** phải owner token); `advertise` chỉ áp cho device **cùng account** và/hoặc owner pin địa chỉ bridge ở admin; chuyển strike key cho phiên bridge sang một id do bridge gửi kèm (IP thật của phone) hoặc tách budget theo `sid`.

### MEDIUM-5 · SSH leg: plaintext tại Cloudflare và Gate (by design, cần nêu rõ)
**Where:** `sshd.ts` (sshd chấm dứt SSH), `gateway.ts:2130-2136` (`sendAsDevice` gửi `ssh.data` plaintext qua agent WS), `plugin/server/ssh.mjs` (host nhận plaintext).
**Category:** Information disclosure
**Exploit:** Không cần exploit — là thuộc tính kiến trúc: nội dung terminal, `file.read` qua herdr-core của phiên SSH hiện rõ ở edge (TLS termination) và Gate. README/DESIGN nói "cloud never sees payload" đúng về mặt **code không parse**, nhưng sai về mặt **bảo mật** với SSH leg.
**Remediation:** Tài liệu hoá rõ trong README/security notes; dài hạn: cho SSH leg đi qua tunnel E2E (phone ↔ host chạy sshd trên host, Gate chỉ pipe byte) — sẽ biến Gate thành pure relay cho leg này.

### LOW-6 · Noise_XX: TOFU lần đầu + downgrade im lặng cho room chưa pin
**Where:** `e2e.js`/`e2e.mjs` (không có out-of-band fingerprint), `app.js:3260` (chưa pin → gửi plaintext), `app.js:89-106` (nếu gate nuốt `e2e.reply`, PWA không báo gì).
**Exploit:** Gate chủ động nuốt `e2e.reply` → room chưa pin dùng plaintext mãi mãi, người dùng không biết. Lần pair đầu, fingerprint học từ chính kênh chưa xác thực.
**Remediation:** Hiện fingerprint host ở `herdgate status`/log để người dùng so sánh khi pair lần đầu; PWA hiển thị trạng thái "E2E: bật / **chưa**" và từ chối `view` plaintext sau N giây không có handshake.

### LOW-7 · Khoá riêng tĩnh E2E của device nằm trong `localStorage` dưới dạng JWK extractable
**Where:** `app.js:57` `localStorage.setItem(E2E_KEY, JSON.stringify({ jwk: self.jwk … }))` — `generateKeyPair` export kèm `d`. Trái với thiết kế G2 (CryptoKey non-extractable).
**Impact:** Hạn chế (không decrypt quá khứ — có forward secrecy; không mạo danh nếu không ở trên kênh), nhưng nhất quán hoá với G2 thì đúng hơn.

### LOW-8 · So sánh account token không constant-time trên WS hello
**Where:** `stores.ts:146` `a.token === token` (dùng ở `admit` qua `accountByToken`), trong khi HTTP (`gateway.ts:1700`) và bridge dùng `sameSecret` (timing-safe).
**Exploit:** Token 256-bit, noise mạng ≫ tín hiệu — gần như không khai thác được qua mạng; nhưng sửa 1 dòng.

### LOW-9 · `status` polling không strike, lộ `hostName` khi pending
**Where:** `gateway.ts:1825-1830`, `pairing.ts:62-69`.
**Exploit:** 40 bit, không lockout → vẫn không khả thi online (≈0.05% ở 1M req/s suốt 10 phút), nhưng nên có budget như `mints` và không trả `hostName` cho code chưa approved.

### INFO-10 · CSP cho phép `connect-src ws:` (không chỉ `wss:`) — `static.ts:40`. Nhỏ.

---

## 4. Truyền thông: leg nào được mã hoá, ai thấy plaintext

| Leg | Mã hoá | Cloudflare thấy | Gate thấy | Ghi chú |
|---|---|---|---|---|
| PWA ↔ Gate (WSS) | TLS | **plaintext** | **plaintext** (frame, kể cả `view` với host SDK) | Host plugin: E2E sau handshake đầu; **host vẫn trả lời plaintext** (H-1) |
| Host ↔ Gate (WSS, dial-out) | TLS | **plaintext** | **plaintext** | Không mở port inbound ✓; room token hashed tại Gate ✓ |
| SSH TCP (phone → sshd Gate) | SSH E2E tới Gate | — (không qua CF nếu TCP thẳng) | **plaintext sau khi chấm dứt SSH** | M-5 |
| SSH qua bridge / `/v1/ssh/ws` | SSH tới Gate (bên trong WSS) | ciphertext SSH | **plaintext** | Bridge thêm 1 hop tin cậy (M-4) |
| Push | RFC 8291 aes128gcm | ciphertext | Gate giữ `p256dh/auth` → **Gate mã hoá được payload** (không đọc được của người khác) | OK về mặt thiết kế |
| Local Herdr ↔ publisher | IPC local | — | — | Ngoài phạm vi |

**Kết luận truyền thông:** hiện trạng là **hop-by-hop** (TLS tới Cloudflare → Gate), với lớp E2E **tuỳ chọn theo frame, do bên gửi quyết định**. Với một Gate **thụ động** (không log payload — code xác nhận), E2E hoạt động; với Gate/edge **chủ động**, không có gì ngăn việc hỏi plaintext (H-1) hoặc nuốt handshake (L-6). Thiết kế G2 (sign-in key) và Noise implementation đều **đúng và cẩn thận** — điểm yếu nằm ở **policy tích hợp**, không ở crypto.

---

## 5. Đã kiểm và loại trừ (non-findings)

- `sameSecret` hashing + `timingSafeEqual` cho HTTP Bearer, bridge, SSH password ✓ (`util.ts:15-19`)
- Room token & device secret lưu sha256, state file `0600`, plugin config `0600`, `e2e-host.json` `0600` ✓
- G2 proof: WebCrypto ES256, input length-prefixed + domain-separated, challenge 32 byte một lần, channel-bound (ws ≠ http) ✓ (`keys.ts`)
- `parseSignPub` từ chối JWK có `d`/`key_ops` ✓
- Noise_XX: thứ tự token đúng spec, HKDF đúng, nonce strict `n === this.n` (anti-replay), serialize hoá encrypt/decrypt, AD = handshake hash ✓
- Push: allowlist nhà cung cấp + loại dải private khi resolve DNS → không SSRF ✓ (`push.ts:9-28, 119-127`)
- Static: `realpath`, từ chối `..`/dot-segment/symlink escape, CSP hash-based inline, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'` ✓
- Frame ≤ 256 KiB, token bucket 60/120 (SSH stream 600 msg/s, 16 MiB/s), kill khi backpressure > 1 MiB, hello timeout 10 s, JSON body 4 KiB ✓
- Revoke/scope-downgrade: kick cả WS lẫn sshd, scope chỉ đi xuống ✓
- SSH host: không shell — `translateHerdr`/`translateBootstrap` → argv; `read` bị chặn ở RPC (`ssh.mjs:258, 473, 484`) ✓
- `randomCode`: `256 % 32 == 0` → không modulo bias ✓
- Log không bao giờ chứa token/secret; payload không log ✓ (stream buffer 120 s **trong RAM** là plaintext — nhất quán với H-1)
- Agent leg: connection mới supersedes connection cũ (không có 2 host cùng room) ✓
- `act` pairing luôn cần `pair.response` từ host ✓

## 6. Ngoài phạm vi lần này
Op của adapter Herdview (`isHerdviewFrame`), độ sâu allowlist RPC của `mobile-tui-core`, plugin Agents/pi-worker, IPC local Herdr↔publisher, bề mặt XSS của PWA (chỉ xem CSP), VAPID code, chuỗi cung ứng npm/ssh2.

---

## Đề xuất

Repo là **public** trên GitHub → các finding H-1/M-2/M-3 không nên lên issue công khai trước khi có fix. Tôi có thể:
1. Ghi báo cáo này vào `docs/specs/<date>-gate-security-review/` (ticket theo `docs/agents/issue-tracker.md`, status `ready-for-human`) — **chưa commit/push** cho tới khi bạn duyệt.
2. Bắt đầu fix theo thứ tự: M-2 (1 dòng check), H-1 (policy host), M-3 (cap theo IP + mặc định trustedProxy).

Bạn muốn đi theo hướng nào?
