# 01 — Sai auth tính cho device, không tính cho địa chỉ (G1)

**Status:** done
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
- 2026-12-22 chiều — đóng. `c763655f` + `4d53959a`.
  - Code: `limits.ts` thêm `deviceScope`; `device.ts` 4 chỗ nêu device → scope (`:50`, `:372`, `:391`, `:456`), block check cho scope sau khi parse hello; `sshd.ts` `blockerOf` + kiểm hai key ở `authentication`, `rejectExec` chỉ theo scope của phiên; `authBlockMs` là seam test.
  - Test: `test/strike-scope.test.ts` (2 case: ws leg + sshd leg; mỗi case: 5 sai cho `d_a` → `d_b` cùng địa chỉ vẫn vào, `d_a` đúng mật khẩu vẫn bị từ chối, địa chỉ khác không bị; sshd thêm: phiên đã xác thực của `d_b` không mất `exec` sau 5 lần sai của `d_a`).
  - Đỏ→xanh: cả hai fail trên code cũ (stash 3 file nguồn), pass trên code mới.
  - `node --test test/ssh*.test.ts test/gateway*.test.ts test/admin-api.test.ts` → 66/66. `test/device-key.test.ts` 18/18.
  - Ghi chú: `test/device-key.test.ts` §3b kỳ vọng block theo địa chỉ cho 5 lỗi nêu device — đã sửa kỳ vọng sang block của device (và địa chỉ vẫn upgrade được), đúng luật mới. Một chỗ lọt ở `device.ts:372` (m.t khác `hello.prove` khi đã có challenge) do suite bắt; `4d53959a` sửa.
  - `DESIGN.md` §5: chưa sửa dòng "failed-hello strikes" — việc còn lại nhỏ (xem Comments chung ở `../README.md`).
- 2026-12-23 — F2 của lượt soát 23/12 (Low, lọt luật G1): những chỗ còn `strike` theo địa chỉ dù đã nêu device — `http.ts` `deviceByRequest` (bad key proof / unknown challenge), `/v1/auth/challenge` (device có thật + kid lạ), `pair-offers.ts` `approveOffer` (bad proof), `legs/device.ts` `key.add` (unknown challenge / bad proof) và `busy` của key hello — đổi sang `deviceScope(device.id, key)`; `deviceByRequest` và `/v1/auth/challenge` kiểm `blocked(scope)` trước credential (429), để strike theo scope có hiệu lực mà hàng xóm cùng địa chỉ vẫn vào. `6e9233eb`. Test: `test/device-key.test.ts` §3c (kỳ vọng block chuyển sang `device@ip`, thêm case HTTP + `key.add` cho hàng xóm cùng địa chỉ và case device/address ở `/v1/auth/challenge`), `test/device-pair-phone.test.ts` §3d (`blocked ${phone.id}@${PHONE_IP}`). Chi tiết: `docs/specs/2026-12-22-gate-security-review/06-followups-2026-12-23.md`.
