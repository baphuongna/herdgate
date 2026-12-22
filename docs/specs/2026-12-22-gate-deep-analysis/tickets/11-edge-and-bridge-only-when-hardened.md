# 11 — Edge và bridge chỉ còn khi đã củng cố (G5)

**Status:** needs-info
**Wave:** 3
**Blocked by:** 09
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
