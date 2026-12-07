# G2 — Hợp đồng lõi: xác thực web Gate bằng khoá trên điện thoại

> Trạng thái (06/12 18:35 worker; **Cha rà 18:45 — đã rà, 6 sửa, xem "Cha rà" ở cuối mục 0**). Lát này chỉ sinh tài liệu — không sửa code, test,
> `src/web/*`, `plugin/**`, `herdview/**`. Mọi `file:dòng` đo tại HEAD `fe1bbd29`; nguồn không đổi tới
> `32014b42` [Đ: `git diff --stat fe1bbd29 HEAD -- src bin plugin test` rỗng]. **[Đ]** = đo trong lượt
> này, **[T]** = suy/đề xuất. Brief: `briefs/G2-0-device-key-contract.md`. Kế hoạch lát: `G2-plan.md`.
> Lát kế tiếp: G2-3 (ghép trình duyệt mới bằng điện thoại — brief chưa viết). G1 (`../2026-12-06-gate-owner-token-web.md`) tạm gác.

## 0. Mặc định Cha đặt [T] — chủ repo có thể đổi

1. Thuật toán **ECDSA P-256 + SHA-256 (ES256)**; khoá riêng **không export** (WebCrypto), lưu **IndexedDB**.
2. Mật khẩu thiết bị và token chủ **vẫn được chấp nhận**; chuyển dần, không buộc.
3. Duyệt ghép bằng điện thoại **không thay** lời hỏi host cho quyền `act`.
4. G1 ("lấy token chủ trên web Gate") **tạm gác**.
5. Herdview, CLI, app mobile **chưa đổi** trong G2.

### Cha rà (06/12 18:36–18:45)

- Đối chiếu `:dòng`: ~90 dẫn, **3 sai, cùng một file** `src/protocol/envelope.ts` (`HELLO_TIMEOUT_MS` ở `:18` không phải `:20`;
  `PAIR_ANSWER_MS` `:67` không phải `:76`; `Envelope` `:71–74` không phải `:84–96`) — đã sửa. Còn lại khớp tại
  `32014b42` (nguồn không đổi từ `fe1bbd29`). Khớp thêm: `stores.ts:102` đọc nguyên file, `:114–120` ghi nguyên
  đối tượng → Gate cũ giữ được `signKeys` [Đ].
- **Vectơ §3.0 Cha tự dựng lại từ chữ của hợp đồng** (`/tmp/hv-g20-accept/vector.mjs`, Node 22.23.5): input 137 byte,
  sha256 `649256b0…e20c` khớp; chữ ký vectơ xác minh **true**; đổi mục đích → false; tách khác trường cuối → false;
  `kid` tính đúng `k_d9763cbaaaaf`; export khoá không export → `InvalidAccessException` [Đ].
- **Sửa 5 chỗ về thiết kế** (lý do ở từng chỗ): §3.1 trần thử thách theo (thiết bị, **IP**); §3a `kid-collision`;
  §3c `GET /v1/auth/challenge` cặp lạ → 404 + `strike`; §3d sinh ra `password+key`; §4.10 giới hạn chữ ký HTTP
  + ghi rõ luật 8 là chặn lỡ tay.
- Chưa kiểm: đọc thử trên trình duyệt thật (IndexedDB giữ `extractable=false`), Ed25519 theo nguồn web, cả bộ test
  gốc (Cha đang chạy nền tại HEAD để có số cho G2-1).

Lệch so với chữ của brief, lý do ở mục ghi kèm: tên trường `signKeys` thay cho `keys` (§2.1); "phiên ngắn
hạn" cho HTTP **không** khuyến nghị — chọn thử thách–ký mỗi yêu cầu (§3c); thêm luật "thêm và bỏ khoá ở hai
kết nối khác nhau" (§4.8); `plugin/loop/server/audit.mjs` không phải client (§1.4).

> **Tiến độ:** G2-1 (Gate) xong `4039259f` (06/12 21:15); G2-2 (PWA) xong `80e8693a` (06/12 23:30) — nghiệm thu ở cuối `G2-plan.md`; G2-3 tách hai lát: G2-3a Gate xong `a8802936` (07/12 01:14, kèm 5 lệch đã nhận — xem nghiệm thu ở cuối `G2-plan.md`) → G2-3b PWA xong `3b04c185` (07/12 02:55, kèm 3 sửa của Cha — xem nghiệm thu ở cuối `G2-plan.md`); **G2-4 xong `287afc40` (07/12 04:14, kèm sửa của Cha)** → G2 hết bản kế hoạch. **Lên Gate thật 07/12 07:32:51** (release 0.16.11 = `7d98c58a`, tag `v0.16.11`, chủ repo: "duyệt"; third hello nhận `hello.challenge`) — xem `G2-plan.md` §"Release 0.16.11".

## 1. Hiện trạng [Đ]

### 1.1 Gate (`src/cloud/gateway.ts` 1.579 dòng, `src/cloud/stores.ts` 309 dòng)

- **Không có cơ chế khoá công khai**: `grep -i 'challenge|signature|verify(' src/cloud/gateway.ts` = 0
  dòng. Mã crypto duy nhất: băm sha256 + so hằng thời gian (`src/cloud/util.ts:4–17`).
- **Hello chân device** `/v1/device/ws`: `attachDevice` `gateway.ts:921–1090`, khối hello `:945–1052`:
  - thiết bị đã ghép: `{t:"hello", device, deviceSecret}` (`:952`, `:962`) → `state.deviceByCredentials`
    (`stores.ts:201–205`) so `sha256Hex(secret)` với `DeviceRecord.secretHash` (`:45`), hằng thời gian
    (`util.ts:13–17`). Sai → `strike(ip)` + đóng 4001 `unknown device credentials` (`:963–966`).
    Đánh dấu `viaDeviceSecret = true` (`:969`) → **không được `pair.begin`** (`:1068` `owner-only`).
  - chủ: `{t:"hello", accountToken, device?}` (`:953`, `:971`); kèm `device` để mang danh tính thiết bị
    của mình (`:977–981`).
  - Sau hello: `conn = {ws, account, device, viaDeviceSecret}` (`:985`), log `:988`, trả
    `{t:"hello", session, device, agents, resumed|stream|ssh}` (`:992–1051`).
  - Hello phải xong trong `HELLO_TIMEOUT_MS` = 10 s (`src/protocol/envelope.ts:18`, `gateway.ts:925–930`);
    5 hello sai theo khoá khách → chặn 60 s (`:397–412`); khoá khách = địa chỉ, riêng từng kết nối khi qua
    proxy loopback (`:384–395`).
