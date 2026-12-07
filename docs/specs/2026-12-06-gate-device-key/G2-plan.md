# G2 — Kế hoạch lát: khoá trên điện thoại cho web Gate

Worker viết theo hợp đồng `G2-device-key-core.md` (bản đầu 06/12 18:35; Cha rà 18:45) tại HEAD `fe1bbd29`. Hợp đồng đọc
trước; mục § của hợp đồng được dẫn như `§3b`. **[Đ]** = đo ở `G2-device-key-core.md` §7, **[T]** = ước lượng.
G1 (`../2026-12-06-gate-owner-token-web.md`) tạm gác — không lát nào của G2 chạm vào nó.

Thứ tự và lý do: Gate phải hiểu khoá **trước** (G2-1), rồi PWA mới dùng được (G2-2); ghép bằng điện thoại là
một tính năng riêng có cả hai phía (G2-3); tài liệu và trang quản trị đi cuối (G2-4). Mỗi lát để lại hệ thống
chạy được với đường mật khẩu/token cũ — không lát nào bắt client nào phải đổi.

## G2-1 — Gate: khoá, thử thách, hello bằng khoá, HTTP, thêm/xoá khoá (S–M · 1–2 ngày [T])

**Mục tiêu:** một thiết bị đã ghép gắn được khoá; hello `/v1/device/ws` và hai tuyến HTTP nhận chữ ký; xoay
khoá, `key-only`, thu hồi; mọi lần xác thực bằng khoá có log. Hợp đồng: §2, §3.0–§3.1, §3a, §3b, §3c (B),
§3e, §4.

File dự kiến [T]:

| File | Việc | Dòng |
|---|---|---|
| `src/cloud/keys.ts` (mới) | `authInput(fields)`, `kidOf(pub)`, `parseSignKey(unknown)` (đúng 4 trường JWK, x/y 43 ký tự), `verifyProof(pub, fields, sig)` qua `globalThis.crypto.subtle`, `ChallengeStore` (một lần, 30 s, 8/(thiết bị, IP người hỏi), 4.096 toàn cục) | ~110 |
| `src/cloud/stores.ts` | `SignKeyRecord`, `signKeys?`, `deviceSignKey`, `addDeviceSignKey` (tối đa 3, trùng kid = một), `removeDeviceSignKey`, `dropDeviceSecret`; `addDevice(room, name, scope, {signKey?})` | +70 |
| `src/cloud/gateway.ts` | nhánh hello thứ ba trong `attachDevice` (`:945–985`) + `hello.challenge`/`hello.prove` trước `done`; `DeviceConn` thêm `viaKey`, `kid`; `case` mới `key.challenge`, `key.add`, `key.remove`, `secret.drop`; helper `deviceByRequest(req, body)` thay hai khối nhận dạng (`:1231–1239`, `:1319–1329`); tuyến `GET /v1/auth/challenge`; `DELETE /v1/device/signkey`; overview + `/v1/devices` thêm `signKeys`, `keyOnly`; khe `cfg.keyChallengeTtlMs`, `cfg.deviceKeys`; sửa chữ log `:988` | +260 |
| `src/protocol/device.ts` | kiểu tài liệu cho các tin mới; sửa câu "on the roadmap" ở đầu file | +50 |
| `test/keys.test.ts` (mới) | vectơ §3.0; `kidOf`; `parseSignKey` (JWK thừa `key_ops`/thiếu `y` → null); `ChallengeStore`: một lần, hết hạn, trần | ~120 |
| `test/device-key.test.ts` (mới) | §3a: thêm khoá đúng/sai/lặp/hết hạn/đủ 3/`device-only`; §3b: hello đúng, sai khoá, phát lại, `password+key` nhận cả hai, `key-only` từ chối mật khẩu; §3c: `auth/challenge`, sshkey GET + push POST bằng chữ ký, phát lại 401, 5 sai → 429; §3e: luật hai kết nối, `last-credential`, `key-required`, thu hồi; log không bí mật | ~350 |
| `test/admin-api.test.ts` | +1 case: overview có `signKeys`/`keyOnly`; `DELETE /v1/device/signkey` và 409 | +40 |

Cổng [T]: `build:cloud` 0 lỗi (nền 0 [Đ]); `node --test test/keys.test.ts test/device-key.test.ts` xanh;
các file nền không thêm fail: `devices` 1, `admin-api` 10 (+1 mới), `gate-push` 9, `push` 3,
`web-pairing` 2, `gateway-limits` 6, `gate-state-hygiene` 3, `ssh` 7, `web` 12 [Đ nền]; cả bộ
`node --test test/*.test.ts` (≤ 1500 s) không thêm fail. `npm run check` 239 lỗi/40 file chỉ để báo số.

Rủi ro [T]: (1) nối nhầm kết nối chưa ghép vào `deviceConns` → `pushRoster` (`gateway.ts:543–544`) đọc
`c.account.id` null → riêng `proposers` (G2-3). (2) Quên xoá thử thách khi kiểm sai → thử lại vạn lần trên
một thử thách. (3) Đổi hành vi hai tuyến HTTP cũ → test `push`, `gate-push`, `web-pairing` bắt.
(4) `readJsonBody` 4 KiB (`util.ts:42`) đủ cho `key.add` (JWK ~130 byte + chữ ký 86).

## G2-2 — PWA: tạo và gắn khoá, IndexedDB, hello bằng khoá, HTTP, Settings (M · 2–3 ngày [T])

**Mục tiêu:** trình duyệt tự tạo khoá không export, gắn vào từng thiết bị đã ghép, đăng nhập bằng khoá, gọi
HTTP bằng chữ ký; Settings cho biết trạng thái khoá; xoay khoá; chuyển `key-only` (có cảnh báo SSH).

File dự kiến [T]:

| File | Việc | Dòng |
|---|---|---|
| `src/web/devicekey.js` (mới) | hàm thuần chạy được cả trong Node: `authInput`, `kidOf`, `signKeyPair()` (`extractable=false`), `publicJwk`, `prove(key, fields)`; phần IndexedDB tách riêng nhận `indexedDB` qua tham số để harness vm giả được | ~140 |
| `src/web/app.js` | `connect()` (`:2622–2646`): mở socket khi có token **hoặc** khoá; hello ba dạng (`:2638–2640`); `hello.challenge` → `hello.prove`; "đã ghép" (`:2052`, `:3027–3029`, `:3071`) tính cả khoá; `authedFetch()` hai bước cho `/v1/device/sshkey` (`:2144`) và `/v1/device/push` (`:3051`); sau hello bằng mật khẩu: tự `key.challenge` + `key.add` nếu chưa có; Settings: "Khoá đăng nhập của trình duyệt này: có/chưa · đã gắn cho n thiết bị", "Tạo và gắn khoá", "Xoay khoá", "Chỉ dùng khoá" (xác nhận); `forgetToken` (`:3490`) xoá cả IndexedDB khi người dùng chọn | +200 |
| `src/web/index.html`, `app.css` | khối trong hộp Settings (`index.html:82–99`) | +20 |
| `test/web-devicekey.test.ts` (mới) | Node: ký vectơ §3.0 rồi xác minh bằng `src/cloud/keys.ts` (interop thật); vm: gắn khoá sau hello, hello bằng khoá khi không có token, `authedFetch` hai bước, Settings; kiểm tĩnh: không `innerHTML`, không allowlist `op:` mới, không giá trị lên URL (`test/web.test.ts:127–146`) | ~250 |
| `test/npm-pack-boot.test.ts:32`, `test/web-admin.test.ts:191` | thêm `/devicekey.js` vào danh sách shell/tài sản | +2 |

