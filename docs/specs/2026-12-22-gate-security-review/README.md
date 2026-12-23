# Gate security review, 2026-12-19 — nơi ở của bản review và trạng thái từng finding

Spec data-plane (`../2026-12-20-gate-data-plane/README.md`) dẫn chiếu "the Gate's security review" qua nhãn
CRITICAL-1, M-2, B2–B4, nhưng bản review chưa từng nằm trong cây (`rg 'CRITICAL-1'` chỉ thấy lời dẫn —
`../2026-12-22-gate-deep-analysis/` G8). Nó vẫn còn: **năm câu trả lời của một phiên Pi** trong thư mục herdgate,
tối 19/12/2026. Ở đây là nguyên văn năm bài đó, không sửa một chữ (kể cả lỗi gõ của bản gốc), cùng bảng trạng thái
từng finding tính đến `gate-deep-analysis`, 2026-12-22. Lối A của ticket 09.

## Bổ sung 2026-12-23

Lượt soát chỉ-đọc thứ hai (trên bản 0.23.4 đang chạy + `main`) tìm thêm năm điểm F1–F5:
[`06-followups-2026-12-23.md`](06-followups-2026-12-23.md). F1 (ingress `ssh-tun`) đã gỡ (`84bf4f3d`); F2, F3, F5 đã sửa
trên `main` (`6e9233eb`, `8cfb39e3`); F4 là hành vi đã chốt trong hợp đồng G2 §3e — chờ chủ dự án quyết nếu muốn đổi.

## Nguồn

- Phiên: `~/.pi/agent/sessions/--home-bom-source-herdgate--/2026-12-19T16-01-31-984Z_01a28f09-….jsonl` (23:01 +07
  19/12). Các câu trả lời dưới đây viết giữa 00:03 và 00:39 +07 ngày 20/12 (17:03–17:39Z 19/12) — "review 19/12" là
  tên của buổi làm việc, không phải của đồng hồ.
- Phạm vi: đọc toàn bộ `src/cloud/*`, `src/protocol/*`, E2E (`plugin/server/e2e.mjs` ↔ `src/web/e2e.js`), phần host
  liên quan (`plugin/server/index.mjs`, `ssh.mjs`, `attachments.mjs`) và DEPLOY.md. **Chỉ đọc**, không sửa code.
  Bài 03 và hai bài RustDesk đọc thêm `rustdesk/rustdesk@7e4f039`, `hbb_common@4aa4ed2`, `rustdesk-server@691a45e`
  (clone shallow tại `/tmp/rd/`, nay đã mất).
- Không có token, khoá hay địa chỉ nào trong năm bài. Fingerprint host key của gate có trong runbook
  `docs/runbooks/vps-cutover.md` §3c từ trước.

| Tệp | Lời đề nghị của chủ dự án | Bản review trả lời | Thời điểm (UTC) |
|---|---|---|---|
| [`01-gate-security-review.md`](01-gate-security-review.md) | "phần tích tính năng chính của herdgate, đánh giá bảo mật ở gate, truyền thông tin bảo mật" | Bảng tính năng dưới góc nhìn tin cậy, bề mặt tấn công của Gate, 10 finding (HIGH-1 … INFO-10), bảng leg nào được mã hoá | 17:03 |
| [`02-fix-plan-four-phases.md`](02-fix-plan-four-phases.md) | "bạn định fix ra sao, việc truyền dữ liệu tôi thấy đang khá kém" | Bốn giai đoạn: E2E bắt buộc, fingerprint ngoài băng, sshd về host, hardening còn lại | 17:12 |
| [`03-shared-tunnel-and-critical-1.md`](03-shared-tunnel-and-critical-1.md) | "tính năng chính là tunnel chia sẻ như ssh qua tunnel, giữa các herdr tui, herdr app với nhau — focus vào cái này" | Chuỗi 4 hop của tunnel; **CRITICAL-1** (device `read` → `hc run/exec/send` trên host, chứng minh bằng fixture); kế hoạch T1–T3 | 17:22 |
| [`04-rustdesk-mechanism.md`](04-rustdesk-mechanism.md) | "trước hết bạn hãy đọc cách mà rustdesk hoạt động hướng selfhost, nếu cần thì có thể clone cơ chế đó" | Ba lớp bảo mật của RustDesk tự host; ánh xạ sang herdgate; **kế hoạch B1–B4** (nơi các nhãn B được đặt tên) | 17:32 |
| [`05-rustdesk-vs-herdgate-b1-b4.md`](05-rustdesk-vs-herdgate-b1-b4.md) | (tiếp) | RustDesk dưới mức byte; thứ không nên clone; thiết kế B1–B4 chi tiết — hai neo danh tính (host tự ký + Gate chứng nhận), sshd trên host, fail-closed | 17:39 |

## Trạng thái từng finding (2026-12-22, trên nhánh `gate-deep-analysis`)

"Chưa phát hành" = có trên nhánh, chưa vào bản npm nào; gate máy nhà đang chạy 0.23.2.