- **Ghép**: `pair.begin {roomId, name, scope}` (`:1067–1080`) → `grantPair` (`:1096–1125`): `read` cấp
  ngay (`:1111`); `act` hỏi host bằng `pair.request` (`:1113–1124`), chờ `PAIR_ANSWER_MS` = 60 s
  (`envelope.ts:67`), host trả `pair.response` (`:712–716`). Cấp: `state.addDevice` (`stores.ts:294–307`)
  — mật khẩu `randomToken(32)` (base64url 43 ký tự, `util.ts:8–10`) trả **một lần** trong
  `pair.granted.deviceSecret` (`:1100–1107`); Gate chỉ giữ băm.
- **HTTP dùng danh tính thiết bị — chỉ hai tuyến**, cùng một khối nhận dạng lặp hai lần:
  `/v1/device/push` (`:1227–1260`, mật khẩu ở **body** `:1231–1234`) và `/v1/device/sshkey`
  (`:1314–1352`, `?device=` + header `x-herdgate-secret` `:1319–1323`). Còn lại là token chủ:
  `/v1/devices` `:1264–1290`, `/v1/device/revoke` `:1292–1311`, admin `:1355–1370`, ghi của chủ
  `ownerWrite` `:1372–1391`; token chủ đọc ở `accountByAuth` (`:1139–1145`, `authorization: Bearer`).
- **Trần sẵn có để mượn**: `strike`/`blocked` (`:397–412`), `pruneBudget` (`util.ts:62–68`, `FAILS_MAX`
  4.096 `:382`), mint code 10 lượt/10 phút mỗi khoá khách (`:415–424`), trần code chờ 256 (`:212`), log
  từ chối có ngân sách (`:172–206`), `EventRing` 300 dòng (`:148`), mọi câu JSON `cache-control: no-store`
  (`:1134–1137`).
- **State**: một file JSON `v: 1` (`stores.ts:58–61`), ghi tmp+rename mode 0600 (`:117–120`).
  `DeviceRecord` (`:37–55`): `id`, `roomId`, `accountId`, `name`, `scope`, `created`, `secretHash?`,
  `push?`, `sshKeys?` (tối đa 5, `:51`, `:213`), `seen?`. Thu hồi = xoá record (`:232–237`) + `kickDevice`
  (`gateway.ts:462–470`, đóng WS và SSH).
- **Chân SSH** (`src/cloud/sshd.ts` 594 dòng): tên người dùng = id thiết bị; `password` = **chính mật khẩu
  thiết bị** (`sshd.ts:8`, `:297` cùng `deviceByCredentials`); `publickey` = khoá trong `sshKeys`
  (`:271–291`). Vậy một `deviceSecret` hôm nay có **ba vai**: hello WS, header/body HTTP, mật khẩu SSH.

### 1.2 PWA (`src/web/app.js` 3.724 dòng, `index.html` 112 dòng)

- `localStorage`: `herdgate.token` (token chủ), `herdgate.cloud`, `herdgate.device`,
  `herdgate.deviceSecret` (`app.js:17–20`); ghép theo phòng `herdgate.roomPairs` → `{id, secret, scope}`
  (`:21–33`, lưu `:2702`, `:3388–3389`). Một trình duyệt = **một thiết bị mỗi phòng**.
- Hello `:2638–2640`. **Hàng rào ít ai để ý**: `connect()` dừng ngay khi không có token chủ (`:2623`
  `if (!state.token || state.ws) return;`) — thiết bị đã ghép vẫn phải cầm token chủ mới mở được socket.
- Ghép: form `pair-form` (`index.html:67–71`, `app.js:3342–3395`) mở socket thứ hai bằng `accountToken`,
  `pair.begin`, nhận `pair.granted`, rồi nối lại bằng danh tính thiết bị (`selectRoom` `:2593–2605`).
- HTTP bằng danh tính thiết bị: `x-herdgate-secret` cho `/v1/device/sshkey` của chính mình (`:2144`);
  mật khẩu ở body cho `/v1/device/push` (`:3051`). "Đã ghép" = có `deviceId` + `deviceSecret`
  (`:2052`, `:3027–3029`, `:3071`).
- Mật khẩu hiển thị cho app Herdr Mobile: "Show this device's key" (`:2088–2097`, nhãn `aria-label="device key"`).
- **"Khoá trên điện thoại" hôm nay** chỉ là khoá **SSH dán vào** từ máy khác (`:2102–2141`) và danh tính
  E2E Noise_XX (`e2e.js`, P-256 ECDH) — khoá riêng **có export**, JWK nằm trong `localStorage`
  (`app.js:45–58`, `herdgate.e2ekey`). WebCrypto đã dùng ở `e2e.js:76–105` (ECDH, HMAC, SHA-256,
  AES-GCM); chưa có ES256, chưa có IndexedDB (`grep indexedDB src/web` = 0 dòng).
- CSP `src/cloud/static.ts:36–39`: `default-src 'self'; script-src 'self'; connect-src 'self' ws: wss:` —
  không chặn WebCrypto/IndexedDB. `crypto.subtle` cần **secure context** (HTTPS sau cloudflared, hoặc
  loopback).
- Harness test PWA là `vm.runInNewContext` **không có** `crypto`, `indexedDB`, `WebSocket`,
  `structuredClone` [Đ: `runInNewContext("typeof crypto")` → `"undefined"`]; `/e2e.js` được stub
  (`test/web-pairing.test.ts:84–97`).

### 1.3 Client đang gửi `deviceSecret` — đúng chỗ, không sửa trong G2