Cổng [T]: `web.test.ts` 12, `web-pairing` 2, `web-admin`, `web-pwa2/3`, `push` 3 không thêm fail; file mới
xanh; `npm pack` boot (`npm-pack-boot.test.ts`) xanh; đo thật trên Firefox headless (harness
`herdview/test/ui/firefox.mjs` — chỉ dùng làm client WebDriver, không chạy test herdview): khoá còn
`extractable=false` sau khi mở lại trang, hello bằng khoá thành công với Gate thật trên loopback — trả
`connected by key` trong log Gate. Đây là phép đo còn thiếu của hợp đồng §8.

Rủi ro [T]: (1) `crypto.subtle` thiếu ở ngữ cảnh không bảo mật (http LAN) → Settings nói rõ, không im lặng.
(2) Chế độ riêng của trình duyệt xoá IndexedDB khi đóng → lần sau phải ghép lại; ghi ở DEPLOY (G2-4).
(3) Khối lượng `app.js` (3.724 dòng) — giữ mã khoá trong `devicekey.js`, `app.js` chỉ glue.
(4) `key-only` làm mất mật khẩu SSH cho app mobile — bắt buộc có cảnh báo + chỉ bật khi thiết bị đã có
khoá SSH của máy khác đăng ký, hoặc người dùng xác nhận lần hai.

## G2-3 — Ghép trình duyệt mới bằng điện thoại (M–L · 2–3 ngày [T])

**Mục tiêu:** trình duyệt mới không cần chép token chủ: tạo khoá, đề nghị, đọc mã trên màn hình, điện thoại
`act` của phòng đó gõ mã và duyệt; `act` vẫn hỏi host. Hợp đồng §3d.

File dự kiến [T]:

| File | Việc | Dòng |
|---|---|---|
| `src/cloud/gateway.ts` | `proposers` (riêng `deviceConns`), hello thứ ba của §3b, `pair.propose` → `pair.offered` → `pair.offer` tới thiết bị `act` đang nối; `pair.approve`/`pair.deny`; tách nửa sau của `grantPair` (`:1111–1125`) thành `askHostThen(...)` dùng chung; `pair.result`/`pair.refused`; khe `cfg.pairOfferTtlMs`, `cfg.maxPendingOffers` | +220 |
| `src/cloud/stores.ts` | `addDevice(..., {signKey})`; `pendingOffer` chỉ RAM (không ghi file) | +20 |
| `src/web/app.js`, `index.html` | phía đề nghị: nút "Ghép bằng điện thoại" trong form ghép (`index.html:67–71`), hiện mã `ABCD-EFGH` + đếm ngược; phía điện thoại: khi `pair.offer` tới — bảng hỏi "Duyệt «tên» (mã …), quyền …?" có ô gõ mã, Duyệt/Từ chối; `pair.result`/`pair.refused` → `role="status"` | +280 |
| `test/device-pair-phone.test.ts` (mới) | §6 của hợp đồng (nhóm G2-3): đề nghị → offer đến đúng thiết bị `act` của phòng; duyệt đúng → `pair.granted` có `deviceSecret` (trả một lần); `act` → `pair.request` lên host, host từ chối → `pair.denied`; `read` duyệt → từ chối; mã sai; khoá sai + strike; hết hạn; trần đề nghị; log | ~350 |
| `test/web-devicekey.test.ts` | + case hai phía qua vm | +120 |

Cổng [T]: như G2-1; thêm `web-pairing` 2 và `edge.test.ts` (ghép qua đường công khai) không thêm fail.

Rủi ro [T]: (1) điện thoại không kết nối thì không thấy đề nghị — không push trong G2 (cần `WakeNote`
mới, `gateway.ts:69–73`; để sau). (2) Đề nghị rác tới thiết bị `act` → trần 5/10 phút mỗi khoá khách.
(3) Người dùng duyệt nhầm — mã phải **gõ** trên điện thoại, không chỉ nhìn (so khớp chữ ký buộc mã đúng).
(4) Herdview/CLI **chưa** có đường này — vẫn chép token chủ; ghi rõ trong DEPLOY (G2-4).

## G2-4 — Tài liệu + trang quản trị (S · 0,5–1 ngày [T])

- `DEPLOY.md`: mục mới "Đăng nhập bằng khoá trên điện thoại" (sau nhóm SSH `:228–245`): ba trạng thái
  danh tính (§2.2), `key-only` và SSH, mất IndexedDB = ghép lại, rollback Gate cũ với thiết bị `key-only`,
  cách đọc log `connected by key`. Sửa `:417` ("Update browsers that use the owner token") thêm câu: trình
  duyệt đã gắn khoá không cần token chủ sau khi G2-2.
- `README.md`: một dòng tính năng ở bảng `:30–32`.
- `src/web/admin.js` (`:242` nút "Key (n)" = khoá SSH) + `admin-model.js`: thêm "Khoá đăng nhập (n)" và cột
  trạng thái `password / password+key / key-only`; nút xoá khoá (gọi `DELETE /v1/device/signkey`).
- `test/web-admin.test.ts` +1 case; `test/admin-api.test.ts` đã có ở G2-1.

## Ngoài phạm vi G2 (ghi để không quên)

- Herdview (`cloudCredentials.ts:36`, `cloudPairing.ts:52`), CLI (`bin/herdgate.mjs:553–560`), plugin
  mirror: chuyển sang khoá ở đợt sau, khi PWA đã chạy ổn.
- Vé HTTP ngắn hạn (phương án A của §3c) — không làm trừ khi Cha đổi ý.
- Push đánh thức điện thoại khi có đề nghị ghép; chủ ép `key-only`; cấp lại mật khẩu cho thiết bị `key-only`.
- Chân SSH bằng khoá WebCrypto: không thể (ssh2 cần khoá riêng dạng OpenSSH) — SSH giữ mật khẩu/publickey.

## G2-1 nghiệm thu (Cha, 06/12 21:15 — commit `4039259f`)

- **Request `771aea9a`** (worker `643e15f3`; bị cắt 18:50 vì hết quota, chạy tiếp 20:35 → 21:00). 7 file +1908/−106:
  `src/cloud/keys.ts` (203), `stores.ts` (+84), `gateway.ts` (+475/−106), `src/protocol/device.ts` (kiểu tài liệu),
  `test/keys.test.ts` (13), `test/device-key.test.ts` (18), `test/admin-api.test.ts` (+1).
