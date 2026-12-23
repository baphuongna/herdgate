# 11 — Edge và bridge chỉ còn khi đã củng cố (G5)

**Status:** wontfix
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 (`../README.md` G5)

Không cái nào đang chạy ở đây (0 bridge trong 7 ngày; không có edge trên máy này), nhưng README vẫn ghi edge là đường cho
Mobile. Hai biến thể tệ hơn G1:

- **TCP edge** (`ssh-tcp-edge.ts`): trần **6 kết nối đồng thời toàn bộ** (`:35`, tối đa 6), 3 mỗi IP; một client nối rồi im
  lặng giữ slot ~14 s → 6 kết nối rảnh khóa mọi điện thoại; mọi tunnel qua edge chung một key tại gate.
- **Bridge kiểu cũ**: hello bằng **owner token** (`legs/bridge.ts:73`) — token chủ nằm trên VPS; mọi phiên bridge chung strike
  key `"bridge"` (`:103`) — một client trượt khóa tất cả.

## Việc

Chờ `09` quyết định edge/bridge đi hay ở lại. Nếu ở lại:

- edge: nâng trần tổng; chỉ mở WSS lên gate khi có byte đầu tiên từ client; gửi địa chỉ client trong frame đầu để gate key
  strike theo nó (khi đó `VirtualSshSocket.remoteAddress`, `legs/virtual-socket.ts:7`, mang địa chỉ thật).
- bridge: retire hoặc token giới hạn phạm vi (B-item); strike key theo phiên, không cố định `"bridge"`.

## Acceptance

- [ ] quyết định từ `09` ghi vào Comments: retire (xoá code + README) hay củng cố (mở ticket mới đủ chi tiết)

## Comments
- 2026-12-22 chiều — quyết định từ 09 (`docs/specs/2026-12-22-gate-identity/README.md` §3.3): **retire** cả hai. Lý do:
  bridge 0 lần nối trong 7 ngày journal, edge không chạy ở đây; mỗi cái là một bản G1 tệ hơn (strike key chung
  `"bridge"` — `src/cloud/legs/bridge.ts:104`; trần 6 toàn edge — `src/cloud/ssh-tcp-edge.ts:35`); mọi đường đang dùng
  đi `/v1/ssh/ws` hoặc hostname TCP của cloudflared; B3 sẽ phải viết lại cả hai nếu giữ. Danh sách xoá đầy đủ (gate,
  CLI, đóng gói, test, tài liệu, máy nhà): `docs/specs/2026-12-22-gate-identity/tickets/05-retire-the-legacy-bridge-and-the-tcp-edge.md`.
- **Chưa xoá code**, vì một tiền đề chỉ chủ dự án biết: có app SSH native nào đang nối một edge trên VPS khác không?
  Gate không ghi log mở tunnel (`src/cloud/legs/ssh-ws.ts`). Trả lời "không" → thực thi gate-identity 05 rồi đóng ticket
  này; "có" → ticket này `wontfix`, mở ticket củng cố theo spec §4.
- 2026-12-23 — **câu trả lời của chủ dự án: "có, nhưng VPS đã hết hạn rồi; tạm đóng".** Tức đã từng có app SSH
  native nối một edge trên VPS khác; VPS đó hết hạn nên hiện không còn edge hay bridge nào chạy ở đâu cả. Theo luật
  ở trên: `wontfix`. **Chưa retire** (code edge/bridge vẫn trong gate, không chạy) và **không mở ticket củng cố** —
  không có gì để củng cố. Ô acceptance để trống vì cả hai nhánh (retire / củng cố) đều bị hoãn theo lời này. Mở lại
  khi thuê lại VPS hoặc dựng một edge mới: chọn retire theo gate-identity 05 hoặc củng cố theo spec §4. Đo 23/12:
  env của gate không còn biến `EDGE`/`BRIDGE` nào (chỉ `SSH_BIND`/`SSH_KEY`/`SSH_PORT`/`SSH_TUNNELS_PER_IP`), hai
  publisher không có biến edge/bridge; hello không còn `sshHost` (ticket 03b).