| Client | Gửi ở đâu | Trong G2 |
|---|---|---|
| PWA | `app.js:2638–2640` (WS), `:2144` (header), `:3051` (body) | đổi ở G2-2, G2-3 |
| Herdview | hello `herdview/src/lib/client/cloudCredentials.ts:36`; ghép bằng token chủ `cloudPairing.ts:52`, `:94–97`; mật khẩu cất localStorage `cloudCredentials.ts:41–47` | chưa đổi |
| CLI | `bin/herdgate.mjs:553–560`: `pair.begin` bằng token chủ rồi `POST /v1/device/sshkey` với mật khẩu ở body | chưa đổi |
| plugin mirror | `plugin/mirror/server/index.mjs:64`, `:221`, `:391`, `:423` (hello), `:121` (ghi config) | chưa đổi |
| app Herdr Mobile (native) | chân SSH: mật khẩu = `deviceSecret` hoặc publickey đã đăng ký (`sshd.ts:271–297`) | chưa đổi |

### 1.4 Hiệu chỉnh danh sách của brief

- `plugin/loop/server/audit.mjs:36` **không gửi** `deviceSecret`: đó là regex *chặn commit* secret
  (`DEVICE_SECRET_RE`), không phải client.
- `experiments/pi-worker/mcp.mjs:33,66`, `experiments/pi-worker/remote.mjs:38`,
  `experiments/pi-receipt/query.mjs:51` có gửi, nhưng là script thử nghiệm, không phát hành.
- **Đụng tên**: "device key" trong mã và log hôm nay = **mật khẩu** thiết bị (`gateway.ts:988`,
  `app.js:2096`, chú thích `test/ssh.test.ts:10`, `:242`); "keys" trong roster/admin = khoá **SSH**
  (`gateway.ts:499`, `:1288`, `admin.js:242`). Cơ chế mới dùng từ riêng: **khoá đăng nhập**, trường
  `signKeys`, log `connected by key`.
- `src/protocol/device.ts` (90 dòng) chỉ là file kiểu tài liệu, không file nào import [Đ: grep]; đầu file
  còn nói "Per-device secrets … are on the roadmap" trong khi `:72` đã có `deviceSecret`.

## 2. Hình dữ liệu [T]

### 2.1 Trên Gate — `DeviceRecord.signKeys?`

```ts
/** Khoá công khai trình duyệt tự tạo để đăng nhập (G2). Khoá riêng không bao giờ rời trình duyệt. */
interface SignKeyRecord {
  kid: string;                     // "k_" + 12 hex đầu của sha256("EC.P-256." + x + "." + y)
  alg: "ES256";
  pub: { kty: "EC"; crv: "P-256"; x: string; y: string }; // đúng 4 trường; x, y base64url 43 ký tự
  name?: string;                   // cleanName(tên trình duyệt), ≤ 64
  at: string;                      // ISO, lúc gắn
  lastUsedAt?: string;             // ISO, lần đăng nhập bằng khoá này gần nhất
}
signKeys?: SignKeyRecord[];        // tối đa 3 mỗi thiết bị; trùng kid = một
```

- **Tên `signKeys`, không `keys`**: tránh nhầm với `sshKeys` và với cột `keys` (số khoá SSH) đã có trong
  `/v1/devices` và overview (`gateway.ts:499`, `:1288`).
- `kid` **suy từ nội dung khoá**: Gate tính lại, khác thì từ chối (`kid-mismatch`); xoay khoá = kid mới.
  Một trình duyệt **một cặp khoá**, đăng lên **mỗi record thiết bị** của nó (mỗi phòng một record) — tiền
  lệ: "The same public key may serve several devices … each device stays independently revocable"
  (`bin/herdgate.mjs:530–531`).
- Tương thích file state: trường tuỳ chọn → Gate cũ đọc được file mới (bỏ qua; giữ nguyên khi ghi lại vì
  ghi nguyên đối tượng); Gate mới đọc được file cũ. **Rollback**: thiết bị `key-only` (không còn
  `secretHash`) không đăng nhập được trên Gate cũ → phải ghép lại (ghi DEPLOY.md ở G2-4).
- Hàm mới trong `stores.ts`: `deviceSignKey(id, kid)`, `addDeviceSignKey(id, rec)`,
  `removeDeviceSignKey(id, kid)`, `dropDeviceSecret(id)`; `addDevice(room, name, scope, {signKey?})` nhận
  khoá sẵn khi ghép bằng điện thoại (G2-3).

### 2.2 Ba trạng thái danh tính của một thiết bị

| Trạng thái | `secretHash` | `signKeys` | WS hello | HTTP | SSH |
|---|---|---|---|---|---|
| `password` (hôm nay) | có | — | mật khẩu | mật khẩu | mật khẩu hoặc publickey |
| `password+key` (sau khi gắn khoá — **mặc định**) | có | 1–3 | mật khẩu **hoặc** khoá | mật khẩu **hoặc** khoá | mật khẩu hoặc publickey |
| `key-only` (người dùng/chủ chọn) | **xoá** | 1–3 | **chỉ khoá** | **chỉ khoá** | **chỉ publickey** (`stores.ts:203` trả null khi không có băm) |

Sang `key-only` chỉ khi đã có ≥ 1 khoá, và **một chiều** (muốn có lại mật khẩu phải ghép lại). UI bắt buộc
cảnh báo: `key-only` tắt đường mật khẩu SSH của thiết bị đó — app Herdr Mobile phải dùng publickey đã đăng
ký (đã là đường khuyến nghị: `DEPLOY.md:231–233`).

### 2.3 Trên trình duyệt

- Một cặp ECDSA P-256, `generateKey({name:"ECDSA", namedCurve:"P-256"}, false, ["sign"])` [Đ: Node từ chối
  export khoá không export — `InvalidAccessException`]; lưu `CryptoKey` trong IndexedDB (structured clone
  giữ `extractable=false` [T]); khoá = endpoint của Gate. Không JWK riêng, không localStorage.
- Khoá công khai: JWK **đúng 4 trường** `kty, crv, x, y` (bỏ `d`, `key_ops`, `ext` — import một JWK còn
  `key_ops:["sign"]` với usage `verify` bị `DataError` [Đ]).
- **Không dùng lại** danh tính E2E (`herdgate.e2ekey`): nó export được và nằm trong localStorage.

## 3. Các luồng [T — thiết kế đề xuất; mọi `file:dòng` là [Đ]]

Ký hiệu: **D** trình duyệt, **G** Gate, **H** host (agent), **P** điện thoại đã có khoá. Khung vẫn là
envelope `{v:1, t, …}` (`envelope.ts:71–74` — `t` là chuỗi tự do nên **không cần đổi envelope**).

### 3.0 Bản ghi được ký (chung mọi luồng) — đã thử trên Node [Đ]

