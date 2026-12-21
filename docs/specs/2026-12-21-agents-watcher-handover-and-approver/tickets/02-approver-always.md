# 02 — `approver grant --always`: cho vay quyền xác nhận cho tới khi thu hồi

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** —

Grant chỉ nhận `--hours 1-24` (mặc định 4). Chủ dự án muốn cho agent duyệt lâu hơn bất kỳ số giờ nào
("tạm bỏ qua vĩnh viễn chứ không chỉ 5 giờ", 21/12/2026), và hệ thống cần một cách nói điều đó trung thực:
grant vẫn bám một process.

## Acceptance

- [x] `approver grant --pid <pid> --always` ghi `until = APPROVER_FOREVER` (sentinel, cột vẫn `NOT NULL`);
  `--always` cùng `--hours` → từ chối "not both"; `--hours` ngoài 1–24 vẫn từ chối như cũ.
- [x] `activeApprovers` trả `forever`; `approver list` in `until revoked` và thêm ` · process gone` khi
  pid không còn.
- [x] Không đổi luật: chỉ chủ (cây tiến trình) cấp; delegate không cho vay lại; grant buộc `pid` +
  `start_time` nên pid tái sử dụng không lọt; `revoke [--pid]` chấm dứt.
- [x] `team-context.mjs` nhận `always: { type: "boolean" }`; help (`team-cli.mjs`) và README ("Cho vay
  quyền xác nhận") nói rõ: chết theo process, phiên Pi mới cần grant mới.
- [x] Test (`agents-team-approver.test.ts`): `--always` + `--hours` từ chối; `--always` có hiệu lực sau
  400 ngày cho tiến trình con của pid; `list` ghi `until revoked`; `revoke` chấm dứt; `--hours` không
  ghi `until revoked`.

## Out of scope

- Grant theo phiên Pi hoặc terminal (cần định danh khác cây tiến trình — spec riêng).
- Tự dọn grant của process đã chết (chỉ đánh dấu trong `list`).

## Comments

**2026-12-21 — làm trên nhánh `agents-watcher-handover-approver`.**
