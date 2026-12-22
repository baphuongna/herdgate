# 08 — Một block được thấy và gỡ được (G1, phần còn lại)

**Status:** done
**Wave:** 3
**Blocked by:** 01
**Blocks:** —

## Hôm nay, đo 2026-12-22 (`../README.md` G1, G8; E3)

Block chỉ tồn tại ở hai chỗ: dòng `ctx.log` (`limits.ts:42`, `sshd.ts:231`) và số đếm `blockedNow` trong `/healthz`
(`refusals.ts:60`). `rg 'unblock|clearStrike|pardon|forgive' src/cloud` → không có gì; 20 route của `http.ts` (`:131`–`:491`)
không có route gỡ. Sau 01 block đã tính theo device; chủ dự án vẫn không có cách nào biết **ai** đang bị block hay gỡ khi
cần — hôm nay chỉ chờ 60 s.

## Việc

1. `limits.ts`: `strike` đã giữ `until`; thêm `blockedKeys()` → `{key, until}[]` từ `ctx.fails`. sshd tương tự qua handle
   mà gateway giữ (`gateway.ts:240-241`, `ctx.sshd = h`).
2. Mỗi lần block bắt đầu → một dòng vào `ctx.events` (EventRing, `context.ts:201-206`) để đuôi sự kiện của trang admin
   (`/v1/admin/events`, `http.ts:352-359`) cho thấy. Chỉ ghi key, không bao giờ ghi token/secret.
3. `GET /v1/admin/overview` (`:345-351`) thêm `blocked: [...]`; `POST /v1/admin/unblock` `{key}` qua `ownerWrite` (`:102`)
   → xoá khỏi cả hai map, log `unblocked <key> by <account.name>`, một event.
4. Trang admin (`src/web/admin.*`): một hàng cho mỗi key đang block với nút "Bỏ chặn" — làm nếu trang admin đã có khu vực
   sự kiện/sức khoẻ để gắn vào; nếu không, chỉ API + event và ghi vào Comments.

## Acceptance

- [ ] test: 5 hello sai từ một key → `/v1/admin/overview` liệt kê key với `until`; `/v1/admin/events` có dòng block;
      `POST /v1/admin/unblock` → hello kế tiếp từ key đó được xử lý (không `429`)
- [ ] test: block ở sshd (sai mật khẩu ×5) thấy và gỡ được qua cùng route
- [ ] route mới cần account token chủ: stranger → `401`; sai method → `405`
- [ ] không route nào in token/secret ra log; `npm run check` + root suite sạch

## Comments
- 2026-12-22 chiều — đóng. Code: `d57649db` (API) + `88940afc` (trang admin). Kiểu cho `admin-model.d.ts` do agent khác (pwa2) bổ sung ở `2d246a33` vì cùng cây làm việc.
  - `limits.ts`: `blockedKeys()`, `unblock(key)`; `sshd.ts`: `blockedKeys`/`unblock` trên SshHandle, `strike` ghi log có key; `refusals.ts` `blockedNow` cộng cả hai map; `views.ts` `gate.blocked` (cả hai map, `{key, until, leftMs}`); `http.ts` `POST /v1/admin/unblock` qua `ownerWrite` (401/405/404/200), log `unblocked <key> by <account.name>` (không bao giờ ghi token/secret). Trang admin: thẻ "Đang chặn" + nút "Bỏ chặn" mỗi hàng.
  - Lưu ý: không thêm `ctx.events` riêng — dòng `blocked …` đã vào EventRing qua `ctx.log` (và `refusals` không còn lọc), `/v1/admin/events` đã có nó.
  - Test: `test/strike-scope.test.ts` case 3 (overview liệt kê scope device, event có `blocked d_…@…`; stranger 401; owner 200 rồi device vào lại; key lạ 404; block của sshd cũng liệt kê và gỡ được qua cùng route). Fail trên code cũ. `test/web-admin.test.ts` thêm `blockedText` (14/14). `test/admin-api.test.ts` 11/11.
