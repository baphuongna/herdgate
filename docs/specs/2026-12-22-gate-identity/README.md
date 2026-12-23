# Gate identity — ai chứng nhận cho ai, và hai cánh cửa cũ đi hay ở

Viết 2026-12-22 để trả lời B2–B4 của [bản review 19/12](../2026-12-22-gate-security-review/README.md), việc còn mở
của `gate-deep-analysis` [ticket 09](../2026-12-22-gate-deep-analysis/tickets/09-the-review-gets-a-home-and-b2-b4-a-spec.md),
và để quyết định [ticket 11](../2026-12-22-gate-deep-analysis/tickets/11-edge-and-bridge-only-when-hardened.md)
(edge/bridge). Mọi `path:line` đọc trên `gate-deep-analysis` hôm nay; mọi con số "đo" lấy từ journal gate máy nhà
7 ngày qua và từ hai spec trước (`2026-12-20-gate-data-plane`, `2026-12-22-gate-deep-analysis`).

## 1. Ba câu hỏi của review, trả lời ngắn

| | Câu hỏi (review 19/12, nhãn B) | Trả lời | Ticket |
|---|---|---|---|
| **B4** | Host từ chối plaintext khi device đã có session Noise (`e2e-required`, HIGH-1) | **Làm.** Rule A (đã có session → chỉ nhận `e2e`/`e2e.*`/`ping`) **mặc định**; Rule B (`HERDGATE_REQUIRE_E2E=1`: trước handshake cũng chỉ nhận handshake) **tuỳ chọn**, vì host SDK (`src/host/*`) không có E2E và PWA cũ chưa biết báo lỗi. Bản gốc hỏi "strict mặc định hay `0`" — câu trả lời: `0` trong code, `1` trên hai publisher máy nhà sau khi PWA trong bản phát hành mang banner | [01](tickets/01-a-host-refuses-plaintext-once-a-device-has-a-noise-session.md) |
| **B4** | Token bridge giới hạn phạm vi (MEDIUM-4) | **Không làm** — bridge về hưu. Nếu chủ dự án giữ bridge lại thì token scope `bridge.*` là điều kiện để nó ở lại | [05](tickets/05-retire-the-legacy-bridge-and-the-tcp-edge.md) |
| **B4** | Trần theo client + `trustedProxy` mặc định (MEDIUM-3) | Trần **pending theo địa chỉ** cho `POST /v1/agent/code` **xong** (`6c76b55f`, gate-identity 03: 2 code chờ mỗi địa chỉ, trần toàn cục 1024); `trustedProxy` **xong** (`615dd936`, gate-deep-analysis 10). Trước đó chỉ có trần toàn cục 256 (`src/cloud/pairing.ts:47`), 26 địa chỉ × 10 vẫn lấp | [03](tickets/03-pending-pairing-codes-are-capped-per-address-too.md) |
| **B4** | `attachment.upload` cần `act` + quota (MEDIUM-2) | **Xong**, 0.21.0 (data-plane 08) | — |
| **B2** | Gate Key — Gate ký danh tính host, client pin khoá Gate | **Chỉ làm cùng B3.** Một mình, B2 chỉ dời TOFU từ "khoá host mỗi room" sang "khoá Gate một lần" — kẻ đứng giữa lúc **đầu** vẫn thắng (RustDesk cũng vậy). Giá trị thật của nó là *không TOFU cho SSH*, mà điều đó cần mỗi host một host key — tức B3. Cái rẻ ngay: fingerprint in ở chỗ người so được | [02](tickets/02-fingerprints-where-a-human-can-compare-them.md), [06](tickets/06-sshd-runs-on-the-host-and-the-gate-relays.md) |
| **B3** | sshd trên host, Gate chỉ relay byte | **Làm** (chủ dự án, 23/12) — một đợt riêng, sau khi bản mang 01–04 chạy ổn ([07](tickets/07-ship-gate-identity-and-let-it-run.md)). Đây là sửa thật cho leg SSH — đường **duy nhất** của Herdr TUI/app tới máy khác: keystroke, màn hình, `terminal.read`, `doc.get` hiện rõ ở Cloudflare và Gate (`src/cloud/sshd.ts` chấm dứt SSH; byte sang agent WS là `ssh.data` plaintext). 1–2 tuần, đổi wire, rollout theo room bằng capability | [06](tickets/06-sshd-runs-on-the-host-and-the-gate-relays.md) |

