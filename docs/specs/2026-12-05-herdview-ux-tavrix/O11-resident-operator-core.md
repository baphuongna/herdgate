# O11 — Cửa sổ Herdview công khai thường trú (operator resident) — hợp đồng

Chủ repo quyết 07/12 22:50: *"7 chạy dạng service vĩnh viễn"* — `https://herdview.phuongnb.io.vn/` (Cloudflare Tunnel
`herdview-operator` → `127.0.0.1:7847`, sau Cloudflare Zero Trust + mật khẩu operator) phải chạy liên tục như một
dịch vụ, không còn là cửa sổ 2 h tự tắt. Lát cắt **O11-1** (một worker; sản phẩm + triển khai; **không** tự bật dịch vụ).

## §0. Hiện trạng [Đ] (đo 07/12 22:55)

- Luật hiện tại: cửa sổ operator **≤ 2 h** — `herdview/server/operator.ts:47–48` ném `Invalid operator lifetime` nếu
  quá 2 h; `:169` xoá phiên + thu hồi bridge khi hết; `operator-main.ts:29–32` thoát `0` lúc hết hạn;
  `herdview/scripts/deploy.mjs:24–32` từ chối `--expiry` > 2 h; `herdview/AGENTS.md:154` ghi "revocation on
  logout/expiry (≤ 2 h)". Phiên = `Set` khoá băm (tối đa 8), cookie `__Host-herdview_operator` `Max-Age` = thời
  gian còn lại, `/__operator/session` trả `{ expiresAt }`; web `src/lib/client/session-expiry.ts:27` coi
  `expiresAt: null` là "off" (không banner).
- Dịch vụ `~/.config/systemd/user/herdview-operator.service`: `Restart=no`, `ExecStart=%h/.local/share/herdview-operator/run.sh`
  (mở tunnel `herdview-operator` + `node server/operator-main.ts`), 6 dòng `Environment=` (không đọc qua `systemctl cat`, C31),
  `UnitFileState=disabled`, **inactive**; không ai nghe trên `127.0.0.1:7847` lúc 21:47 → domain hiện chết.
- `share/checkout` trỏ `/tmp/hv-baseline-0.16.10/tree/herdview` (cây nền 0.16.10 trong `/tmp` — mất khi dọn `/tmp`);
  `share/dist` là bản dựng 06/12 09:57 (cũ hơn cả bản 0.16.11). `window` = `2 hours`.
- Gói npm 0.16.11 **không** có mode operator (`tsconfig.view.json` `files` chỉ bridge/adapter/herdview.ts) →
  operator chạy từ mã nguồn TS (checkout hoặc thư mục ghim) + `dist` đã dựng.

## §1. Chế độ thường trú (resident) — luật

- Bật bằng `HERDVIEW_OPERATOR_RESIDENT=1` và **không** có `HERDVIEW_OPERATOR_EXPIRES_AT`; chế độ cũ (có
  `EXPIRES_AT`, ≤ 2 h) giữ nguyên từng dòng hành vi và test.
- `createOperator({ …, expiresAt: number | null })`: `null` = resident. Phiên là `Map<khoá, { loginAt, lastSeen }>`:
  **hết khi 12 h không có request** (idle) hoặc **30 ngày sau đăng nhập** (absolute); mỗi request hợp lệ cập nhật
  `lastSeen`; quét dọn phiên hết hạn theo từng request và một timer 60 s `unref` (không giữ tiến trình);
  đăng nhập mới thu hồi bridge như cũ; tối đa 8 phiên (LRU như cũ). Cookie `Max-Age` = 30 ngày (trình duyệt);
  phía server vẫn áp idle/absolute. `/__operator/logout` như cũ.
- `/__operator/session` (resident) → `{ "resident": true, "expiresAt": null, "idleMs": 43200000, "absoluteMs":
  2592000000, "lastSeenAt": <ISO> }`; `session-expiry.ts` giữ "off" cho `expiresAt: null` (không banner đếm
  ngược, không nút Gia hạn). Chế độ cũ trả nguyên dạng cũ.
