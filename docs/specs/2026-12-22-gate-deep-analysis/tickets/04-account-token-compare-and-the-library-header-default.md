# 04 — Account token so sánh constant-time, và header mặc định của thư viện (G3, G11)

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 (`../README.md` G3, G11; dòng "First run" trong `../evidence/measurements.txt`)

- `stores.ts:146`: `a.token === token` cho hello WS bằng account token; `http.ts:41` và `legs/bridge.ts:73` dùng `sameSecret`
  (`util.ts:13-17`). `DESIGN.md` §5 hứa constant-time. Token 256 bit nên không khai thác qua mạng được — vẫn là một dòng.
- `gateway.ts:85` ghi "default CF-Connecting-IP" nhưng `limits.ts:24` chỉ đọc header khi `cfg.realIpHeader` đã đặt; mặc định
  nằm ở `main.ts:142`. `startCloud({ trustedProxy: true })` quên `realIpHeader` → key mỗi kết nối (`limits.ts:28,30`) →
  không strike, không trần tunnel, không giới hạn mint. Đo được khi script thí nghiệm quên truyền: 12/12 tunnel, 8 hello sai
  không block, 11/11 mint. Mọi caller trong repo đều truyền tường minh nên chỉ người nhúng mới bị.

## Việc

1. `stores.ts:146` → `this.accounts.find((a) => sameSecret(a.token, token))` (`sameSecret` đã import ở `:13`).
2. `limits.ts:24` → `ctx.cfg.realIpHeader ?? "CF-Connecting-IP"`; `main.ts:142` giữ (env vẫn thắng).
3. Test cho cả hai.

## Acceptance

- [ ] hello WS bằng account token đúng vẫn được; token lệch một ký tự bị từ chối (một case mới, cạnh test hiện có)
- [ ] test: `startCloud({ trustedProxy: true })` **không** truyền `realIpHeader`, gửi header `CF-Connecting-IP` — năm hello
      sai từ cùng địa chỉ → lần thứ sáu `429` (so với `test/gateway-limits.test.ts:55` vốn truyền `X-Client-Ip` tường minh)
- [ ] `rg '\.token === ' src/cloud` không còn kết quả
- [ ] `npm run check` + root suite sạch

## Comments
- 2026-12-22 chiều — đóng. `cd339816`.
  - `stores.ts:146` → `sameSecret`; `limits.ts:24` → `cfg.realIpHeader ?? "CF-Connecting-IP"`; `gateway.ts` doc comment ghi rõ default nằm ở `limits.ts`.
  - Test: `test/gateway-limits.test.ts` thêm "trustedProxy alone is enough…" (đỏ trên code cũ → xanh) và "an account token is compared in constant time…" (token đúng, lệch một ký tự, thừa khoảng trắng, sai hoa-thường — tất cả đều đúng chiều).
  - `npm run check` sạch (trừ file WIP chưa track của agent khác). Suite green: xem `../README.md`.
