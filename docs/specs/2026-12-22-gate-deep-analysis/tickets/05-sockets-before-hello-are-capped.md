# 05 — Socket chưa hello bị trần (G6)

**Status:** done
**Wave:** 2
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G6; E2)

`ws.ts:50-65`: upgrade chỉ kiểm `blocked(key)`; sau đó socket có thể ngồi `helloTimeoutMs` (10 s) không nói gì, không trần
nào theo key hay toàn cục trên ba leg có hello (agent, device, bridge). sshd thì có (`sshd.ts:477-483`: 128 peer, 32 đang
chờ, 12 mỗi key). E2: 200/200 socket `/v1/device/ws` từ một địa chỉ mở cùng lúc, 0 bị từ chối (RSS tăng 2–4 MB). Trước
Cloudflare thì vô hại; nối thẳng qua loopback (publisher, edge) thì không.

## Việc

Một trần chỉ đếm **socket chưa hoàn tất hello**, kiểu `inject`:

1. `tunables.ts`: `preHelloPerKey` (mặc định 32), `preHelloTotal` (mặc định 512).
2. `ws.ts` `upgrade`: giữ `Map<ws, key>` các socket đã upgrade nhưng chưa hello. Quá một trong hai trần →
   `ctx.refuse(leg, key, "too many hellos pending", "rate")`, trả `429`, destroy — như nhánh `blocked` hiện tại.
3. Mỗi leg có hello (`attachAgent`, `attachDevice`, `attachBridge`) gọi `ctx.helloDone(ws)` đúng chỗ nó xoá timer hello, và
   khi socket đóng. `/v1/ssh/ws` không nằm ở đây: nó đã có trần tunnel (`legs/ssh-ws.ts:18`).
4. `healthSnapshot` (`refusals.ts:52-63`) thêm `preHello` để `/healthz` cho thấy.

## Acceptance

- [ ] test: `preHelloPerKey: 4` — 4 socket từ một key mở, cái thứ 5 `429`; sau khi 4 cái gửi hello hợp lệ, socket thứ 5 mở được
- [ ] test: `preHelloTotal` thấp — key khác nhau vẫn dính trần tổng
- [ ] test: 60 socket pre-hello từ nhiều key với mặc định → 0 bị từ chối (publisher nối lại sau restart gate không bị ảnh hưởng)
- [ ] `npm run check` + root suite sạch; hàng "DoS" trong `DESIGN.md` §5 nhắc trần pre-hello

## Comments
- 2026-12-22 chiều — đóng. `154c335d`.
  - `ws.ts`: `preHello` Map<ws,key> + đếm theo key/tổng, `helloDone(ws)`, `preHelloSockets()`; `tunables.ts` thêm `preHelloPerKey: 32`, `preHelloTotal: 512` (vào `FLAT` để `resolveTunables` copy); `gateway.ts` hai field; legs gọi `helloDone` khi hello xong / socket đóng; `refusals.ts` thêm `preHello` vào `/healthz`. `/v1/ssh/ws` không đếm (đã có trần tunnel).
  - Test: `test/gateway-limits.test.ts` thêm 2 case (per-key 4 + trần tổng 3 + mặc định 60 socket từ 60 địa chỉ mở được). Đỏ trên code cũ (2 fail) → xanh.
  - Không hồi quy: `test/ssh-ws.test.ts`, `test/e2e.test.ts`, `test/uplift.test.ts`, `test/device-key.test.ts` → 29/29; mọi socket test của suite xanh.
