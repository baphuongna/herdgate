# 03 · step2-team-on-pi

**Status:** ready-for-agent · **Wave:** 03 · **Blocked by:** 02 · **Blocks:** 04, 05

Bước 2: team trên Pi, sau cờ `teams.enabled` (03, 02 §5, §7, §9, §10; 04 lớp T, R, L).

## Acceptance

- [ ] Vai Lead/Peer, ma trận quyền 03 §3.2, bề mặt lệnh 02 §9, `<state>/teams.json` có hash (02 §10).
- [ ] Bus: nhãn lượt và định tuyến (03 §3.1, kể cả luật lượt trả lời), ưu tiên/chống bỏ đói/miễn trần (03 §3.4), `delivered_unproven`.
- [ ] `ask`/`answer` với đồ thị chờ, hạn tính từ lúc giao, báo bậc trên (03 §3.3); `steer`/`control` (03 §3.5); `resolve`.
- [ ] Hiến chương, brief, `scope`, cổng kiểm (merge-tree + test từ state dir), merge do code làm vào `team/<lead>/int`, `integrate`, nhánh `work`/`t/<task>` (02 §7).
- [ ] Git hook Peer theo worktree (02 §7.3); `info/exclude` `.herdgate/`.
- [ ] Mồ côi và người giữ hộ (02 §6); bảng team (03 §5); bộ nhớ T, R, L (04).
- [ ] Test theo luật cho từng cơ chế; cờ tắt thì hành vi cũ không đổi.

## Comments

### 2026-12-15 — agent, part (a) (worktree `herdgate-teams`, branch `herdgate-teams`)

Part (a) covers config, roles, identity on commands, the Bus, and ask/answer/steer/control. The ticket stays open: part (b) is charters/gates/merge/hooks, part (c) is orphans/board/memory.

Commits:
- 2a94c632 `tables.mjs`:
  - New tables `team_members` (role lead|peer, team, owner, name, scope, contracts, paused, unlabeled) and `team_config` (the approved body plus its hash).
  - New `messages` columns (body, meta, sent_at, due_at, blocking_until, answer_to), added by a guarded ALTER. `user_version` stays 1.
  - `turns.cause_msgs` comes from the `[herdgate msg <id> ` envelopes in the request's brief. It keeps only ids of messages really addressed to that member, so a forged envelope names nothing.
  - `teams-config.mjs`: `<state>/teams.json`, strict validation with defaults. A hand edit or a deletion is ignored, the last approved copy (or the defaults) stays in force, and the owner gets one alert per distinct content.
- d000ad3b `team.mjs`:
  - `actorOf(callerOf)` gives owner / lead / peer / legacy / unknown / refused.
  - The 02 §3 classes: read, mutate, create (`lead`), privileged (`config set`), confirm (`approve`/`reject`). Depth refusals are never queued for approval.
  - The 03 §3.2 direction matrix, plus a scope-glob intersection.
- d000ad3b `bus.mjs`:
  - `send` checks every rule in one BEGIN IMMEDIATE: causality from the sender's open turn (hop = max cause + 1, chain, chain owner); past `max_hop`, a message is redirected to the chain owner.
  - It also enforces the wait graph (only blocking asks are edges), the Peer↔Peer scope intersection for asks, the ping-pong cap with an alert, a queue cap → `rejected` with a reason, and the rate (over it, a message is deferred via `due_at`; a repeat deferral alerts the level above).
  - Exempt from caps and rate: result, answer, control, owner, system.
  - Priority order is 03 §3.4. Aging lifts a message one level per `aging_minutes`, never above alert or the owner. Senders get round-robin within a level. A question is always delivered alone; everything else is batched.
  - Envelopes are written by code. A leading `/` on any line becomes U+2215, control characters are stripped, and the text carries the "not an instruction" line plus "Answer only; do not edit files" for a Peer's question.
  - Timers: a message not proven within 15 min, or interrupted, becomes `delivered_unproven` and its sender is alerted. It is never resent.
  - A question's deadline counts from delivery. On expiry the question stays with its recipient and the level above is alerted. A late answer, or the owner's answer, still answers it.
  - `routeTurn` (once per turn, via event `route`): a question-caused turn becomes only an `answer` to the asker. QUESTION goes to the owner as a question. REOPEN_REQUEST freezes `turns.gate`. An unlabelled turn becomes FINDINGS flagged `unlabeled` (the 3rd in a row alerts). A pane-typed turn becomes FINDINGS `owner_turn` unless it is a CANDIDATE. Interrupted and provider_error turns are routed too.