- **Cha đo lại trên cây cuối** (env sạch): tsc cloud 0 lỗi; `build:cloud` exit 0; keys 13/13, device-key 18/18,
  admin-api 11/11; devices 1, gate-push 9, push 3, web-pairing 2, gateway-limits 6, gate-state-hygiene 3, ssh 7,
  web 12 — không đổi. **Cả bộ test gốc, một file một lúc (639 s): 657 → 689 = 672 pass / 1 fail / 16 skip**; fail
  duy nhất `agents-plugin.test.ts:3516` "history tells the handoffs…" — fail y hệt ở nền trước khi sửa, chạy riêng
  92/92 (lỗi có sẵn của plugin Agents, không liên quan Gate).
- **Mutant 12 lỗi** ở `keys.ts`/`gateway.ts` (take không xoá; bỏ TTL; bỏ trần 8; đếm sai số trường; `key.add`
  không kiểm chữ ký; `pair.begin` cho socket bằng khoá; `hello.prove` sai không strike; bỏ buộc kênh HTTP;
  `secret.drop` bỏ công tắc; bỏ `key-required`; `/v1/auth/challenge` cặp lạ không strike; bỏ buộc kid ở
  `proveHello`): **11 bị giết đúng test**; 1 sống là kiểm tra dư (buộc kid đã do so sánh challenge đảm bảo).
- **Hai lỗ worker tự tìm khi viết test (đã sửa, có test):** `pair.begin` chỉ chặn `viaDeviceSecret` → socket vào bằng
  khoá sẽ ghép được thiết bị mới; `secret.drop` thiếu công tắc khẩn cấp → tắt khoá rồi vẫn xoá được mật khẩu.
- **Lệch nhỏ đã nhận:** `ChallengeStore` đầy thì quét hết hạn rồi **từ chối** yêu cầu mới (không dùng `pruneBudget`
  vì nó xoá cả map — làm mất thử thách của người ngay); `refuse(..., "hello")` cho chữ ký sai (union kind chỉ 4 giá
  trị, admin hiện "sai token"); HTTP vượt trần → 429 `busy`; `ownerWrite(method)` thêm một tham số; tên hàm thêm
  (`pairedDevice`, `signKeyViews`, `touchSignKeyUsed`, `forget`); `secret.drop` trả lời idempotent khi đã key-only.
- **Fact cho G2-2 [Đ]:** `crypto.subtle.exportKey("jwk", publicKey)` trả **6 trường** (kèm `key_ops`, `ext`) →
  client phải chiếu đúng `{kty,crv,x,y}` nếu không Gate trả `bad-key`; trường chữ ký WS là `sig`; header HTTP
  `x-herdgate-key` / `x-herdgate-challenge` / `x-herdgate-signature`; lỗi: 401 `bad key proof`, 404
  `no such device key`, 429 `rate limited` / `busy`.
- Chưa kiểm: sau cloudflared thật; trình duyệt thật (IndexedDB giữ `extractable=false` sau mở lại) — G2-2.

## G2-2 nghiệm thu (Cha, 06/12 23:30 — commit `80e8693a`)

- **Request `0ba3d76b`** (worker `643e15f3`, 21:17 → 22:35). 10 file +1592/−59: `src/web/devicekey.js` (mới, 167 d — chạy
  được cả trong Node, cùng byte với test và trình duyệt), `app.js` (+579/−57 glue), `index.html`, `app.css`, `sw.js` (v20, SHELL
  += `/devicekey.js`), `test/web-devicekey.test.ts` (mới, 13 test: 4 Node — vectơ §3.0 khớp Gate từng byte, mỗi bên xác minh
  chữ ký của bên kia, mỗi trường một độ dài, khoá không extract; 7 vm trước Gate loopback thật + WebSocket thật + WebCrypto
  của Node + IndexedDB giả có structured-clone; 1 tĩnh + kiểm `KEY_ERRORS` hai chiều với chữ của Gate), hai danh sách
  `npm-pack-boot`/`web-admin` thêm `/devicekey.js`.
- **Quyết 1–8 của brief đều có test:** khoá chỉ sinh khi bấm hoặc ở bước tự động sau hello bằng mật khẩu; một cặp mỗi Gate
  (`extractable=false`, `["sign"]`); xoay = gắn cặp mới trên socket này, bỏ khoá cũ trên kết nối mới (luật 4.8); "Key only" có
  xác nhận, một chiều; hello ba dạng; `deviceFetch` hai bước (ký METHOD + path, không body; thử thách một lần dùng, gắn
  method); close 4001 `unknown device key` → bỏ kid khỏi pairing; "Đã ghép" = deviceId + (mật khẩu hoặc khoá); không
  `innerHTML` mới, không giá trị lên URL ngoài `?device=`/`?kid=`, không bí mật trong log/localStorage.
- **Bug worker tự bắt khi viết test (đã sửa):** mọi frame `error` hủy gắn khoá đang chờ; `connect()` không token không mở
  socket khi có mật khẩu mà store chưa có khoá; "Key only" trên socket vừa gắn khoá bị `rotate-on-a-new-connection`;
  boot không token không chọn phòng; cảnh báo key-only trong Forget token tính sau khi reset state.