| Finding (bài) | Trạng thái | Ở đâu |
|---|---|---|
| **CRITICAL-1** — device `read` chạy `hc <verb>` tuỳ ý trên host (03 §3) | **Đóng**, 0.19.3 | data-plane ticket 02 (`243853a0`): argv allowlist theo scope |
| MEDIUM-3' — chuỗi polyglot `attachment.upload` + `hc run sh <file>` (03 §3) | **Gãy** khi CRITICAL-1 đóng và upload cần `act` | data-plane 02 + 08 |
| HIGH-2 / MEDIUM-5 — SSH chấm dứt ở Gate: plaintext ở edge/Gate, Gate mạo danh được mọi device (03 §3, 01 §3) | **Mở** — là thuộc tính kiến trúc, không phải lỗi dòng | [`../2026-12-22-gate-identity/`](../2026-12-22-gate-identity/README.md) ticket 06 (B3) |
| HIGH-1 — host nhận plaintext song song E2E; Gate chủ động đọc được (01 §3) | **Mở** — chưa dòng nào đổi: `plugin/server/index.mjs:515`, `:822`; PWA `src/web/app.js:3250` | gate-identity ticket 01 (B4 `e2e-required`) |
| MEDIUM-2 — device `read` ghi được file, không quota (01 §3) | **Đóng**, 0.21.0 | data-plane ticket 08 |
| MEDIUM-3 — mọi abuse limit vô hiệu sau proxy theo cài đặt mặc định (01 §3) | `trustedProxy` **mặc định theo bind** — `615dd936`, chưa phát hành (gate-deep-analysis 10). Poll `status` 404 **đếm** (không strike) — `00300643` (gate-deep-analysis 06). Trần pending **theo địa chỉ** cho `POST /v1/agent/code`: **còn** — `src/cloud/pairing.ts:47` chỉ có trần toàn cục | gate-identity ticket 03 |
| MEDIUM-4 — bridge giữ account token (owner), `advertise` tuỳ ý, strike key chung `"bridge"` (01 §3, 03 §3) | **Mở** — `src/cloud/ssh-bridge.ts:16`, `src/cloud/legs/bridge.ts:73-74`, `:83-90`, `:108`. Đề nghị **về hưu** bridge: 0 lần nối trong 7 ngày journal | gate-identity ticket 05 |
| LOW-5 — một host key cho mọi máy, TOFU mù (03 §3) | **Mở** — `src/host/cli-connect.mjs:100` `HostKeyAlias herdgate-<cloudKey>` | gate-identity ticket 02 (fingerprint ở chỗ so được), 06 (khoá per host) |
| LOW-6 — TOFU lần đầu + downgrade im lặng khi room chưa pin (01 §3) | **Mở** | gate-identity ticket 01, 02 |
| LOW-7 — khoá E2E của device nằm trong `localStorage` dưới dạng JWK extractable (01 §3) | **Mở** — `src/web/app.js:46-57` | gate-identity ticket 04 |
| LOW-8 — so sánh account token không constant-time trên WS hello (01 §3) | **Đóng**, `cd339816`, chưa phát hành | gate-deep-analysis ticket 04 |
| LOW-9 — `status` polling không strike, lộ `hostName` khi pending (01 §3) | Poll lạ giờ **đếm** (`00300643`). `hostName` khi pending vẫn trả (`pairing.ts:69`): để lại — code 40-bit, đã đếm, tên host không phải bí mật khi owner vừa mint nó | — |
| INFO-10 — CSP cho `connect-src ws:` (01 §3) | **Để lại có chủ ý** — `src/cloud/static.ts:40`: một gate phục vụ qua `http://` trong LAN cần `ws:`; qua https trình duyệt đã chặn mixed content | — |
| B1 — argv allowlist `hc connect` (04 §4, 05 §4.1) | **Đóng** (= CRITICAL-1) | data-plane 02 |
| B2 — Gate Key / danh tính có chữ ký (04 §4, 05 §4.2) | **Mở** — làm cùng B3 | gate-identity ticket 06 |
| B3 — sshd về host, Gate thành relay mù (04 §4, 05 §4.3) | **Mở** — chủ dự án quyết (1–2 tuần, đổi wire) | gate-identity ticket 06 |
| B4 — `e2e-required`, token bridge scoped, `trustedProxy` mặc định + trần theo client, upload `act` + quota | `trustedProxy`: xong chưa phát hành; upload: xong 0.21.0; còn lại: **mở** | gate-identity 01, 03, 05 |

## Đọc thế nào

- Số dòng `path:line` trong năm bài là của cây **ngày 19/12** (`plugin/server/index.mjs` khi ấy ~1.100 dòng, nay
  ~1.700). Mục "Trạng thái" ở trên dẫn theo cây hôm nay; số cũ để nguyên vì bản gốc phải giữ nguyên chữ.
- Hai câu hỏi reviewer để lại cho chủ dự án cuối bài 02 và 05 chưa từng được trả lời (mặc định `HERDGATE_REQUIRE_E2E`
  strict hay không; mở spec `gate-identity` hay không). Spec
  [`2026-12-22-gate-identity`](../2026-12-22-gate-identity/README.md) trả lời cả hai.
- Bản gốc khuyến nghị không đưa finding còn mở lên repo công khai trước khi có fix. Repo là công khai; thư mục này
  mới chỉ ở nhánh `gate-deep-analysis` (chưa vào `main`, chưa push); mỗi finding còn mở ở trên đều đã có ticket —
  chủ dự án quyết khi nào đẩy.