```
authInput(fields) = UTF8("herdgate.auth.v1") ‖ u32be(số trường) ‖ Σ ( u32be(byteLength(UTF8(f))) ‖ UTF8(f) )
sig               = base64url(ECDSA-P256-SHA256(authInput))     // 64 byte r‖s (IEEE P1363), 86 ký tự
```

- Trường đầu luôn là **mục đích** (tách miền): `device.hello`, `pair.propose`, `key.add`, `device.http`,
  `pair.approve`. Chữ ký của mục đích này không xác minh được cho mục đích khác [Đ].
- Độ dài mỗi trường ghi rõ → `["ab","c"]` ≠ `["a","bc"]` [Đ]; tên có dấu, có ký tự lạ không làm lệch.
- Trong bản ghi **không bao giờ** có khoá riêng, mật khẩu, token — chỉ id, thử thách, mục đích.
- **Vectơ chuẩn** (khoá chỉ dùng trong test — công khai vì là fixture):

```
privJwk (test) = {"kty":"EC","crv":"P-256","x":"64Fu3Bc8rCGh6MRBoNNLibMgzKyMeWsvwWgzNfuEiKw","y":"AEFjkHrUoK-efiQ2R7MOWGenjrQmDzBiQmtCuzzM7Yg","d":"-oKnfT16k4fQHsH9mFsQMXnWNYCCfpZDmzSudBk75A8"}
pubJwk         = {"kty":"EC","crv":"P-256","x":"64Fu3Bc8rCGh6MRBoNNLibMgzKyMeWsvwWgzNfuEiKw","y":"AEFjkHrUoK-efiQ2R7MOWGenjrQmDzBiQmtCuzzM7Yg"}
kid            = k_d9763cbaaaaf
fields         = ["device.hello","d_0a1b2c3d","k_d9763cbaaaaf","c_0011223344556677","AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"]
input          = 137 byte; sha256 = 649256b0c79168692b0287cba8d5805ef099992165af66936aa8f134d7e5e20c
sig            = THtbwelofk-ZfrUMN4oUaYyvalzx5jCi4_5ZvTDh4IciLfgpYCvDNcLnf8ocp8ZV4uObXv3I7scwvfIk485Tug
```

Hai bản triển khai (Gate `src/cloud/keys.ts`, PWA `src/web/devicekey.js`) đều phải xác minh được vectơ này
và từ chối khi đổi một ký tự của bất kỳ trường nào (một test mỗi bên, cùng hằng). PWA không import được từ
`src/protocol/` (không được phục vụ) nên hai bản + vectơ chung, như cách `e2e.js` được giữ đồng bộ
(`test/e2e-crypto.test.ts:26–33`).

### 3.1 Kho thử thách (Gate, chỉ RAM)

`Map<challengeId, {deviceId, kid, channel:"ws"|"http", challenge: Buffer(32), at, expiresAt}>`;
`challengeId = "c_" + 16 hex` (8 byte ngẫu nhiên), `challenge` = 32 byte base64url (43 ký tự).

- **Dùng một lần**: xoá ở lần kiểm đầu tiên, kể cả khi sai.
- **Hết hạn 30 s** (`cfg.keyChallengeTtlMs`, mặc định 30.000 — khe test như `helloTimeoutMs`, `gateway.ts:115`).
- Trần: **8 đang chờ mỗi (thiết bị, IP người hỏi)**, **4.096 toàn cục** (`pruneBudget`, `util.ts:62–68`); vượt → lỗi
  `busy`, không tạo. Đếm theo cả IP (Cha sửa 18:45): trần "mỗi thiết bị" cho một địa chỉ ngoài giữ kín 8 chỗ của
  thiết bị thật — khoá đăng nhập của thiết bị đó 30 s mỗi lượt, lặp lại mãi, chỉ cần biết id thiết bị và kid.

### 3a. Gắn khoá cho thiết bị đã ghép — trên socket **đã xác thực là thiết bị** (mật khẩu hoặc khoá)

```
D → G  {t:"key.challenge", kid}
G → D  {t:"key.challenge", challengeId, challenge, alg:"ES256", expiresMs:30000}    // buộc conn.device.id + kid
D → G  {t:"key.add", key:{kid, alg:"ES256", pub:{kty,crv,x,y}}, name, challengeId, sig}
       sig = ký(["key.add", deviceId, kid, challengeId, challenge])
G → D  {t:"key.added", kid, keys:[{kid, name, at}]}   |   {t:"error", code, message}
```

- Gate kiểm theo thứ tự — lỗi hình dạng trước, **không** đốt thử thách, không `strike` (lỗi của client,
  không phải tấn công): `alg` khác `ES256` → `unsupported-alg`; hình dạng `pub` → `bad-key`; `kid` khác băm
  của `pub` → `kid-mismatch`; đủ 3 khoá và kid chưa có → `too-many-keys`. Rồi mới **lấy thử thách ra**
  (một lần): không có, hết hạn, hoặc không đúng (thiết bị, kid, kênh `ws`) → `unknown challenge` +
  `strike(ip)`; cuối cùng chữ ký bằng **chính `pub`** (sai → `bad-proof` + `strike(ip)`). kid đã có và chữ
  ký đúng → `key.added` (idempotent). **kid đã có mà `pub` khác** (va chạm 48 bit) → `kid-collision`, không lưu,
  không strike (Cha sửa 18:45).
- Chứng minh sở hữu **bằng chính khoá mới** trước khi lưu — không thể làm hỏng thiết bị bằng một khoá sai.
- Socket chủ (token) không gọi được (`error device-only`); socket chưa hello → như lệnh khác, `bad hello`.

### 3b. Hello bằng khoá trên `/v1/device/ws`

```
D → G  {t:"hello", device:"d_…", kid:"k_…", resume?}
G → D  {t:"hello.challenge", challengeId, challenge, alg:"ES256", expiresMs:30000}
D → G  {t:"hello.prove", challengeId, sig}     sig = ký(["device.hello", device, kid, challengeId, challenge])
G → D  {t:"hello", … như hiện tại (:992–1051)}   conn.viaKey = true, conn.kid = kid
```

- Có cả `deviceSecret` và `kid` → đi đường mật khẩu của hôm nay (mật khẩu trước, khoá sau). Không có
  record/khoá → `strike` + đóng 4001 `unknown device key` (như mật khẩu sai `:963–966`).
