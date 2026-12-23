# 03 — Code pairing chờ cũng trần theo địa chỉ (MEDIUM-3, B4)

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22

`src/cloud/pairing.ts:44-50` `mint()`: trần **toàn cục** `#maxPending` (256) và xoá hết hạn; route
`src/cloud/http.ts:131` chỉ có budget mints mỗi key (10/10 phút). 26 địa chỉ × 10 = 260 > 256 → host thật nhận 429
"too many pending pairing codes" suốt 10 phút, lặp lại vô hạn (review MEDIUM-3a). Offers đã có trần mỗi địa chỉ từ
trước (`src/cloud/pair-offers.ts:24` `OFFERS_PER_IP = 2`, `:100`) — code thì chưa.

## Việc

- `mint(hostName, key)`: đếm entry chưa approve theo `key` (thêm `key` vào `Entry`); quá `PENDING_PER_KEY = 2` →
  `null` → route trả 429 đúng như khi tràn toàn cục.
- Toàn cục 256 → 1024 (mỗi entry ~200 B; tràn toàn cục từ nay cần ~512 địa chỉ).
- Tunable (`src/cloud/tunables.ts`): `pendingCodesPerKey: 2`, `pendingCodesMax: 1024` — vào bảng `FLAT` như
  `preHelloPerKey`/`preHelloTotal` (gate-deep-analysis 05) để `resolveTunables` copy.

## Acceptance

- [x] test: một key mint 2 → cái thứ ba 429 "too many pending"; key khác vẫn mint được; duyệt hoặc hết hạn trả slot
- [x] test: trần toàn cục giữ ở 1024
- [x] `/healthz`, `refusals` không đổi nghĩa; `npm run check` sạch; suite xanh; test mới đỏ trên code cũ

## Comments
- 2026-12-23 — đóng. `6c76b55f` (trước rebase `cfe9e2fb`; đã vào `main` cùng 01, 02, 04 bằng fast-forward).
  - `AgentCodes.mint(hostName, key?)`: đếm **chỉ** các code còn chờ quyết định theo địa chỉ khách —
    `PENDING_CODES_PER_KEY = 2` (soánh với `OFFERS_PER_IP`); từ chối, duyệt xong, hết hạn đều trả slot. Trần toàn cục
    `PENDING_CODES_MAX = 1024`. Hai trần đều là tunable (`pendingCodesPerKey`, `maxPendingCodes`, flat + grouped);
    route `/v1/agent/code` truyền `key` (địa chỉ đã chuẩn hoá như các trần khác). `DEPLOY.md` cập nhật.
  - Test: `test/pairing-codes-per-key.test.ts` (4/6 đỏ trên code cũ); `test/gateway-limits.test.ts` mở rộng cho route
    với trần theo địa chỉ. 17/17 xanh, `npm run check` sạch. `/healthz` và `refusals` không đổi.
