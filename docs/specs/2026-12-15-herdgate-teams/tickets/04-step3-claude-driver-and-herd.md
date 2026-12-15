# 04 · step3-claude-driver-and-herd

**Status:** ready-for-agent · **Wave:** 04 · **Blocked by:** 03 · **Blocks:** 05

Bước 3: spike S1/S4/S6, driver Claude, MCP server herdgate, `/herd` và xác nhận đặc quyền (02 §3, §4.1).

## Acceptance

- [ ] Ghi kết quả spike S1, S4, S6 vào 05 §5.
- [ ] Driver Claude: `--session-id` mới, `--permission-mode dontAsk`, allowlist theo vai, `--setting-sources project,local` + `--settings`, hook `UserPromptSubmit` (/herd) và `PreToolUse` (snapshot trước lệnh git huỷ).
- [ ] MCP server herdgate có các tool `herdgate_*`.
- [ ] `approvals` với trạng thái pending/approved/executed/rejected/expired, mã xác nhận, hash hành động ghim.

## Comments
