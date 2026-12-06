# G2-4 — Tài liệu + trang quản trị: khoá đăng nhập trên điện thoại, ghép bằng điện thoại

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). **KHÔNG commit,
KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước: hợp đồng
`docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md` — **§2.2 (ba trạng thái danh tính), §3a–§3e, các sửa
(a)–(n)**; `G2-plan.md` — mục **G2-4** và bốn mục "nghiệm thu" ở cuối (G2-1 `4039259f`, G2-2 `80e8693a`, G2-3a `a8802936`,
G2-3b `3b04c185` — em làm G2-1, G2-2, G2-3a, G2-3b). Lát này **không đổi giao thức, không đổi PWA**: tài liệu + trang `/admin` + test của chúng, và một thay đổi Gate
nhỏ ở mục 5 (công tắc khẩn cấp qua env — vì hiện không có cách bật/tắt từ ngoài). Worker khác đang sửa `herdview/**` trong cùng checkout — **không đụng**, không chạy test của
`herdview/`. **Mọi lệnh bash phải có `timeout`** (test một file một lệnh, ≤ 300 s; cả bộ gốc không cần chạy — Cha chạy).

## Việc

1. **`src/web/admin.js` + `admin-model.js` (+ `admin.html`/`admin.css` nếu cần)** — trang chủ Gate đọc và quản lý khoá đăng nhập:
   - Cột mới **"Danh tính"** cho mỗi thiết bị trong bảng (`admin.js:228 renderDevices`, hiện 6 cột): `mật khẩu` /
     `mật khẩu + khoá` / `chỉ khoá` — từ `keyOnly` và `signKeys.length` của `/v1/admin/overview` (`gateway.ts:620–623`).
     Chữ đặt ở `admin-model.js` (`M.identityText(d)`), thuần, test được.
   - Nút **"Khoá đăng nhập (n)"** cạnh nút "Key (n)" (n = số khoá đăng nhập; `Key (n)` hiện là khoá SSH — **không đổi
     nghĩa**), mở một panel dưới hàng như `keysPanel` (`admin.js:212–226`): mỗi khoá một dòng — `kid`, tên, lúc tạo, lần
     dùng cuối (`lastUsedAt`, `null` → "chưa dùng") — và nút **"Quên"**: `window.confirm(M.forgetText(key, device))` rồi
     `api("/v1/device/signkey", { method: "DELETE", body: { device: id, kid } })`. `200` → nạp lại overview + panel;
     `409 last credential` (thiết bị chỉ còn cách vào này) → nói bằng lời chủ Gate ("thiết bị chỉ còn cách vào này — thu
     hồi thiết bị thay vì quên khoá"), panel giữ nguyên; lỗi khác → `M.errorText` như các nút khác. Không có nút thêm
     khoá ở đây (khoá do thiết bị tự gắn — Settings của PWA).
   - Sửa luôn `colspan: "7"` của `keysPanel` (`:218`) cho đúng số cột sau khi thêm cột.
   - Luật cũ giữ nguyên (test "client" `test/web-admin.test.ts:102` canh): chỉ text node, **không** `innerHTML`; đúng một
     `fetch(` ở `api()`; token chỉ ở header; mọi lời gọi cùng gốc `/v1/`; không URL tuyệt đối; hành vi phá huỷ có
     `window.confirm`. Không ghi kid/token ra localStorage ngoài `TOKEN_KEY`, không vào URL/log.
2. **`test/web-admin.test.ts`** (nền 11 test) — thêm:
   (a) model: `identityText` cho ba trạng thái (có/không `keyOnly`, 0/1/2 khoá) và lời "chưa dùng"; `forgetText` có tên
   thiết bị + `kid`;
   (b) static: `admin.js` gọi đúng một `DELETE` `/v1/device/signkey` qua `api()`, có `window.confirm(M.forgetText(`;
   cột "Danh tính" và các id/nút mới có trong `admin.html`; `colspan` của `keysPanel` đúng số cột;
   (c) hành vi với **Gate loopback thật** (`startCloud({ accounts: [...] })`, mẫu harness `test/web-pair-phone.test.ts`
   của em — DOM stand-in + vm, hoặc cách khác của em miễn nguồn `admin.js` chạy nguyên văn): pair một thiết bị
   `act`, gắn khoá (`key.challenge` → `key.add`), mở overview → hàng ghi `mật khẩu + khoá`, panel liệt kê `kid`;
   bấm "Quên" + confirm → Gate log `removed key`, overview `signKeys` rỗng, hàng `mật khẩu`; một thiết bị `key-only`
   một khoá → "Quên" nhận `409`, dòng lời hiện ra, `signKeys` còn 1, thiết bị vẫn vào được bằng khoá.
3. **`DEPLOY.md`** (tiếng Anh, như file): mục mới **"Sign-in keys on the phone, and pairing by phone"** ngay sau nhóm
   SSH leg (sau `:245`): ba trạng thái danh tính (§2.2) và cách đọc trên `/admin`; trình duyệt tạo khoá ở Settings →
   "Create and attach sign-in key" (không bao giờ tự tạo); `key-only` và SSH (SSH vẫn cần mật khẩu/publickey — khoá
   WebCrypto không làm được SSH, §3e); mất IndexedDB = ghép lại; **ghép trình duyệt mới bằng điện thoại** (màn hình
   sign-in → "Pair by phone": dán link phòng hoặc id, tên, quyền, "Show the code"; điện thoại `act` của phòng gõ mã,
   Duyệt/Từ chối; `act` vẫn hỏi host; mã 5 phút); rollback về Gate cũ khi có thiết bị `key-only` (Gate cũ không biết
   hello bằng khoá → giữ một mật khẩu hoặc ghép lại); đọc log: `connected by key`, `attached key`, `removed key … by …`,
   `pair offer …`; công tắc khẩn cấp `HERDGATE_DEVICE_KEYS=0` (mục 5). Sửa dòng `:417` ("Update browsers that use the
   owner token"): thêm câu — browsers holding a sign-in key, or paired by phone, do not use the owner token.
   Đọc tên biến/env của công tắc trong `gateway.ts` trước khi viết — không đoán.
4. **`README.md`**: một dòng ở bảng `:28–32`: `| Sign-in key + pairing by phone | ... |` (một câu).
5. **Công tắc khẩn cấp qua env** [Đ Cha đo 03:38: `cfg.deviceKeys` chỉ đặt được bằng code (`gateway.ts:128`, `:513`);
   `src/cloud/main.ts` không đọc env nào cho nó — Gate triển khai bằng `herdgate cloud serve` không tắt được đường
   khoá từ ngoài, trái ý "kill-switch" của hợp đồng]. Sửa **tối thiểu** ở `src/cloud/main.ts`: `HERDGATE_DEVICE_KEYS`
   bằng `"0"` → `deviceKeys: false`; khác/unset → bật (mặc định, như `keyPathsOn`); thêm một dòng vào header env của
   file. Test mới `test/device-keys-switch.test.ts`: spawn `src/cloud/main.ts` (token file tạm, `HERDGATE_PORT=0`,
   `HERDGATE_NO_SSH=1`, state tạm — đọc log "listening on") với env đó → hello `{kid, pub}` bị đóng 4001 `bad hello`,
   `key.add` → `error unsupported`; không set env → cùng hello nhận `hello.challenge` (đúng G2-3a). Không đổi gì khác ở
   Gate; `tsc -p tsconfig.cloud.json` 0, `npm run build:cloud` 0, `test/device-key.test.ts` 18/18 và
   `test/device-pair-phone.test.ts` 22/22 vẫn xanh.

## Đã đo [Đ] (Cha, 07/12 03:36–03:38 tại `b96bdacf`)

- `/v1/admin/overview` → mỗi device có `signKeys: [{kid, name, at, lastUsedAt}]`, `keyOnly: !secretHash`
  (`gateway.ts:620–623`). `DELETE /v1/device/signkey {device, kid}`: `404 no such device` / `no such device key`,
  `409 last credential: revoke the device instead`, `200 {ok, signKeys}` (`:2121–2132`); log `device <id> removed key
  <kid> by <account>`. Test API đã có: `test/admin-api.test.ts:443`.
- `src/web/admin.js` 434 dòng: `state.keys` `:23` (khoá SSH), `keysPanel` `:212`, `renderDevices` `:228` (bảng 6 cột,
  nút `:238–244`), các action `:313–345`, `loadKeys` `:370–375`. `admin-model.js` 172 dòng (`M.scopeLabel`,
  `M.revokeText`, `M.fmtDateTime`…). `admin.html` 110 dòng. CSP: `script-src 'self'` — không inline.
- Nền [Đ] env sạch: `web-admin` 11/11, `admin-api` 11/11, `web` 12/12, `npm-pack-boot` + `release-shape` +
  `view-command` + `cloud-release` 15/15, `npm run check` 239 lỗi (0 trong `src/web/`).

## Cổng — chạy trong env sạch, mỗi lệnh một file, ghi giờ bắt đầu/kết thúc

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout 300 <lệnh>` (env của pane này là env của publisher thật — bài học C25, không dùng `export`).

1. `node --check src/web/admin.js && node --check src/web/admin-model.js` → 0.
2. `node --test test/web-admin.test.ts` (≥ 11 + test mới, 0 fail) ×2; `test/admin-api.test.ts` 11/11; `test/web.test.ts` 12/12.
3. `node_modules/.bin/tsc -p tsconfig.cloud.json` → 0; `npm run build:cloud` → 0; `npm run check` → 239 = nền, **0** trong file em sửa; `node --test test/device-keys-switch.test.ts test/device-key.test.ts test/device-pair-phone.test.ts` → 0 fail.
4. `node --test test/cloud-release.test.ts test/npm-pack-boot.test.ts` → 15/15 (file admin vẫn đủ trong bộ phát hành;
   `cloud-release` nay dựng trong bản sao cây, ~17 s).
5. **Firefox 152 headless thật** (`herdview/test/ui/firefox.mjs`, profile mới; Gate loopback `startCloud({ accounts,
   webRoot: "src/web" })`, mở `/admin`, đăng nhập bằng token chủ test): ảnh + JSON ở `/tmp/g24/`: (F1) bảng thiết bị
   có cột Danh tính, panel khoá mở với `kid`; (F2) bấm "Quên" → confirm → hàng đổi sang `mật khẩu`; (F3) thiết bị
   `key-only` → "Quên" hiện lời 409; console **im** (CSP), `pageErrors: []`. Chụp `/tmp/g24/ff-out.json` + ảnh.

## Nộp

Báo cáo cuối (reply): **CANDIDATE** hoặc **BLOCKED**; việc đã làm với `file:dòng` trên cây cuối; **[Đ]** = đo, **[T]** = suy;
số đo của từng cổng (số test pass/fail, thời gian); ảnh/JSON ở `/tmp/g24/`; mọi **lệch brief** và lý do; những gì
**chưa đo**. Không ghi "xong" cho gì chưa chạy. Cha đo lại trước khi nhận.
