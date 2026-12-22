Đúng — và quan trọng là **kém ở policy, không kém ở crypto**. Noise_XX và G2 đều viết đúng; vấn đề là (1) E2E *có mà không bắt buộc* — host vẫn trả lời plaintext, (2) *lần đầu* không ai xác thực fingerprint, (3) SSH leg *chấm dứt ở Gate* nên Gate/Cloudflare thấy plaintext. Kế hoạch fix theo 4 giai đoạn, rẻ-trước-đắt-sau:

## Giai đoạn 1 — E2E bắt buộc (web leg) · ~1 ngày · chặn Gate/edge chủ động

| File | Thay đổi |
|---|---|
| `plugin/server/index.mjs` (sau `:795`) | **Rule A:** device đã có session `e2e` ready → mọi frame không phải `e2e`/`e2e.*`/`ping` bị refuse `e2e-required`. **Rule B** (`HERDGATE_REQUIRE_E2E`, mặc định **1**): chưa có session → chỉ nhận `e2e.init`/`e2e.finish`/`ping`. `=0` giữ hành vi cũ để debug. |
| `plugin/server/index.mjs:721` | `capabilities` thêm `"e2e-required"` để gate/PWA biết. |
| `src/web/app.js:3260` | Bỏ đường plaintext cho room chưa pin. Nếu host không trả `e2e.reply` sau ~10 s → banner rõ "E2E chưa thiết lập — không gửi dữ liệu". Với host SDK (`src/host/*` không có E2E) → hỏi người dùng **một lần** "host này không hỗ trợ E2E, tiếp tục không mã hoá?" — downgrade chỉ còn khi người dùng đồng ý và nhìn thấy. |
| Test | Host: plaintext `view` khi session ready → refuse; trước handshake ở strict → refuse. PWA: `sendPayload` không bao giờ gửi plaintext khi chưa ready. Thêm một "malicious gate" fixture: nuốt `e2e.reply` + tự gửi `view` plaintext → assert host refuse, PWA không lộ gì. |

Compat: PWA cũ + host mới → plaintext bị refuse nhưng PWA tự bắt tay ngay nên chạy tiếp; PWA mới + host cũ → host cũ đã có E2E nên OK. Không đổi wire protocol.

## Giai đoạn 2 — Fingerprint xác thực ngoài băng · ~nửa ngày · chặn MITM lần đầu

- `herdgate status` in `E2E host key: SHA256:…` (fp đã tính sẵn ở `index.mjs:512`).
- Host `hello.info` thêm `e2eFp` → gate lưu vào `hostInfo` (asHostInfo đã cho ≤4 khoá, ≤64 ký tự) → admin page hiển thị theo room.
- PWA: lần bắt tay đầu hiện modal "So sánh với màn hình host" — chỉ pin sau khi người dùng xác nhận; `host-key-changed` đã chặn cứng.

Màn hình host là kênh out-of-band thật; admin page là kênh thứ hai (cùng edge nhưng đã xác thực bằng owner token).

## Giai đoạn 3 — SSH leg end-to-end · ~1–2 tuần · thay đổi kiến trúc

Chuyển sshd về **host** (plugin chạy ssh2 bound socket local); Gate chỉ forward raw stream qua agent WS (`ssh.raw`) sau admission. Device auth tại host bằng roster mở rộng: `room.update` mang nửa public của `sshKeys`; bỏ password auth cho leg này (Herdr app đã hỗ trợ publickey) để không cần đưa `secretHash` về host. Host key sống ở host → Gate không bao giờ thấy plaintext herdr-core. Interim: ghi rõ trong README; `HERDGATE_NO_SSH=1` cho ai không dùng native app.

## Giai đoạn 4 — Gate hardening (phần còn lại của báo cáo) · ~1 ngày

- M-2 `attachment.upload`: check `act` + cap số file/ngày/device + quota thư mục.
- M-3: `trustedProxy` mặc định **bật khi có `HERDGATE_PUBLIC_HOST`**; cap pending **theo IP** cho code và offer (không chỉ rate); strike khi `status` 404 (L-9).
- M-4: credential riêng cho bridge (`HERDGATE_BRIDGE_TOKEN`, chỉ `bridge.*`), `advertise` chỉ áp cho device cùng account.
- L-8 `accountByToken` → `sameSecret`. L-7 khoá E2E device → IndexedDB non-extractable (host không pin device key nên xoay vô hại).

## Kết quả theo đối thủ

| Đối thủ | Hiện tại | Sau G1+G2 | Sau G3 |
|---|---|---|---|
| Bên thứ 3 trên mạng | TLS chặn ✓ | ✓ | ✓ |
| Cloudflare / Gate **thụ động** | web leg: E2E (sau lần đầu) · SSH: **thấy hết** | ✓ web | ✓ cả SSH |
| Cloudflare / Gate **chủ động** | **đọc được tất cả** (hỏi plaintext / nuốt handshake) | ✓ web | ✓ cả SSH |
| MITM lần pair đầu | TOFO mù | ✓ (so fp trên host) | ✓ |

Verify sau mỗi giai đoạn: `npm run check` + `npm test` + 5 file live (Herdr + Pi thật) như lần trước; G1 thêm test "malicious gate".

Tôi đề xuất làm **G1 + G4 trước** (rẻ, bịt lỗ lớn nhất, không đổi protocol), để G2 ngay sau; G3 cần bạn quyết vì đổi kiến trúc SSH leg. Bắt đầu G1 với `HERDGATE_REQUIRE_E2E` mặc định strict — bạn đồng ý không, hay muốn mặc định `0` (chỉ Rule A) cho an toàn compat?