## 2. Hôm nay, tại sao (đo 2026-12-22)

- **SSH leg.** `src/cloud/sshd.ts` là nơi SSH chấm dứt; `src/cloud/gateway.ts` gửi `ssh.open`/`ssh.data` plaintext
  sang host; mọi client pin **một** host key của Gate (`src/host/cli-connect.mjs:100`
  `HostKeyAlias herdgate-<cloudKey>`). Hệ quả: Gate (hoặc Cloudflare) bị compromise = đọc, sửa, và mạo danh device
  `act` với mọi host (review HIGH-2). Không phải lỗi dòng — là kiến trúc; chỉ B3 sửa được.
- **Web leg.** Noise_XX viết đúng và cẩn thận (review §5), nhưng host vẫn nhận plaintext song song
  (`plugin/server/index.mjs:515` "the plaintext path stays the compat fallback", `:822`
  `const payload = unwrapped?.inner ?? m.payload`), và PWA gửi plaintext khi room chưa pin (`src/web/app.js:3250`).
  Gate **thụ động** không đọc được; Gate **chủ động** chỉ cần hỏi (`{op:"view"}`) là host trả. Chưa dòng nào đổi từ 19/12.
- **Bridge cũ** (`/v1/bridge/ws`): hello bằng **account token** (`src/cloud/legs/bridge.ts:73-74`;
  `src/cloud/ssh-bridge.ts:16` "the account token — owner-level"), tự khai `advertise` và địa chỉ đó **thắng** địa chỉ
  thật trong hello của mọi device (`legs/bridge.ts:83-90`, `src/cloud/legs/device.ts:177`), mọi phiên chung một strike
  key cố định `"bridge"` (`legs/bridge.ts:104` → `VirtualSshSocket.remoteAddress`). **0 lần nối trong 7 ngày** journal.
- **TCP edge** (`src/cloud/ssh-tcp-edge.ts`): trần tổng **6**, không nâng được (`:35` — `total ?? 6, 1..6`, bị kìm bởi
  trần tunnel mỗi key của gate vì mọi client của edge chung một key); 3 mỗi IP (`:36`); một client nối rồi im lặng giữ
  slot. **Không chạy ở đây.** Gate không ghi log mở tunnel (`legs/ssh-ws.ts` im lặng) nên một edge trên VPS khác sẽ
  không thấy trong journal — chỉ chủ dự án biết (ticket 05 hỏi đúng một câu đó).
- **Đường đang dùng, đo 2026-12-22:** PWA và `herdgate-via --tunnel` (trong `~/.ssh/config` của máy này) đi
  `/v1/ssh/ws`; cloudflared còn một hostname TCP `ssh-tun.phuongnb.io.vn → tcp://localhost:2299`
  (`~/.cloudflared/herdgate.yml`). Cả hai đều không cần bridge lẫn edge. **23/12:** ingress `ssh-tun` đã gỡ khỏi
  `~/.cloudflared/herdgate.yml` (tunnel restart, gate vẫn 200), DNS `ssh-tun` không còn phân giải; `/v1/ssh/ws` là
  đường SSH duy nhất.

## 3. Quyết định, mỗi dòng một

1. **Fail-closed trên host** là mặc định (Rule A); strict trước handshake là cờ, bật trên máy này sau khi PWA có banner.
2. **Fingerprint là kênh đối chiếu ngoài băng**, in ở `herdgate status`, trang admin, và PWA lúc pair lần đầu — nửa ngày,
   đóng LOW-6 một nửa, và là nền cho B2 sau này.