- Chữ ký sai → đóng 4001 `bad proof`; thử thách lạ/hết hạn/đã dùng → đóng 4001 `unknown challenge`; cả ba
  đều `strike(ip)`. Trước khi xong, tin nhắn nào khác `hello.prove` → `bad hello` (`:946–950`).
- **Cùng bộ đếm giờ hello 10 s** (`:925–930`): hai bước phải xong trong đó. `resume` G nhớ từ tin hello
  đầu, D không gửi lại.
- Sau đó đi tiếp **nguyên xi** đường hiện có (resume, roster, `pushRoomUpdate` `:1052`). Log:
  `device <id> (<tài khoản>) connected by key <kid>`.
- **Hello thứ ba — trình duyệt chưa ghép** (cho §3d): `{t:"hello", kid, pub, name}` → G trả
  `hello.challenge` (buộc `deviceId = ""`) → `hello.prove` ký `["pair.propose", kid, challengeId, challenge]`
  → `{t:"hello", session, device:null, agents:[], proposer:true}`. Kết nối này **không vào `deviceConns`**
  (`pushRoster` `:543–544` đọc `c.account.id` của mọi kết nối) mà vào `proposers` riêng; chỉ gửi được `pair.propose`,
  `ping`; phải đề nghị trong 60 s; trần 2 mỗi khoá khách, 256 toàn cục. (Làm ở G2-3 cùng §3d.)

### 3c. HTTP — so hai phương án trên mã hiện có, rồi khuyến nghị

Mã hiện có: nhận dạng lặp ở `gateway.ts:1231–1239` và `:1319–1329`; `accountByAuth` `:1139–1145`; chỉ hai
tuyến; `readJsonBody` vứt byte thô nên không băm body được (`util.ts:42–55`).

| | **A. Vé HTTP ngắn hạn** (cấp sau hello bằng khoá) | **B. Thử thách–ký hai bước cho mỗi yêu cầu** |
|---|---|---|
| Vòng lặp | 1 | 2 (`GET /v1/auth/challenge` rồi yêu cầu) |
| Vật liệu trên trình duyệt | một **bearer** ngẫu nhiên trong JS (≤ 60 phút) | không gì ngoài khoá không export |
| Trạng thái Gate | bản đồ vé + vòng đời (ngắt socket, thu hồi, đổi scope, hết hạn) | cùng kho thử thách của §3a/§3b |
| Mã phải chạm | 2 tuyến + hello + bản đồ vé + 3 đường thu hồi | 1 helper nhận dạng chung + 1 tuyến mới |
| Rủi ro chính | lộ vé trong phiên XSS → dùng được tới khi hết hạn | trễ 1 vòng lặp cho việc hiếm |
| Trên mã hiện có | tách `deviceByCredentials` khỏi `:1234`, `:1323` | thay hai khối lặp bằng một helper |

**Khuyến nghị: B.** Hai tuyến này hiếm (đăng ký push mỗi lần mở app `app.js:3026–3051`; quản lý khoá SSH
thỉnh thoảng) nên thêm một vòng lặp không đáng kể, còn việc không cầm bearer nào trên trình duyệt là đúng
lời hứa của hướng này. Nếu Cha chọn A: phải đưa vòng đời vé vào `kickDevice` `:462–470`,
`/v1/device/revoke` `:1304`, `/v1/device/scope` `:1473–1489` và `close` của socket.

**B trên dây:**

