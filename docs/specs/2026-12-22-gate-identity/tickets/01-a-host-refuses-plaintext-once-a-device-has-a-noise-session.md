# 01 — Host từ chối plaintext khi device đã có session Noise (HIGH-1, B4)

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** 06

## Hôm nay, đo 2026-12-22 (`../README.md` §2)

`plugin/server/index.mjs:515` — "the plaintext path stays the compat fallback"; `:822`
`const payload = unwrapped?.inner ?? m.payload;` — một frame từ device đi thẳng tới op handler khi không phải
`e2e.*`, dù `e2eSessions.get(device)` (`:545`) đã có session sẵn. PWA chỉ tự vệ một chiều (`src/web/app.js:3250`:
không gửi plaintext khi đã pin); host không tự vệ chiều nào. Host hello (`:744`) không nói gì về E2E trong
`capabilities`. Hệ quả (review HIGH-1): Gate/edge **chủ động** gửi `{op:"view"}` plaintext là host trả snapshot
terminal, `file.read`, `term.read`, `receipt.body`.

## Việc

- **Rule A (mặc định):** trong handler frame device→host, nếu `e2eSessions.get(device)` là channel **ready** và frame
  không phải `e2e`/`e2e.*`/`ping` → không chạy op, trả `{op:"error", code:"e2e-required"}`, log một dòng mỗi device
  (không log payload).
- **Rule B (`HERDGATE_REQUIRE_E2E=1`):** trước khi có session ready cũng chỉ nhận `e2e.init`/`e2e.finish`/`ping`; còn
  lại → `e2e-required`. Mặc định `0` — host SDK (`src/host/*`) không có E2E, PWA cũ chưa biết báo lỗi.
- `capabilities` (`:744`) thêm `"e2e-required"` khi Rule B bật, để PWA nói được lý do.
- PWA (`src/web/app.js`): host nói `e2e-required` → `sendPayload` không bao giờ gửi plaintext; sau ~10 s không có
  `e2e.reply` → banner "E2E chưa thiết lập — không gửi dữ liệu"; dòng trạng thái "E2E: bật / tắt / không có". Host SDK
  (không E2E) → hỏi người dùng **một lần**, như bản gốc.
- Máy này (chủ dự án, cùng lần đổi ghim kế tiếp): drop-in `Environment=HERDGATE_REQUIRE_E2E=1` cho
  `herdgate-home-tui.service`, sau khi PWA trong bản phát hành mang banner.

## Acceptance

- [ ] test host: device có session ready gửi `view` plaintext → `e2e-required`, op không chạy; `ping` qua; ở chế độ `0`
      session chưa ready giữ hành vi cũ
- [ ] test host, `HERDGATE_REQUIRE_E2E=1`: `view` trước handshake → `e2e-required`; `e2e.init`/`e2e.finish` qua
- [ ] fixture "Gate ác ý" (nuốt `e2e.reply`, tự gửi `view` plaintext): host từ chối, PWA không lộ gì và hiện banner
- [ ] `npm run check` sạch; suite xanh; test mới đỏ trên code cũ (stash nguồn, chạy, pop)
- [ ] máy này: journal publisher cho thấy `capabilities` có `e2e-required` sau lần restart kế tiếp

## Comments
