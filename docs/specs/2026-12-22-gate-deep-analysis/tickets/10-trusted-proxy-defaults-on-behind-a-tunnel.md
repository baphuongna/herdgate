# 10 — `trustedProxy` bật mặc định khi gate đứng sau tunnel (G8, phần B4)

**Status:** done
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G8; E3)

`main.ts:141`: `trustedProxy: env.HERDGATE_TRUSTED_PROXY === "1"` — tắt trừ khi ai đó nhớ ghi drop-in. Một bản cài sau
cloudflared mà quên dòng đó thì không strike, không giới hạn mint, không trần nào trên đường công cộng: sau proxy cùng host,
mỗi kết nối một key (`limits.ts:28,30`). E3: 30 hello sai → 0 block.

## Việc

`main.ts`: khi `HERDGATE_TRUSTED_PROXY` **không được đặt**, bật nếu **cả hai** điều kiện: HTTP bind là loopback (`::1`,
`127.0.0.1`, `::ffff:127.0.0.1` — cùng danh sách với `limits.ts:20`) **và** có `HERDGATE_PUBLIC_URL` hoặc
`HERDGATE_PUBLIC_HOST` (có thứ gì đứng trước terminating TLS). Bind công cộng → tắt (client tự đặt được header).
`HERDGATE_TRUSTED_PROXY=0` vẫn tắt tường minh. Khởi động ghi một dòng `trusted proxy header: CF-Connecting-IP (default|env|off)`
để journal cho biết.

An toàn vì: bind loopback ⇒ chỉ tiến trình cùng máy nối được trực tiếp, mà chúng đã tin; header chỉ dùng cho giới hạn.

## Acceptance

- [ ] test (env → config; tách hàm nếu cần): bind loopback + public URL, không env → `true`; bind `0.0.0.0` → `false`; không
      public URL → `false`; `=0` → `false`; `=1` với bind công cộng → `true` (chủ dự án tự chọn)
- [ ] phần đầu `main.ts` (danh sách env, `:4-21`) ghi quy tắc; README phần cài gate sau tunnel không còn bảo thêm drop-in
- [ ] máy nhà: sau deploy, journal gate có dòng `trusted proxy header: … (default)` hoặc `(env)`; bỏ được dòng
      `HERDGATE_TRUSTED_PROXY=1` khỏi `20-ip-sharing.conf` (chủ dự án, ghi Comments)
- [ ] `npm run check` + root suite sạch

## Comments
- 2026-12-22 chiều — đóng. `615dd936`.
  - `main.ts`: `trustedProxyMode` = env `1`→"env", `0`→"off", unset→ loopback bind + (`HERDGATE_PUBLIC_URL` hoặc `HERDGATE_PUBLIC_HOST`) ? "default" : "off"; log khởi động `trusted proxy header: <header> (<mode>)` hoặc `off`. `HERDGATE_REAL_IP_HEADER` vẫn thắng.
  - Test: `test/trusted-proxy-default.test.ts` (4 case chạy `main.ts` thật: loopback+URL/HOST → default; bind công cộng → off; không gì → off; env 1/0/header vẫn thắng). Fail trên `main.ts` cũ (4/4).
  - Máy nhà: sau deploy cần chủ dự án thấy dòng `trusted proxy header: … (default|env)` trong journal và (tuỳ ý) bỏ `HERDGATE_TRUSTED_PROXY=1` khỏi `20-ip-sharing.conf`.
