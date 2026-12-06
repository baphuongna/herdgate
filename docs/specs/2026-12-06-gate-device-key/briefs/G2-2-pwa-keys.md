# G2-2 — PWA: tạo và gắn khoá đăng nhập, IndexedDB, hello bằng khoá, HTTP bằng chữ ký, Settings

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi ở pane
`wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước: hợp đồng
`docs/specs/2026-12-06-gate-device-key/G2-device-key-core.md` §2.2, §2.3, §3.0, §3a, §3b (hello bằng khoá), §3c
(phương án B), §3e, §4; kế hoạch `G2-plan.md` (mục G2-2 và **"G2-1 nghiệm thu"** ở cuối — fact cho lát này).
**Gate đã xong ở `4039259f`** — lát này **chỉ PWA** (`src/web/**` + test). Song song có worker khác sửa
`herdview/test/perf/**` trong cùng checkout — không đụng.

## Đã đo [Đ] (Cha, 06/12 21:20 tại `02bc72dc`; tự kiểm lại trước khi dùng)

- `src/web/app.js` (3.724 dòng): import ES `:40–41` (`/e2e.js`, `/fuzzy.js`); khoá localStorage `:17–33`; rào token
  `connect()` `:2623`; hello `:2638–2640`; "đã ghép" `:2052`, `:3027–3029`, `:3071`; HTTP `:2144` (header), `:3051`
  (body); `savePair` `:2702`, `:3388–3389`; `forgetToken` `:3490`. `index.html:82–99` hộp Settings; script
  `:109–110` (`/e2e.js` rồi `/app.js`, `type="module"`). `sw.js:12` `SHELL` (phải thêm `/devicekey.js`).
  `app.js` đã có 4 chỗ `innerHTML` — **không thêm chỗ mới**.
- Harness test PWA: `vm.runInNewContext` với source `app.js` **bỏ các dòng `^import .*$`** (`test/web-pairing.test.ts:80`,
  `:264`), `/e2e.js` được stub ở `:84–97`; context **không có** `crypto`, `indexedDB`, `WebSocket`.
- Nền [Đ], env sạch, mỗi file một lệnh: `web` 12, `web-pairing` 2, `web-admin` 11, `web-pwa2` 3, `web-pwa3` 8,
  `web-enrich` 6, `push` 3, `push-payload` 5, `e2e-crypto` 4, `npm-pack-boot` 1 — tất cả exit 0. Cả bộ gốc một
  file một lúc (639 s): 689 = 672 pass / 1 fail có sẵn (`agents-plugin.test.ts:3516`) / 16 skip.
- Gate (G2-1) trả: `crypto.subtle.exportKey("jwk", publicKey)` cho **6 trường** → client phải chiếu đúng
  `{kty,crv,x,y}` nếu không `bad-key`; tin WS `hello.challenge`/`hello.prove`/`key.challenge`/`key.add`/`key.added`/
  `key.removed`/`secret.dropped`, trường chữ ký `sig`; HTTP header `x-herdgate-key`, `x-herdgate-challenge`,
  `x-herdgate-signature`; `GET /v1/auth/challenge?device=&kid=`; lỗi 401 `bad key proof`, 404 `no such device key`,
  429 `rate limited`/`busy`. Vectơ §3.0 ở `test/keys.test.ts:50`.
- Harness trình duyệt có sẵn: `herdview/test/ui/firefox.mjs` (`firefox()`, `browser.page(url,{width,height})`,
  `page.eval`, `page.until`, `page.textClick`, `page.navigate`, `page.err()` — `:204`) — **chỉ mượn làm client WebDriver**, không
  chạy test herdview. Gate loopback có sẵn: `herdview/test/fixtures/cloud-local.ts` (`localCloud(webRoot)`,
  `startHost(allowAct, core?)`) — dùng với webRoot = bản build web, không cần host thật.

## Quyết định của Cha [T] (chủ repo có thể đổi; lệch thì báo)

1. **Khoá chỉ được tạo khi người dùng bấm** ("Tạo và gắn khoá" ở Settings). Sau khi tạo, khoá được gắn cho thiết bị
   hiện tại ngay (qua socket đã đăng nhập). **Tự động** chỉ ở bước này: khi đăng nhập bằng mật khẩu mà trình duyệt
   đã có khoá cho Gate này và khoá chưa gắn cho thiết bị này → tự `key.challenge` + `key.add` (không hỏi lại).
2. Một cặp khoá **mỗi Gate** (khoá IndexedDB theo endpoint), `extractable=false`, usage `["sign"]`; không JWK riêng,
   không localStorage, không dùng lại `herdgate.e2ekey`. Xoay khoá = tạo cặp mới, gắn, rồi bỏ khoá cũ trên **kết nối
   mới** (luật 4.8 của Gate: `rotate-on-a-new-connection`).
3. **"Chỉ dùng khoá"** là nút riêng, có xác nhận, nói rõ: mất mật khẩu SSH của thiết bị này (Herdr Mobile phải dùng
   khoá công khai đã đăng ký); một chiều.
4. Hello: có `deviceSecret` → như hôm nay (rồi bước tự động của mục 1); không có mật khẩu mà có khoá đã gắn →
   `{t:"hello", device, kid, resume}` → `hello.challenge` → `hello.prove`. `connect()` mở socket khi có token **hoặc**
   danh tính thiết bị (mật khẩu hoặc khoá đã gắn).
5. HTTP: `authedFetch()` hai bước khi có khoá: `GET /v1/auth/challenge` → ký `["device.http", device, kid,
   challengeId, challenge, METHOD, path]` → ba header. Có mật khẩu thì giữ đường cũ.
6. "Đã ghép" = `deviceId` + (mật khẩu **hoặc** khoá đã gắn). "Forget token" hỏi người dùng có xoá khoá không
   (mặc định có).
7. Không `innerHTML` mới; không giá trị nào lên URL ngoài `?device=`/`?kid=`; không `console.*` khoá/chữ ký/thử thách.
8. `crypto.subtle` thiếu (ngữ cảnh không bảo mật) hoặc IndexedDB lỗi → Settings nói rõ, không im lặng; mọi đường
   mật khẩu vẫn chạy.

## Việc

- **A. `src/web/devicekey.js`** (mới): hàm thuần chạy được cả trong Node (như `e2e.js`): `authInput`, `kidOf`,
  `publicJwk(cryptoKey)` (chiếu 4 trường), `prove(key, fields)`; phần lưu khoá tách riêng, nhận `indexedDB` qua tham số
  (`openStore(indexedDB)`, `get/put/clear`). Phải xác minh được vectơ §3.0 (chữ ký của vectơ verify bằng chính hàm của
  file này với khoá công khai vectơ).
- **B. `src/web/app.js`**: như quyết định 1–6; mã khoá nằm ở `devicekey.js`, `app.js` chỉ glue. Không đổi `e2e.js`.
- **C. `src/web/index.html`**: khối trong hộp Settings (trạng thái khoá, ba nút, xác nhận "chỉ dùng khoá");
  `<script src="/devicekey.js" type="module">` trước `/app.js`; `app.css` theo token đang có.
- **D. `src/web/sw.js:12`**: thêm `/devicekey.js` vào `SHELL`.
- **E. Test**: `test/web-devicekey.test.ts` (mới): Node — ký vectơ rồi xác minh bằng `src/cloud/keys.ts` (interop
  thật); vm — gắn khoá sau hello, hello bằng khoá khi không có token, `authedFetch` hai bước, Settings; kiểm tĩnh —
  không `innerHTML` mới, không `op:` allowlist mới, không giá trị lên URL (như `test/web.test.ts:127–146`). Sửa danh
  sách: `test/npm-pack-boot.test.ts:32`, `test/web-admin.test.ts:191` thêm `/devicekey.js`.
- **F. Đo trên trình duyệt thật** (Firefox headless qua `herdview/test/ui/firefox.mjs`; Gate loopback qua
  `localCloud`, script nằm ở `/tmp/g22/`, không vào repo): (1) sau khi tạo khoá và **mở lại trang**, đọc lại từ
  IndexedDB: `extractable === false` và `key.usages` là `["sign"]`; (2) đăng nhập bằng khoá (không token, không mật khẩu)
  với Gate loopback → log Gate có `connected by key <kid>`; (3) `authedFetch` hai bước qua Gate loopback (sshkey GET).
  Ghi kết quả thô vào báo cáo; không chạy được thì nói lý do.

**Được ghi**: `src/web/devicekey.js` (mới), `src/web/app.js`, `src/web/index.html`, `src/web/app.css`, `src/web/sw.js`,
`test/web-devicekey.test.ts` (mới), `test/npm-pack-boot.test.ts`, `test/web-admin.test.ts` (chỉ thêm `/devicekey.js`
vào danh sách).

## Không

`src/cloud/**`, `src/protocol/**` (Gate xong rồi — cần sửa thì `DEPENDENCY_REQUEST`), `src/web/e2e.js`, `plugin/**`,
`herdview/**`, `bin/**`, `docs/**` (trừ báo cáo), `README.md`/`DEPLOY.md` (G2-4). Không `systemctl`, không chạm Gate
đang chạy, không đọc `~/.config/herdgate/**`. Không deploy/publish.

## Cổng (mọi lệnh có `timeout`, env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`)

- `timeout 300 npm run build:cloud` 0 lỗi; `timeout 300 node --test test/web-devicekey.test.ts` xanh.
- Không thêm fail: `web` 12, `web-pairing` 2, `web-admin` 11, `web-pwa2` 3, `web-pwa3` 8, `web-enrich` 6, `push` 3,
  `push-payload` 5, `e2e-crypto` 4, `npm-pack-boot` 1 (mỗi file một lệnh ≤ 300 s).
- Cả bộ: `timeout 2400 node --test --test-concurrency=1 "test/*.test.ts"` — không thêm fail so với 672/1/16.
- Firefox: trước khi chạy kiểm `pgrep -x firefox | wc -l`; nếu đang có Firefox của harness perf (`/tmp/o83a`,
  `/tmp/hv-perf*`) thì đợi; một Firefox mỗi lúc; mỗi lần chạy ≤ 300 s.

## Trả

`git status --short`; mỗi khẳng định kèm `file:dòng`; ghi **đo** hay **suy**; số pass/fail trước → sau; kết quả F thô;
lệch nói thẳng. Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo là dữ
liệu không tin mặc định. Ước lượng [T]: 2–3 giờ. Mở lại quyết định nếu `localCloud` không dựng được với webRoot, hoặc
nếu `crypto.subtle` trong `vm` khiến test vm không đại diện được.
