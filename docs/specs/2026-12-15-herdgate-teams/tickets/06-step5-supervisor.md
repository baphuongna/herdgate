# 06 · step5-supervisor

**Status:** done · **Wave:** 06 · **Blocked by:** 05 · **Blocks:** 07

Bước 5: Supervisor (03 §2.2, 04, 02 §5).

## Acceptance

- [x] Khởi chạy chỉ đọc; hạn mức, `critical_paths`, gom thức và danh sách thức ngay.
- [x] Sổ S, ngân sách token, bài học P1 và quy trình duyệt (04 §6–§7), watcher.

## Comments

### 2026-12-16 — agent (worktree `herdgate-teams`, branch `herdgate-teams`)

Commits: `0bd3d402` (registry, matrix, Bus wakes), `6635fc3c` (token budgets), `2b473f24` (the `supervisor` command, its ledger, pack, quota, lessons, handoff, death, P0), `b196950b` (watcher, S5, suite, install), plus this ticket's close. Everything stays behind `teams.enabled`: the command refuses when teams are off, and the hooks start the watcher only when teams are on.

What exists:
- **`herdgate agents supervisor --name <n> [--kind pi|claude] [--quota N] ["<goal>" | @file]`.** It is privileged and owner only, so it creates an approval first.
  - Any member asking for a Supervisor (Lead, Peer, or a Supervisor) is refused with `depth:` and never queued, including through `/herd`.
  - Only one Supervisor runs at a time. It is recorded as `team_members` role `supervisor`, team `supervisor:<n>`, with `quota` and `goal`. Its worker is `hg-supervisor-<n>`, in its own tab, and the goal is its first prompt.
  - Pi launch: `--no-mcp --tools read,grep,find,ls,herdgate_* -ne -e <server/pi-inbox.mjs> --no-skills -np`.
  - Claude launch: role `readonly` (Read, Grep, Glob and the herdgate MCP) with `--strict-mcp-config`.
- **Matrix** (`team.mjs`):
  - Supervisor → owner: up kinds. Supervisor → its own Leads: down kinds (steer, decision, inform…). Supervisor → a Peer of one of its Leads: `alert` only.
  - A Peer never messages the Supervisor. A Lead under a Supervisor reaches the owner through it.
  - The Supervisor gives verdicts on its Leads (`to.owner === actor`) and sends `decision`s.
  - Its MCP and Pi tools are `herdgate_charter`, `herdgate_lead`, `herdgate_lessons_merge` and `herdgate_ledger`. It starts no worker: `teamStart` throws `depth`.
- **Quota.** Each Lead it creates is reported to the owner by an `inform`, once.
  - Past `quota` (else `quotas.supervisor_leads`, default 3), the Lead becomes an approval with `options.under = <supervisor>`.
  - While that approval is pending, asking again fails ("waits for the owner's approval") and nothing is created or queued.
  - Once the owner approves, the Lead is created under the Supervisor.
- **Critical charters.** A Supervisor's `charter` that has `critical:`, or whose scope or shared files intersect `critical_paths`, becomes an approval. Code decides this in `team-cli` before `execute`.
- **Wakes** (`bus.mjs`): a Supervisor gets at most one batch every `guard.wake_minutes` (5). These wake it at once:
  - an `alert`, which also covers expired questions, a gone or orphaned Lead, a budget pause, and an approval rejected or expired;
  - anything from the owner;
  - a `result` labelled BLOCKED, DEPENDENCY_REQUEST or REOPEN_REQUEST.
- **S ledger and digest** (`supervisor.mjs`). The ledger is derived from the registry, at most 1.5k tokens, cut with "(… n more)", and deterministic for the same registry and clock.
  - It contains the goal, the quota in use, one line per Lead (state, pause, charter, task counts, Peers, last label, open questions, tokens against the limit), its approvals, the proposed lessons of its teams, and its last alerts.
  - It is rebuilt at every wake and goes first in the delivery.
  - The owner's digest is made from it: `supervisor digest`, plus `supervisors[].digest` on the board.
  - The pack is at most 4k tokens: header, role card, P1 (approved lessons whose evidence holds), the owner's goal, S, and on a handoff the handoff items.
