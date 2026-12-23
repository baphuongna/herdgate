# 02 — `chat-sync`: test `resolve()` một read giữ sẵn mà fixture chưa nhận được

**Status:** done — `heldIn()` chờ handler cầm read trước khi `reject`/`resolve`; `chat-sync` xanh 3 lần chạy đủ liên tiếp trên cây đã sửa (chứng từ 0.23.4 + hai lần trên `main`, 23/12 sáng).
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Mở 22/12 tối, theo đúng luật của `../README.md` ("lần đỏ kế tiếp giữ report để đọc `reason`"): lần chạy đủ thứ năm
trên `main` sau khi sửa ticket 01 (23:31–23:40, report giữ ở `/tmp/hg-verify-main-5/logs/chat-sync-web.log`) đỏ
đúng một cổng, `chat-sync`, sau 5 cổng khác cùng họ đã xanh 3 lần liên tiếp.

## Đo

```
TypeError: Cannot read properties of null (reading 'resolve')
    at file:///home/bom/source/herdgate/herdview_v2/test/ui/chat-sync-firefox.mjs:153:8
```

- `:36` `let held = null;` — `:53` handler của backend giả, ở chế độ `manualHold`, mới gán
  `held = { resolve, reject }` **khi read của app tới nơi**.
- `:141` `mode = "manualHold"` → `:143` click "Try again" → `:144` `waitState(page, "retrying")` → `:145` kiểm
  `calls.length` (read thứ nhất đã tới) → `:147` `held.reject()` (lần này `held` đã có) → `:151` click lần hai →
  `:152` `waitState(page, "retrying", 5000)` → `:153` `held.resolve()` → **`held` còn `null`**.
- `waitState("retrying")` chỉ chờ **giao diện** hiện "retrying" — điều đó xảy ra ngay lúc bấm, trước khi read mà cú
  bấm tạo tới được backend giả. Chạy một mình khoảng đó ngắn hơn một lần đo; chạy đủ dưới tải (3 job trình duyệt
  song song) nó dài ra, và `held` chưa kịp được gán.

## Việc

Trước `held.reject()` (`:147`) và `held.resolve()` (`:153`), chờ **fixture** nhận được read, không chỉ giao diện:
một `until` có hạn (5 s) cho `held !== null` — rồi mới gọi. Thêm một dòng log `held sau … ms` để lần đo kế tiếp
biết khoảng đó dài bao nhiêu dưới tải.

## Acceptance

- [x] `chat-sync` pass 3 lần liên tiếp khi chạy đủ (`node scripts/verify.mjs --out …`, không `--only`) trên máy
      đang có tải khác; report giữ lại.
      → 23/12 sáng: chứng từ `rel_ba14e60_0.23.4` (58 / 0 / 4, 466 s) + `/tmp/hg-verify-main-6/` (58 / 0 / 4,
      `chat-sync` 41 s, `heldAfterMs` `[12, 8]`) + `/tmp/hg-verify-main-7/` (58 / 0 / 4, 42 s, `[14, 8]`).
- [x] `chat-sync-firefox.mjs` không còn giả định "giao diện `retrying` nghĩa là backend giả đã cầm read".
      → `heldIn(what, since)`: vòng `waitNode` có hạn 5 s cho `held !== null`, trước cả `reject` lần một lẫn `resolve` lần hai.
- [x] Một lần `verify-full` trên `main` xanh hoàn toàn (62 cổng) — điều kiện để bản 0.23.4 lấy chứng từ không
      phải chạy lại may rủi như 0.23.3 (`../README.md`).
      → 23/12 sáng: hai lần trên `main` (58 / 0 / 4); bản 0.23.4 ghi chứng từ xanh **ngay lần đầu**.

## Comments

- 2026-12-22 tối — mở sau lần đỏ 23:31–23:40. Không sửa trong lần đó: ngoài phạm vi ticket 01 (họ attach/contrast);
  cách sửa rõ, một chỗ, nhưng cần 3 lần chạy đủ để chứng minh nên để riêng.
- 2026-12-22 đêm — làm luôn trước khi tag 0.23.4 (chủ dự án: "làm cả 2") để chứng từ của bản đó chạy trên cây đã sửa
  cả ba họ flake. `heldAfterMs` ghi vào JSON cuối bài: trên máy yên tĩnh `[18, 6]` ms — khoảng đó chỉ dài ra dưới tải,
  đúng như dự đoán.
- 2026-12-23 sáng — đóng. `verify-full` của chứng từ `rel_ba14e60_0.23.4` xanh ngay lần đầu (0.23.3 phải chạy
  lần thứ sáu), rồi hai lần chạy đủ trên `main` cùng cây cũng xanh: `chat-sync` 41 s và 42 s, `heldAfterMs` `[12, 8]`
  và `[14, 8]` ms. Bảng đầy đủ ở `../README.md` ("Cập nhật 23/12 sáng").
