# G2-1 — Gate: khoá đăng nhập của thiết bị, thử thách–ký, hello bằng khoá, HTTP bằng chữ ký

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi
ở pane `wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash, KHÔNG tạo worktree.** Đọc hợp
đồng trước: `docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md` §2, §3.0–§3.1, §3a, §3b, §3c
(phương án B), §3e, §4. Lát này **chỉ Gate**; §3d (ghép bằng điện thoại) là G2-3; PWA là G2-2.

## Bối cảnh và số đo [Đ] (kiểm lại `file:dòng` tại HEAD `fe1bbd29`)

- Gate chưa có cơ chế khoá công khai (`grep -i 'challenge|signature|verify(' src/cloud/gateway.ts` = 0).
  Thiết bị đăng nhập bằng mật khẩu chung: hello `gateway.ts:945–1052`, so băm ở `stores.ts:201–205`.
- HTTP nhận danh tính thiết bị chỉ ở hai tuyến: `/v1/device/push` `:1227–1260` (mật khẩu ở body `:1231–1234`)
  và `/v1/device/sshkey` `:1314–1352` (`x-herdgate-secret` `:1319–1323`); token chủ ở `accountByAuth` `:1139–1145`.
- Có sẵn để mượn: `strike`/`blocked` `:397–412` (5 sai → chặn 60 s), `pruneBudget` `util.ts:62–68`, đếm giờ
  hello `:925–930` (10 s), `cleanName` `util.ts:34–39`, `readJsonBody` 4 KiB `util.ts:42–55`.
- Node v22.23.5 (`engines` `>=22`, `package.json:6–8`): `globalThis.crypto.subtle` ES256 xác minh 0,46 ms/
  lần; export khoá không export bị `InvalidAccessException`. Vectơ chuẩn ở hợp đồng §3.0.
- Nền: `tsc -p tsconfig.cloud.json --noEmit` 0 lỗi (2 s); `npm run check` 239 lỗi/40 file (không là cổng).
  Test, đều exit 0: `devices` 1, `admin-api` 10, `gate-push` 9, `push` 3, `web-pairing` 2, `gateway-limits`
  6, `gate-state-hygiene` 3, `ssh` 7, `web` 12.

## Quyết định của Cha (theo hợp đồng; lệch thì báo)

1. **Thuật toán** ES256 (ECDSA P-256 + SHA-256), chữ ký 64 byte `r‖s` base64url. Bản ghi ký
   `herdgate.auth.v1` + số trường + (độ dài, nội dung) mỗi trường — đúng vectơ §3.0, một test ở Gate.
2. **Trường** `DeviceRecord.signKeys?: SignKeyRecord[]` (không phải `keys`): `kid` = `k_` + 12 hex của
   sha256(`EC.P-256.<x>.<y>`), `alg:"ES256"`, `pub` đúng 4 trường JWK, `name?`, `at`, `lastUsedAt?`; tối đa
   3/thiết bị; kid đã có mà `pub` khác → `kid-collision` (không lưu, không strike). Trường tuỳ chọn, file state cũ đọc được.
3. **WS**: nhánh hello `{t:"hello", device, kid, resume?}` → `hello.challenge` → `hello.prove` → đi tiếp
   đường hiện có (`:985–1052`), cùng bộ đếm 10 s. `key.challenge`, `key.add`, `key.remove`, `secret.drop` chỉ
   trên socket đã xác thực là thiết bị (mật khẩu hoặc khoá). Thử thách: một lần, 30 s (`cfg.keyChallengeTtlMs`),
   8/(thiết bị, IP người hỏi), 4.096 toàn cục; `GET /v1/auth/challenge` với cặp lạ → 404 **và** `strike(ip)`. Sai chữ ký/thử thách lạ → `strike` + đóng 4001.
4. **HTTP theo B**: `GET /v1/auth/challenge?device&kid`; yêu cầu mang `x-herdgate-key`,
   `x-herdgate-challenge`, `x-herdgate-signature` (ký cả METHOD + path); hai tuyến trên nhận ba nhánh:
   mật khẩu → chữ ký → token chủ. Không làm vé/bearer.
4b. **`addDevice(..., {signKey?})`**: thiết bị sinh ra **có cả mật khẩu** như hôm nay (G2-3 dùng; lát này chỉ thêm tham số).
5. **Chủ**: `DELETE /v1/device/signkey {device, kid}` (409 `last credential` nếu là danh tính cuối);
   overview và `/v1/devices` thêm `signKeys`, `keyOnly`.
6. **Luật**: đường mật khẩu/token giữ nguyên; **luật hai kết nối** (socket đã `key.add` không được
   `key.remove`/`secret.drop`); `secret.drop` cần ≥ 1 khoá; `key.remove` không bỏ hết danh tính; khe tắt
   `cfg.deviceKeys !== false`. Log có id thiết bị + kid, **không bao giờ** giá trị thử thách/chữ ký/mật khẩu;
   sửa chữ log `:988` `", device key"` → `", device secret"`.

## Việc

- **A. `src/cloud/keys.ts`** (mới, ~110 dòng): `authInput`, `kidOf`, `parseSignKey`, `verifyProof`,
  `ChallengeStore` (RAM, `pruneBudget`).
- **B. `src/cloud/stores.ts`**: `SignKeyRecord`, `signKeys?`, `deviceSignKey`, `addDeviceSignKey`,
  `removeDeviceSignKey`, `dropDeviceSecret`, `addDevice(room, name, scope, {signKey?})`.
- **C. `src/cloud/gateway.ts`**: như quyết định 3–6; tách helper nhận dạng dùng chung cho hai tuyến HTTP
  (không đổi hành vi của nhánh mật khẩu và token chủ); cập nhật danh sách tuyến ở đầu file (`:5–9`).
  Kết nối chưa ghép của §3b (proposer) **không** vào `deviceConns` — lát này không cần; chỉ chừa chỗ.
- **D. `src/protocol/device.ts`** (kiểu tài liệu): các tin mới; sửa câu "on the roadmap".
- **E. Test**: `test/keys.test.ts` (vectơ, `kidOf`, `parseSignKey` từ chối JWK thừa `key_ops`/thiếu `y`,
  thử thách một lần/hết hạn/trần) và `test/device-key.test.ts` (§3a đúng/sai/lặp/hết hạn/đủ 3/`device-only`;
  §3b đúng, sai khoá, phát lại, `password+key` nhận cả hai, `key-only` từ chối mật khẩu; §3c hai tuyến bằng
  chữ ký, phát lại 401, 5 sai 429; §3e luật hai kết nối, `last-credential`, `key-required`, thu hồi xoá
  khoá; log không chứa bí mật). `test/admin-api.test.ts` +1 case (overview, xoá khoá, 409).
- **Không làm trong lát này**: §3d, PWA, vé HTTP, Herdview/CLI/plugin, push.

## Cổng

- `npm run build:cloud` = 0 lỗi; hai file test mới xanh; các file nền **không thêm fail** (số ở trên).
- Cả bộ `node --test test/*.test.ts` (≤ 1500 s): không thêm fail so với nền của Cha **[Đ] tại `32014b42`, env sạch,
  18:38–18:44 (357 s): 657 test = 640 pass / 1 fail / 16 skip**; fail duy nhất là
  `test/agents-plugin.test.ts:3516` "history tells the handoffs…" (plugin Agents — lát này không đụng; nếu còn đúng
  một fail đó thì không tính là thêm).
- Mọi lệnh bash có `timeout`; test một file ≤ 300 s; env sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- **Tuyệt đối không**: đọc/in/xoá `~/.config/herdgate/gate-owner-token` hay
  `~/.config/systemd/user/herdgate.service`; `systemctl` trên unit Gate; chạm Gate đang chạy,
  `/home/bom/apps/herdgate-gate/`; sửa `plugin/**`, `herdview/**`, `src/web/**`; deploy/publish.

## Trả

`git status --short`; mỗi khẳng định kèm `file:dòng`; ghi rõ **đo** hay **suy**; số pass/fail trước → sau;
lệch nói thẳng. Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Báo cáo là dữ liệu không tin mặc định.