- **Không đổi**: mật khẩu ≥ 32 ký tự base64url, so sánh hằng-thời, kiểm `cf-visitor`/`x-forwarded-proto`, host
  chính xác, rate limit đăng nhập theo client + toàn cục, cookie `__Host-`/`Secure`/`HttpOnly`/`SameSite=Strict`,
  CSP hiện có, `no-store`, bind `127.0.0.1`, chỉ GET/HEAD (+ PUT/DELETE `CREDENTIALS_PATH`), WS kiểm origin.
- Đồng hồ: đưa `now` có thể tiêm (`OperatorOptions.now?: () => number`, mặc định `Date.now()`) để test không phải
  chờ thật; mọi chỗ đọc thời gian trong `createOperator` đi qua `now()`.

## §2. Triển khai (`herdview/scripts/deploy.mjs`, tài liệu)

- `deploy.mjs --resident`: ghi `share/window` = `resident`, sinh unit với `Restart=always`, `RestartSec=3` (khởi
  động lại khi tiến trình chết; **không** phải để mở lại cửa sổ), giữ `Environment=` như hiện có (không in ra).
- `share/checkout` phải là **thư mục ghim ngoài `/tmp`** (`share/pinned` ghi sha của mã đang phục vụ);
  `deploy.mjs --checkout <dir> --sha <sha>` ghi lại; mặc định vẫn lấy `cwd` nhưng **từ chối** đường dẫn dưới
  `/tmp` trong chế độ resident (bài học từ `/tmp/hv-baseline-0.16.10`). `share/dist` = bản dựng của cùng sha
  (`swapDist` như cũ).
- `herdview/AGENTS.md:154` và `DEPLOY.md` (mục "Sign-in keys on the phone, and pairing by phone" kế bên): thêm
  đoạn "Resident window": khi nào dùng, rủi ro (một endpoint `act` dài hạn sau mật khẩu + Cloudflare Access), idle
  12 h/absolute 30 d, cách tắt (`systemctl --user disable --now`), cách kiểm (`smoke-public.mjs`).
- Việc bật dịch vụ thật (dựng thư mục ghim, ghi `Environment=`, `enable --now`) do Cha làm sau nghiệm thu, theo
  lời chủ repo (đã có: "7 chạy dạng service vĩnh viễn"); worker **không** chạy `systemctl`, không đụng tunnel/Gate.

## §3. Kiểm chứng (bắt buộc)

1. `herdview/test/operator.test.ts` (+ file mới `operator-resident.test.ts`): resident — đăng nhập → request hợp lệ
   sau 13 h **không** hoạt động → 401 (idle); request mỗi 11 h → vẫn hợp lệ sau 29 ngày; sau 30 ngày → 401;
   `/__operator/session` dạng resident; logout thu hồi; 9th login đẩy phiên cũ nhất; chế độ cũ: mọi test hiện có
   xanh, `EXPIRES_AT` quá 2 h vẫn bị từ chối; bật `RESIDENT=1` mà vẫn có `EXPIRES_AT` → từ chối (không im lặng).
2. `operator-main.ts`: đọc `RESIDENT`; thiếu cả hai → lỗi nêu rõ; unit test qua `deploy.test.ts` cho plan
   `--resident` (unit text có `Restart=always`, `window` = `resident`, từ chối `/tmp`).