- **Cha đo lại, tree worker nguyên trạng (env sạch):** cả bộ một file một lúc **699 = 683 pass / 0 fail / 16 skip** (648,8 s).
- **Cha sửa thêm 5 chỗ, mỗi chỗ đỏ → xanh (trong cùng commit):**
  1. `scripts/build-release.sh:24` thiếu `devicekey.js` (worker báo: ngoài phạm vi ghi) → bản release dựng bằng script này có
     PWA chết vì `app.js` import `/devicekey.js`. `test/cloud-release.test.ts` giờ kiểm mọi file `index.html`/`app.js`/SHELL
     nêu đều nằm trong release set (đỏ: "/devicekey.js is in the release set").
  2. Lời Gate từ chối (`busy`, `too-many-keys`…) bị gộp vào "trình duyệt không giữ được khoá" → Settings nói "not available"
     và **giấu cả ba nút** cho đến bước khoá thành công kế tiếp — không bấm được nữa. Tách `state.keyRefusal` (một dòng "Last
     key step did not go through: …", không giấu nút) khỏi `state.keyError` (môi trường).
  3. `key.remove` trả `no-such-key` giữ pending → gửi lại mỗi lần nối + báo lỗi dai dẳng. Giờ coi là đã xong (xoá pending, prune store).
  4. Token chủ chết (4001) gọi `forgetToken()` **có hỏi** → hộp thoại bật lúc đăng xuất tự động. Giờ `{ ask: false }`.
  5. `KEY_ERRORS` thiếu `unsupported-alg` (mã của parser `src/cloud/keys.ts:81`, khác `unsupported` của công tắc).
- **Tree sau sửa của Cha:** cả bộ **702 = 685 pass / 1 fail / 16 skip** (640,0 s); fail duy nhất `agents-plugin.test.ts:3516`
  (flaky có sẵn, chạy song song Firefox lúc đó) — chạy riêng **92/92**. `web-devicekey` **13/13** (10 worker + 3 Cha);
  `cloud-release` 1/1; `build:cloud` 0 lỗi; `npm run check` 239 lỗi = đúng số nền (0 mới).
- **Firefox 152 headless thật — Cha tự chạy lại script của worker (`/tmp/g22/ff.mts`) trên tree cuối, Gate loopback
  `startCloud({ webRoot: src/web })`:** sau "Create and attach": bản ghi IndexedDB `privateKey {private, extractable:false,
  usages:["sign"], alg:ECDSA}`, `exportKey("jwk", privateKey)` → `InvalidAccessError`; **reload thật** → cùng kid, cùng cờ;
  export public của Firefox có **7** thành viên → chiếu 4 là bắt buộc; localStorage không có sig/challenge/`d`. Đăng nhập chỉ
  bằng khoá (không token, mật khẩu rỗng) → `online`, log Gate **`device d_… (owner) connected by key k_…`**. HTTP: 4 cặp
  `/v1/auth/challenge` → `/v1/device/sshkey` (GET, POST thêm khoá SSH — chủ thấy qua API). Key-only: ghi chú thay nút "Show
  this device's key"; "← Machines" ẩn Add machine, không nút Pair; Settings ẩn "Key only", hiện "Rotate key". 0 page error.
- **Mutant 15** (devicekey.js: chiếu 4 trường, bỏ số field, chuỗi kid, extractable, SHA-512, verify luôn đúng; app.js:
  `deviceFetch` một bước, purpose hello, bỏ confirm, bỏ tự gắn, `isPaired` bỏ khoá, `KEY_ERRORS` bỏ `unsupported-alg`,
  `no-such-key` không prune, token chết có hỏi, ký cả URL): **15/15 bị giết**. Cha sửa test để thất bại không treo tiến trình
  (`t.after` đóng Gate/filler — trước đó 5 mutant exit 124).
- **Chưa đo:** bấm "Key only" + `confirm()` thật và xoá khoá trên Firefox (chỉ trong vm trước Gate thật); Chrome/Safari/iOS;
  offline qua service worker với `/devicekey.js`; sau cloudflared thật. **Lệch đã nhận:** `pickSignInRoom`; "Key only" nối lại
  rồi drop; ẩn "Pair"/"Add machine" với thiết bị không token; `forgetToken` tự động xoá khoá luôn (đi cùng xoá pairing);
  chuỗi UI tiếng Anh (quyết i18n ở G2-4).
- **Kế tiếp:** G2-3 (ghép trình duyệt mới bằng điện thoại — brief chưa viết); để khoá lên Gate thật cần **release 0.16.11 +
  đổi unit + restart** (Gate đang chạy 0.16.6) — chờ chủ repo.

## G2-3a nghiệm thu (Cha, 07/12 01:14 — commit `a8802936`)

- **Request `55c36788`** (worker `643e15f3`, gửi 00:12 → trả 00:47). 3 file +1374/−20: `src/cloud/gateway.ts` (+403/−20),
  `src/protocol/device.ts` (+95/−3, type tài liệu), `test/device-pair-phone.test.ts` (mới, 11 test, 896 dòng). Không file nào khác
  (các file `herdview/**` đang sửa là của worker O8-3b chạy song song — không đọc, không đụng).
- **Hello thứ ba** (`gateway.ts:1203`, `provePropose :1098`): `{t:"hello", kid, pub}` không `device`/`secret`/`token` → `pub` phải
  đúng 4 trường và `kidOf(pub) === kid` (sai → strike + 4001 `bad hello`) → `hello.challenge` → `hello.prove` ký
  `["pair.propose", kid, challengeId, challenge]` bằng chính khoá (thử thách một lần; sai → strike + 4001 `bad proof`/`unknown
  challenge`) → `{t:"hello", session, device:null, agents:[], proposer:true}`. Socket nằm ở `proposers` (`:323`), **không bao giờ**
  ở `deviceConns`; chỉ `pair.propose` + `ping` (kia → 4001 `proposer`); 60 s không đề xuất → 4001 `no proposal` (`cfg.proposerIdleMs`).
- **`pair.propose`** (`:1554`): `no-such-room` / `bad-message` / `unsupported`; 256 offer chờ (`maxPendingOffers`); 5/kid/10 phút
  (đếm **khi offer được tạo**, như `mints` — đề nghị bị từ chối vì phòng/scope không tính). `pair.offered {offerId, code, expiresAt,
  approvers}` chỉ tới trình duyệt; `pair.offer` (**không có `code`**, có `pub`) tới đúng thiết bị `act` của phòng đang nối
  (`approversOf :329`: đúng phòng, `act`, đã xác thực, còn trên record), và cả thiết bị `act` nối vào sau (`admit :1475` →
  `deliverOffers :1547`).
- **`pair.approve`** (`:1630`) theo bảng §3d: `no such offer` → `act scope required` → `key not registered` → `code mismatch` → chữ ký
  ES256 của điện thoại qua `["pair.approve", device, kid, offerId, code chuẩn hoá (hoa, bỏ gạch), roomId, scope, name,
  "EC.P-256.x.y"]` → `bad proof` + strike. Người duyệt **đầu tiên** thắng — kể cả hai điện thoại duyệt trong cùng một nhịp (Case
  Cha thêm: một thiết bị, một bên `pair.result ok`, bên kia `pair.refused no such offer`). `read` ghép ngay; `act` vẫn hỏi host
  (`askHostThen :1483`, tách khỏi `grantPair` — `pair.begin` không đổi); host từ chối / im lặng / thiếu host → trình duyệt
  `pair.denied`, điện thoại `pair.result ok:false`. `grantOffer :1608`: thiết bị sinh ra **password+key**, trình duyệt nhận
  `pair.granted {device, deviceSecret, key:{kid}}` rồi Gate đóng socket (1000 `paired`); điện thoại nhận `pair.result ok:true`.
  `pair.deny` → `pair.denied "denied on the phone"`. Trình duyệt rời → offer huỷ, điện thoại nghe `pair.refused "proposer gone"`;
  hết hạn → `pair.denied "offer expired"`; room bị xoá → offer chết (`:2077`); `cfg.deviceKeys` tắt → `bad hello`.
- **Lệch brief — Cha nhận cả 5:** (1) `pair.offer` có `pub` (4 trường JWK, công khai, chỉ tới socket `act` đã xác thực) vì chữ ký
  duyệt ràng buộc `pubCanonical` mà `kid` chỉ là băm của `pub`; (2) đếm 5/kid khi tạo offer; (3) khe `cfg.pairAnswerMs` để test
  đo "host im lặng" trong 250 ms (mặc định vẫn `PAIR_ANSWER_MS`); (4) log `pair offer <id> denied (<lý do>)` vì `host offline`/
  `host did not answer` không phải do host nói; (5) `name` trong hello thứ ba không dùng — tên lấy từ `pair.propose` qua
  `cleanName` (vào log).
- **Cha đo lại, tree worker nguyên trạng (env sạch):** `tsc -p tsconfig.cloud.json` 0; `build:cloud` 0; `npm run check` 239 lỗi =
  nền (0 trong 3 file này); 14 suite theo file xanh (device-pair-phone 10/10, device-key 18, keys 13, devices 1, admin-api 11,
  gateway-limits 6, gate-state-hygiene 3, edge 1, gate-push 9, push 3, web 12, web-pairing 2, web-devicekey 13, release-shape 5).
- **Cha sửa 1 lỗi thiết kế (đỏ → xanh):** trần theo kid giữ đúng luật nhưng **khoá là miễn phí** — một địa chỉ tạo 256 khoá là giữ
  hết 256 slot toàn cục (mỗi slot 60 s, hoặc 5 phút với một offer). Thêm trần theo **địa chỉ** (khóa của ngân sách lạm dụng):
  `PROPOSERS_PER_IP = 4` (`:320`), `OFFERS_PER_IP = 2` (`:321`) → 4001/`error busy`, không strike, không block; test "§4.6: one
  address cannot hold the ceilings" (đỏ với code worker: socket thứ 5 vẫn được nhận). Test trần cũ: mỗi trình duyệt một địa chỉ
  riêng, để trần theo kid/toàn cục là cái trả lời. Thêm 2 case: hai điện thoại duyệt cùng nhịp (ở trên); thử thách cấp cho khoá
  khác không dùng được.
- **Tree sau sửa:** cả bộ (một file/lần, gồm `npm-pack-boot` dựng trong bản sao) **713 = 696 pass / 1 fail / 16 skip** (783 s; nền
  702 = 685/1/16, +11 test mới). Fail duy nhất `test/loop-status-op.test.ts:109` "no loop.status reply within 30000ms" — plugin
  spawn; `plugin/` và file đó không đổi, plugin không import file đã đổi; chạy riêng 5 lần: **2 lỗi ở 2 test khác nhau**, 3 lần 6/6
  → lệch tải (worker O8-3c đang chạy cùng lúc), không do thay đổi này. `device-pair-phone` 11/11 ×3.
- **Mutant `gateway.ts`: 26 cái, 24 bị giết.** 2 sống, coi tương đương: bỏ `c.kid === p.kid` khi đối chiếu thử thách (challenge là
  nonce riêng nên `c.challenge === pend.challenge` đã ràng buộc); bỏ kiểm tra lại room sau khi xác chữ ký (room bị xoá thì offer
  đã chết ở `:2077`; id room là `randomId` nên không có "room khác cùng id" — giữ làm phòng vệ). Lưu ý công cụ: lần chạy mutant
  qua `spawnSync` có pipe **treo** (ETIMEDOUT, chỉ in "TAP version 13") và báo 26/26 "killed" giả; chạy lại qua bash + `timeout`
  + file log + `--test-reporter=tap` mới là số thật (bài học C35).
- **Chưa đo:** hai phía trên Firefox thật (thuộc G2-3b), Gate thật (vẫn 0.16.6), Chrome/Safari, tải 256 socket ngoài test.
- **Kế tiếp:** G2-3b — PWA hai phía (trình duyệt đề nghị: tạo khoá nếu chưa có, hiện `ABCD-EFGH` + đếm ngược + "chưa có điện thoại
  trực tuyến"; điện thoại `act`: bảng hỏi có ô gõ mã, Duyệt/Từ chối, `pair.result`/`pair.refused`). Trên Gate thật cần **release
  0.16.11 + đổi unit + restart** — chờ chủ repo.

## G2-3b nghiệm thu (Cha, 07/12 02:55 — commit `3b04c185`)

- **Request `340eae83`** (worker `643e15f3`, gửi 01:21 → trả 01:38:45). 5 file: `src/web/app.js` (+432/−2; worker +417/−3),
  `src/web/index.html` (+40), `src/web/app.css` (+23), `src/web/sw.js` (VERSION v20 → v21; `SHELL` như cũ — không thêm file shell),
  `test/web-pair-phone.test.ts` (mới; worker 950 dòng/12 test → của Cha 1 313 dòng/22 test). Không đụng `devicekey.js`, hai danh sách
  file của `npm-pack-boot`/`web-admin`, `src/cloud/**`, `src/protocol/**` (Gate như G2-3a). Các dòng `herdview/**` lúc đó là của
  worker O8-3c — không đọc, không đụng.
- **Phía đề nghị** — `#phonepair-form` (`index.html:38`) dưới form token (form token không đổi): ô link `…/#room=r_…` hoặc id
  (`roomOfAddress :3837`), tên (mặc định `deviceName()`, `maxlength=64`), quyền read/act, "Show the code"; dán sẵn từ deep link khi
  chưa có phiên (`prefillPhonePair :4029`, boot + `hashchange`). Khoá tạo **đúng lúc bấm** (`proposerKey :3846`: dùng khoá hiện có,
  chưa có thì tạo — chưa bao giờ lúc boot). `phonePair :3892` trên socket riêng (`state.phoneSocket`): `hello {kid, pub}` →
  `hello.challenge` → `hello.prove` ký `["pair.propose", kid, challengeId, challenge]` → `hello proposer` → `pair.propose` →
  `pair.offered` (kiểm tra hình dạng: 8 ký tự, còn hạn) → mã `XXXX-XXXX` 34 px (`app.css:814`) + đếm ngược theo `expiresAt` +
  "No phone of this room is online yet…" khi `approvers === 0` → `pair.granted` **kiểm tra hình dạng** (đúng phòng, đúng quyền, id
  là chuỗi, có mật khẩu, đúng `kid`) rồi mới `savePair` + `selectRoom` + `subscribePush`. Mã không vào localStorage/log/URL
  (test tĩnh + so log Gate). Từ chối: `pair.denied` → "Pairing refused — <lý do>"; `error` → lời theo bảng `PHONE_ERRORS :3878`;
  đóng 4001 → bảng `PHONE_CLOSE :3868`; luôn kết thúc bằng nút "Try again".
- **Phía điện thoại** — trên socket phòng, chỉ `act` đã xác thực (`takeOffer :4056`): `pair.offer` → hàng đợi, một lần một
  `<dialog id="offer">` (`index.html:133`, `showOffer :4074`): tên, phòng, quyền, ô gõ mã (tự hoa + gạch, `formatCodeInput :4049`),
  Duyệt / Từ chối; không có khoá gắn thì nói và không có nút Duyệt. Duyệt ký `["pair.approve", deviceId, kid, offerId, mã chuẩn
  hoá, roomId, scope, name, "EC.P-256.x.y"]` (`approveOffer :4135`); `code mismatch` giữ bảng, lý do khác đóng + toast
  (`offerRefused :4178`); `pair.result` → toast "paired"/"Not paired: …" (`offerAnswered :4169`); hết hạn tự đóng; đã duyệt `act`
  thì chờ host tới 65 s (`HOST_ANSWER_MS :4100`); Escape = Từ chối (`:4201`); mất socket → bỏ hàng đợi (`offersLost :4129`, gọi
  ở `disconnect :2870` và khi ws đóng `:2962`).
- **Cha đo lại — tree cuối, env sạch, một file một lệnh:** `node --check` 0; `web-pair-phone` 22/22 (6 lần, 2 lần trên tree cuối); `web-devicekey` 13,
  `web+admin+pairing` 25 (12+11+2 = nền), `device-pair-phone` 11/11 (Gate không đổi), web-rest 29, release 14; `tsc -p
  tsconfig.cloud.json` 0; `build:cloud` 0; `npm run check` 239 lỗi = nền, 0 trong 5 file này. **Firefox 152.0.3 thật** (Cha chạy
  lại kịch bản của worker, `/tmp/hv-g23b-accept/ff2/`, 02:35, 6 s, Gate loopback phục vụ `src/web`): F1 Firefox = trình duyệt đề
  nghị (không token, không ghép, `#room=`): khoá sinh sau cú bấm, không extract; mã + đếm ngược 5:00; điện thoại Node duyệt → vào
  phòng bằng mật khẩu, `pairs` có `kid`, không bí mật trong localStorage; F2 Firefox = điện thoại `act` có khoá: bảng hỏi đúng
  tên/phòng/quyền, mã sai giữ bảng, mã đúng → `pair.granted`, toast "paired", Từ chối → `denied on the phone`; 0 lỗi trang. Cả bộ
  gốc 735 = 719 pass / 0 fail / 16 skip (657 s; nền 713 = 696/1/16).
- **Cha sửa 3 lỗi (đỏ → xanh, mỗi cái có test):**
  1. **Đồng hồ 70 s của brief cắt offer đang sống.** Hợp đồng cho offer sống 5 phút (`pairOfferTtlMs`): màn hình đếm
     "Code valid for 3:50 min" nhưng đúng 70 s thì "Pairing timed out" và đóng socket. Sửa: trần 70 s chỉ cho đoạn bắt tay (hello →
     chứng minh → đề nghị; Gate cho 30 s/60 s); từ khi có offer, đồng hồ theo `expiresAt`; qua hạn mà **đã có điện thoại duyệt cho
     `act`** (host còn đang quyết, tối đa 60 s) thì màn hình nói "Code expired — if a phone typed it in time, its answer is still on
     the way." và chờ câu trả lời dưới trần bảo vệ 70 s (`LATE_ANSWER_MS :3887`) — code cũ bỏ cuộc đúng lúc host sắp nói có, điện
     thoại nghe `proposer gone`. Test (e') 70 s qua mà offer còn, (e'') duyệt sát hạn + host chậm → vẫn vào, (k') Gate im lặng qua
     hạn → trần bảo vệ kết thúc trung thực.
  2. **Tên > 64 ký tự hoặc chứa ký tự điều khiển/định dạng** (soft hyphen, zero-width space — theo văn bản chép từ web) bị Gate từ
     chối `bad-message pair.propose.name`, hiện thô trên màn hình. Sửa: cắt 64 rồi bỏ `\p{C}` trước khi gửi (`:3895`; cắt trước
     vì cắt dính cặp surrogate để lại nửa — với Gate đó là ký tự điều khiển), `maxlength="64"` trên ô nhập. Test (d').
  3. **`proposer` là mã `error` của Gate** (`fail(ws, "proposer", …)`, `gateway.ts:1159`), không phải lý do đóng — bảng
     `PHONE_CLOSE` của worker có một mục chết và thiếu `hello timeout`. Sửa: chuyển sang `PHONE_ERRORS`, thêm `hello timeout`, test
     tĩnh **hai chiều** (j') đối chiếu `gateway.ts`: không nói ra điều Gate không nói, không thiếu điều Gate nói.
- **Test Cha thêm:** (d'') đề nghị `act` (host đồng ý → thiết bị `act`; host từ chối → "denied on the host"); (f'') Escape = Từ chối
  và `pair.result`/`pair.refused` của offer khác không đụng bảng hỏi; (k) `pair.granted` sai hình dạng (phòng khác, quyền khác, kid
  khác, không mật khẩu, không id, không `key`) bị từ chối — qua một socket Gate kịch bản (`ScriptedGate`); (k'') `pair.offered` sai
  hình dạng; (l) form thật qua handler submit (link dán, tên, quyền). (d) thêm `pairOfferTtlMs: 1500` để kết quả sai lộ ra trong
  giây thay vì 5 phút.
- **Mutant `app.js` (đoạn ghép bằng điện thoại): 32 cái, 32 bị giết** (bash + `timeout` + TAP, trong bản sao cây). Lần đầu 2 mutant
  là "chưa rõ" (quá 150 s) và 1 sống: không phải vì code đúng mà vì test sai-chậm (chờ 300 s hết hạn offer) và thiếu vế "kết quả
  của offer khác"; sửa test cho đỏ nhanh, thêm vế đó, chạy lại cả 32 trên tree cuối — đều chết, mỗi cái có tên test. Gồm: kiểm tra
  hình dạng grant/offer, scope gửi đi, chữ ký không ràng buộc thử thách/mã chuẩn hoá/pub, tên, trần 70 s, từ bỏ ở hạn, trần bảo vệ,
  kid lưu cùng pairing, mã viết thường, "chưa có điện thoại", Escape, thiết bị `read` vẽ offer, mã ngắn, `code mismatch`, Duyệt không
  khoá, Từ chối không nói với Gate, mất lý do, nút ở trạng thái disabled, không mở phòng, link dán, khoá mới mỗi lần, bảng lời.
- **Lệch brief — Cha nhận cả 6 của worker:** (1) `<dialog>` modal thay banner trong `#room` (offer tới cả khi đang ở danh sách máy
  — banner không thấy được); (2) Escape = Từ chối (yêu cầu đã đóng không gọi lại được, trình duyệt kia đang chờ); (3) `error` dịch
  theo code, còn lại lấy `message`; (4) offer đã duyệt thì đồng hồ nới tới hạn trả lời của host (65 s); (5) test ở file mới + khe
  `clientIp` (mỗi kết nối loopback là một "địa chỉ" riêng với Gate); (6) mã sai thì chọn lại ô gõ; mất socket thì bỏ hàng đợi.
  **Lệch của chính brief (Cha):** "70 s → Pairing timed out" trái hợp đồng 5 phút — sửa ở mục 1 trên, hợp đồng ghi (l)–(n).
- **Chưa đo:** Chrome/Safari/iOS, SW offline, bàn phím cảm ứng thật, phía đề nghị `act` và đường không khoá trên Firefox (chỉ ở vm),
  Gate thật (vẫn 0.16.6 — cần release 0.16.11 + đổi unit + restart, chờ chủ repo). Bảng hỏi modal ngắt người đang dùng điện thoại
  `act` — ghi cho G2-4.
- **Sự cố khi nghiệm thu (Cha, 01:46–02:03):** lần chạy cả bộ đầu dùng `export` thay `env -i` → env của publisher thật rò vào test
  (`HERDGATE_PUBLISHER_CHILD=1`): `plugin.test.ts` #522 lỗi giả, `publisher-watchdog` treo; đã kill, kiểm tra state/config của plugin
  thật không đổi (mtime), publisher thật (pid 2837843) còn sống; chạy lại env sạch — số ở trên. Ghi ở C25.
- **Kế tiếp:** G2-4 (tài liệu + trang quản trị); Herdview/CLI chưa có đường này (DEPLOY).

## G2-4 nghiệm thu (Cha, 07/12 04:14 — commit `287afc40`)

- **Request `90853930`** (worker `643e15f3`, gửi 03:42:49 → trả 03:54). 9 file của worker: `src/web/admin.js` (+66/−6),
  `admin-model.js` (+47), `admin.html` (+6), `admin.css` (+5), `src/cloud/main.ts` (+15), `test/web-admin.test.ts` (11 → 14 test),
  `test/device-keys-switch.test.ts` (mới, 3 test, spawn `src/cloud/main.ts` thật), `DEPLOY.md` (+68), `README.md` (+1). Không đụng
  `gateway.ts`, `src/protocol/**`, `plugin/**`, `scripts/**`, `package.json`, `herdview/**` (các dòng `herdview/**` lúc đó là của
  worker O8-3d). Cha đo lại trên bản sao cây tại `6881c179` + đúng 9 file đó (`/tmp/hv-g24-accept/`).
- **Trang `/admin`** — cột *Danh tính* (`DEVICE_COLUMNS` 7 cột: `mật khẩu` · `mật khẩu + khoá` · `chỉ khoá`, đọc `keyOnly` +
  `signKeys` của `/v1/admin/overview`, không fetch thêm); nút **Khoá đăng nhập (n)** mở panel dưới hàng (`kid`, tên, ngày tạo, lần
  dùng cuối `chưa dùng`); **Quên** → `window.confirm(forgetText)` → đúng một `api("/v1/device/signkey", { method: "DELETE", body:
  { device, kid } })` (`admin.js:380`); Gate trả 409 `last credential` → ghi chú đỏ ngay trên panel («…» chỉ còn cách vào này —
  thu hồi thiết bị thay vì quên khoá.), không toast, khoá giữ nguyên; từ chối khác → toast. `#devices-note` giải thích cột; nút SSH
  **Key (n)** giữ nguyên (thêm `title`). `api()` gắn `{ status, body }` vào lỗi; `act()` có `onError`; `signOut` xoá cả hai state mới.
- **Công tắc khẩn cấp** `HERDGATE_DEVICE_KEYS` (`src/cloud/main.ts:70–76`, `:140`): đúng `"0"` → `deviceKeys: false` — hello thứ ba
  đóng 4001 `bad hello`, `key.challenge`/`key.add` → `error unsupported`, `/v1/auth/challenge` → 404, mật khẩu vẫn vào; không đặt →
  `hello.challenge`, gắn khoá, 200; `"off"` → cảnh báo trong log, khoá vẫn bật. **Đây là lỗ Cha tìm thấy lúc viết brief [Đ 03:38]:**
  `cfg.deviceKeys` chỉ đặt được bằng code (`gateway.ts:128`, `:513`), `main.ts` không đọc env nào → Gate triển khai không tắt được
  đường khoá từ ngoài. Hợp đồng ghi (o), (p) ở §3d.
- **Tài liệu** (Cha đối chiếu từng câu với code): `DEPLOY.md` mục "Sign-in keys on the phone, and pairing by phone" — 3 danh tính;
  khoá chỉ tạo khi bấm; ≤ 3 khoá (`SIGN_KEYS_MAX`, `stores.ts:19`); key-only và SSH; mất IndexedDB; Quên + 409 (`gateway.ts:2131`);
  cảnh báo rollback; công tắc; ghép bằng điện thoại với các hạn 60 s (`:1126`) / 5 mỗi khoá mỗi 10 phút (`:314–315`) / 2 offer mỗi
  địa chỉ (`:321`) / 256 (`:313`); định dạng log khớp `gateway.ts:1329, 1344, 1357, 1405, 1407, 1543, 1591, 1600, 1612, 1635, 1668,
  2131`. `README.md` một dòng. Cha thêm `templates/cloud/README.md` + `compose.env.example` (ngoài scope của worker).
- **Cha sửa, đỏ → xanh trên code của worker:** (1) `test/cloud-release.test.ts` — lỗi của chính Cha từ `b96bdacf`: test giả định
  checkout đã có `herdview/dist` → ENOENT trên clone sạch (`not ok 1`); giờ không có trước thì vẫn không có sau, có trước thì mtime
  không đổi; mutant "chạy script trong checkout" chết ở cả hai trạng thái. (2) `web-admin` +1 chân: khoá đã bị quên ở nơi khác (404)
  → toast, không phải ghi chú "chỉ còn cách vào này". (3) `device-keys-switch` +1 assert: khi tắt, log không có cảnh báo gõ nhầm.
- **Đo [Đ] (bản sao cây, env sạch, 03:57–04:14):** `node --check` 0; `web-admin` 14/14 (×3); `admin-api` 11/11; `web` 12/12;
  `device-keys-switch` 3 + `device-key` 18 + `device-pair-phone` 11 = 32/32; `cloud-release` + `npm-pack-boot` + `release-shape` +
  `view-command` 15/15 (trước khi Cha sửa: 14/15); láng giềng `attachments` 7, `file-ops` 2, `web-devicekey` 13, `web-enrich` 6,
  `web-pairing` 2, `web-pair-phone` 22, `web-pwa2` 3, `web-pwa3` 8; `tsc -p tsconfig.cloud.json` 0; `npm run build:cloud` 0;
  `npm run check` 239 lỗi / 40 file = nền (diff tập lỗi với `6881c179` rỗng; 12 lỗi trong `web-admin.test.ts` là dòng cũ `:27`,
  `:238–279`).
- **Firefox 152.0.3 headless thật** (Cha chạy lại script của worker trên cây nghiệm thu, 04:03:51, 5 s, Gate loopback phục vụ
  `src/web`, ảnh `/tmp/hv-g24-accept/ff2/shots/`): F1 header có "Danh tính", `chỉ khoá` / `mật khẩu + khoá`, panel colspan 7 với
  `kid`, bảng 1238 ≤ 1270 không tràn; F2 Quên → confirm (đủ kid, tên, máy, "Không hoàn tác được.") → hàng đọc `mật khẩu`, log Gate
  `removed key … by owner`, toast "— xong"; F3 key-only → ghi chú đỏ, vẫn `chỉ khoá`, vẫn 1 khoá, Gate không ghi log xoá;
  `pageErrors: []`, `errors: []`.
- **Mutant 28** (`admin.js` 16, `admin-model.js` 7, `main.ts` 5; TAP, `not ok` nêu tên test): **26 chết**; 2 sống — `signOut` không
  xoá `signKeyNotes` / `signKeysOpen`: trang không có test đăng xuất (lỗi cũ: `keysOpen`/`keys` của khoá SSH cũng không xoá); hệ quả
  tốt nhất là panel/ghi chú cũ còn sau khi đăng nhập lại, không liên quan bí mật — nhận, ghi ở "Ngoài phạm vi".
- **Lệch brief của worker, Cha nhận:** (1) `api()` mang `{ status, body }`, `act()` thêm `onError`; (2) `errorText` có nhánh 409;
  (3) `main.ts` cảnh báo giá trị ≠ "0" (bắt gõ nhầm `off`/`false`) + test; (4) nút SSH thêm `title`. **Reply nói "signout chỉ xoá
  `signKeysOpen`" nhưng code xoá cả hai — code đúng, reply lệch** (ghi để lần sau đối chiếu reply với diff).
- **Chưa đo:** Chrome/Safari/iOS cho `/admin`; bấm Quên đúng lúc thiết bị đang xoay khoá; bảng 7 cột ở 390 px tràn ngang (757 px;
  6 cột đã tràn sẵn 563 px — ngoài brief); toast "— xong" của lần trước còn hiện 5 s bên cạnh ghi chú đỏ của lần sau (nhìn hơi lệch,
  không sai); Gate thật vẫn 0.16.6.
- **Kế tiếp:** release 0.16.11 **đã lên Gate thật** (07/12 07:32:51 — xem §"Release 0.16.11" ở cuối); `herdview`/CLI chưa có
  đường ghép bằng điện thoại; dọn 17 thiết bị Gate không dùng (quản trị, chờ chủ repo); test đăng xuất cho `/admin`
  (giết mutant a13/a14); bảng 7 cột ở 390 px.

## Release 0.16.11 — lên Gate thật (Cha, 07/12 07:32)

Chủ repo: **"duyệt"**. Code không đổi từ `a46f42a3` ngoài sửa suite `share` (`82baa94b`) và bump `7d98c58a` (tag `v0.16.11`).

- **Sửa suite `share`** (`82baa94b`): `verify` đầy đủ tại bản bump đầu tiên: 35 pass / 1 fail — `share` "No visible button Pair a device" (`herdview/test/ui/share-firefox.mjs:86`), riêng 3/3 fail. Đo [Đ]: sau khi bấm "Machines", nút chỉ xuất hiện sau 1 040 ms (chunk lạnh) / 340 ms (chunk đã có) — `MachinesView` lazy từ O8-3c, suite vẫn bấm ngay. Thêm `page.until(...)` → `share` 3/3; `verify` đầy đủ chạy lại: **36 pass / 0 fail / 3 skip (302 s)**. Nghiệm thu O8-3c thiếu suite này (bài học C38).
- **Bằng chứng gốc [Đ] (env sạch):** root suite 741 = 723 pass / 2 fail / 16 skip (105 tệp); hai fail chạy lại riêng đều xanh: `agents-plugin` #92 (92/92 — khẳng định ngày trong handoff, flake tải), `loop-status-op` #5 (3 lần × 6/6 — "no loop.status reply within 30000ms", flake sau 5 phút `verify`). Herdview unit 998 = 995 / 2 fail cũ (#202, #610) / 1 skip.
- **Dựng từ `git archive v0.16.11`:** `scripts/build-release.sh` + `sha256sum -c` OK; gói npm **869 tệp** (618 `herdview/dist`, trùng byte với dist của `299d3619`); tarball Gate + host zip chỉ khác nhau giữa hai lần dựng ở mtime bên trong `herdgate-host.zip` (71 mục, cùng CRC); thư mục Gate đã cài (`/home/bom/apps/herdgate-gate/herdgate-cloud-0.16.11`) `diff -r` với tarball của tag: chỉ khác tệp zip đó. `runtime/cloud` + `protocol` trùng gói npm (17 tệp). Diễn tập (`/tmp/hv-rel-0.16.11/rehearsal.mjs`) trên **bản sao** state.json: 5 phòng / 17 thiết bị, `signKeys` 17/17, `keyOnly` 0, `/admin` có "Danh tính", PWA có "Pair by phone".
- **npm:** publish 07:27:17 (`+ @bom0792/herdgate@0.16.11`, shasum `1ab93c6bf7f7a8ce…`, 869 tệp); registry hiện 0.16.11 và `latest` lúc 07:32:35; tarball tải về từ registry **trùng byte** với tarball local (sha256 `e4f18359…`).
- **Gate:** backup `state/herdgate/backups/gate-2026-12-07T00-32-51-465Z` (5/6 mục, `verify OK`) → `pin.conf` → `herdgate-cloud-0.16.11`, cũ giữ ở `pin.conf.0-16-6.bak`; C24: `cgroup.procs` đúng một pid (948338) trước khi restart. 07:32:52 `gate started (v0.16.11)`, `/healthz` 200 sau 250 ms, pid 2574867, cổng 8833 + 2299; 3 agent vào lại trong 1,6 s (`home-tui-control`, `bom-Inspiron-7559`, `PhuongNB-Laptop-TUI`); 0 dòng lỗi/cảnh báo. Máy `DESKTOP-37QJAHC (cli)` nối rồi ngắt sau ~0,5 s theo chu kỳ — có sẵn từ trước (26 lần xác thực / 26 lần ngắt trong giờ 06:00 trên 0.16.6), không phải hồi quy.
- **A/B trên Gate thật (qua Cloudflare, `live-hello.mjs`):** hello thứ ba từ một khoá dùng một lần — trước (0.16.6, 07:12:49) đóng 4001 `bad hello`; sau (0.16.11, 07:33:33) nhận `{t:"hello.challenge", challengeId, challenge, alg:"ES256"}`, đóng ngay, không đề xuất. Sáu tệp công khai (`/`, `/admin`, `app.js`, `admin.js`, `devicekey.js`, `sw.js` v21) có sha256 trùng `runtime/web` của release.
- **Chưa đo:** đăng nhập bằng khoá và ghép đôi trên điện thoại thật qua Gate thật; bấm Quên khoá ở `/admin` Gate thật; công tắc `HERDGATE_DEVICE_KEYS=0` chỉ mới kiểm ở test + diễn tập (không tắt trên Gate thật). Herdview công khai (`herdview.phuongnb.io.vn`) không đổi: vẫn dist của `299d3619`, cửa sổ đang tắt.
