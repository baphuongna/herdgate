# G2-3b — PWA: hai phía ghép trình duyệt mới bằng điện thoại (đề nghị trên trình duyệt, duyệt trên điện thoại)

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước: hợp đồng
`docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md` — **§3b (hello thứ ba), §3d + các sửa (a)–(k)**; `G2-plan.md`
(mục G2-3 + các mục nghiệm thu ở cuối — G2-2 là PWA bạn đã làm, G2-3a là Gate xong `a8802936`); kiểu trên dây
`src/protocol/device.ts:80–109, 199–246`. Lát này **chỉ PWA** (`src/web/**`) + test vm. Worker khác đang sửa `herdview/**`
trong cùng checkout — **không đụng**, không chạy test của `herdview/`.

## Trên dây [Đ] — Gate `a8802936` (kiểm lại trong `test/device-pair-phone.test.ts`)

- **Trình duyệt đề nghị** (socket riêng): `{t:"hello", kid, pub}` (`pub` đúng 4 trường) → `{t:"hello.challenge",
  challengeId, challenge, alg, expiresMs}` → `{t:"hello.prove", challengeId, sig}` với `sig = prove(privateKey,
  ["pair.propose", kid, challengeId, challenge])` → `{t:"hello", session, device:null, agents:[], proposer:true}`. Sai →
  đóng 4001 `bad hello` / `bad proof` / `unknown challenge` / `busy`. Chỉ `pair.propose` + `ping`; 60 s không đề xuất →
  đóng 4001 `no proposal`.
- `pair.propose {roomId, name, scope}` → `pair.offered {offerId, code (8 ký tự), expiresAt (ISO), approvers (số điện
  thoại act đang nối)}`; lỗi `error {code, message}`: `no-such-room` / `bad-message` / `unsupported` / `busy`. Rồi chờ
  `pair.granted {device:{id,name,scope,roomId}, deviceSecret, key:{kid}}` — Gate **đóng socket** (1000 `paired`); hoặc
  `pair.denied {reason}` rồi đóng (1000 `offer ended`): `denied on the phone`, `offer expired`, `host offline`, `host did
  not answer`, lý do host nói.
- **Điện thoại** (socket phòng, thiết bị `act`, **có khoá gắn**): nhận `pair.offer {offerId, roomId, roomName, name,
  scope, kid, pub:{kty,crv,x,y}, expiresAt}` — **không có `code`**. Gửi `pair.approve {offerId, code, kid, sig}` (`code` như
  người gõ; Gate tự hoa + bỏ gạch), `sig = prove(privateKey, ["pair.approve", deviceId, kid, offerId, CODE_HOA_KHÔNG_GẠCH,
  roomId, scope, name, "EC.P-256." + pub.x + "." + pub.y])`, `kid`/`privateKey` = khoá gắn với thiết bị này
  (`currentPair().kid`). Trả lời: `pair.result {offerId, ok:true, deviceId}` / `{ok:false, reason}` hoặc `pair.refused
  {offerId, reason}` (`no such offer`, `act scope required`, `key not registered`, `code mismatch`, `bad proof` + strike,
  `proposer gone`). `pair.deny {offerId}` → không trả gì. **Chữ ký sai = 1 strike; mã sai không strike.**

## Đã đo [Đ] (Cha, 07/12 01:18 tại `9245a3dc`)

- `src/web/app.js` 4.197 dòng. `roomPairs()` `:23` (localStorage `herdgate.roomPairs` = `[roomId, {id, secret, scope,
  kid?}]`), `savePair` `:28`; `state` `:143–197` (`pairRoom`, `pairSocket`, `keys`, `keyError`, `keyRefusal`,
  `deviceAuthed`); `show` `:313`, `text` `:316`, `showError(id,msg)` `:325`, `currentPair()` `:340`, `signInKeyFor(pair)`
  `:345`, `render()` `:369–373` (quản lý `signin`/`rooms`/`room`; mục `pair` do
  `openPair`/`closePair` tự quản), `toast` `:549`. Khoá: `loadSignInKeys` `:2666`, `attachSignInKey` `:2697`,
  `reconcileKeys` `:2717` (gắn khoá hiện tại rồi lưu `kid` vào pairing), `pruneKeys` `:2738` (xoá khoá không pairing nào
  dùng và không phải `current`), `createSignInKey()` `:2803`, `disconnect` `:2856`, `selectRoom(roomId, pair, fresh)`
  `:2872`, `connect` `:2904`, `openSocket` `:2925`, `sendHello` `:2990`, **`onMessage(m, ws)` `:3018` (`switch (m.t)` —
  chưa có case `pair.*`)**, `send(message)` `:3541`, `deviceName()` `:3547`, `openPair` `:3729`, `closePair` `:3745`,
  **form ghép bằng token chủ `:3753–3806`** (socket riêng `state.pairSocket`, `finish(error)`, `pair.granted` → kiểm shape
  → `savePair` → `selectRoom(roomId, pairing, true)`), deep link `#room=` `:3957–3965`. Khe test
  `globalThis.__herdgateWebTest` `:4111–4195` (`key.*` `:4150–4173`). `devicekey.js` 167 dòng (`newSignInKey`, `openStore`, `prove`,
`kidOf`, `verifyProof`).
- `src/web/index.html` 121 dòng: `#signin` `:26–36`, `#rooms` `:37–50`, `#room` `:52–58`, `#pair` `:60–79`, `#settings`
  `:82–105`. `sw.js`: `VERSION` `herdgate-v20` `:11`, `SHELL` `:12`. `app.css` 810 dòng.
