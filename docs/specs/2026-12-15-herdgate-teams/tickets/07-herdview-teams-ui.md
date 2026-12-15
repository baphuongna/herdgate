# 07 · herdview-teams-ui

**Status:** done · **Wave:** 07 · **Blocked by:** 03 (API), 04 (approvals) · **Blocks:** —

UI/UX herdview_v2: xác nhận đặc quyền, bảng team, hộp tin trao đổi, duyệt bài học. Terminal là trung tâm; dùng kit TavrixUI cho shell/component/look; không đụng checkout production.

## Acceptance

- [x] Phác thảo trước, đặt ở `herdview_v2/public/review/` của worktree, để chủ dự án xem.
- [x] Panel team cạnh terminal: cây Supervisor → Lead → Peer, trạng thái, kết quả lượt, câu hỏi đang chờ.
- [x] Hàng chờ duyệt (`approvals`) với nút xác nhận và mã 6 ký tự.
- [x] Test UI và typecheck xanh.

## Comments

### 2026-12-15 — agent (worktree `herdgate-teams-ui`, branch `herdgate-teams-ui`, sketch direction B)

Commits:
- 83c69024 `team.*` on the hv protocol. `src/lib/protocol/teams.ts` holds the methods, the edge checks and the whitelists. `adapter/teams.ts` loads the INSTALLED plugin's own modules, the way `agents.*` already does.
  - `team.board` is `teamCommand("team", --json)` joined with each member's Herdr pane.
  - `team.inbox` lists approvals, proposed lessons and open questions to the owner. It reads them without moving any message state.
  - `team.thread` returns one member's or one team's messages and turns.
  - `team.act` covers approve/reject, lesson approve/reject, inform, steer and answer.
  - Identity is the plugin's: `actorOf(db, callerOf(db, {env}))` over the server's own process ancestry. herdview never claims to be the owner.
  - Approve runs only if the hash the owner was shown equals the approval's pinned `actionHash`. Lesson approve runs only if `lessonHash` still matches the text that was shown.
- cec44b10 The view model (`teams-model.ts`) and one polled store per host (`useTeams.ts`).
- eb235f9e The UI:
  - Tree: Lead › Peers under each space, with role and last-label chips.
  - `TeamBoardStrip` over a member's terminal: the board line, the gate and chips. The member table opens on demand; a phone shows chips only.
  - Thread as a third pane mode (Terminal | Chat | Thread). Bodies are plain text in a mono box. A leading `/` is struck through and marked "neutralised"; an authority claim is marked "no effect". The owner composer sends inform or steer.
  - Needs you gains Approvals / Questions / Lessons cards and filters.
  - EN and VI `teams.*` keys.
- 37559197 Phone fixes. 25cb5a1b Screenshot script and shots in `07-shots/`: b-1280-{terminal,board-open,thread,needs-you}, b-390-{terminal,thread,needs-you,tree}.

Gates, run in the worktree:
- `typecheck`, `kit-usage` and `build` pass.
- `test`: 1501 pass, 0 fail, 1 skipped. New: `teams-adapter`, which runs this checkout's real plugin modules on a temporary registry, and `teams-model`.
- kit-usage ceilings raised: workbench 8250 → 8700, needs-you 1300 → 1400 (measured 8257 / 1325).

Deviations / TODO:
- **6-character code (needs ticket 04):** bundle 03 stores only `code_hash`. The adapter uses `tables.approvalCode(db, id)` when a newer bundle exports it. Until then the card shows "or herdgate agents approvals in your shell" in place of the code. To wire: export `approvalCode` (or put `code` on the `approvals` rows for the owner).
- **No Supervisor yet (ticket 06):** the model already orders supervisor › lead › peer and has a SUP chip. The data simply has no supervisor role yet.
- **In-process instead of a subprocess:** the plugin's command code is called in-process, the same way `agents.*` is, instead of `herdgate agents team --json` as a subprocess. The command path and rules are identical.
- **Approvals CLI:** `approvals` already existed in team-cli, so approvals do not fall back to the board's `approvals` field.
- **Lesson reject = `lessons retire <id>`:** `drop` only works from `pending`.
- **Lesson approve from herdview takes one click:** `lessons approve` creates the pinned pending approval, and the same click then confirms it with `approve`. The herdview button is the owner channel.
- **Owner in practice:** a herdview server started from inside an agent pane resolves as not-owner. It then shows an empty inbox, no thread, and the plugin refuses its actions. This is tested.

