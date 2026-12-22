# 06 — Tra một pairing code lạ bị đếm (G10)

**Status:** claimed
**Wave:** 2
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G10; E4)

`GET /v1/agent/code/:code/status` (`http.ts:176-183`): code lạ → `404`, có tôn trọng block sẵn (`:178`) nhưng không cộng gì
(`:180`); route mint (`:131`) thì 10/key/10 phút. E4: 150 lần tra từ một địa chỉ → 150 × `404`, không `429`; 11 lần mint →
10 × `200` rồi `429`. Code 8 ký tự không có ký tự dễ nhầm (`util.ts:20-27`, ~40 bit), chỉ trả `roomToken` khi đã duyệt và
chưa lấy (`pairing.ts:65-69`).

## Việc

**Đếm, không block.** Không dùng `ctx.strike`: nó chặn cả key trên **mọi** leg trong 60 s — chính là lỗi G1 — nên một người gõ
nhầm code vài lần sẽ làm rớt WS của publisher và chặn SSH của các device cùng địa chỉ. Thay vào đó một đồng hồ riêng, dạng như
`mints` (`context.ts:153-158`, `:257`): `unknownCodes: Map<key, {n, until, at}>`, tối đa **30 lần lạ mỗi key mỗi 10 phút**, cùng
`pruneBudget` và trần map. Quá → `429 rate limited` đến hết cửa sổ.

Chỉ code **lạ** bị đếm, và điều này an toàn với publisher: một code đã duyệt vẫn trả `approved` cho tới khi hết hạn 10 phút
(`pairing.ts:65-73`; token bị xoá sau lần lấy đầu, `:71`; `#prune` chỉ xoá theo `expires`, `:98-103`), và publisher dừng poll
ngay khi nhận `roomToken` (`plugin/server/index.mjs:122-123`). `pending` và `approved` không bị đếm. Một dòng log lần đầu một
key chạm trần.

## Acceptance

- [ ] test: 30 lần tra code lạ từ một key → `404`; lần 31 → `429`; sau khi cửa sổ hết → `404` lại
- [ ] test: poll một code `pending` 60 lần → luôn `200`, không đếm; poll một code **vừa lấy token** (đã `approved`) 3 lần →
      vẫn `200`, không đếm
- [ ] test: key bị trần ở route này **vẫn** upgrade được `/v1/agent/ws` (không có cross-leg block)
- [ ] `npm run check` + root suite sạch

## Comments