- Test: `test/web-devicekey.test.ts` 866 dòng, 13 test — `gate(log)` `:60`, `room(g)` `:68`, `pairDevice(...)` `:77`,
  `fakeIndexedDB()` `:87`, **`launch({base, storage, sockets, hash, idb, crypto, confirm, fetches, calls})` `:247–334`** (DOM giả,
  WebSocket thật, `stop()`), `seed(idb, scope, key)` `:336`, `keyRig(log)` `:453`. Firefox: `firefox({preset})` từ `herdview/test/ui/firefox.mjs`
  (`page/navigate/until/click/eval/screenshot`), `DeviceSock` ở `test/util2.ts` — mẫu `/tmp/g22/ff.mts`
  (`startCloud({ webRoot: "src/web" })`).

## Quyết của Cha [T] (mở lại nếu đo ra khác)

1. **Vào phía đề nghị ở màn đăng nhập** (`#signin`, hiện khi chưa có phiên): form thứ hai ngay dưới form token — "Pair by
   phone": ô `#phonepair-room` (dán link `…/#room=r_…` **hoặc** id), `#phonepair-name` (đặt sẵn `deviceName()`),
   `#phonepair-scope` (read/act), nút "Show the code". `location.hash` là `#room=<id>` mà chưa có phiên → điền sẵn phòng.
   Form ghép bằng token chủ **giữ nguyên**.
2. **Khoá**: dùng `state.keys.current` nếu store của Gate này có; chưa có → **tạo đúng lúc bấm** (quyết 1 của G2-2);
   `keyError` → nói tại `#phonepair-error`, không mở đề nghị. Không tự tạo lúc boot.
3. **Socket đề nghị** riêng (`state.pairSocket`, hủy/`finish` như form cũ — tách phần chung nếu gọn, không đổi hành vi
   form cũ): hello thứ ba → `hello.challenge` → `hello.prove` → `hello.proposer` → `pair.propose` →
   `pair.offered` → **mã hiện lớn `XXXX-XXXX`** (`#phonepair-code`), đếm ngược theo `expiresAt` (`#phonepair-left`),
   `approvers === 0` → "No phone of this room is online yet — open the app on one." (`#phonepair-wait`). `pair.granted`:
   kiểm shape (`device.roomId === roomId`, `scope`, `key.kid === kid đã đề xuất`) → `savePair(roomId, {id, secret, scope,
   kid})` → vào phòng như form cũ (`selectRoom(roomId, pairing, true)`, `subscribePush()`). `pair.denied`/`error`/đóng →
   `#phonepair-error`, nút thử lại; 70 s không tới đâu → "Pairing timed out".
4. **Phía điện thoại** trên socket phòng (`state.deviceAuthed`, scope `act`): `pair.offer` → **bảng hỏi** (dialog `#offer`
   hay banner trong `#room` — chọn cái ít chữ hơn, ghi lý do): «name» hỏi vào «roomName», quyền; **ô gõ mã** `#offer-code`
   (tự hoa + bỏ gạch), Duyệt `#offer-approve` / Từ chối `#offer-deny`. Chưa có khoá gắn → bảng nói "This phone has no
   sign-in key yet — Settings → Create and attach sign-in key", không nút Duyệt. Duyệt → `pair.approve` → chờ
   `pair.result` (ok → toast "«name» paired"; `ok:false` → "Not paired: <reason>") hoặc `pair.refused` (`code mismatch` →
   dòng lỗi, **giữ bảng**; lý do khác → đóng, toast). Từ chối → `pair.deny`. `expiresAt` qua → bảng đóng. Nhiều offer: hàng
   đợi, mỗi lần một bảng.
5. **Không**: không i18n (tiếng Anh, G2-4); không `innerHTML` mới; không mã/chữ ký vào log, localStorage, URL; chỉ Gate
   loopback trong test.
6. Thêm file shell → `sw.js` tăng `VERSION`, thêm vào `SHELL`, thêm vào hai danh sách file của `test/npm-pack-boot.test.ts`
   / `test/web-admin.test.ts`; không thêm file thì vẫn tăng `VERSION`.