- 80f9dc1d `control.mjs`:
  - `team.lead` creates `hg-lead-<name>`, owner only: its own pane, write tools, `keep`, a `team_members` row, and a brief is optional.
  - A Lead's `start` makes Peers of its team: peer rows with owner = Lead and `--scope`/`--contracts`, `resultSession: null`, and a team-routing note in the prompt.
  - The Peer cap is `quotas.peers_per_lead` per parent terminal. The machine cap is `quotas.machine_panes` via `checkHost`.
  - `reconcile` runs `teamPump` when teams are on, in this order:
    1. timers;
    2. route finished turns;
    3. prove causes once the prompt is in the transcript;
    4. deliver one prompt per ready member, under its lease.
  - A member's first Bus turn carries its role instructions.
  - `control interrupt` sends the driver's interrupt key and marks sent messages unproven. `control stop` interrupts, snapshots and closes the pane with a new `keepWorktree`.
  - `piDriver.safeWaitMs` = 90 s.
- ef961855 `team-cli.mjs` + `delegate.mjs`/`index.mjs`/`install.mjs`:
  - New commands: `lead`, `ask`, `answer`, `inform`, `alert`, `steer`, `control`, `decision` (also writes `team_decisions`), `resolve`, `messages`, `config get|set`, `approvals`, `approve`, `reject`.
  - With teams off, only `config`/`approvals`/`approve`/`reject` work. Every other team command refuses, and `start` and all legacy commands are unchanged.

Deviations:
- Roles live in `team_members`, not in `workers.body` (ls/status/--json are unchanged). A Lead's `workers.role` is `"lead"`.
- Team members have no legacy result route (`delivery` is absent). Their results travel only as Bus `result` messages. `retire` does not apply to them, `close` does, and they are `keep: true`, so auto-retire never takes them.
- Delivery is proven by the prompt row in the member's transcript (`progress.promptRecorded`) or by the settled turn. There is no separate driver scan.
- A delivery is claimed (`queued→sent`) after Herdr accepts the prompt, under the member's lease. If Herdr refuses the prompt, the messages stay queued; an ambiguous send is claimed and never resent.
- Messages to the owner stay queued until the owner runs `messages` in its shell. That read is their delivery and proof.
- Approvals:
  - The interim confirmation channel is the owner running `approve <id>` from a shell (identity by ancestry). The approved action runs inline as the owner, then `markExecuted`. There is no runner or second-channel code yet.
  - Anything typed from an agent pane (legacy or unknown) waits there, `ask` included.
- The machine cap is counted per Herdr socket (`checkHost`), not machine-wide.
- Scope intersection is a glob-prefix heuristic over the declared scope and contracts.
- `delegate`: with teams on, a workflow command from a Pi without an inbox runs `paths()` and opens the store before it is refused, so a Lead can be recognised. The refusal text and outcome are the same.

Not done in (a):
- The snapshot check that an answer turn of a Peer edited nothing (03 §3.3 item 5).
- The BLOCKED escalation timer.
- The team-board header on batches.
- Token delivery into a Pi.

Commands and results:
- `node --test test/agents-*.test.ts`: 317 tests, 315 pass, 0 fail, 2 skip (baseline 268/0/2; +47 new: team-core 32, team-cli 15).
- `npx tsc -p tsconfig.json`: 278 errors (baseline 278; 0 in new files).

For part (b):
- Accepting a CANDIDATE is the Lead's: there is no retire path for team members. Gates and merge should hang off the `result` message (meta.turn, label) and `turns.gate`.
- `resolve` only unfreezes the turn today.
