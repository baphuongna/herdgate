# 03 — Charter đóng khi Lead bị chủ dự án kết thúc và không còn gì để tiếp

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** —

`charterOfTeam` lọc `state <> 'closed'` (this@bc3f7935:plugin/agents/server/tables.mjs:632) nhưng
không đâu đặt `closed`. Lead bị `close` chuyển `gone` qua `sweepMembers` (chỉ chạy trong `teamPump`,
tức là chỉ khi có tin nhắn), không phải `retired` — hook vào `teamRetire` một mình không đủ. Gặp thật:
Lead `05f9bb97` (haiku-08) `gone`, charter vẫn `active`.

## Acceptance

- [x] `charterToEnd(db, lead)` (this@bc3f7935:plugin/agents/server/tables.mjs:650): charter đang chạy của
  team, **có ngày trước lúc Lead đi** (`createdAt <= retiredAt ?? stateAt`) và không còn gì để tiếp
  (`workstreamAbandoned`: không Lead `active`, không Peer `active|orphaned`, không task ngoài
  `accepted|rejected|merged`). Charter làm lại hoặc mở lại **sau** khi Lead đi là một lượt chạy mới:
  không đụng.
- [x] `endedByOwner(db, member)` (this@bc3f7935:plugin/agents/server/tables.mjs:665): worker `closed`,
  có log `close`, `request.retirement.by !== "auto"`. Crash (`gone`, không log) và auto-retire đều
  không tính — hai kiểu đó relaunch `lead --name <team>` với nguyên charter cũ.
- [x] Hai nơi gọi, cùng một hàm `closeCharterIfAbandoned(db, lead, now)`
  (this@bc3f7935:plugin/agents/server/tables.mjs:640): cuối `sweepMembers` (`done.charters`)
  (this@bc3f7935:plugin/agents/server/team-watch.mjs:98) và trong `teamGc`
  (this@bc3f7935:plugin/agents/server/team-flow.mjs:427) — nên máy đang yên tĩnh cũng đóng trong vòng
  một giờ (watcher), và `gc --dry-run` báo `would close` trước. `teamRetire` với Lead đóng ngay.
- [x] `createCharter` cùng id đã có (cùng team, cùng hash) → đặt `created_at = now`,
  `setCharterState(…, "active", { note: "reopened" })`, trả `reopened: true`
  (this@bc3f7935:plugin/agents/server/charter.mjs:112).
- [x] Test (`agents-team-flow.test.ts`): "a workstream's charter closes once its Lead was closed by the
  owner…" — crash giữ; auto-retire giữ; Peer sống → `orphaned` và giữ; task `waiting` giữ; task Peer
  còn `running` giữ; hết thì đóng một lần; mở lại vẫn một dòng, và sweep/gc không đóng lượt mới.
  "gc closes the charter of a workstream its Lead was closed out of…" — dry-run `would close`, không
  đổi state; chạy thật `closed`; lần sau không còn gì.

## Out of scope

- Charter tự đóng khi Lead chết (crash) sau N giờ — relaunch là đường đã thiết kế; đo trước rồi tính.