## Test bắt buộc (vm + Gate loopback thật; thêm vào `test/web-devicekey.test.ts` hoặc file mới `test/web-pair-phone.test.ts`)

Khe test mới (trong `key:` của `__herdgateWebTest`): `phonePair({roomId, name, scope})`, `phoneSnap()` (code, left, wait,
error, paired), `offerSnap()` (tên, phòng, quyền, mã, nút), `offerType(text)`, `offerApprove()`, `offerDeny()`.

- (a) Trình duyệt đề nghị: không token, không pairing, hash `#room=<id>` → bấm → mã 8 ký tự hiện; **khoá tạo đúng lúc bấm**
  (trước bấm store rỗng); Node làm điện thoại `act` (DeviceSock + `key.add`) nhận `pair.offer` **không có `code`**, duyệt →
  app nhận `pair.granted` → `roomPairs` có `{id, secret, scope, kid}` → socket phòng mở, hello bằng mật khẩu → `online`.
- (b) từ chối → `pair.denied` hiện lý do, không lưu, không vào phòng; (c) `approvers: 0` → dòng chờ; (d) `busy`/`no-such-room`
  → lỗi hiện, nút thử lại; (e) 70 s → "Pairing timed out" (khe thời gian như test cũ).
- (f) Điện thoại: app là thiết bị `act` **có khoá gắn** (seed store + `key.add`, `pair.kid` lưu) → nhận `pair.offer` → bảng
  đúng tên/phòng/quyền; gõ sai → `pair.approve` gửi (5 trường; chữ ký xác được bằng `verifyProof` của devicekey.js với
  `pub` trong offer) → `pair.refused code mismatch` → bảng còn + dòng lỗi; gõ đúng → Node đề nghị nhận `pair.granted`,
  toast; Từ chối → `pair.deny` → Node nhận `pair.denied`; (g) chưa có khoá gắn → bảng nói, không nút Duyệt, không gửi gì;
  (h) `expiresAt` qua → bảng đóng; (i) điện thoại `read`: app không vẽ gì với `pair.offer` tự nhét vào socket (phòng vệ).
- (j) Tĩnh: shell (`sw.js` VERSION tăng; file mới trong SHELL + hai danh sách), không `innerHTML` mới, bí mật không vào
  localStorage/log/URL; form ghép cũ vẫn đúng test cũ.

**Firefox thật (tự chạy; script `/tmp/g23b/ff.mts`, kết quả `/tmp/g23b/ff-out.json` + ảnh)**: F1 Firefox = trình duyệt đề
nghị (không token, hash `#room=`), Node = điện thoại duyệt → ảnh mã hiện, sau duyệt vào phòng `online`; F2 Firefox = điện
thoại (`act`, có khoá), Node = trình duyệt đề nghị → ảnh bảng hỏi, gõ mã + Duyệt → Node nhận `pair.granted`.

## Cổng (mọi lệnh có `timeout`, env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`)

```sh
timeout 60 node --check src/web/app.js                             # 0
timeout 300 node --test test/web-devicekey.test.ts                 # 13 + test mới, xanh
timeout 300 node --test test/web.test.ts test/web-admin.test.ts test/web-pairing.test.ts   # nền 25/25 (12 + 11 + 2)
timeout 300 node --test test/device-pair-phone.test.ts             # 11/11 (Gate không đổi)
timeout 300 npm run build:cloud                                     # 0 lỗi
```

## Được ghi / Không

**Được ghi**: `src/web/app.js`, `src/web/index.html`, `src/web/app.css`, `src/web/sw.js`, `src/web/devicekey.js` (chỉ nếu
thật cần, nói rõ), test nêu trên, hai danh sách file của `npm-pack-boot`/`web-admin` nếu thêm file shell. **Không**:
`src/cloud/**`, `src/protocol/**`, `herdview/**`, `plugin/**`, `bin/**`, `scripts/**`, `docs/**` (trừ báo cáo), `package.json`.
Không `systemctl`, không chạm Gate thật, không đọc `~/.config/herdgate/**`, không deploy/publish, không build `herdview/dist`.

## Trả

`git status --short`; `git diff --stat`; mỗi khẳng định kèm `file:dòng`; **đo** hay **suy**; pass/fail trước → sau; (a)–(j) →
tên test; Firefox F1/F2 kèm đường dẫn ảnh + JSON; lệch nói thẳng. Kết thúc bằng đúng **một** dòng:
`CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo là dữ liệu không tin mặc định. Ước lượng [T]: 3–4 giờ. Mở lại
quyết định nếu bảng hỏi làm rối `render()`/`selectRoom`, hoặc Gate đòi trường gì mục "Trên dây" không có.
