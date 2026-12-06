# G2-0 — Hợp đồng lõi: xác thực web Gate bằng khoá trên điện thoại (recon + hợp đồng + kế hoạch, chỉ tài liệu)

Tiếp nối các request O8 của bạn (O8-2 đang chạy riêng — không đụng file của lát đó). Chủ repo yêu cầu (06/12 17:40):
**"web gate làm cơ chế xác thực key trên điện thoại"**, ngay sau yêu cầu "lấy token trên web gate" (brief G1 —
`docs/specs/2026-12-06-gate-owner-token-web.md`, **tạm gác** chờ quyết định; xem như bị thay bởi hướng này trừ khi
hợp đồng kết luận khác). Làm trên cùng checkout `/home/bom/source/herdgate`. **Lát này chỉ sinh tài liệu — KHÔNG sửa code,
test, `src/web/*`, `plugin/**`, `herdview/**`.** Không commit/amend/add/checkout/stash.

## Vì sao

Hôm nay (đo của Cha — kiểm lại): Gate **không có cơ chế khoá công khai nào** (`grep -i 'challenge|signature|verify('
src/cloud/gateway.ts` = 0 dòng). Thiết bị kết nối bằng một **mật khẩu chung** (`deviceSecret`, so sha256 —
`gateway.ts:952–962`, `stores.ts:201–205`) hoặc **token chủ** (`:953, :971`); PWA cất cả hai trong `localStorage`
(`src/web/app.js:17–20, :143–146`) — copy được. Khoá trên điện thoại hôm nay chỉ là **khoá SSH dùng cho app Herdr
Mobile**, và là khoá **dán vào** từ máy khác (`app.js:2103–2125`), không phải do điện thoại tạo để tự xác thực.
Lợi ích của khoá công khai: private key không rời điện thoại (WebCrypto, không export được) → lộ DB của Gate hay
`localStorage` của trình duyệt không cho phép mạo danh; thu hồi theo thiết bị; và **ghép trình duyệt mới bằng cách
duyệt trên điện thoại** (ký) thay vì chép token chủ.

## Việc — ba tài liệu trong `docs/specs/2026-12-06-gate-device-key/`

### A. `G2-device-key-core.md` — hợp đồng lõi (viết trên phép đo, mọi `file:dòng` tại HEAD)
1. **Hiện trạng [Đ]**: luồng hello của chân device (`gateway.ts:945–1000`), ghép (`pair.begin` `:1067`, `grantPair`
   `:1091–1125`: `read` cấp ngay, `act` hỏi host qua `pair.request` `:1124`), `state.addDevice` `stores.ts:294`,
   các tuyến HTTP dùng danh tính thiết bị (`:1314–1329`, `:1233–1234`), `DeviceRecord` (`stores.ts`: `secretHash`,
   `sshKeys`…); mọi client đang gửi `deviceSecret`: PWA `app.js:2638–2640`, Herdview `herdview/src/lib/client/
   cloudPairing.ts` + `cloudCredentials.ts`, CLI `bin/herdgate.mjs`, `plugin/mirror/server/index.mjs`,
   `plugin/loop/server/audit.mjs` — liệt kê đúng chỗ, không sửa.
2. **Hình dữ liệu**: khoá của thiết bị trên Gate (`DeviceRecord.keys[]`: `kid`, `alg`, khoá công khai (JWK hoặc SPKI
   b64), `name`, `at`), giới hạn số khoá/thiết bị, xoá khoá; trạng thái "chỉ khoá" so với "còn mật khẩu".
3. **Các luồng** (mỗi luồng: thứ tự thông điệp, cái gì được ký, ai kiểm tra gì, lỗi trả gì, giới hạn):
   - (a) **Gắn khoá cho thiết bị đã ghép**: trình duyệt tạo cặp khoá (WebCrypto, không export, IndexedDB), gửi khoá
     công khai kèm danh tính hiện còn hiệu lực (mật khẩu thiết bị hoặc token chủ);
   - (b) **Hello bằng khoá** trên `/v1/device/ws`: `{t:"hello", device, kid}` → Gate trả thử thách (ngẫu nhiên, dùng
     một lần, hết hạn ~30 s, có trần số thử thách đang chờ) → thiết bị **ký** một bản ghi chuẩn hoá (tách miền theo
     mục đích: tên giao thức + phiên bản + thử thách + id thiết bị + mục đích) → Gate xác minh (WebCrypto/Node
     `crypto.subtle`) rồi đi tiếp như hello hiện tại;
   - (c) **HTTP**: sau hello bằng khoá, Gate cấp **phiên ngắn hạn** (ngẫu nhiên, hết hạn, gắn thiết bị) cho các tuyến
     `/v1/*` đang nhận `x-herdgate-secret` — hoặc thử thách–ký hai bước cho HTTP; **so sánh hai phương án trên mã
     hiện có** (`gateway.ts:1140–1145, 1233–1234, 1314–1329`) rồi khuyến nghị một;
   - (d) **Ghép trình duyệt mới bằng điện thoại**: trình duyệt mới tạo khoá, hello với khoá công khai + tên + room +
     scope mong muốn → Gate tạo **đề nghị ghép** (id, mã ngắn, hết hạn) → điện thoại **đã có khoá, quyền `act`** ký
     lời duyệt (gồm id đề nghị + mã + khoá công khai + tên + scope + room của bên được ghép) → Gate xác minh bằng khoá
     của điện thoại → cấp thiết bị cho khoá công khai đó. **Quyền `act` vẫn hỏi host như hôm nay** (`:1103–1124`) — duyệt
     bằng điện thoại chỉ thay token chủ, không nới thêm;
   - (e) **Thu hồi/mất khoá**: thu hồi thiết bị = xoá cả khoá; trình duyệt mất IndexedDB → phải ghép lại; xoay khoá
     của một thiết bị (thêm khoá mới bằng danh tính còn hiệu lực rồi bỏ khoá cũ).