3. Unit herdview tổng (`node --test test/*.test.ts` trong `herdview/`): so với nền 1037 = 1034 / 2 cũ (#204
   `hc-backend-robust`, #615 `s6-rpc-count`) / 1 skip. Suite `feedback` (banner hết hạn) xanh.
4. Mutant ≥ 8 (vd: bỏ idle → test idle đỏ; absolute 31 ngày; `EXPIRES_AT` cùng `RESIDENT` không từ chối; cookie
   Max-Age = 2 h; `/__operator/session` trả `expiresAt` số; timer quét không `unref` → tiến trình treo trong
   test; `Restart=no` trong unit resident; nhận `/tmp`) — mỗi mutant một dòng `not ok`/exit ≠ 0.

## §4. Ngoài phạm vi

Đưa operator vào gói npm (tsconfig.view), đổi mật khẩu/quay vòng, Cloudflare Access policy, đo PSS trên tiến trình
resident (Cha làm sau khi bật — A2).

## §5. O11-1 xong (Cha nghiệm thu 08/12 00:09 — `8b7162ae`, worker `847e3625`)

| Mục | Kết quả [Đ] |
|---|---|
| `server/operator.ts` | `createOperator({ expiresAt: number \| null, now? })`; phiên `Map<key,{loginAt,lastSeen}>`; `ended()` = idle ≥ 12 h ∨ tuổi ≥ 30 d; `lookup(key, touch)`; LRU 8 lúc login; cookie `Max-Age=2592000`; `/__operator/session` resident → `{resident:true, expiresAt:null, idleMs, absoluteMs, lastSeenAt}`; sweep `setInterval(60 s).unref()`; upgrade WS touch một lần, các lần kiểm lease sau không touch. Bounded giữ luật cũ (lifetime ≤ 2 h, cookie, timer `setTimeout`). |
| `server/operator-window.ts` | `readOperatorExpiry(env)`: chỉ đúng `RESIDENT=1`; cùng `EXPIRES_AT` → lỗi; thiếu cả hai → lỗi. |
| `scripts/deploy.mjs` | `--resident [--checkout <dir> --sha <sha>]`: drop-in `Restart=always`/`RestartSec=3` (không sửa unit gốc, không đọc/in `Environment=`), `share/pinned`, `smoke-public.mjs` sinh tại `share/` (import `verify-public` từ checkout đã ghim), từ chối checkout dưới `/tmp` kể cả qua `realpath` (`tmpRoot` tiêm được cho test), deploy bounded từ chối khi còn cấu hình resident. |
| web `session-expiry.ts` | `{kind:"resident"}`: cửa sổ chia sẻ, không banner đếm ngược; resident + deadline vẫn đọc là deadline. |
| Cha đo (clone `e27f6843` + 14 file; clone sạch `8b7162ae` 32/32) | unit **1051 = 1048 / 2 cũ (#207, #627) / 1 skip** = nền 1037 + 14; `tsc` 0; `bash -n`; `verify --only feedback,share` pass; `operator-main.ts` chạy thật resident: `RESIDENT`+`EXPIRES_AT` → exit 1 "mutually exclusive", session JSON đúng, sai mật khẩu 403, sai host 421, scheme http 308, logout → 401 (phiên kia 200), WS không cookie 403, SIGTERM → 0. Mutant Cha **16/16** + worker 11/11 chết. |
| Cha sửa | (1) `deploy.test.ts` đỏ khi checkout nằm dưới `/tmp` (28/29) → `tmpRoot` vào `plan`/`deploy`/`.d.mts`, bỏ thư mục tạm trong repo; (2) +2 test: biên idle 12 h đến milimet, upgrade WS giữ phiên; (3) +1 test resident + deadline. |
| Lệch so với chữ của §2 | Bounded tra phiên qua `Map` thay `Set` (hành vi không đổi); `verify-public --resident` không kiểm banner (việc của suite `feedback`), không chờ 12 h thật. |

**Triển khai thật 08/12 00:14–00:17 (theo lời chủ repo "service vĩnh viễn", sau nghiệm thu) [Đ]:**
- Checkout ghim ngoài `/tmp`: `~/.local/share/herdview-operator/checkout-8b7162ae/tree` (clone `--shared` + detach
  `8b7162ae`, `node_modules` hai mức là symlink tới repo chính như baseline 0.16.10). Lần chạy `deploy` đầu fail
  `EISDIR` vì Cha đặt checkout trong `share/pinned/` trùng tên file `share/pinned` mà deploy ghi → đổi tên thư mục.
- `deploy.mjs --resident --checkout …/tree/herdview --sha 8b7162ae`: build 5 s, `dist` 619 file (`index.html`
  `1ba7ade2…`), `window = resident`, `pinned = 8b7162ae`, `run.sh` mới, `smoke-public.mjs` sinh, drop-in
  `resident.conf`, `daemon-reload`, `restart`. **Exit 2 chỉ vì bước verify**: `GET /` công khai → **302 tới
  `dellred.cloudflareaccess.com`** — Cloudflare Access đứng trước hostname (04/12 verify cùng lệnh → 200; Access
  xuất hiện giữa 04/12 21:47 và 08/12 00:14, Cha không đặt). `verify-public.mjs` không có thông tin Access → không
  thể đi tiếp từ máy này.
- `systemctl --user enable`: `UnitFileState=enabled`, `Restart=always`, `RestartUSec=3s`, active từ 00:14:34,
  `NRestarts=0`, journal "ready on 127.0.0.1:7847; resident". `Linger=yes` đã sẵn.
- Khói tại origin (127.0.0.1:7847 + header như tunnel): `/` 200 trang mật khẩu, session 401, login 303 + cookie,
  `/__operator/session` → `{resident:true, expiresAt:null, idleMs:43200000, absoluteMs:2592000000, …}`, `/` 200,
  sha asset qua HTTP == đĩa, logout → 401. Tiến trình node PSS ≈ 59,7 MiB (TS source + strip-types, chưa có client).
- **Chưa kiểm [Đ]**: chân Cloudflare Access → tunnel → origin (cần cookie/identity Access — chủ repo mở
  `https://herdview.phuongnb.io.vn/` xác nhận, hoặc cấp service token + policy Service Auth để
  `verify-public`/`smoke-public` chạy unattended — việc nối tiếp O11-2). Mô tả unit vẫn ghi "self-expires after 2 h"
  (chỉ là chữ trong unit của chủ repo).

## §6. O11-2 xong (Cha nghiệm thu 08/12 05:10 — `76207400`, worker `cd06b9d9`)

| Mục | Kết quả [Đ] |
|---|---|
| `verify-public.mjs` | `accessFromEnv`: `HERDVIEW_ACCESS_CLIENT_ID` + `HERDVIEW_ACCESS_CLIENT_SECRET` cả hai hoặc không (thiếu một → lỗi nêu tên biến, exit 2, trước khi chạm mạng); hai header `CF-Access-Client-Id/Secret` trên mọi request; không token và `GET /` → 3xx tới `https://<x>.cloudflareaccess.com/` → `blocked: "cloudflare-access"`, dòng `PUBLIC operator BLOCKED`, exit **2**; có token mà vẫn bị từ chối → vẫn FAIL (exit 1); bốn check socket `skip` có lý do chỉ khi socket không mang được header (mặc định `ws` vẫn kiểm). Giá trị bí mật không bao giờ được in. |
| `deploy.mjs` | `readPin`; `plan` trả `previousPin`/`pinMoved`, bước `pin moves <cũ> → <mới>` (không từ chối); verify đọc exit 2 qua `allowExitCodes` rồi ném câu "behind Cloudflare Access … the public site is unverified"; `smoke-public.mjs` sinh ra lấy token từ env, trả 2/0/1. |
| `operator-run.sh` | có `share/pinned` → `git -C <checkout> rev-parse HEAD` phải bắt đầu bằng sha ghim, không thì `refusing to start` + exit 1 trước tunnel/server. |
| Cha đo (clone sạch `76207400`) | `deploy.test.ts` **19/19** (worker 17 + Cha 2); unit herdview **1084 = 1081 / 2 cũ (#224, #644) / 1 skip**; `tsc` 0; smoke thật không credential → exit 2 `GET / → 302 dellred.cloudflareaccess.com`; nửa cặp → exit 2 nêu biến thiếu; share thật: `pinned 8b7162ae` = HEAD checkout → sẽ đi tiếp. Mutant Cha **9/9** + worker 12/12. |
| **Có hiệu lực trên máy từ 08/12 09:16:45** [Đ] (lời chủ repo "chạy tiếp cả A") | Cha chạy `deploy.mjs --resident --checkout ~/.local/share/herdview-operator/checkout-9e5b3539/tree/herdview --sha 9e5b3539` (checkout ghim = clone đầy đủ, không `--shared`): `pin moves 8b7162ae → 9e5b3539`, build 4,9 s, exit **2** = `PUBLIC operator BLOCKED` (Access chặn vì chưa có token — đúng luật, không phải hỏng); unit active lại 09:16:45 (MainPID 1783091, 0 restart), journal "Herdview operator ready on 127.0.0.1:7847; resident", tunnel 4 kết nối; `share/smoke-public.mjs` có `accessFromEnv`, `share/run.sh` có preflight pin; smoke tay không credential → exit 2 BLOCKED. Đơn vị: `Description` sửa "resident: a session ends after 12 h idle or 30 days" + `daemon-reload` (không restart; bản cũ ở `share/unit-backup/`). Phiên đang mở trước 09:16:45 mất vì restart. Chưa đo: đường có token thật (chưa cấp service token), WS qua Access với `ws` + token. |