3. **Bridge cũ và TCP edge về hưu** (05). Không ai dùng; mỗi cái là một bản G1 tệ hơn (một client trượt khóa tất cả);
   B3 sẽ phải viết lại cả hai nếu giữ. Điều kiện duy nhất: chủ dự án xác nhận không có edge nào đang chạy trên VPS khác.
   **23/12:** chủ dự án trả lời "có, nhưng VPS đã hết hạn rồi — tạm đóng": đã từng có app SSH native qua một edge trên
   VPS khác, nay không còn gì chạy. Chưa retire, chưa củng cố; ticket 05 và gate-deep-analysis 11 → `wontfix`, mở lại
   khi có VPS/edge mới hoặc khi muốn dọn code.
4. **B3 + B2 làm chung**, theo room, có cờ lùi (`HERDGATE_SSH_MODE=relay|terminate`), sau 01–02.
5. **Không clone RustDesk** (như bản gốc đã kết): giữ Noise_XX (có static hai bên và forward secrecy), không P2P, không
   dùng khoá public làm admission. Lấy của RustDesk ba ý: Gate chứng nhận danh tính, relay mù cho SSH, fail-closed.

## 4. Nếu chủ dự án muốn bridge/edge ở lại (để đối chứng)

- Bridge: token riêng scope `bridge.*` (mint qua admin, hash trong state, **không** phải account token — `legs/bridge.ts:74`
  đổi chỗ tra); strike key theo `sid` + địa chỉ phone do bridge gửi kèm trong `bridge.open` (khi đó `VirtualSshSocket`
  mang địa chỉ thật); `advertise` chỉ áp cho device cùng account.
- Edge: mở WSS lên gate khi có byte đầu của client (không giữ slot cho client im lặng); gửi địa chỉ client trong frame
  đầu để gate key strike theo nó; trần tổng nâng lên theo trần tunnel của gate.
- Cả hai ≈ 2–3 ngày cho hai đường không ai đi, và vẫn là **hai chỗ** Gate phải tin (sshd vẫn chấm dứt ở Gate). Đề nghị: không.

## 5. Tickets

| # | Tiêu đề | Finding | Mức | Status | Wave | Blocked by |
|---|---|---|---|---|---|---|
| [01](tickets/01-a-host-refuses-plaintext-once-a-device-has-a-noise-session.md) | Host từ chối plaintext khi device đã có session Noise | HIGH-1, B4 | Cao | done | 1 | — |
| [02](tickets/02-fingerprints-where-a-human-can-compare-them.md) | Fingerprint ở chỗ người so được | LOW-5, LOW-6, B2 (nền) | Trung bình | done | 1 | — |
| [03](tickets/03-pending-pairing-codes-are-capped-per-address-too.md) | Code pairing chờ cũng trần theo địa chỉ | MEDIUM-3, B4 | Thấp | done | 1 | — |
| [04](tickets/04-the-device-noise-key-stops-being-exportable.md) | Khoá Noise của device không còn extractable | LOW-7 | Thấp | done | 2 | — |
| [05](tickets/05-retire-the-legacy-bridge-and-the-tcp-edge.md) | Bridge cũ và TCP edge về hưu | MEDIUM-4, G5 | Trung bình | wontfix | 2 | — |
| [06](tickets/06-sshd-runs-on-the-host-and-the-gate-relays.md) | sshd chạy trên host, Gate chỉ relay; danh tính có chữ ký | HIGH-2, MEDIUM-5, B2, B3 | Cao | ready-for-agent | 3 | 07 |
| [07](tickets/07-ship-gate-identity-and-let-it-run.md) | Phát hành bản mang 01–04 và để nó chạy ổn trên máy nhà | — | Trung bình | ready-for-human | 3 | — |

Thứ tự: 01 → 02 → 03 (mỗi cái ≤ một ngày, test đỏ trên code cũ) → 04 → 05 (một câu của chủ dự án) → 06 (quyết định
của chủ dự án: 1–2 tuần, đổi wire, rollout theo room) → [07](tickets/07-ship-gate-identity-and-let-it-run.md)
(phát hành bản mang 01–04, kiểm trên máy thật, để chạy ổn — cổng mở của 06).
