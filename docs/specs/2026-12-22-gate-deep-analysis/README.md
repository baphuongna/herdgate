# Gate — phân tích sâu (2026-12-22)

Chủ dự án yêu cầu quay lại phân tích sâu về Gate sau bản đánh giá tính năng chính. Phạm vi: `src/cloud/`,
`src/protocol/`, SSH leg, TCP edge và bridge, như code ở `f33736a3` (= `v0.23.2`, = bản unit trên máy này
đang chạy; HEAD lúc viết là `7e433c7b`, không đổi file nào dưới `src/cloud`/`src/protocol` nên mọi `path:line`
vẫn đúng) **và** như máy này đang vận hành. Số đo mang **[Đ]**, lệnh và kết quả nguyên văn ở
[`evidence/measurements.txt`](evidence/measurements.txt). Không sửa code, không restart unit, không gửi gói
tin nào tới gate production ngoài việc đọc journal và `/healthz`. Những gì cần *thử* thì thử trên một gate tạm
trong cùng process của script (port 0, state trong RAM, không chạm file hay port của unit): script và kết quả ở
[`evidence/gate-experiments.mjs`](evidence/gate-experiments.mjs) / [`gate-experiments-output.txt`](evidence/gate-experiments-output.txt).

## 0. Kết luận trong năm dòng

1. Lõi Gate **đúng như tài liệu cam kết** về ranh giới tin cậy: token và secret được băm, payload không bị
   đọc, frame được kiểm theo một bảng, resume có giới hạn, SSH không có shell/sftp/forward, chậm thì chờ
   chứ không bị giết. 48 file test, không cái nào skip.
2. Điểm yếu thật nhất không nằm ở code lõi mà ở **cách định danh client**: "per-IP" thực ra là
   per-địa-chí-công-cộng; sau một NAT của nhà mạng, mọi thiết bị chung một key strike/tunnel. Production
   đã ghi dấu: một địa chỉ carrier bị sshd chặn **18 lần trong một đêm** (G1).
3. **Backup chưa từng rời máy này**: push off-site báo "no remote configured" mỗi ngày (G2).
4. Agent leg rớt `1006` ~10 lần/ngày **không có lý do**, nhưng đo lại bằng khoảng không-nối thì 65/97 lần
   quay số lại trong ≤ 5 s và **cả 27 lần > 70 s nằm trong hai cửa sổ mất mạng ở nhà** (15/12, 17/12) — cụm
   31 lần ngày 17/12 là mạng nhà, không phải gate (G4). Gate tự tắt cũng báo `1006` nên journal không phân
   biệt được deploy với rớt mạng (G12).
5. Bản security review ngày 19/12 (mà spec data-plane dẫn chiếu) **không có trong cây**; nhóm finding
   B2–B4 "Gate identity" chưa có spec (G8).
6. G1 **đã tái hiện trên gate tạm**: 5 mật khẩu sai từ một địa chỉ → mật khẩu *đúng* từ cùng địa chỉ bị
   từ chối, trong khi từ địa chỉ khác được chấp nhận (E1). Không có route hay hành động bỏ chặn nào.
7. Đọc hết phần còn lại (`http.ts` sau 175, push, keys, pair-offers, static, hold): **không thấy lỗ mới**;
   push chống SSRF đầy đủ, chữ ký đúng dạng, CSP sống khớp README. Ba điểm nhỏ mới: route tra trạng thái
   pairing code không tự cộng strike (G10), `startCloud` không có header mặc định như doc comment hứa
   (G11), tắt gate = `1006` (G12).

## 1. Bản đồ