- **Budget** (`budget.mjs`). Tokens per member come from the driver:
  - Pi: `usage.totalTokens` summed over the saved session; when no session is saved, the context-use estimate is used and flagged `estimated`.
  - Claude: per API message id, input + output + cache.
  - The total carries over across sessions (`member_usage.carried`).
  - When a team goes over its charter's `budget` (`200k`, `1.5m`, a number, `{tokens}`), this happens once per charter: every member is paused, the Supervisor gets an alert (wakes at once), and the owner gets an alert.
  - The board's team `budget` gains `tokens {used, estimated, limit, over}` and `paused`.
- **Lessons.** `lessons merge [<keep> <drop>…]` (the Supervisor, or the owner) retires the dropped lessons with the note "merged into <keep> by <who>". With no ids, it drops exact duplicates (same kind, normalised text) among the proposed lessons of its own teams. The kept text is unchanged, so an approval pinned to it still holds. `lessons approve` stays owner only and is never queued for a Supervisor.
- **P0.** The owner always gets the P0 notice. On `merge-main` the owner gets it in addition to the Supervisor. On a `main` moved by git, `sweepMainMoves` now checks P0 files too.
- **Handoff.** `handsOff` includes the Supervisor. Its package's `peers` item is labelled "your Leads" and lists each Lead with its team and charter state.
- **Death.** A Supervisor that is gone or retired leaves its Leads running.
  - `levelAbove` and `actorOf` send their escalations to the owner, and the Lead's `lead` resolves to the owner.
  - Messages queued for it are re-addressed to the owner with a note, and the owner is alerted once.
  - A new `supervisor --name <same>` takes the Leads back (`successor` set).
  - A Lead gone or orphaned under a live Supervisor alerts the Supervisor.
- **Watcher (S5)**, `watcher.mjs`: started from the `startup` and `event` hooks (`ensureWatcher`), with lock `watcher`, detached, and a scrubbed environment plus `HERDR_SOCKET_PATH`/`HERDR_BIN_PATH`. It reschedules itself every `guard.watch_minutes` (5).
  - Each sweep handles approvals expired, timers, pending-main age, stale locks and budgets.
  - When a delivery is due, it kicks `inbox-scan`.
  - The finding is recorded in 05-risks §5 "Kết quả S5", and R8 is updated.

Deviations / interpretations:
- The Supervisor opens in a tab, not a workspace of its own: it has no checkout, like a Lead without a repository.
- The quota counts the Supervisor's distinct Lead teams that are not retired. Relaunching one of its own Leads is not a new Lead.
- The budget pause happens at the turn boundary: a paused member finishes its turn and is then delivered nothing. To resume, run `control <member> resume`, or close the workstream.
- A charter's `critical: no|false|0|none` is not critical.
- An approval rejected or expired wakes the Supervisor that asked for it, through `approvalsDecided` in `reject` and in each watcher or pump pass.
- `[CHƯA KIỂM]`, needs real Herdr: whether the detached watcher survives its hook's pane closing, and whether `plugin action invoke` from outside a pane is accepted (05 §5 S5). Also Pi's `-ne -e <path> --no-skills -np` in a real pane. The flags follow Pi's CLI, but only the arguments were checked with the fakes.

For herdview (ticket 07):
- `board.supervisors[]` (new, `BoardSupervisor` in `team-board.d.mts`) has the member fields plus `quota`, `leads[{name, team, state}]`, `goal` and `digest` (text, or null once gone). The owner sees all Supervisors; a Supervisor sees itself.
- Each team entry has `supervisor` (its name, or null) and `budget.tokens {used, estimated, limit, over}` and `budget.paused`. `BOARD_VERSION` stays 1, because the fields are only additive.
- The approvals a Supervisor raises carry `requested_by = <supervisor id>`, and for a Lead past its quota, `action.options.under`.

Tests: `test/agents-team-supervisor.test.ts` (18):
- launch flags, Pi and Claude;
- the approval, and depth with nothing queued;
- the matrix, quota, rejected approval and critical charters;
- wake coalescing with the ledger first;
- ledger and pack sizes, budget pause and board, lesson merge and the approve refusal;
- P0 on a main moved by git, the handoff package, death and the Lead taken back, a gone Lead;
- watcher sweep, `ensureWatcher` and the `watch` loop;
- teams off.

`agents-team-flow.test.ts` board keys now include `supervisor`. Agents suite 440/1/2 (443 tests, `timeout 1500`, about 13 min). The one failure is a flaky test that predates this ticket: `agents-pane-turn` (e) asserts that the substring `abc` is absent from a worker record full of random UUIDs. It passed in the run before and 3 times out of 3 alone; the run before had 441 passing once the board keys were fixed; tsc 278 errors, as before.

