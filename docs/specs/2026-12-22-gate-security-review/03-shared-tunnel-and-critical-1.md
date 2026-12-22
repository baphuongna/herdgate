# Tunnel chia sẻ Herdr ↔ Herdr: phân tích và kế hoạch fix

## 1. Chuỗi thật của tunnel (4 hop)

```
Herdr TUI / Herdr app  (ssh client, khoá ed25519 đã đăng ký qua /v1/device/sshkey)
  │ ① SSH ── TCP 2222 · TCP edge 2299 · hoặc ProxyCommand herdgate-via → /v1/ssh/ws
  ▼
GATE sshd (ssh2) ── xác thực device (publickey/password), strikes, ghi scope vào channel
  │ ② GIẢI MÃ SSH → agent WS (WSS qua Cloudflare): ssh.open{cmd} / ssh.data{b64}  ← PLAINTEXT
  ▼
HOST BRIDGE  plugin/server/ssh.mjs ── điểm quyết định: dịch cmd → argv (shell:false),
  │       read = lọc JSON-RPC trên stdin (READ_METHODS), act = byte-transparent
  │ ③ spawn: hc connect │ herdr remote-client-bridge │ herdr remote-api-bridge │ mobile adapter
  ▼
herdr-core / Herdr server của host (socket local) — quyền = người dùng chạy Herdr
```

| Hop | Mã hoá tới đâu | Ai thấy plaintext |
|---|---|---|
| ① | **chỉ tới Gate** | Cloudflare (TLS termination), Gate |
| ② | TLS gate↔host | Cloudflare, Gate |
| ③ | local | — |

Client pin **một** host key cho cả gate (`HostKeyAlias herdgate`, `StrictHostKeyChecking=accept-new`) — tức danh tính của tunnel *là Gate*, và Gate chính là nơi chấm dứt SSH → client **không thể** phát hiện Gate đọc/sửa. Host tin `device` id do **Gate** đặt vào frame (`ssh.mjs:420`) — không có chứng thực nào device↔host trên leg này.

## 2. Những gì đã tốt (giữ nguyên)

Host bridge là quyết định điểm đúng chỗ: không shell (dịch template đã biết → argv), `READ_METHODS` **allowlist** 11 method cho JSON-RPC, `framed:true` downgrade, cắt sau 50 dòng rác, line ≤ 1 MiB, re-check scope mỗi `ssh.data`, `dropDevice`, `ssh.close` kill child, pacer theo budget của gate. Gate: exec-only (không shell/sftp/forward), auth per device, strike, `MAX_CHANNELS_PER_DEVICE=3`.

## 3. Phát hiện riêng của tunnel

### 🔴 CRITICAL-1 · Device `read` → RCE trên host qua `hc <verb>`
**Where:** `plugin/server/ssh.mjs:470-477` — với scope `read`, mọi `hc <verb>` đều được spawn (`parts[0] === "hc"` → `start(... parts.slice(1))`); filter `READ_METHODS` **chỉ áp cho stdin JSON-RPC của `hc connect`**, không áp cho argv. `tuiOnly` mặc định tắt (`index.mjs:550`). Cùng bridge cho host standalone (`src/host/ssh.ts`).
**Chứng minh** (fixture `createSshBridge`, `scopeOf → "read"`, spawn giả):
```
hc connect            → ssh.granted  spawn /usr/bin/hc ["connect"]
hc run id             → ssh.granted  spawn /usr/bin/hc ["run","id"]
hc exec -- sh -c id   → ssh.granted  spawn /usr/bin/hc ["exec","--","sh","-c","id"]
hc send 1 …           → ssh.granted  spawn /usr/bin/hc ["send","1",…]
hc server stop        → ssh.granted  spawn /usr/bin/hc ["server","stop"]
```
`hc run`/`hc exec` chạy **chương trình tuỳ ý** trên host (dấu cách qua `sh -c cat$IFS/etc/passwd`); `hc send` paste lệnh vào terminal đang chạy agent. `hc` thật trên máy này có đủ các verb này.
**Reachability:** device `read` — mà `read` pair **ngay, không cần host duyệt** (`gateway.ts:1515`; G2-3 offer `read` cũng `grantOffer` không hỏi host). Chỉ cần `ssh d_read@gate "hc run id"`.
**Impact:** RCE với quyền người dùng chạy Herdr server. **Ưu tiên 1.**

### 🟠 HIGH-2 · SSH chấm dứt ở Gate → plaintext ở edge/Gate, Gate mạo danh được mọi device
Đã nêu ở báo cáo trước (M-5/M-4), nhưng với tunnel này nghiêm trọng hơn vì đây là **con đường duy nhất** của Herdr TUI/app tới máy khác: keystroke, màn hình terminal, `terminal.read`, `doc.get`, image. Gate bị compromise = điều khiển `remote-client-bridge` của mọi host như device `act`.

