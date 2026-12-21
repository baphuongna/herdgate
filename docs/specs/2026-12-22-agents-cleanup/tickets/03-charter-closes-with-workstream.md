# 03 — Charter đóng khi Lead bị chủ dự án kết thúc và không còn gì để tiếp

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** —

`charterOfTeam` lọc `state <> 'closed'` (this@349452ac:plugin/agents/server/tables.mjs:631) nhưng
không đâu đặt `closed`. Lead bị `close` chuyển `gone` qua `sweepMembers`, không phải `retired` — hook
vào `teamRetire` một mình không đủ. Gặp thật: Lead `05f9bb97` (haiku-08) `gone`, charter vẫn `active`.

## Acceptance

- [x] `closeCharterIfAbandoned(db, team, now)` (this@349452ac:plugin/agents/server/tables.mjs:640):
  không có charter đang chạy → `null`; còn Lead `active`, Peer `active|orphaned`, hay task ngoài
  `accepted|rejected|merged` → `null`; khác thì `closed` kèm note, trả id.
- [x] Cuối `sweepMembers`: Lead `gone|retired`, không `successor`, **`ended`** — worker `closed`, có
  log `close`, `request.retirement.by !== "auto"` (this@349452ac:plugin/agents/server/team-watch.mjs:49,
  vòng lặp ở :106) → đóng; `done.charters` là tên các team.
- [x] `teamRetire` với Lead: đóng ngay khi được (không chờ vòng quét); `result.charter = "closed"`.
- [x] `createCharter` cùng id đã có (cùng team, cùng hash) → `setCharterState(…, "active", { note:
  "reopened" })`, trả `reopened: true` (this@349452ac:plugin/agents/server/charter.mjs:112).
- [x] Test: `agents-team-flow.test.ts` "a workstream's charter closes once its Lead was closed by the
  owner…" — crash (`gone`, không log close) giữ; auto-retire giữ; Peer sống → `orphaned` và giữ; task
  `waiting` giữ; task Peer còn `running` giữ; hết thì đóng một lần; `createCharter` mở lại, vẫn một
  dòng `charters`.

## Out of scope

- Charter tự đóng khi Lead chết (crash) sau N giờ — relaunch là đường đã thiết kế; đo trước rồi tính.
