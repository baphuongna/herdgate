# 04 — Khoá Noise của device không còn extractable (LOW-7)

**Status:** ready-for-agent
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

- [ ] test (PWA harness): sau handshake không có storage entry nào chứa `"d"`; reload vẫn bắt tay được; mục cũ biến mất
- [ ] `npm run check` sạch; suite xanh

## Comments
