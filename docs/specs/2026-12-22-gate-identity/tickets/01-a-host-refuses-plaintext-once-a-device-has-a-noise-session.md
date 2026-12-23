# 01 — Host từ chối plaintext khi device đã có session Noise (HIGH-1, B4)

**Status:** done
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

- [x] test host: device có session ready gửi `view` plaintext → `e2e-required`, op không chạy; `ping` qua; ở chế độ `0`
      session chưa ready giữ hành vi cũ
- [x] test host, `HERDGATE_REQUIRE_E2E=1`: `view` trước handshake → `e2e-required`; `e2e.init`/`e2e.finish` qua
- [x] fixture "Gate ác ý" (nuốt `e2e.reply`, tự gửi `view` plaintext): host từ chối, PWA không lộ gì và hiện banner
- [x] `npm run check` sạch; suite xanh; test mới đỏ trên code cũ (stash nguồn, chạy, pop)
- [ ] máy này: journal publisher cho thấy `capabilities` có `e2e-required` sau lần restart kế tiếp — **chưa áp dụng:**
      Rule B là tuỳ chọn và chưa được bật ở nhà. Hộp này chỉ còn nghĩa khi chủ dự án quyết định đặt
      `HERDGATE_REQUIRE_E2E=1` trên hai publisher (sau khi bản phát hành mang PWA biết báo lỗi) và deploy; khi đó
      journal `herdgate-home-tui.service` phải cho thấy hello với `e2e-required` (mở lại và tick).

## Comments
- 2026-12-23 — đóng. `45295e65` (trước rebase `140cb099`; đã vào `main` bằng fast-forward).
  - Publisher `plugin/server/index.mjs`: sau `ping`, `if (!unwrapped && (requireE2e || e2eSessions.get(m.device)?.ready()))`
    → `{op:"error", code:"e2e-required"}`, op không chạy, một dòng log cho mỗi device. Chế độ strict
    (`HERDGATE_REQUIRE_E2E=1`, `docs/ENVIRONMENT.md`): mọi frame không phải `e2e.*` tới device **chưa** có session cũng
    bị từ chối, và host không đẩy gì trong sáng cả (`sendPayload(…, {clear})`). `pong` và lời từ chối vẫn đi trong
    sáng — không mang dữ liệu, và là cách PWA biết vì sao bị giữ. Hello: `capabilities: ["dev.herdgate.host","e2e",
    "e2e-required"(chỉ Rule B), "act"|"read-only"]`.
  - Gate: `asHostInfo` giữ `e2e`/`e2eRequired` thành hai boolean trong `hostInfo`; roster của device (`src/cloud/legs/
    device.ts`) chuyển tiếp, vắng mặt khi host không nói.
  - PWA `src/web/app.js`: thứ tự — host insist hoặc room đã ghim → không bao giờ trong sáng; host nói có E2E → chỉ
    frame đã mã hoá, host im lặng thì banner "E2E chưa thiết lập — không gửi dữ liệu." (không có nút hạ cấp); host nói
    không có E2E → trong sáng chỉ sau khi chủ dự án đồng ý một lần (nhớ theo room); roster im lặng (gate/host cũ) →
    như cũ; một lời `e2e-required` đóng hẳn cửa trong sáng từ đó.
  - Test: `test/host-e2e-required.test.ts` (publisher thật + Noise thật: 3/3, đỏ 3/3 trên code cũ) và
    `test/web-e2e-policy.test.ts` (app.js thật + gate thật: 6 case lúc đóng ticket này, 5/6 đỏ trên code cũ — case
    thứ sáu ghim hành vi của host cũ). `npm run check` sạch; các suite lân cận (web-*, ops-contract, source-lint,
    e2e-crypto, publisher, admin API…) 179/179.
  - Hai điều không thuộc cửa này, ghi lại cho 06: `ssh.*` chưa có dạng mã hoá; và sau khi publisher khởi động lại,
    host không còn biết device nào đã có session — PWA đã ghim không bao giờ hiện dữ liệu trong sáng, nhưng byte vẫn
    đi qua gate.
