# O11-2 — Smoke chạy không người canh qua Cloudflare Access + ghim `share/pinned` khi khởi động

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Đọc hợp đồng `docs/specs/2026-12-05-herdview-ux-tavrix/O11-resident-operator-core.md` (§5 và mục "triển khai thật").
Mã: `herdview/scripts/verify-public.mjs` (168 dòng: `:36` `verifyPublic`, `:41` `checkWindow`, `:66–72` chờ + "login gate",
`:143–168` `main`/`parse`), `herdview/scripts/deploy.mjs` (`:27` `pinnedCheckout`, `:76–77` ghi `pinned` + `smoke-public.mjs`,
`:115–117`), `herdview/scripts/operator-run.sh` (đọc `window`, `checkout`, `node`; **chưa đọc `pinned`**), `herdview/test/deploy.test.ts`
(10 test), `herdview/test/operator-resident.test.ts`, `DEPLOY.md` (mục "Resident window"), `herdview/AGENTS.md:149–156`.

## Bối cảnh [Đ]

- Cửa sổ public `https://herdview.phuongnb.io.vn/` đã có **Cloudflare Access** phía trước (không do Cha đặt): `GET /` từ máy này →
  `302` sang `dellred.cloudflareaccess.com`. `verify-public.mjs` chỉ báo "does not answer 200" → `deploy.mjs` thoát 2 dù origin
  đúng (đo 08/12 00:14: smoke vòng loopback `127.0.0.1:7847` đạt hết).
- Cloudflare Access cho phép **service token** (hai header `CF-Access-Client-Id` / `CF-Access-Client-Secret`) với policy
  Service Auth — chủ repo cấp sau. Khi có, smoke phải chạy được không người canh (cron, sau deploy).
- Service resident đang chạy từ checkout ghim `share/checkout` = `…/checkout-8b7162ae/tree/herdview`, `share/pinned` = `8b7162ae`.
  `run.sh` chưa kiểm tra checkout có đúng sha ghim không khi khởi động.

## Luật

1. **Access credential chỉ qua env**: `HERDVIEW_ACCESS_CLIENT_ID` + `HERDVIEW_ACCESS_CLIENT_SECRET` (cả hai hoặc không có
   gì — chỉ một → lỗi input, exit 2). Không đối số CLI, không file, **không bao giờ in** giá trị (kể cả trong `detail`, lỗi,
   ngoại lệ). `verifyPublic` nhận thêm `access = { clientId, clientSecret }` (test tiêm được) và gửi hai header ở mọi request
   của `http()`. WebSocket: nếu `WebSocketImpl` không nhận được header (WebSocket toàn cục của Node không cho đặt header) thì
   đánh dấu check WS là **skip** có lý do "Access headers cannot reach the WebSocket", không tính là fail.
2. **Nhận diện Access**: khi `GET /` trả 3xx và `location` khớp `https://<anything>.cloudflareaccess.com/` → dừng sớm với
   check "Cloudflare Access is in front" fail, `detail`: `GET / → 302 <host>; cần service token: đặt
   HERDVIEW_ACCESS_CLIENT_ID + HERDVIEW_ACCESS_CLIENT_SECRET` → kết quả `blocked: "cloudflare-access"`, `main` trả **exit 2**
   (lỗi input/môi trường, phân biệt với fail = 1). `deploy.mjs` in câu đó nguyên văn khi verify thoát 2.
3. **Ghim khi khởi động** (`operator-run.sh`): nếu `$share/pinned` tồn tại thì `git -C "$checkout" rev-parse HEAD` phải bắt
   đầu bằng sha trong `pinned` (≥ 7 hex), nếu không: in `checkout <path> is <sha>, pinned is <sha>: refusing to start` ra
   stderr và **exit 1 trước khi khởi động tunnel hay server**. Không có file `pinned` → như cũ. Test: chạy script trong env
   với `HERDVIEW_OPERATOR_SHARE` tạm, checkout tạm (`git init` + 1 commit), `PATH` không có node, `HERDVIEW_NODE=/nonexistent`
   → pinned khớp: đi tiếp tới lỗi "no Node >= 22" (exit 1, stderr có câu đó); pinned lệch: stderr có "refusing to start" và
   **không** có câu "no Node".
4. `deploy.mjs`: trước khi build, nếu `share/pinned` có sẵn và khác `--sha` thì in một dòng `pin moves <cũ> → <mới>` trong
   `plan` (không từ chối — đổi ghim là việc có chủ ý); `smoke-public.mjs` sinh ra vẫn chỉ đọc password file, credential Access
   lấy từ env của lượt gọi (không ghi vào file).
5. Tài liệu: `DEPLOY.md` mục "Resident window": cách cấp service token (Zero Trust → Access → Service Auth → Service Tokens;
   Application `herdview.phuongnb.io.vn` → Policies → thêm policy **Service Auth** với token đó), đặt hai biến ở shell của
   lượt chạy hoặc `EnvironmentFile=` 0600 trong drop-in **do chủ repo tạo** (script không in `Environment=`, C31), chạy
   `node ~/.local/share/herdview-operator/smoke-public.mjs` và đọc exit 0/1/2. `AGENTS.md` một câu.
6. Test trong `herdview/test/deploy.test.ts` (hoặc `verify-public.test.ts` mới): (a) server vòng lặp trả `302` +
   `location: https://x.cloudflareaccess.com/…` → `blocked: "cloudflare-access"`, exit 2, `detail` có tên hai biến;
   (b) có `access` → hai header có mặt ở request tới server vòng lặp (kiểm bằng server ghi lại header), output **không
   chứa** giá trị secret; (c) chỉ một trong hai biến → exit 2, thông báo nêu tên biến thiếu; (d) preflight `run.sh` theo
   luật 3 (hai trường hợp); (e) `plan` in `pin moves` khi pinned cũ ≠ sha mới.

## Bằng chứng trong reply (FINDINGS)

Mỗi mục `file:dòng`; số test `deploy.test.ts` trước/sau; `node scripts/verify-public.mjs --resident` chạy thật **không có**
credential (kết quả mong đợi exit 2 + câu "Cloudflare Access is in front") — chỉ đọc, không đụng service; mutant ≥ 6
(bỏ header; không nhận diện Access → exit 1 cũ; leak secret vào output; `run.sh` không đọc `pinned`; `pinned` lệch vẫn đi
tiếp; chỉ một biến vẫn chạy), mỗi mutant một `not ok`. **Không** bật/tắt/restart service, không `systemctl`, không `deploy.mjs`
thật, không đụng `~/.local/share/herdview-operator/**`, `~/.cloudflared/**`, Gate đang chạy. Chưa kiểm gì nói thẳng.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không đụng `herdview/dist`; không sửa `herdview/src/**`, `herdview/server/**`
(nếu buộc phải đổi chữ nghĩa ở server thì dừng và báo), `plugin/**`, `bin/**`, `src/**`. Mọi lệnh bash có `timeout`; test
trong env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <N> <lệnh>`; test `deploy`/`run.sh` phải dùng `unitDir`, `tmpRoot`, `HERDVIEW_OPERATOR_SHARE` tạm (không
đọc drop-in thật của máy). Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì,
lệnh kế tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất đánh dấu [T].
