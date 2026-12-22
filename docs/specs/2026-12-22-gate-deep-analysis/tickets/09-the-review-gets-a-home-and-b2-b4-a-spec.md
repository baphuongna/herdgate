# 09 — Bản review 19/12 có chỗ ở, B2–B4 có spec (G8)

**Status:** needs-info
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

- [ ] quyết định A/B/C ghi vào Comments
- [ ] nếu A hoặc B: file review ở `docs/specs/…`, spec data-plane dẫn chiếu đúng đường dẫn
- [ ] `docs/specs/<ngày>-gate-identity/README.md` tồn tại, trả lời được B2–B4, và nói `11` đi hay ở lại

## Comments