| Phần | Dòng | Việc |
|---|---|---|
| `gateway.ts` | 256 | `startCloud`: một context + 13 part gắn vào, upgrade 4 leg, sshd — hàm 2.193 dòng của review 20/12 đã gone |
| `context.ts` · `tunables.ts` | 319 · 78 | các bảng dùng chung (`fails`, `mints`, `streams`, `challenges`, `held`…), tunable một chỗ |
| `legs/agent.ts` · `device.ts` · `bridge.ts` · `ssh-ws.ts` | 202 · 485 · 151 · 57 | bốn đường WS |
| `sshd.ts` | 682 | SSH leg: auth theo device, exec → host, backpressure |
| `stores.ts` · `keys.ts` · `pairing.ts` · `pair-host.ts` · `pair-offers.ts` | 389 · 207 · 104 · 61 · 219 | state, sign-in key, device flow, ghép đôi |
| `http.ts` · `static.ts` · `push.ts` · `vapid.ts` | 500 · 276 · 149 · 105 | HTTP/admin, PWA, push wake |
| `streams.ts` · `hold.ts` · `ws.ts` · `limits.ts` · `refusals.ts` | 106 · 95 · 68 · 53 · 68 | resume, held sink, bucket, abuse key, log budget |

Production [Đ]: `127.0.0.1:8833` (HTTP/WS) và `127.0.0.1:2299` (sshd) sau cloudflared
(`gate.phuongnb.io.vn`); `HERDGATE_TRUSTED_PROXY=1`, `SSH_TUNNELS_PER_IP=24` (drop-in `20-ip-sharing.conf`);
unit chạy pinned `herdgate-cloud-0.23.2`, 65 MB RSS, `NRestarts=0` (từ 19:04 cùng ngày: `herdgate-cloud-0.23.3` = `v0.23.2` +
10 commit của spec này, xem `tickets/README.md`; từ 08:01 23/12: `herdgate-cloud-0.23.4`, phần gate trùng byte). Không có TCP edge trên máy này; không có
bridge nào kết nối trong 7 ngày.

## 2. Những gì đứng vững (đã đọc tại chỗ)

