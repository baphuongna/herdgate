# 01 — Sai auth tính cho device, không tính cho địa chỉ (G1)

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** 08

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G1; E1, E3 trong `../evidence/gate-experiments-output.txt`)

Một chuỗi — địa chỉ client theo `ctx.clientKeyOf` (`limits.ts:21-32`), tức `CF-Connecting-IP` sau tunnel — làm key cho mọi
thứ: strike của ba leg WS có hello (`ctx.strike(sock.ip)` ở 13 chỗ trong `legs/device.ts`, 2 ở `legs/agent.ts`, 2 ở
`legs/bridge.ts`, 2 ở `http.ts`, 1 ở `pair-offers.ts`; kiểm ở `ws.ts:52`), và strike map riêng của sshd (`sshd.ts:212`,
`:223-234`; key là `socket.remoteAddress`, mà `legs/virtual-socket.ts:7` gán chính là key đó). 5 lần trượt → 60 s
(`limits.ts:39-42`, `sshd.ts:53-54`). Sau NAT của nhà mạng, mọi thiết bị chung một key.

- E1: 5 mật khẩu sai cho `d_a` từ `203.0.113.9` → mật khẩu **đúng** của `d_a` từ địa chỉ đó bị từ chối; từ địa chỉ khác thì được.
- Production: `103.67.196.192` (carrier — `docs/specs/2026-11-23-c16-mobile-presence.md:13`) 94 lần trượt, 18 lần bị chặn
  trong một đêm 19/12.

Secret của device là token ngẫu nhiên (`util.ts:8-10`; mint ở `stores.ts:374`, lưu dạng băm ở `:380+`, so ở `:278-282`), nên strike không chống được dò mật
khẩu. Nó còn hai tác dụng: chặn một client hỏng tự giữ tay cửa của người khác — đó là cái đang gây sự cố — và trần tài nguyên,
việc mà `inject` (`sshd.ts:477-483`) và trần tunnel (`legs/ssh-ws.ts:18`) đã làm.

## Việc

Khi hello/auth **nêu tên một device đã đăng ký**, strike và block tính theo `"<device id>@<key>"`; khi không nêu được tên
(device lạ, username không dạng `d_`, hello sai hình dạng) thì giữ nguyên theo key. Nguyên tắc: lỗi credential của `d_x`
không bao giờ làm `d_y` bị từ chối.

1. `limits.ts`: thêm `deviceScope(deviceId, key)` → `` `${deviceId}@${key}` ``. `strike`/`blocked` giữ nguyên (chúng chỉ là
   map theo key); dòng log `:42` sẽ tự in `blocked d_x@1.2.3.4 …`.
2. `sshd.ts`, trong `client.on("authentication")` (`:287-333`):
   - dời `:293-294` (tính `id`, `rec`) lên trước `:288`; kiểm block: `blocked(ip) || (rec && blocked(deviceScope(rec.id, ip)))`;
   - `:306` (sai chữ ký) và `:323` (sai mật khẩu): `strike(rec ? deviceScope(rec.id, ip) : ip)`; dòng log ghi thêm scope;
   - `:360` (`rejectExec`): một phiên **đã xác thực** chỉ còn chịu block của scope của chính nó (`peer.deviceId`), không chịu
     block theo địa chỉ do người khác gây ra.
3. `legs/device.ts`: những chỗ đã biết device — challenge/proof `:41-77`, `:242-251`; sai secret `:426-447` —
   `ctx.strike(deviceScope(m.device, sock.ip))`; hello không có device hợp lệ (`:347-390`, `:403-409`) giữ `sock.ip`. Sau khi
   parse hello, thêm kiểm `ctx.blocked(scope)` → `close(4001, "blocked")` như `:347-349`. Upgrade ở `ws.ts:52` vẫn kiểm theo
   key: lúc đó chưa biết device.
4. `legs/agent.ts`, `legs/bridge.ts`, `http.ts`, `pair-offers.ts`: không đổi (hello của agent/bridge/challenge không có device;
   proposal là cho device *chưa* đăng ký).
5. `AUTH_BLOCK_MS` (`sshd.ts:54`) đọc được qua `deps.config` (như `stallMs` ở `:475`) để test không phải chờ 60 s.
6. Hàng "failed-hello strikes" trong bảng đe dọa `DESIGN.md` §5 phản ánh quy tắc mới.

## Acceptance

- [ ] sshd: hai kết nối cùng key (hai tunnel `/v1/ssh/ws` cùng `X-Client-Ip`; cách dựng ở `../evidence/gate-experiments.mjs`,
      hàm `sshAttempt`, hoặc `VirtualSshSocket` như `test/ssh-ws.test.ts`): `d_a` sai mật khẩu ×5 → `d_a` bị từ chối; `d_b` với
      mật khẩu đúng **cùng key** được chấp nhận (hôm nay bị từ chối)
- [ ] sshd: username không đăng ký ×5 từ một key → key đó bị chặn cho cả `d_b` (hành vi cũ), log `ssh: <key> blocked for …`
- [ ] leg device: sai `deviceSecret` của `d_a` ×5 từ một key → `d_b` với secret đúng từ cùng key vẫn được chấp nhận; hello
      với account token lạ ×5 từ một key → key đó vẫn `429` ở upgrade (`test/gateway-limits.test.ts:41,55` vẫn pass)
- [ ] phiên SSH đã xác thực của `d_b` không mất `exec` khi cùng lúc có 5 lần sai username từ cùng key
- [ ] test mới trong `test/` (sshd + leg device), không sleep 60 s; `npm run check` + root suite sạch
- [ ] `DESIGN.md` §5 đã cập nhật

## Comments