4. **Luật**: thuật toán (đề xuất ECDSA P-256/ES256 — đo độ có mặt của WebCrypto trong PWA hiện tại `app.js:40–60`,
   `e2e.js`; nêu Ed25519 chỉ nếu đủ nền tảng); private key không bao giờ rời thiết bị; không gửi khoá riêng, token,
   mật khẩu trong bản ghi được ký ra ngoài; mọi lần xác thực bằng khoá/duyệt ghép có dòng log (id thiết bị, kid —
   không giá trị); giới hạn theo khoá khách như các tuyến anh em; thử thách dùng một lần; chống phát lại (replay); tên miền
     chữ ký (domain separation) ghi rõ; đồng hồ sai lệch.
5. **Tương thích & chuyển tiếp**: đường mật khẩu/token **giữ nguyên** (không buộc chuyển); thứ tự các lát; bảng
   "client nào cần đổi gì" (PWA trước; Herdview/CLI/app mobile sau — ngoài phạm vi G2).
6. **Kế hoạch test**: xác minh chữ ký đúng/sai/thử thách lặp/hết hạn; hello bằng khoá; phiên ngắn hạn; ghép bằng
   điện thoại (duyệt đúng/sai mã, sai khoá, thiết bị `read` duyệt → từ chối); log không chứa bí mật; giữ nguyên
   test cũ (`test/web-pairing.test.ts`, `devices.test.ts`, `ssh*.test.ts`, `push.test.ts`, `admin-api.test.ts`).

### B. `G2-plan.md` — kế hoạch lát
G2-1 (Gate: `stores.ts` + `gateway.ts`: khoá, thử thách, hello, phiên HTTP, test) → G2-2 (PWA: tạo/gắn khoá, IndexedDB,
hello bằng khoá, Settings: trạng thái khoá, xoay khoá, test) → G2-3 (duyệt ghép bằng điện thoại: PWA hai phía, mã,
test; Herdview/CLI **chưa** đổi — ghi rõ) → G2-4 (tài liệu: DEPLOY.md, README, trang quản trị hiện "khoá: có/chưa").
Mỗi lát: file dự kiến, cổng, rủi ro.

### C. `briefs/G2-1-gate-protocol.md` — brief lát kế tiếp (≤ 12 KiB, mọi lệnh có `timeout`, số đo kèm `file:dòng`,
cổng, ràng buộc, dòng `CANDIDATE` cuối). Cha sẽ rà trước khi gửi.

## Quyết định Cha đặt làm mặc định [T] — chủ repo có thể đổi; ghi rõ ở đầu hợp đồng
1. Thuật toán ECDSA P-256, khoá không export, lưu IndexedDB. 2. Mật khẩu/token cũ vẫn chấp nhận (chuyển dần).
3. Duyệt ghép bằng điện thoại **không thay** lời hỏi host cho quyền `act`. 4. G1 ("lấy token chủ") tạm gác.
5. Herdview, CLI, app mobile chưa đổi trong G2.

## Ràng buộc
- Mọi lệnh bash có `timeout`; env sạch `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom
  LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`; **không** đọc/in/xoá `~/.config/herdgate/gate-owner-token`,
  `~/.config/systemd/user/herdgate.service`; không `systemctl`; không chạm Gate đang chạy, `/home/bom/apps/`
  herdgate-gate/`, `herdview/**` (O8-2 đang sửa), `plugin/**`; không chạy test của herdview.
- Có thể chạy test gốc liên quan **chỉ để đo nền** (≤ 300 s một file), không sửa.

## Trả
Kết thúc bằng đúng **một** dòng: `CANDIDATE: <ba tài liệu> — <phép đo nổi bật> — <còn thiếu>`. Mỗi khẳng định kèm
`file:dòng`, ghi rõ đo hay suy; lệch nói thẳng.