| Cam kết | Bằng chứng |
|---|---|
| Bind loopback sau tunnel; `Host` bị ép | `gateway.ts:168-173`, `http.ts:26-30` |
| Không tin header Cloudflare, trừ địa chỉ client cho giới hạn — và chỉ khi là IP hợp lệ | `limits.ts:23-28`; `main.ts:141` |
| Room token 32 byte ngẫu nhiên, lưu sha256; device secret như vậy, so sánh constant-time | `stores.ts:175-185`, `:278-282`; `util.ts:13-17` |
| Payload không bị đọc: chỉ `t`, `device`, và tiền tố `payload.op` để tính ngân sách và quyết định ephemeral | `legs/agent.ts:78-86, 129-146`; `legs/device.ts:191-199` |
| Mỗi frame sau khi xác thực được kiểm theo một bảng (#07) | `checkFrame` ở cả ba leg có auth |
| Resume: 256 KiB / 120 s mỗi room, `seq` + `gen`, khai gap; `ssh.*` và `pair.granted` không bao giờ replay | `streams.ts:20-22, 78-106`; `legs/device.ts:127-150` |
| SSH: không shell, không sftp, không forwarding; 3 kênh/device; giữ tối đa 64 MiB rồi chờ `stallMs` 30 s | `sshd.ts:348-353`, `:37`, `:52`, `:425-470` |
| Data plane không giết socket vì chậm nữa | journal 7 ngày: 0 dòng `rate`/`stalled`/`too slow`/`too large` [Đ] |
| Mint pairing code: 10/key/10 phút + trần 256 code chờ; code 8 ký tự, 10 phút, lấy một lần | `context.ts:153`, `pairing.ts:41-45` |
| Test | 48 file, ≥241 case, không file nào skip vì thiếu binary; pass cả trong suite sáng nay [Đ] |

## 3. Phát hiện, xếp theo mức

### G1 — "Per-IP" là per-địa-chỉ-công-cộng: sau carrier NAT, mọi thiết bị chung một key. **Cao**

Một chuỗi duy nhất làm key cho: strike/block của **cả bốn** leg WS (`ws.ts:52`), ngân sách mint
(`context.ts:153`), trần tunnel SSH-over-WSS (`legs/ssh-ws.ts:18`), và — qua
`VirtualSshSocket.remoteAddress` (`legs/virtual-socket.ts:7`) — strike map riêng của sshd (`sshd.ts:218`,
`:288`, 5 lần → 60 s ở `:53`) cùng trần 12 handshake đang chờ mỗi key (`sshd.ts:480`). Khi bật
`trustedProxy` key là `CF-Connecting-IP`.

Bằng chứng production [Đ]: địa chỉ `103.67.196.192` — tài liệu của chính repo ghi là **carrier**
(`docs/specs/2026-11-23-c16-mobile-presence.md:13`): 360 lần auth OK, **94 lần trượt**, và **18 lần bị chặn**
trong một đêm (19/12, 00:13 → 04:46, nhịp 15–17 phút). Drop-in `20-ip-sharing.conf` nâng trần tunnel
từ 6 lên 24 cũng vì cùng lý do.

Tác động: (1) *độ tin cậy* — một client giữ credential cũ (ứng dụng phone poll nền mỗi ~17 s) tự khóa
mọi thiết bị sau cùng NAT, kể cả của chủ dự án; (2) *tấn công* — ai ở sau cùng NAT chỉ cần 5 lần auth sai
hoặc 12 handshake treo để khóa đường SSH của điện thoại chủ dự án, không tốn gì; (3) *ghép cặp các leg* —
strike của leg device chặn luôn upgrade của leg agent cùng key, nên một thiết bị tại nhà trượt 5 hello làm
publisher ở cùng IP nhận `429` khi nối lại (trong lúc block).

Đã tái hiện trên gate tạm [Đ] (E1): mật khẩu đúng từ `198.51.100.7` → chấp nhận; 5 mật khẩu sai từ
`203.0.113.9` → từ chối, gate ghi `ssh: 203.0.113.9 blocked for 60s`; ngay sau đó **mật khẩu đúng từ
`203.0.113.9` → `All configured authentication methods failed`**; mật khẩu đúng từ `198.51.100.7` vẫn được
chấp nhận. Khóa chéo leg cũng đo được (E3): địa chỉ bị khóa vì 5 hello sai trên leg device → `POST
/v1/agent/code` từ địa chỉ đó → `429`. Publisher ở nhà quay số qua **loopback** `127.0.0.1:8833` (journal
`herdgate-home-tui`), tức key mỗi kết nối, nên *không* bị ảnh hưởng phần (3); chỉ thiết bị khác trong nhà bị.
`rg 'unblock|clearStrike|pardon|forgive' src/cloud` → không có gì; 20 route của `http.ts` (`:131`–`:491`)
không có route bỏ chặn.

Đề xuất (chưa làm): key strike theo **device id + IP** cho lỗi auth (sai mật khẩu của `d_x` phải tính cho
`d_x`), giữ per-IP ở ngưỡng cao hơn; một hành động "bỏ chặn" và một sự kiện khi có block; tách `fails`
theo leg.

### G2 — Backup chưa từng rời máy. **Cao**

`herdgate-gate-backup` chạy 04:30 mỗi ngày, OK (5/6 entry — entry vắng là `attachments`, không tồn tại ở
gate, lành tính; file trong bản backup mode 0600). `herdgate-gate-push` 04:45 mỗi ngày:
`gate-push: no remote configured (skip)` — cả hai ngày [Đ]. Các bản `backup-pre-*` trước mỗi lần deploy
cũng nằm trên cùng đĩa.

Tác động: danh tính của gate — host key SSH (mint 18/11), khoá VAPID, `state.json` (5 room, 17 device,
13 `act`) — chỉ có trên đĩa này. Mất đĩa = ghép đôi lại toàn bộ, host key đổi dấu vân tay nên mọi client
đã pin (`HostKeyAlias herdgate`, Herdr Mobile) phải tin lại.

Đề xuất (chưa làm): ghi `~/.config/herdgate/backup-remote.json` (push đã mã hóa sẵn), hoặc tối thiểu một
bản chép sang máy khác; diễn tập restore một lần (spec `2026-11-23-c11d-gate-backup` đã có lệnh).

### G3 — Hello WS bằng account token so sánh không constant-time. **Thấp–trung bình**

`stores.ts:146` dùng `a.token === token`; đường HTTP (`http.ts:41`) và bridge (`legs/bridge.ts:73`) dùng
`sameSecret`. `DESIGN.md` §5 ghi "constant-time compare". Token 256 bit nên không khai thác được qua mạng;
vẫn là một dòng để đồng bộ (`sameSecret`) và một test.

### G4 — Agent leg rớt; đo lại bằng khoảng không-nối. **Trung bình — nguyên nhân chính đã rõ**

10 ngày [Đ]: 231 sự kiện (134 nối, 97 rớt) → 97 khoảng không-nối: median **2 s**, p75 87 s, p90 5,2 phút,
max 13,9 phút. Theo code: `1006` × 89 (median 3 s), `1005` × 5, `1000` × 3 (0 s — deploy). **65 khoảng
≤ 5 s** (quay số lại tức thì), 5 khoảng 5–70 s, **27 khoảng > 70 s — tất cả** nằm trong hai cửa sổ mất
mạng ở nhà: 15/12 08:21–09:24 và 17/12 16:13–16:30 (+07).

Cụm 17/12 (31 lần, 18 lần trong giờ 16) **không phải lỗi gate**: tunnel ghi "Failed to refresh DNS local
resolver" lúc 16:13, "edge discovery: the DNS query failed" ×3 lúc 16:30:17 rồi boot lại; NetworkManager
(system journal) 16:30:15 khởi động lại mọi thiết bị → mất mạng ~17 phút. Phần rớt còn lại ~1 lần/giờ
khớp nhịp "Serve tunnel error" của QUIC (26/7/20/9 lần ngày 15–20; sau ngày 20 không còn). Mỗi lần rớt vẫn
kết thúc mọi kênh SSH đang mở của room (`DESIGN.md` §3) — terminal trên phone tự đóng ~1 lần/giờ khi
mạng nhà chập chờn — trong khi frame điều khiển resume được. `1006` không mang lý do, và cả gate tự tắt
cũng báo `1006` (G12), nên journal không thể tự phân biệt.

Đề xuất (chưa làm): G12; publisher ghi lý do khi tự đóng; chỉ cân nhắc `protocol: http2` cho tunnel nếu
nhịp QUIC trở lại — hiện đã im từ ngày 20.

### G5 — Hai đường tuỳ chọn mang biến thể tệ hơn. **Thấp hôm nay, cao nếu bật**

- **TCP edge** (`ssh-tcp-edge.ts`): trần **6 kết nối đồng thời toàn bộ** (`:35`, tối đa 6), 3 mỗi IP; một
  client nối rồi im lặng giữ slot ~14 s (sshd hết hạn auth 12 s + 2 s ở edge) → 6 kết nối rảnh khóa mọi
  điện thoại khỏi edge; và mọi tunnel qua edge chung key tại gate (G1). Chưa triển khai ở đây.
- **Bridge kiểu cũ**: hello bằng **owner token** (`legs/bridge.ts:73`) — token chủ nằm trên VPS; mọi phiên
  bridge dùng strike key cố định `"bridge"` (`:103`) — một client trượt khóa tất cả. 0 lần dùng trong 7 ngày.

Đề xuất (chưa làm): nếu bật edge — nâng trần `total`, chỉ mở WSS lên gate khi có byte đầu tiên từ client,
gửi địa chỉ client trong frame đầu để gate key strike theo nó; retire bridge cũ hoặc token giới hạn phạm vi
(B-items của review).

### G6 — Không trần socket WS pre-hello. **Thấp**

`ws.ts:50-65`: upgrade chỉ kiểm `blocked(key)`; socket có thể ngồi 10 s (`HELLO_TIMEOUT_MS`) trước hello;
không trần theo key hay toàn cục trên bốn leg WS (sshd có: `sshd.ts:480`). Chi phí mỗi socket bị chặn
bởi luật "frame đầu phải là hello, nếu không strike + đóng" (`legs/device.ts:371-376`), nên hiện dựa vào
Cloudflare. Đo trên gate tạm [Đ] (E2): **200/200** socket `/v1/device/ws` từ một địa chỉ mở cùng lúc, 0 từ
chối, RSS tăng 2–4 MB; đối lại `/v1/ssh/ws` cùng địa chỉ: 12 mở, 6 bị đóng `1013` (trần 6/key có hiệu lực).
Đề xuất: trần cùng dạng với `inject`.

### G7 — Lệch cấu hình quanh unit. **Thấp**

- Unit gốc vẫn `ExecStart → node v22.23.1 ~/source/herdgate/src/cloud/main.ts` (checkout, dưới dạng
  TypeScript); chỉ `pin.conf` đè. Bỏ hoặc đổi tên drop-in là production quay lại chạy working checkout —
  đúng chủ đề ticket 01 của review 20/12.
- `HERDGATE_SSH_HOST=ssh.phuongnb.io.vn` + DDNS 5 phút/lần quảng bá IPv6 nhà `:2299` trong hello của mọi
  device, trong khi `30-ssh-loopback.conf` bind sshd vào `127.0.0.1` → địa chỉ quảng bá không tới được;
  phone thực tế đi `/v1/ssh/ws` (auth trong journal mang IP carrier/nhà). Cấu hình chết + một timer ghi DNS
  vô ích.
- A/B tunnel: **đã rõ** — `~/.cloudflared/herdgate.yml` không có dòng `protocol:`, mọi lần đăng ký đều
  `protocol=quic` → đang ở baseline; timer hết hạn 25/11 không để lại biến thể nào. Chỉ cần xoá timer.
- Tunnel và host: cloudflared `2026.11.2`, `--no-autoupdate`, tự ghi "outdated… 2026.12.1" ngày 17/12;
  `net.core.rmem_max`/`wmem_max` = 212992 trong khi quic-go muốn 7 MiB → cảnh báo buffer mỗi lần khởi động
  (3 lần/10 ngày). Cloudflare khuyến nghị nâng lên 7 MiB; không liên quan G4 (nhịp rớt không khớp cảnh báo).

### G8 — Bản security review 19/12 không có trong cây; B2–B4 chưa có spec. **Thông tin**

Spec data-plane dẫn chiếu CRITICAL-1 (đã đóng trong 0.19.3), M-2 (đóng bởi #08) và "B2–B4: Gate Key, sshd
on the host, `e2e-required`, a scoped bridge token, per-IP caps with `trustedProxy` on by default — a
sibling spec, not written yet". `rg 'CRITICAL-1'` chỉ thấy lời dẫn. Về B4: code mặc định `trustedProxy`
tắt (`main.ts:141`); không bật nó thì sau cloudflared mọi client là key loopback **mỗi kết nối một key**
(`limits.ts:30`) — không strike, không giới hạn mint nào trên đường public. Máy này bật bằng drop-in tay. Đo trên gate tạm
[Đ] (E3): `trustedProxy` tắt, 30 hello sai → 30 bị từ chối, **0 block**; bật, cùng một địa chỉ → 5 bị từ chối
tại hello rồi `429` ngay từ upgrade.

Đề xuất (chưa làm): phục hồi hoặc viết lại review thành một spec để B2–B4 có chỗ ở; bộ cài/unit tự bật
`trustedProxy` khi hostname công cộng là tunnel.

### G9 — Bench data path hôm nay [Đ]

`node test/tools/gate-data-bench.mjs all` (512 MiB/lần, loopback, dưới `MemoryMax=1500M`): text JSON+base64
0.49–0.65 Gbps với **block 2,9–5,0 ms mỗi frame** và +33 % byte trên dây; binary 0,94–0,95 Gbps với
**block 0,02 ms**, 0 % phụ trội. Thấp hơn số 20/12 (0,61–1,44 Gbps) vì máy đang bận (ba phiên Pi, gate,
Herdr); thứ tự không đổi. Trần ~1 Gbps loopback đối với đường lên 8,5 Mbps của nhà (`08-f2-reevaluation.md`
§4): gate không phải nút thắt; ngưỡng chuyển relay Rust trong `02-rust-relay.md` chưa chạm.

### G10 — Route tra trạng thái pairing code không tự cộng strike. **Thấp**

`http.ts:176-183`: `GET /v1/agent/code/:code/status` với code lạ → `404`, có tôn trọng block sẵn (`:178`)
nhưng không cộng strike nào (`:180`); route mint (`:131`) thì 10/key/10 phút (`context.ts:153`). E4 [Đ]:
150 lần tra từ một địa chỉ → 150 × `404`, không `429`; 11 lần mint → 10 × `200` rồi `429`. Code 8 ký tự
(≈ 40 bit), chỉ trả `roomToken` khi đã duyệt và chưa lấy, nên dò bị chặn bởi vòng đời code (10 phút, một
lần) chứ không bởi gate. Đề xuất: đếm tra mã lạ theo key bằng một đồng hồ **riêng** — không dùng `strike`,
vì strike chặn cả key trên mọi leg trong 60 s (chính là G1), nên gõ nhầm code vài lần sẽ làm rớt WS của
publisher cùng địa chỉ.

### G11 — `startCloud` không có header mặc định dù doc comment hứa. **Thấp**

`gateway.ts:85` ghi "default CF-Connecting-IP", nhưng `limits.ts:24` chỉ đọc header khi `cfg.realIpHeader`
đã được đặt; giá trị mặc định nằm ở `main.ts:142`. Gọi `startCloud({ trustedProxy: true })` không kèm
`realIpHeader` → không có key dùng được → key **mỗi kết nối** (`limits.ts:30`) → không strike, không trần
tunnel, không giới hạn mint, im lặng. Đo được [Đ] ở lần chạy đầu của script (quên truyền header): 12/12
tunnel từ một địa chỉ, 8 hello sai không block, 11/11 mint. Production và mọi caller trong repo đều truyền
tường minh (`test/gateway-limits.test.ts:56`, `uplift.test.ts:90`…), nên chỉ người nhúng mới bị. Đề xuất:
`ctx.cfg.realIpHeader ?? "CF-Connecting-IP"` ngay trong `limits.ts`, một dòng, kèm test.

### G12 — Gate tắt báo `1006`. **Thấp**

`gateway.ts:249`: khi đóng, `close()` gọi `ws.terminate()` trên mọi socket → client thấy `1006` (bất
thường), không phân biệt được với mất mạng. E5 [Đ]: socket agent lúc `close()` → mã `1006`; 10 ngày có 3
lần deploy, 0 lần `1001`. Đề xuất: `ws.close(1001, "going away")` rồi `terminate()` sau ~1 s; publisher ghi
`reason` để journal phân biệt deploy với rớt mạng.

### Đã đọc và thấy đứng vững (vòng 2)

| Phần | Bằng chứng |
|---|---|
| Push: allowlist 3 nhà cung cấp, chỉ HTTPS, ghim IPv4 công cộng qua `BlockList`, nối đúng IP đã kiểm | `push.ts` (đọc toàn bộ) |
| Chữ ký đăng nhập: bản ghi canonical độ-dài-tiền-tố trên `herdgate.auth.v1`, ES256 | `keys.ts` (đọc toàn bộ) |
| Ghép đôi: trần chặt — 2 người đề xuất/kid, 5 đề xuất/kid/10 phút, 4 người đề xuất/IP, 2 offer/IP | `pair-offers.ts` (đọc toàn bộ) |
| Static: qua `realpath`, chặn dotfile, không traversal | `static.ts` (đọc toàn bộ) |
| CSP sống trên `/` và `/admin`: `default-src 'self'; base-uri 'none'; form-action 'none'`, `x-frame-options DENY` | GET loopback có `Host: gate.phuongnb.io.vn` [Đ] |

## 4. So với `DESIGN.md` §5

| Hàng trong bảng đe dọa | Code |
|---|---|
| "constant-time compare" | đúng cho room token (so hash), device secret, HTTP, bridge; **sai** cho account token ở hello WS (G3) |
| "failed-hello strikes" | có, nhưng key là địa chỉ công cộng (G1); tắt `trustedProxy` sau proxy thì vô hiệu (G8) |
| "rate-limited mint per IP" | có (10/10 phút, trần 256); cùng lưu ý key; route tra trạng thái code thì không đo (G10) |
| "DoS: per-IP blocks, per-socket rate, frame caps, supersede rule" | đủ trên các leg đã auth; thiếu trần pre-hello (G6); edge/bridge không nằm trong bảng (G5) |
| "Cloud reading content" | giữ: payload không đọc; SSH dừng ở gate — đã ghi rõ là không E2E |

## 5. Chưa kiểm gì

- Không gửi bất kỳ gói tin thử nào tới gate production (chỉ `/healthz` và GET hai trang tĩnh); không pen-test.
  Thử nghiệm chỉ trên gate tạm trong process của script.
- Chưa đọc lại allowlist `hc` ở host (`plugin/server/ssh.mjs`) — dựa vào ghi chép của spec data-plane.
- Chưa diễn tập restore từ backup.
- VPS edge không có trên máy này nên không kiểm; README vẫn ghi nó là đường cho Mobile.
- Chưa đo upload nhà có bị bóp bởi `wmem_max` (chỉ thấy cảnh báo của cloudflared).

## 6. Thứ tự đề xuất

> **Trạng thái 2026-12-22 chiều (cuối ngày):** 01, 04–10 đã làm trên nhánh `gate-deep-analysis` (test đỏ trên
> code cũ, xanh trên code mới). 09 đóng: bản review 19/12 còn nguyên văn trong
> [`../2026-12-22-gate-security-review/`](../2026-12-22-gate-security-review/README.md), spec B2–B4 ở
> [`../2026-12-22-gate-identity/`](../2026-12-22-gate-identity/README.md). 02, 03: phần agent đã làm trên máy
> (unit gốc mang bản ghim, hai timer tắt, diễn tập restore từ bản mã hoá, runbook); còn của chủ dự án là chọn
> đích backup. 03 đóng 18:25 khi chủ dự án chạy script root (cloudflared 2026.12.2, buffer 7,5 MB, 0 cảnh báo).
> 11 đã quyết **retire**, chờ một câu xác nhận. Chi tiết từng ticket ở `tickets/`.Số trong ngoặc là ticket trong [`tickets/`](tickets/README.md).

1. **G1** — key strike/tunnel theo device + IP, bỏ chặn được, báo khi block (code). Đã tái hiện, có script.
   → tickets 01 và 08.
2. **G2** — cấu hình remote cho push, hoặc chép thủ công; diễn tập restore (cấu hình). → ticket 02.
3. **G7** — đưa ExecStart pinned vào unit gốc; quyết định về DDNS/địa chỉ quảng bá; xoá timer A/B;
   nâng `rmem_max`/`wmem_max`, cập nhật cloudflared (cấu hình). → ticket 03.
4. **G3 + G11** — hai dòng so sánh/mặc định, mỗi cái một test. → ticket 04.
5. **G6 + G10** — trần pre-hello như `inject`; đếm tra mã lạ (code nhỏ). → tickets 05 và 06.
6. **G12** — `1001` khi tắt; publisher ghi lý do đóng. → ticket 07.
7. **G8** — tìm lại review, viết spec B; `trustedProxy` mặc định khi sau tunnel. → tickets 09 và 10.
8. **G4** — chỉ còn phần theo dõi; không có việc riêng cho gate.
9. **G5** — chỉ khi bật edge/bridge. → ticket 11.
