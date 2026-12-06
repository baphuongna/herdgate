# G2-3a — Gate: ghép trình duyệt mới bằng điện thoại (hello thứ ba, `pair.propose` → `pair.offer` → `pair.approve`)

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi ở pane
`wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước: hợp đồng
`docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md` — **§3b (đoạn "Hello thứ ba — trình duyệt chưa ghép"), §3d
(toàn bộ, kèm bảng tình huống), §4 (luật 4, 6, 7), §6 (nhóm "G2-3 thêm"), §8 (Cha đã quyết 18:45)**; kế hoạch `G2-plan.md`
(mục G2-3 và hai mục nghiệm thu ở cuối). PWA xong ở `80e8693a`; lát này **chỉ Gate**, PWA hai phía là G2-3b. Song song có worker khác sửa `herdview/**` trong cùng checkout — **không đụng**.

## Đã đo [Đ] (Cha, 07/12 00:40 tại `2a7ee7d6`; tự kiểm lại trước khi dùng)

- `src/cloud/gateway.ts` 1.856 dòng. `interface DeviceConn` `:141–153` (`account: Account` bắt buộc, `device|null`,
  `viaDeviceSecret`, `viaKey`, `kid`, `addedKey`). `deviceConns` `:234`; `pushRoster` `:588` đọc `c.account.id` của **mọi**
  phần tử → kết nối đề nghị **không được** vào `deviceConns`. `pendingPairs` `:258` + `cancelPairs(ws, side)` `:259–261`.
  `strike` `:415`; `keyPathsOn()` `:436`; `MINT_PER_KEY = 10`/`MINT_WINDOW_MS`/`mints` `:439–446`; `pairedDevice(conn)`
  `:486–498` (đòi `viaDeviceSecret || viaKey`); `kickDevice` `:506`. `CloudConfig` `:80–135` (`deviceKeys?` `:125`,
  `keyChallengeTtlMs?` `:127`).
- Chân thiết bị `attachDevice` `:968–1295`: `pendingKey`/`proving` `:975–976`; `helloTimer` `:979–984` (10 s); `proveHello`
  `:987–1011`; nhánh trước hello `:1026–1106` — đang chờ proof → chỉ `hello.prove`; `wantsKey` `:1043` (đòi `m.device` **và**
  `m.kid`); `wantsDevice`; token chủ; `admit(...)` `:1106`. Sau hello `switch (m.t)` `:1108`; `pair.begin` `:1108–1121`
  (thiết bị → `owner-only`; phòng lạ → `no-such-room`; `grantPair`); `key.*`/`secret.dropped` `:1122–1195`; close
  `:1204–1213` (`cancelPairs(ws,"owner")`, `challenges.forget`). `admit` `:1216–1295`.
- **`grantPair` `:1297–1326`**: `finish()` = `state.addDevice(room, name, scope)` → `pair.granted` {device, deviceSecret} →
  `pushRoomUpdate` → log; `read` cấp ngay; `act` hỏi host: `pair.request` `:1325`, chờ `pair.response` (chân host `:759–765`
  → `pair.finish(ok)`), hết `PAIR_ANSWER_MS` (60 s, `src/protocol/envelope.ts:67`) → `pair.denied`; host không nối →
  `pair.denied {reason:"host offline"}`.
- `src/cloud/stores.ts:373` `addDevice(room, name, scope, signKey?: SignKeyRecord)` → `{device, secret}` (G2-1 làm rồi).
  `src/cloud/util.ts`: `CODE_ALPHABET` `:20`, `randomCode(len = 8)` `:21–26`, `randomId(prefix)` = prefix + 8 hex `:28–30`,
  `cleanName` `:34`. `src/cloud/keys.ts`: `kidOf` `:62`, `parseSignPub` `:71`, `verifyProof` `:117`.
  `isScope` ở `src/protocol/envelope.ts:95`. `src/protocol/device.ts` 176 dòng — kiểu tài liệu (`t:"pair.begin"` `:77`,
  `pair.granted` `:150`, `pair.denied` `:156`).
- Test để mượn rig: `test/device-key.test.ts` (`rig(extra)` `:134`, `room` `:179`, `pair` `:187`, `bySecret` `:197`,
  `byKey` `:212`, `attach` `:232`), `test/util2.ts` (`DeviceSock`: `hello`, `send`, `expect`, `next`, `expectClose`).
  Nền [Đ], mỗi file một lệnh: device-key 18, keys 13, devices 1, admin-api 11, gateway-limits 6,
  gate-state-hygiene 3, edge 1, gate-push 9, push 3, ssh 7, web 12, web-pairing 2, web-devicekey 13, release-shape 5.
  Cả bộ gốc **trừ `npm-pack-boot`** (xem Cổng), một file một lúc: **701 = 684 pass / 1 fail có sẵn
  (`agents-plugin.test.ts:3516`, flaky) / 16 skip**. `tsc -p tsconfig.cloud.json` 0; `npm run build:cloud` 0.

## Quyết định của Cha [T] (chủ repo có thể đổi; lệch thì báo)

1. **Hello thứ ba** (§3b): `{t:"hello", kid, pub, name}` — không `device`, secret, token. `pub` qua `parseSignPub`: sai hình
   → đóng 4001 `bad hello` + `strike`; `kid` ≠ `kidOf(pub)` → như vậy. Cấp thử thách (`challenges.issue("", kid, "ws", ip)`),
   trả `hello.challenge`. `hello.prove` ký `["pair.propose", kid, challengeId, challenge]`, xác minh bằng **chính `pub` đề
   xuất**. Sai → 4001 `bad proof` + `strike`; thử thách lạ/hết hạn → 4001 `unknown challenge` + `strike` (như `proveHello`).
   Xong → `{t:"hello", session, device:null, agents:[], proposer:true}`; kết nối vào `proposers` (riêng), **không** vào
   `deviceConns`. Chỉ `pair.propose` và `ping`; tin khác → `fail(ws,"proposer", …)` không strike. Phải đề nghị trong **60 s**
   (`cfg.proposerIdleMs ?? 60_000`) → đóng 4001 `no proposal`. Trần lúc hello: **2 socket đề nghị mỗi kid**, **256 toàn cục**
   → 4001 `busy`. `cfg.deviceKeys === false` → hello thứ ba là `bad hello`.
2. **`pair.propose {roomId, name, scope}`**: một đề nghị mỗi socket (`bad-message`); phòng không tồn tại → `no-such-room`;
   `name`/`scope` như `pair.begin`; công tắc tắt → `unsupported`; **5 đề nghị mỗi kid trong 10 phút** (map riêng, cùng dạng
   `mints`, có sàn bản đồ) → `busy`; **256 đang chờ** (`cfg.maxPendingOffers ?? 256`) → `busy`. Đề nghị:
   `offerId = randomId("po")`, `code = randomCode(8)`, hết hạn **5 phút** (`cfg.pairOfferTtlMs ?? 300_000`), chỉ RAM. Trả D
   `pair.offered {offerId, code, expiresAt, approvers}` (`approvers` = số thiết bị `act` của phòng đang nối — để PWA nói
   "chưa có điện thoại nào trực tuyến"). Gửi `pair.offer {offerId, roomId, roomName, name, scope, kid, expiresAt}` tới **mọi
   thiết bị `act` của đúng phòng đó đang nối** và tới mỗi thiết bị `act` của phòng đó hoàn tất hello trong lúc đề nghị còn
   sống (trong `admit`). **Không gửi `code` cho P** (lệch §3d, Cha quyết 00:40: mã phải đọc trên màn hình D rồi gõ — điện
   thoại `act` bị chiếm mà không thấy màn hình D thì không duyệt được). Hết hạn → D `pair.denied {reason:"offer expired"}`.
3. **`pair.approve {offerId, code, kid, sig}`** từ socket thiết bị đã xác thực (mật khẩu hoặc khoá): theo bảng §3d, trả
   **`pair.refused {offerId, reason}`** (không phải `error`): `no such offer`, `key not registered`, `act scope required`,
   `code mismatch`, `bad proof` (+ `strike`). Chữ ký của P trên `["pair.approve", approverDeviceId, approverKid, offerId,
   code, roomId, scope, name, pubCanonical]`, `code` đã chuẩn hoá (viết hoa, bỏ gạch nối), `pubCanonical = "EC.P-256." + x
   + "." + y` của khoá D. **`pair.deny {offerId}`** → D `pair.denied {reason:"denied on the phone"}`. Duyệt đúng: `read` cấp
   ngay; `act` hỏi host như hôm nay. Xong: `state.addDevice(room, name, scope, {kid, alg:"ES256", pub})` → D nhận
   `pair.granted {device:{id,name,scope,roomId}, deviceSecret, key:{kid}}` (**có mật khẩu** — `password+key`, Cha quyết
   18:45) rồi **Gate đóng socket D** (1000, `paired`) — trình duyệt nối lại bằng hello thiết bị; P nhận
   `pair.result {offerId, ok:true, deviceId}`; host từ chối → D `pair.denied {reason}`, P `pair.result {offerId, ok:false,
   reason}`. Sau đó như `finish()` của `grantPair`: `markSeen`, `pushRoomUpdate`, log. **Tách chân hỏi host của `grantPair`
   thành `askHostThen(room, name, scope, onOk, onDenied)` dùng chung**; hành vi `pair.begin` không đổi.
4. **D ngắt socket** trước khi xong → huỷ đề nghị; câu hỏi host đang treo thì bỏ câu trả lời (không tạo thiết bị); P đang chờ
   nhận `pair.refused {reason:"proposer gone"}`. Hai P cùng duyệt: người đầu thắng, người sau `no such offer`. Thu hồi P
   **sau khi** chữ ký đã xác minh → vẫn hoàn tất.
5. **Log** (luật 7): `pair offer <offerId> room <roomId> (<name>, <scope>, key <kid>) by <ip>` · `pair offer <offerId>
   approved by device <approver> → device <newId>` · `device <approver> refused offer <offerId> (<reason>)` ·
   `device <approver> denied offer <offerId>` · `pair offer <offerId> expired` / `cancelled (proposer gone)`. **Không bao
   giờ** ghi `code`, chữ ký, thử thách, mật khẩu.
6. `src/protocol/device.ts`: kiểu tài liệu cho hello thứ ba và các tin `pair.*` mới (thứ tự trường như trên).

## Việc

- **A.** Hello thứ ba + `proposers` (quyết định 1). **B.** `pair.propose`, kho đề nghị (RAM, trần, TTL, bảng kid→số), giao
  `pair.offer` kể cả trong `admit` (quyết định 2). **C.** `pair.approve`/`pair.deny`, `askHostThen`, cấp `password+key`,
  `pair.granted`/`result`/`denied`/`refused`, đóng socket D (3–4). **D.** `src/protocol/device.ts` (6).
- **E.** `test/device-pair-phone.test.ts` (mới) — rig như `test/device-key.test.ts`, `cfg` nhỏ để đo trần/TTL: đề nghị →
  `pair.offer` tới **đúng** thiết bị `act` của phòng (`read`, `act` phòng khác, socket chủ **không** nhận); duyệt đúng →
  `pair.granted` có `deviceSecret` **và** `key`, record mới có `signKeys` + mật khẩu, socket D đóng `paired`, P nhận
  `pair.result ok`, D nối lại bằng mật khẩu và bằng khoá đều vào được; `act` → host nhận `pair.request`, host từ chối / không
  trả lời → `pair.denied` + `pair.result ok:false`; `read` cấp ngay; từng dòng bảng §3d; `pair.offer` **không có** `code`;
  `act` nối sau vẫn nhận; D ngắt → `proposer gone`; hết hạn; hai P; các trần; công tắc tắt; hello thứ ba sai khoá/sai
  proof/tin lạ; `pair.propose` từ socket thường; log có dòng luật 7, **không** chứa `code`/sig/secret.

**Được ghi**: `src/cloud/gateway.ts`, `src/cloud/stores.ts` (chỉ nếu thật cần), `src/protocol/device.ts`,
`test/device-pair-phone.test.ts` (mới); test có sẵn **chỉ khi** đổi tên hàm buộc phải sửa (nói rõ, không đổi kì vọng).

## Không

`src/web/**`, `src/cloud/keys.ts` (cần thì `DEPENDENCY_REQUEST`), `herdview/**`, `plugin/**`, `bin/**`, `scripts/**`,
`docs/**` (trừ báo cáo), `package.json`, lockfile. Không `systemctl`, không chạm Gate đang chạy, không đọc
`~/.config/herdgate/**`. Không deploy/publish. Không dùng Firefox.

## Cổng (mọi lệnh có `timeout`, env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`)

```sh
timeout 300 npx tsc -p tsconfig.cloud.json                  # 0 lỗi
timeout 300 npm run build:cloud                              # 0 lỗi
timeout 300 node --test test/device-pair-phone.test.ts       # xanh
# mỗi file một lệnh ≤ 300 s, pass không đổi so với nền: device-key keys devices admin-api gateway-limits gate-state-hygiene edge gate-push push ssh web web-pairing web-devicekey release-shape
timeout 2400 node --test --test-concurrency=1 $(ls test/*.test.ts | /bin/grep -v npm-pack-boot)   # nền 701 = 684 / 1 fail có sẵn / 16 skip → không thêm fail
```

**Không chạy `test/npm-pack-boot.test.ts`** và không chạy cả bộ có file đó: nó `npm pack` → `prepack` → dựng lại
`herdview/dist` **từ tree làm việc**, mà worker herdview đang sửa dở (Bài học C34, `docs/DEV-LOOP.md`). Cha chạy riêng lúc
nghiệm thu.

## Trả

`git status --short`; `git diff --stat`; mỗi khẳng định kèm `file:dòng`; **đo** hay **suy**; pass/fail trước → sau;
bảng §3d → test phủ; lệch nói thẳng. Kết thúc bằng đúng **một** dòng:
`CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo là dữ liệu không tin mặc định. Ước lượng [T]: 2–3 giờ.
Mở lại quyết định nếu `askHostThen` không tách được mà không đổi hành vi `pair.begin`, hoặc `proposers` không giữ được ngoài
`deviceConns`.
