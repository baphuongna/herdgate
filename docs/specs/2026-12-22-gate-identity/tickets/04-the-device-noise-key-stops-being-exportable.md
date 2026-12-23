# 04 — Khoá Noise của device không còn extractable (LOW-7)

**Status:** done
**Wave:** 2
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22

`src/web/app.js:46-57`: `E2E_KEY = "herdgate.e2ekey"` trong `localStorage`,
`JSON.stringify({ jwk: self.jwk, pub: e2eB64e(self.pub) })` — `generateKeyPair` export cả `d`. Trái với thiết kế G2
(CryptoKey non-extractable). Impact hạn chế (có forward secrecy; không mạo danh được nếu không đứng trên kênh), nhưng
đó là một private key dài hạn nằm trong storage đọc được bởi mọi script cùng origin.

## Việc

- Chuyển sang IndexedDB, `CryptoKey` non-extractable (như G2); `pub` ở lại `localStorage`.
- Migration: không có khoá trong IDB → sinh khoá mới (host không pin khoá device — `plugin/server/e2e.mjs:286` chỉ
  tính fp; xoay vô hại); xoá mục `herdgate.e2ekey` cũ.

## Acceptance

- [x] test (PWA harness): sau handshake không có storage entry nào chứa `"d"`; reload vẫn bắt tay được; mục cũ biến mất
- [x] `npm run check` sạch; suite xanh

## Comments
- 2026-12-23 — đóng. `66e1edce` (trước rebase `c2428602`; đã vào `main` bằng fast-forward).
  - `src/web/app.js`: nửa riêng của khoá Noise là `CryptoKey` non-extractable trong IndexedDB (database
    `herdgate.e2ekey`, một bản ghi, qua store của `devicekey.js` — như khoá đăng nhập G2); chỉ điểm công khai ở lại
    localStorage (`herdgate.e2epub`). Mục cũ `herdgate.e2ekey` bị xoá ngay đầu lần lấy khoá; không có khoá trong
    IndexedDB → sinh mới (host không ghim khoá device — `e2e.mjs` chỉ tính fp phía host). "Forget token" xoá luôn danh
    tính này.
  - Trình duyệt không có IndexedDB → không có danh tính Noise → không bắt tay; host có E2E thì hiện banner, **không**
    quay về dạng exportable.
  - Module dùng chung `plugin/server/e2e.mjs` = `src/web/e2e.js`: `generateKeyPair(false)` trả `{ priv, pub }`;
    `dh()` nhận key object hoặc JWK; `DeviceChannel` chạy với cả hai. Mặc định không đổi (publisher, ephemeral).
  - Test: `test/e2e-crypto.test.ts` (+1: danh tính không export được vẫn bắt tay xong; mặc định cũ giữ nguyên JWK);
    `test/web-e2e-policy.test.ts` (+2: sau handshake không entry nào chứa `"d"`, khoá trong IndexedDB
    non-extractable, reload bắt tay bằng **cùng** khoá — host thấy cùng fp device, mục cũ biến mất; không IndexedDB →
    không `e2e.init`, không plaintext, mục cũ vẫn bị xoá). Hai harness chạy app.js trong VM tiêm `openStore` và
    IndexedDB giả (`test/util-idb.ts`). Đỏ trên code cũ; `npm run check` sạch.