- `GET /v1/auth/challenge?device=<id>&kid=<kid>` → 200
  `{challengeId, challenge, alg:"ES256", expiresMs:30000}` (`no-store`; 429 khi `blocked`; 404
  `no such device key` **và `strike(ip)`** khi không có cặp (device, kid) — ngăn dò cặp, như mật khẩu sai;
  trần như §3.1, đếm theo (thiết bị, IP người hỏi); `channel:"http"`.
- Yêu cầu xác thực mang `x-herdgate-key: <kid>`, `x-herdgate-challenge: <challengeId>`,
  `x-herdgate-signature: <sig>`; id thiết bị ở nơi nó đang ở (`?device=` cho GET sshkey, body cho POST).
  `sig` ký `["device.http", device, kid, challengeId, challenge, METHOD, path]` (`path = url.pathname`).
- `/v1/device/push` và `/v1/device/sshkey`: **ba nhánh** nhận dạng theo thứ tự — mật khẩu (như hôm nay) →
  chữ ký → token chủ. Sai chữ ký → `strike(ip)` + 401 `{error:"bad key proof"}`.

### 3d. Ghép trình duyệt mới bằng điện thoại

```
D (chưa ghép, đã chứng minh khoá ở §3b) → G  {t:"pair.propose", roomId, name, scope}
G → D   {t:"pair.offered", offerId, code, expiresAt}
G → P   {t:"pair.offer", offerId, code, roomId, roomName, name, scope, kid}   // mọi thiết bị `act` của phòng ĐANG KẾT NỐI
P → G   {t:"pair.approve", offerId, code, kid, sig}     // kid: khoá ĐÃ ĐĂNG KÝ trên record của P; code: mã người dùng gõ
P → G   {t:"pair.deny", offerId}
G → D   {t:"pair.granted", device:{id, name, scope, roomId}, deviceSecret, key:{kid}}    // có mật khẩu như mọi lần ghép → password+key (Cha quyết 18:45)
G → P   {t:"pair.result", offerId, ok:true, deviceId}  |  {t:"pair.refused", offerId, reason}
G → D   {t:"pair.denied", reason}
```

- Đề nghị: `offerId = "po_" + 8 hex` (`randomId`), `code = randomCode(8)` (bảng không chữ nhầm,
  `util.ts:21–26`), hiển thị `ABCD-EFGH`, so sau chuẩn hoá (viết hoa, bỏ gạch); tối đa **256 đang chờ**
  (`cfg.maxPendingOffers`), hết hạn **5 phút** (`cfg.pairOfferTtlMs`); một socket đề nghị một đề nghị; 5
  đề nghị mỗi khoá khách trong 10 phút (mượn `MINT_PER_KEY` `:415–424`).
- Chữ ký của P trên
  `["pair.approve", approverDeviceId, approverKid, offerId, code, roomId, scope, name, pubCanonical]`,
  `pubCanonical = "EC.P-256." + x + "." + y` (khoá của D). Gate xác minh bằng `signKeys` của record P —
  **không phụ thuộc** P nối bằng mật khẩu hay khoá; không cần thử thách riêng vì `offerId` dùng một lần.
- **`act` vẫn hỏi host như hôm nay**: P duyệt xong, nếu `scope === "act"` G gửi `pair.request` lên H
  (`:1113–1124`) và chờ `pair.response` (P có thể nhận `pair.pending {offerId}` trong lúc chờ — tuỳ
  chọn); `read` cấp ngay (`:1111`). P nhận `pair.result {ok:true}` chỉ khi thiết bị đã thật sự được tạo.
  Duyệt bằng điện thoại **chỉ thay token chủ**, không nới thêm.
- Chỉ thiết bị `act` **của đúng phòng đó** nhận `pair.offer`; `read` hoặc khác phòng không nhận.

| Tình huống | G trả |
|---|---|
| socket thường gửi `pair.propose` | `error not-paired` (như `:1059`) |
| phòng không tồn tại | `error no-such-room` |
| vượt trần đề nghị | `error busy` |
| `kid` không thuộc record của P | `pair.refused {reason:"key not registered"}` |
| P là `read` hoặc khác phòng (gửi dù không nhận đề nghị) | `pair.refused {reason:"act scope required"}` |
| mã sai | `pair.refused {reason:"code mismatch"}` |
| chữ ký sai | `pair.refused {reason:"bad proof"}` + `strike` |
| đề nghị không còn / hết hạn | `pair.refused {reason:"no such offer"}`; D nhận `pair.denied {reason:"offer expired"}` |
| H từ chối / không trả lời | D: `pair.denied {reason}` như hôm nay (`:1113–1120`); P: `pair.result {ok:false, reason}` |
| P từ chối | D: `pair.denied {reason:"denied on the phone"}`; P không cần trả lời |
| D ngắt socket trước khi xong | đề nghị huỷ (như `cancelPairs` `:241–245`); P nếu đang duyệt nhận `pair.refused {reason:"proposer gone"}` |

**Cha sửa 07/12 00:40 (brief `briefs/G2-3a-gate-pair-phone.md`):** (a) `pair.offer` tới P **không mang `code`** — mã phải
đọc trên màn hình D rồi gõ trên P; (b) `pair.offered` thêm `approvers` (số `act` đang nối) để PWA nói "chưa có điện thoại
trực tuyến"; (c) đề nghị còn sống cũng được giao cho thiết bị `act` của phòng đó nối vào sau (trong `admit`); (d) sau
`pair.granted` Gate đóng socket đề nghị (1000 `paired`) — trình duyệt nối lại bằng hello thiết bị.

**Cha sửa 07/12 01:15 (nghiệm thu G2-3a, `a8802936`):** (e) **trần theo địa chỉ** — khoá là miễn phí nên trần theo kid không
giữ được trần toàn cục: một địa chỉ được tối đa 4 socket đề nghị (đang chứng minh hoặc đã chứng minh) và 2 offer đang mở;
vượt → 4001/`error busy`, không strike, không block (`PROPOSERS_PER_IP`, `OFFERS_PER_IP`). (f) `pair.offer` có thêm `pub`
(4 trường JWK của khoá trình duyệt, công khai, chỉ tới socket `act` đã xác thực): chữ ký duyệt ràng buộc `pubCanonical` mà
`kid` chỉ là băm của `pub`. (g) 5 đề nghị/kid/10 phút đếm **khi offer được tạo** (như `mints`). (h) khe thử `cfg.pairAnswerMs`
(mặc định `PAIR_ANSWER_MS`). (i) `name` trong hello thứ ba không dùng — tên lấy từ `pair.propose` qua `cleanName`. (j) hai điện
thoại duyệt trong cùng một nhịp: một thiết bị, người đến sau nghe `no such offer`. (k) điện thoại bị thu hồi **sau** khi chữ ký
được xác (host còn đang cân nhắc): phê duyệt vẫn đứng, thiết bị vẫn sinh ra (worker quyết, ghi ở tên test).

**Cha sửa 07/12 02:55 (nghiệm thu G2-3b, `3b04c185`):** (l) đồng hồ phía trình duyệt đề nghị theo `expiresAt` của Gate (5 phút, `pairOfferTtlMs`) — brief G2-3b ghi "70 s" là sai của Cha: trần 70 s chỉ còn cho đoạn bắt tay (hello → chứng minh → đề nghị); qua hạn mà đã có điện thoại duyệt cho `act` thì trình duyệt chờ câu trả lời của host (tối đa `PAIR_ANSWER_MS`) dưới một trần bảo vệ 70 s. (m) tên đề nghị: Gate từ chối tên > 64 ký tự hoặc chứa ký tự điều khiển/định dạng (`cleanName` → `error bad-message pair.propose.name`) — PWA cắt 64 rồi bỏ `\p{C}` trước khi gửi. (n) `proposer` là mã `error` của Gate (`fail(ws, "proposer")`), không phải lý do đóng; lý do đóng một socket đề nghị có thể gặp: `busy`, `bad hello`, `bad proof`, `unknown challenge`, `no proposal`, `hello timeout`; lỗi `pair.propose`: `no-such-room`, `bad-message`, `unsupported`, `busy`.

**Cha bổ sung 07/12 04:14 (nghiệm thu G2-4, `287afc40`):** (o) **công tắc khẩn cấp** `HERDGATE_DEVICE_KEYS` — biến môi trường của `herdgate cloud serve` (`src/cloud/main.ts:70–76`, `:140`): đúng `"0"` → `deviceKeys: false`: hello bằng khoá và socket đề nghị ghép là `bad hello` (đóng 4001), `key.challenge`/`key.add` trả `error unsupported`, `/v1/auth/challenge` là 404; mật khẩu và token chủ đi lại như cũ; thiết bị `key-only` không vào được trong lúc tắt. Không đặt hoặc giá trị khác → bật (mặc định); giá trị khác `"0"` được Gate nói ra trong log (`… is not "0" — device sign-in keys stay ON`). Trước bổ sung này `cfg.deviceKeys` chỉ đặt được bằng code (`gateway.ts:128`, `:513`) — một Gate triển khai không có cách tắt từ ngoài, trái ý "kill-switch" của hợp đồng. (p) **trang `/admin`**: cột *Danh tính* đọc từ bản ghi (`keyOnly`, `signKeys` của `/v1/admin/overview`): `mật khẩu` · `mật khẩu + khoá` · `chỉ khoá`; nút **Khoá đăng nhập (n)** mở panel liệt kê `kid`, tên, ngày tạo, lần dùng cuối; **Quên** → `confirm` → `DELETE /v1/device/signkey {device, kid}` — Gate trả 409 `last credential` thì panel ghi «…» chỉ còn cách vào này — thu hồi thiết bị thay vì quên khoá. (không toast, khoá giữ nguyên); mọi từ chối khác là toast; **Key (n)** trên cùng hàng là khoá SSH — hai nút không liên quan.

### 3e. Thu hồi, mất khoá, xoay khoá

- **Thu hồi** = xoá record (`removeDevice` `:232–237`) → khoá đi theo; `kickDevice` đóng WS + SSH
  (`:462–470`). Không việc gì thêm.
- **Trình duyệt mất IndexedDB** (xoá dữ liệu trang, chế độ riêng): không chứng minh được → Settings nói
  "trình duyệt này không có khoá" → phải ghép lại (token chủ, hoặc §3d); record cũ chủ thu hồi (khoá công
  khai còn sót vô hại vì không có khoá riêng).
- **Xoay khoá — hai kết nối** (luật §4.8): nối bằng danh tính cũ → `key.add` khoá mới → ngắt → nối lại bằng
  **khoá mới** (hello §3b) → `key.remove {kid}` khoá cũ, hoặc `secret.drop` sang `key-only`.
- **Chủ**: `DELETE /v1/device/signkey` body `{device, kid}` (token chủ; 409 `last credential` nếu đó là
  danh tính cuối cùng — hãy thu hồi thiết bị); overview và `/v1/devices` thêm `signKeys` và `keyOnly`;
  trang quản trị hiện "Khoá đăng nhập (n)" (G2-4).

## 4. Luật

1. **Thuật toán** chỉ `ES256`; khác → `unsupported-alg`. Ed25519 trong WebCrypto mới Baseline 2025-05-29
   (Chrome 137, Firefox 129 — MDN/caniuse [T, nguồn web]) → chưa đủ nền tảng cho máy cũ.
2. **Khoá riêng không bao giờ rời thiết bị**: `extractable=false` [Đ Node], IndexedDB [T]; không dùng lại
   danh tính E2E.
3. **Bản ghi được ký** không chứa khoá riêng, mật khẩu, token. Không `console.*` giá trị; không giá trị nào
   lên URL (thử thách, chữ ký đi bằng body hoặc header; `?device=`/`?kid=` là id công khai).
4. **Thử thách** dùng một lần, 30 s, buộc (thiết bị, kid, kênh); chữ ký sai hay thử thách lạ = `strike`
   (5 → chặn 60 s, như hello sai hôm nay). Đề nghị ghép dùng một lần.
5. **Đồng hồ**: bản ghi ký không mang dấu thời gian của client; Gate chỉ dùng đồng hồ của mình → không có
   lệch giờ.
6. **Trần**: 3 khoá/thiết bị; thử thách §3.1; đề nghị §3d; socket đề nghị §3b. Khe tắt khẩn cấp:
   `cfg.deviceKeys !== false` (mặc định bật).
7. **Log** (qua `log()`/`refuse()`, có ngân sách): `device <id> attached key <kid> (<name>)`,
   `device <id> removed key <kid>`, `device <id> connected by key <kid>`,
   `device <id> dropped its secret (key-only)`,
   `pair offer <offerId> room <roomId> (<name>, <scope>, key <kid>) by <ip>`,
   `pair offer <offerId> approved by device <approver> → device <newId>`,
   `device <approver> refused offer <offerId> (<reason>)`, `refused device <ip> bad proof`.
   Không bao giờ ghi giá trị thử thách, chữ ký, mã ghép, mật khẩu. Sửa luôn dòng `:988`:
   `", device key"` → `", device secret"` (không test nào so dòng này [Đ: grep]).
8. **Xoay khoá ở hai kết nối; không bao giờ về không**: một kết nối đã `key.add` thì không được `key.remove`
   hay `secret.drop` (`error rotate-on-a-new-connection`); `key.remove` khoá cuối khi không còn mật khẩu →
   `last-credential`; `secret.drop` khi chưa có khoá → `key-required`. Luật này chặn lỡ tay trong **một** phiên;
   kẻ mở được hai kết nối vẫn xoay được — không phải hàng rào (Cha ghi rõ 18:45).
9. **Nói thẳng giới hạn**: khoá không export chặn **chộp đi dùng nơi khác**, không chặn script cùng origin
   dùng khoá ngay trong phiên XSS. Hệ quả: script xấu có thể `key.add` khoá của nó (ghi log, hiện ở admin),
   nhưng luật 8 khiến nó không bỏ được danh tính còn lại trong cùng phiên. Thông báo "khoá mới" cho thiết bị
   `act` khác của phòng là tuỳ chọn ở G2-3.
10. **Chữ ký HTTP không phủ body** (Cha ghi 18:45): `device.http` ký METHOD + path + thử thách; nội dung body
   dựa vào TLS. Script cùng origin ký được mọi thứ nên băm body không thêm gì — ghi là giới hạn, không phải quên.

## 5. Tương thích & chuyển tiếp

- Đường mật khẩu/token **giữ nguyên**: hello `:952–985`, hai tuyến HTTP, SSH, ghép bằng token chủ. Không
  client nào phải đổi để tiếp tục chạy. Thiết bị `key-only` là lựa chọn tường minh.
- Thứ tự: G2-1 Gate (§2, §3a, §3b hello bằng khoá, §3c, §3e, luật) → G2-2 PWA (khoá, IndexedDB, hello,
  HTTP, Settings, xoay, `key-only`) → G2-3 ghép bằng điện thoại (Gate: hello thứ ba của §3b + §3d; PWA hai
  phía) → G2-4 tài liệu + trang quản trị.

| Client | Cần đổi gì | Khi nào |
|---|---|---|
| PWA `app.js` | `connect()` bỏ rào token (`:2623`) khi có khoá; hello `:2638–2640`; "đã ghép" `:2052`, `:3027–3029`, `:3071`; HTTP `:2144`, `:3051`; form ghép `:3342–3395` (thêm đường đề nghị); Settings `index.html:82–99` | G2-2, G2-3 |
| PWA test | `test/npm-pack-boot.test.ts:32` (danh sách shell), `test/web-admin.test.ts:191` (tài sản) thêm `/devicekey.js`; harness vm stub `crypto`/`indexedDB` | G2-2 |
| Herdview | hello `cloudCredentials.ts:36`; ghép `cloudPairing.ts:52` | sau G2 |
| CLI | `bin/herdgate.mjs:553–560` | sau G2 |
| app Herdr Mobile | không đổi (SSH mật khẩu/publickey); lưu ý `key-only` | — |
| plugin mirror | không đổi | — |

## 6. Kế hoạch test

**Gate (G2-1, `test/keys.test.ts` + `test/device-key.test.ts`)**: vectơ §3.0 xác minh và từ chối khi đổi
mỗi trường; `kid` đúng/sai; import JWK thừa `key_ops` bị từ chối. `key.challenge`/`key.add`: đúng; chữ ký
sai (`bad-proof` + strike); thử thách lặp (lần hai `unknown challenge`); hết hạn (`keyChallengeTtlMs`);
đủ 3 khoá; `device-only` trên socket chủ. Hello bằng khoá: đúng; sai khoá; phát lại `hello.prove`;
`password+key` nhận cả hai; `key-only` từ chối mật khẩu (4001 `unknown device credentials`); log có
`connected by key <kid>`. HTTP: `GET /v1/auth/challenge`; `/v1/device/sshkey` GET và `/v1/device/push`
POST bằng chữ ký; phát lại → 401; 5 lần sai → 429. Xoay: luật hai kết nối; `last-credential`;
`key-required`; thu hồi xoá khoá. Log không chứa bí mật (assert `!log.includes(sig/challenge/secret)`).
**G2-3 thêm**: đề nghị → `pair.offer` tới đúng thiết bị `act` của phòng; duyệt đúng → `pair.granted` **có**
`deviceSecret` (trả một lần, như ghép bằng token chủ); `act` → `pair.request` lên host; `read` duyệt → từ chối; mã sai; khoá sai; hết hạn.

**PWA (G2-2, `test/web-devicekey.test.ts`)**: `devicekey.js` chạy được trong Node (WebCrypto toàn cục,
như `e2e.js`) → ký vectơ, Gate xác minh được (interop thật, không cần trình duyệt); khối IndexedDB và glue
trong `app.js` test qua harness vm với `crypto`/`indexedDB` giả; kiểm tĩnh cũ giữ nguyên
(`test/web.test.ts:127–146` — không `innerHTML`, allowlist `op:`, không token lên URL).

**Giữ nguyên và xanh**: `test/web-pairing.test.ts`, `devices.test.ts`, `ssh*.test.ts`, `push.test.ts`,
`admin-api.test.ts`, `web.test.ts`, `gate-push.test.ts`, `gateway-limits.test.ts`, `gate-state-hygiene.test.ts`.

## 7. Phép đo nền [Đ] (06/12 18:10–18:27, env sạch, mỗi file một lệnh ≤ 300 s)

- Node v22.23.5 (`engines` `>=22`, `package.json:6–8`; bản 0.16.10 `:3`). `globalThis.crypto.subtle` có.
- ES256 trên Node: sinh 3,09 ms; ký 1,08 ms; xác minh 0,46 ms (200 lần: 52,3 ms); SPKI 91 byte;
  chữ ký 64 byte; xác minh bằng khoá SPKI import lại = true; tin nhắn bị sửa = false; khoá khác = false;
  export `pkcs8` khoá không export → `InvalidAccessException`. Ed25519 có trong Node 22 (không dùng).
- `tsc -p tsconfig.cloud.json --noEmit` (như `build:cloud`): **0 lỗi**, 2 s. `npm run check`
  (`tsc -p tsconfig.json`): **239 lỗi ở 40 file** (có sẵn, không là cổng — khớp số trong brief G1).
- Test nền, tất cả exit 0: `devices` 1/1 (1 s); `admin-api` 10/10 (2 s); `gate-push` 9/9 (1 s); `push`
  3/3; `web-pairing` 2/2 (3 s); `gateway-limits` 6/6 (5 s); `gate-state-hygiene` 3/3; `ssh` 7/7 (21 s);
  `web` 12/12 (1 s). Thư mục `test/` có 99 file `*.test.ts`.

## 8. Chưa đo, rủi ro còn, quyết định cần Cha

- **Chưa đo trên trình duyệt thật**: IndexedDB giữ `extractable=false` sau đọc lại, `crypto.subtle` trên
  điện thoại Android/iOS cũ, Firefox chế độ riêng. Đo được ở G2-2 bằng harness Firefox headless có sẵn của
  herdview (không chạy trong lượt này).
- **Chưa đo** toàn bộ `node --test test/*.test.ts` (chỉ 9 file liên quan, §7).
- Rủi ro: điện thoại `act` bị mất có thể duyệt trình duyệt mới (bị giới hạn bởi lời hỏi host với `act`;
  `read` không hỏi) — như quyền của token chủ hôm nay, nhưng thu hồi được theo thiết bị và có log.
  Không có thông báo push cho `pair.offer` khi điện thoại không kết nối (G2-3 có thể thêm `WakeNote`
  `pair`, `gateway.ts:69–73`).
- **Cha đã quyết (18:45)**: (1) `signKeys` — nhận; (2) HTTP theo B — nhận (không vé); (3) thiết bị ghép bằng
  điện thoại sinh ra **`password+key`** (có mật khẩu, trả một lần cho trình duyệt mới) — *đổi* ý worker:
  §2.2 nói `key-only` chỉ khi người dùng/chủ chọn, thì sinh ra `key-only` là ngầm chọn hộ; và thiết bị không mật khẩu
  mất đường SSH cho Herdr Mobile. Thiết bị mới bằng khoá có quyền ngang thiết bị mới bằng mật khẩu nên `key-only`
  không giảm quyền của điện thoại `act` bị mất; (4) luật hai kết nối — nhận, là chặn lỡ tay, không phải hàng rào;
  (5) chỉ thiết bị `act` của đúng phòng nhận `pair.offer` — nhận.