### 🟡 MEDIUM-3 · Chuỗi polyglot: `attachment.upload` (read) + `hc run sh <file>`
`attachments.mjs:31-39` chỉ chặn theo magic bytes; file PNG-prefix + shell script ở dòng sau → `hc run sh stateDir/attachments/2026-12/<uuid>.png` chạy được (sh báo lỗi dòng 1 rồi chạy tiếp). C-1 fixed thì chuỗi gãy, nhưng upload vẫn phải có scope check + quota (M-2 cũ).

### 🟡 MEDIUM-4 · Bridge là front door của mobile app mà giữ owner token, `advertise` tuỳ ý, strike key chung `"bridge"` (gateway.ts:923/933/1466, sshd.ts:262/420) — đã nêu; với tunnel: 5 lần sai qua bridge → mọi điện thoại bị block 60 s.

### 🟢 LOW-5 · Một host key cho mọi máy — không có fingerprint per host để so; TOFU `accept-new` mù.

## 4. Kế hoạch fix cho tunnel (3 tầng)

### T1 — Hôm nay (~20 dòng + test): argv allowlist cho `ssh.open`
`plugin/server/ssh.mjs`, ngay trước `start(... parts.slice(1))`:
- `read`: chỉ nhận argv trong **`HC_READ_ARGV`** = `connect` · `connect --json` · `--version` · `-V` · `server status` · `server status --json` (đúng whitelist `mobileCoreArgs` đã có, tái dùng) + probe `exit` + bootstrap→`connect`. Khác → `ssh.denied "needs act"`.
- `act`: cũng giới hạn về `connect` (act đã có toàn quyền RPC qua connect, có log, có pacer); `hc run/exec/send` trực tiếp là **lối tắt không kiểm toán** — bỏ.
- Log `cmd` thô (đã clean, ≤ 120 ký tự) cho mọi `ssh.open` bị từ chối → audit.
- Test: bảng verb như probe trên → tất cả `denied` trừ `connect`; `act` + `hc run` → denied; test hiện có (`hc-only`, read filtering) vẫn xanh.
- Compat: Herdr TUI/app chỉ dùng `hc connect` + probes (`translateBootstrap`) → không gãy.

### T2 — 1–2 ngày: bịt phần còn lại của front door
- `attachment.upload`: check `act` + cap file/ngày/device + quota thư mục (chặn chuỗi M-3).
- Bridge: `HERDGATE_BRIDGE_TOKEN` riêng (chỉ `bridge.*`), `advertise` chỉ áp device cùng account, strike key theo `sid` của bridge.
- `herdgate-via`/`herdgate setup`: `HostKeyAlias herdgate-<roomId>` để mỗi máy một pin; in fingerprint ra `herdgate status`.

### T3 — 1–2 tuần: sshd về host, tunnel thành SSH end-to-end thật
- Host plugin chạy ssh2 `Server` + `injectSocket` (như Gate làm hôm nay) — **không mở port**. Frame mới trên agent WS: `ssh.raw.open{sid,device}`, `ssh.raw{sid,b64}`, `ssh.raw.close{sid}`; Gate chỉ pipe byte (sau admission: tunnel caps, tuỳ chọn key-proof ở upgrade `/v1/ssh/ws`).
- Host key **per host** (`ssh_host_ed25519.json`, 0600) bên cạnh `e2e-host.json`; fp vào `hello.info.sshFp` → admin + `herdgate status` để so lúc pair.
- Device auth tại host: roster `room.update` mang `sshKeys` (nửa public) + `secretHash` (hash của secret 256-bit — an toàn vì host là endpoint đáng tin). Sau auth, host gọi **nguyên** `ssh.handle(device, {op:"ssh.open", ch, cmd})` → bridge T1 dùng lại 100%.
- Gate `sshd.ts` → relay mode; compat qua capability `ssh-host-sshd` trong host hello: host cũ → Gate giữ đường cũ; Gate cũ + host mới → host vẫn nhận `ssh.open` cũ.
- Kết quả: Cloudflare/Gate chỉ thấy ciphertext; MITM ở Gate làm client báo **host key mismatch**.

## 5. Sau fix, tunnel đứng ở đâu

| Đối thủ | Hiện tại | T1+T2 | T3 |
|---|---|---|---|
| Device `read` ác ý | **RCE trên host** | chặn (connect-only, upload act) | chặn |
| Cloudflare/Gate thụ động | thấy toàn bộ stream SSH | thấy toàn bộ | **chỉ ciphertext** |
| Gate chủ động / bị compromise | đọc + sửa + mạo danh device | đọc + sửa | đọc không; sửa/mạo danh → client phát hiện (host key per máy) |
| Bridge VPS bị compromise | owner token + MITM vị trí | token scoped | token scoped + client pin host key |

Tôi đề xuất làm **T1 ngay** (fix CRITICAL, không đổi protocol, test rõ), rồi T2; T3 cần bạn quyết vì đổi kiến trúc SSH leg. Bắt đầu T1?
