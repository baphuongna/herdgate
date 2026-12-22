# 09 — Bản review 19/12 có chỗ ở, B2–B4 có spec (G8)

**Status:** done
**Wave:** 3
**Blocked by:** —
**Blocks:** 11

## Hôm nay, đo 2026-12-22 (`../README.md` G8; E3)

`docs/specs/2026-12-20-gate-data-plane/README.md` dẫn chiếu CRITICAL-1 (đóng trong 0.19.3), M-2 (đóng bởi #07) và
"B2–B4: Gate Key, sshd on the host, `e2e-required`, a scoped bridge token, per-IP caps with `trustedProxy` on by default —
a sibling spec, not written yet". `rg 'CRITICAL-1'` chỉ thấy lời dẫn; bản review không có trong cây.

Về B4, đo được [Đ] (E3): `trustedProxy` tắt → 30 hello sai, 0 block, vì sau proxy cùng host mỗi client một key riêng
(`limits.ts:30`). Máy này bật bằng drop-in tay (`20-ip-sharing.conf`). Phần code của B4 tách ra ticket 10.

## Việc

Chủ dự án trả lời: bản review 19/12 ở đâu (file ngoài repo, hội thoại, đã mất)? Ba lối, chọn một:

- **A** — còn bản gốc: đưa vào `docs/specs/2026-12-22-gate-security-review/README.md`, giữ nguyên chữ, ghi ngày và phạm vi.
- **B** — mất: viết lại từ các finding đã biết (CRITICAL-1, M-2, B2–B4) với `path:line` hiện tại, đánh dấu "viết lại".
- **C** — không cần: đóng ticket này, chỉ viết spec B.

Sau đó một spec "Gate identity" cho B2–B4: Gate Key là gì, sshd trên host, `e2e-required`, token bridge giới hạn phạm vi,
trần theo client. Spec đó quyết định `11` (edge/bridge đi hay ở lại).

## Acceptance

- [x] quyết định A/B/C ghi vào Comments
- [x] nếu A hoặc B: file review ở `docs/specs/…`, spec data-plane dẫn chiếu đúng đường dẫn
- [x] `docs/specs/<ngày>-gate-identity/README.md` tồn tại, trả lời được B2–B4, và nói `11` đi hay ở lại

## Comments
- 2026-12-22 chiều — **lối A**: bản gốc còn, không mất. Năm câu trả lời của phiên Pi `2026-12-19T16-01-31-984Z` (23:01 +07
  19/12; các bài viết 00:03–00:39 +07 ngày 20/12) đưa **nguyên văn** vào `docs/specs/2026-12-22-gate-security-review/`
  (5 file, không sửa một chữ) + README ghi nguồn, phạm vi, bảng trạng thái của từng finding tính đến hôm nay. Bản gốc
  không chứa token, khoá hay địa chỉ. Spec data-plane dẫn chiếu đã sửa. Lối B (viết lại) không cần; lối C bỏ.
- Spec `docs/specs/2026-12-22-gate-identity/README.md`: trả lời B2–B4 (bảng §1), năm quyết định (§3), 6 ticket —
  01 `e2e-required` (Rule A mặc định, Rule B là cờ), 02 fingerprint ở chỗ so được, 03 trần pending theo địa chỉ,
  04 khoá device non-extractable, 05 **retire bridge + edge** (cần một câu xác nhận của chủ dự án), 06 sshd trên host +
  danh tính có chữ ký (chủ dự án quyết). Ticket 11 → retire, chuyển sang gate-identity 05.
- Lưu ý công khai: repo là public; mọi finding còn mở đều đã có ticket; phần này **chưa push** — chủ dự án quyết khi đẩy.
