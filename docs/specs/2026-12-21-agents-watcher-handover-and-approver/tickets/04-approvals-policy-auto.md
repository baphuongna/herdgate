# 04 — `approvals: auto`: gate thành chính sách của máy, tắt được bằng một dòng

**Status:** done
**Wave:** 02
**Blocked by:** —
**Blocks:** —

`--always` (ticket 02) vẫn bám một process. Lời chủ sau đó: *"ý tôi là tạm bỏ luôn cái gate này ấy, chứ
không chỉ 1 lệnh"*. Gate là luồng chính (identity → authorize → pend → confirmApproval → execute as owner;
herdview và `/herd` cũng đi qua) — xé nó ra là mất ghim hành động, mất lịch sử, mất kênh của chủ. Điều
đúng là làm gate thành **chính sách**: `teams.json` `approvals: "owner"` (mặc định) | `"auto"`.

## Acceptance

- [x] `teams-config.mjs`: `approvals` trong `DEFAULTS` (`"owner"`) và `validate` (chỉ `owner|auto`); `.d.mts`.
- [x] `team-cli.mjs`: khi `allowed.decision === "confirm"` và `approvals === "auto"` và không qua
  `/herd`: `pend()` như cũ (ghim, `beforePend`, ghi row với `requested_by` là agent) rồi **ngay**
  `confirmApproval(id, { via: "auto" })` — cùng một đường execute-as-owner; output có tiền tố
  `(approvals: auto)`.
- [x] Không đổi: `/herd` vẫn chờ (depth nới ra ở đó dựa trên việc chủ chạy); quota/critical charter của
  Supervisor vẫn chờ (guard); lớp `confirm` (`approve`/`reject`/`approvals code`) vẫn chỉ owner/delegate;
  `approver` vẫn chỉ owner cấp.
- [x] Test (`agents-team-cli.test.ts` "approvals: auto …"): mặc định pending; `auto` → `state executed`,
  `decidedVia auto`, `requestedBy unknown:unrecorded_agent`, charter có trong registry, request cũ vẫn
  chờ; `/herd` vẫn pending; `config set approvals sometimes` từ chối.
- [x] README "Tắt hẳn gate" + help `config`.

## Comments

**2026-12-21 — làm trên nhánh `agents-watcher-handover-approver`, sau khi chủ nói rõ ý.** Bật trên máy
thật bằng `config set approvals auto` từ pane agent, duyệt bằng grant đang có (lần chờ cuối cùng).
