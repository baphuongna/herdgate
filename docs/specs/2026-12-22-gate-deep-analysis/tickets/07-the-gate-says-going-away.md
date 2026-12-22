# 07 — Gate tắt thì nói "going away" (G12)

**Status:** done
**Wave:** 2
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G4, G12; E5)

`gateway.ts:249`: `close()` gọi `ws.terminate()` trên mọi socket → client thấy `1006` (bất thường), không khác gì mất mạng.
10 ngày: 3 lần deploy, 0 lần `1001`; 89 lần `1006` trộn cả deploy lẫn rớt. Publisher (`plugin/server/index.mjs:1654`) chỉ
ghi `disconnected; retrying in Nms` — không ghi code — và nhân đôi backoff (`:1649-1650`).

## Việc

1. `gateway.ts` `close()`: với mỗi client `ws.close(1001, "going away")`; chờ tối đa 1 s (hoặc đến khi `wss.clients` rỗng)
   rồi `terminate()` phần còn lại. `server.close()` hiện chỉ trả nhanh được nhờ terminate, nên phải giữ mốc chờ này. Không
   đổi thứ tự với `ctx.sshd?.close()`.
2. Publisher `plugin/server/index.mjs:1654`: `ws.onclose = (ev) => retry(...)` ghi thêm `code=<code>` và reason nếu có; với
   `1001` → coi là "gate đang khởi động lại": chờ 1 s, **không** nhân đôi backoff.
3. Device (PWA, Herdr Mobile) không cần đổi: `1001` là close sạch, các client đã xử lý.

## Acceptance

- [x] test (gate): một socket agent và một tunnel `/v1/ssh/ws` đang mở → `await cloud.close()` → cả hai nhận close code
      `1001`, reason `going away`; `close()` trả trong ≤ 1,5 s kể cả khi client không trả lời close frame (socket giả)
- [x] test (publisher): nhận close `1001` → dòng log có `code=1001`, nối lại sau ~1 s, backoff không tăng; nhận `1006` →
      backoff tăng như cũ
- [x] `npm run check` + root suite sạch
- [x] sau lần deploy kế tiếp trên máy nhà: journal gate có `code=1001 reason="going away"` cho các publisher (chủ dự án
      dán một dòng vào Comments)

## Comments
- 2026-12-22 chiều — đóng. `c8e5fa29`.
  - `gateway.ts` `close()`: `ws.close(1001, "going away")` tất cả, chờ tối đa 1 s (resolve sớm khi mọi socket đóng), rồi `terminate()` phần còn lại.
  - `plugin/server/index.mjs`: `onclose` ghi `disconnected (code=… reason=…)`; code `1001` → `gate is restarting, retrying now` trong ~250 ms, **không** nhân đôi backoff; code khác giữ nguyên.
  - Test: `test/gateway-shutdown.test.ts` (2 case: 1001 + reason cho agent/device/tunnel, `close()` < 1,5 s; peer không trả close frame vẫn bị terminate < 1,6 s) — fail trên `gateway.ts` cũ. `test/publisher-restart-line.test.ts` (publisher child thật + cloud thật: dòng `code=1001 reason=going away`, `gate is restarting`, không có `retrying in Nms`) — fail khi lùi một trong hai nửa.
  - Sau deploy kế tiếp: cần chủ dự án dán một dòng journal có `code=1001` vào đây (máy này chưa deploy).
- 2026-12-22 18:35 — three boxes above ticked on re-run (tree = main `68aa02ff`, 0.24.0):
  `node --test test/gateway-shutdown.test.ts test/publisher-restart-line.test.ts` → 3/3 pass; `npm run check` exit 0;
  the full suite on the merged main was 1193 / 1175 pass / 0 fail earlier today. The post-deploy box stays open until
  the gate here runs 0.24.0.
- 2026-12-22 19:04 — **đã kiểm trên máy nhà**, gate chuyển sang **0.23.3** (bản patch = `v0.23.2` + 10 commit của spec
  này, gồm `c8e5fa29`; cắt từ tag vì `main` đã ở 0.24.0 chưa phát hành — `docs/runbooks/gate-migration.md` §5).
  Lần restart gate thứ hai sau chuyển ghim (19:04:24), journal `herdgate.service`:
  `agent r_8bf9e457 disconnected code=1001 reason="going away" after=32s` và cùng dòng cho `r_bd42913c`;
  journal `herdgate-home-tui.service` (publisher 0.23.3): `disconnected (code=1001 reason=going away); gate is
  restarting, retrying now` → `ws error; retrying in 1476ms` (lần thử ngay tới khi gate chưa lên xong — lần retry
  thường 1,5 s sau thành công) → `connected to https://gate.phuongnb.io.vn via loopback 127.0.0.1:8833 (room
  r_8bf9e457, 7 device(s), …)`. Gate lên lại ~500 ms, 6 agent quay lại trong 6 s, 0 dòng lỗi. Ô cuối tick.
