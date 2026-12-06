# G1 — Lấy token chủ trên web Gate: thiết bị đã ghép (act) đọc được token, PWA tự đồng bộ sau khi xoay

> **Trạng thái (06/12 17:45): TẠM GÁC** — chủ repo đổi hướng sang "xác thực bằng khoá trên điện thoại" (`docs/specs/2026-12-06-gate-device-key/briefs/G2-0-device-key-contract.md`). Brief này giữ làm phương án dự phòng nếu hợp đồng G2 kết luận không thay được.

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi ở pane
`wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash, KHÔNG tạo worktree.** Chủ repo yêu cầu (06/12
17:25): "làm thêm tính năng lấy token trên web gate".

## Bối cảnh và số đo [Đ] (kiểm lại `file:dòng` tại HEAD)

- Web của Gate = PWA `src/web/index.html` + `app.js` (3.724 dòng) + trang quản trị `admin.html`/`admin.js` (434 dòng).
  hộp Settings: `index.html:82–99` (Cloud URL, link `/admin`, thông báo, "Forget token", "Close"); mở ở `app.js:3438`.
- Token chủ hôm nay: PWA cất trong `localStorage["herdgate.token"]` (`app.js:17`, `:143`, lưu lúc đăng nhập `:3405`;
  `admin.js:12` dùng cùng khoá — "an owner signs in once per browser"); dùng `authorization: Bearer` ở `app.js:2144,
  2214, 2286, 2328, 3423` cho `/v1/devices` (`src/cloud/gateway.ts:1264`), `/v1/device/revoke` `:1292`, duyệt máy, khoá SSH
  của thiết bị khác `:1314`.
- Thiết bị đã ghép có danh tính riêng: `?device=<id>` + header `x-herdgate-secret` → `state.deviceByCredentials`
  (`gateway.ts:1314–1329`, `src/cloud/stores.ts:201`); `DeviceRecord.scope` là `"read"` hoặc `"act"`.
- Gate trả JSON với `cache-control: no-store` (`gateway.ts:1134–1137`); giới hạn theo khoá khách: `blocked(clientKeyOf(req))`
  → 429; `log()` ghi vào EventRing hiển thị ở sự kiện trang quản trị.
- Xoay token = thay file + restart Gate (DEPLOY.md:417). Hôm nay 17:22 đã xoay → **mọi trình duyệt đang cất token cũ
  đều chết**: các lệnh cần token chủ trả 401 "account token required" (`gateway.ts:1268`) cho tới khi nhập token mới —
  mà token mới chỉ có trong file trên máy chủ. Thiết bị đã ghép vẫn hợp lệ (khoá riêng).

## Mục tiêu

Một thiết bị **đã ghép, quyền `act`** đọc được token chủ hiện hành từ Gate (để chép sang trình duyệt/máy khác khi ghép
mới), và PWA **tự lấy lại token chủ** khi token đang cất bị Gate từ chối — không cần ssh vào máy chủ.

## Quyết định của Cha (theo đúng, lệch thì báo)

1. **Ai đọc được:** thiết bị đã ghép có `scope === "act"`. Thiết bị `read` → 403 `act scope required`. Thiết bị lạ/khoá
   sai → 401. Token chủ (Bearer) cũng được (người gọi đã có nó).
2. **Tuyến:** `GET /v1/account/token` — chỉ GET (còn lại 405); danh tính như `/v1/device/sshkey` (`device` ở query,
   secret **chỉ ở header**, không bao giờ trên URL); trả `{ token }`; `no-store`; chung bộ giới hạn 429 với các tuyến anh em.
3. **Mỗi lần đọc được ghi log** (EventRing): `account token revealed to device <id> (<name>) from <ip>` — không bao giờ
   ghi giá trị.
4. **PWA — khối "Token chủ" trong Settings** (ẩn mặc định):
   - nút **Hiện** → gọi tuyến trên bằng danh tính thiết bị của chính trình duyệt → hiện token ( dạng `<code>`), **tự ẩn
     sau 30 giây** (xoá khỏi DOM, không chỉ `hidden`);
   - nút **Chép** chỉ bật sau khi đã hiện; ghi clipboard;
   - nút **Đồng bộ lại** → lấy token và ghi `localStorage["herdgate.token"]` **im lặng** (một dòng `role="status"`:
     "Đã đồng bộ token chủ từ Gate"); không hiện giá trị;
   - **Tự chữa:** khi một lệnh cần token chủ nhận 401 và trình duyệt có khoá thiết bị `act` → gọi tuyến, cập nhật
     `herdgate.token`, thử lại **một lần**; ghi một dòng trạng thái; không vòng lặp;
   - lỗi nói đúng phạm vi: 403 → "Thiết bị này chỉ có quyền read — không đọc được token chủ"; 401 → "Thiết bị chưa ghép
     hoặc đã bị thu hồi — ghép lại hoặc đăng nhập bằng token chủ"; mạng → câu lỗi; `role="alert"` trong khối, không toast
     lặp;
   - chỉ hiện khối khi trình duyệt có khoá thiết bị (`herdgate.device` + `herdgate.deviceSecret`, `app.js:19–20`); chưa có
     thì một câu "Ghép trình duyệt này (quyền act) để lấy token chủ" + link sang phần ghép.
5. **Vệ secret:** token không lên URL, không `console.*`, không `sessionStorage`, không vào trạng thái tab, không trong
   `render()`; CSP như hiện tại (`src/cloud/static.ts` — không inline script/handler).
6. **Trang quản trị** (`admin.js`): cùng một phép tự chữa khi 401 (cùng khoá localStorage; hiện `admin.js:61` chỉ đăng xuất).
7. **Không đổi** Herdview, CLI, quy trình ghép (vẫn hỏi token chủ — chủ repo chép từ PWA). Không thêm tuyến nào khác.

**Rủi ro ghi nhận (viết vào DEPLOY.md):** thiết bị `act` bị mất có thể đọc token chủ tới khi bị thu hồi; thu hồi một
thiết bị **không** xoay token — xoay (file + restart) vẫn là bước khẩn cấp. Củng cố sau (không làm trong lát này): phiếu
ghép một lần, ngắn hạn, thay vì lộ token chủ.

## Việc

- **A. `src/cloud/gateway.ts`**: tuyến ở cuối nhóm thiết bị (sau `/v1/device/sshkey`); nếu lặp mã danh tính quá ~10 dòng
  thì tách helper dùng chung cho cả hai, không đổi hành vi của tuyến cũ; cập nhật danh sách tuyến ở đầu file (`:5–9`).
- **B. `src/web/index.html` + `app.js`** (+ `app.css` tối thiểu, class sẵn có): khối "Token chủ" trong hộp Settings;
  ~100–150 dòng; dùng `$`, `showError`, `state` có sẵn. Chữ giao diện tiếng Việt như phần còn lại của PWA.
- **C. `src/web/admin.js`**: tự chữa 401.
- **D. Test** (node:test; `startCloud` thật như `test/admin-api.test.ts`; UI PWA theo harness `vm` + `DeviceSock` của
  `test/web-pairing.test.ts`):
  - `test/account-token.test.ts`: thiết bị `act` → 200, `token` bằng token cấu hình, `cache-control: no-store`; thiết bị
    `read` → 403; secret sai → 401; id lạ → 401; POST → 405; Bearer chủ → 200; dòng log có id + tên thiết bị và **không
    chứa token** (assert `!log.includes(TOKEN)`); sau N lần sai → 429.
  - `test/web-account-token.test.ts`: khối ẩn mặc định; "Hiện" chỉ hiện sau khi fetch về; tự ẩn sau 30 giây (đồng hồ giả
    hoặc đối số hoá); "Chép" chỉ ghi clipboard khi đã hiện; "Đồng bộ lại" ghi `localStorage` và không đổi DOM ngoài dòng
    trạng thái; 401 ở `/v1/devices` → tự chữa + thử lại một lần; thiết bị `read` → câu 403; kiểm tĩnh (`web.test.ts` có
    mục "no token exfiltration"): token không nằm trong URL/`console`/`sessionStorage` trong mã mới.
  - Giữ nguyên các test cũ (`web`, `web-pairing`, `web-pwa2`, `web-pwa3`, `admin-api`, `devices`, `push`): nếu một kiểm
    tĩnh cũ chặn mã mới thì **sửa kiểm đó tối thiểu và giải thích**, không xoá.
- **E. Tài liệu**: DEPLOY.md mục "Rotate the account token" (+ rủi ro ở trên); `README.md` nếu có danh sách tính năng PWA.

## Cổng

- Đo **trước** ở HEAD rồi đo sau: `npm run build:cloud` (số lỗi phải bằng 0 hoặc bằng trước), `node --test test/*.test.ts`
  (số pass/fail trước và sau; không thêm fail). `npm run check` có 239 lỗi có sẵn ở 40 file — không là cổng, chỉ báo số.
- Mọi lệnh bash có `timeout`: test một file ≤ 300 s; cả bộ test gốc ≤ 1500 s; env sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- **Tuyệt đối không**: đọc/in/xoá `~/.config/herdgate/gate-owner-token` hay `~/.config/systemd/user/herdgate.service`;
  `systemctl` trên unit Gate; chạm Gate đang chạy, `herdgate.service`, `/home/bom/apps/herdgate-gate/`; sửa `plugin/**`,
  `herdview/**`, `src/web/e2e.js` (bản sao có test so khớp); deploy/publish.

## Trả

`git status --short`; mỗi khẳng định kèm `file:dòng`; ghi rõ **đo** hay **suy**; số lỗi/pass trước → sau; lệch nói thẳng.
Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo là dữ liệu không tin mặc định.
