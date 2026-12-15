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

### 2026-12-15 — agent, part (b) (worktree `herdgate-teams`, branch `herdgate-teams`)

Everything is behind `teams.enabled`. With teams off, `verdict` is the legacy verdict, and charter, tasks, integrate and merge-main refuse.

Commits:
- 382f1981 team git (`team-git.mjs`):
  - Branches `team/<lead>/{work,int,t/<task>}`; `.herdgate/` added to `info/exclude`.
  - Peer hooks: `reference-transaction` + `pre-push`, set per worktree through `extensions.worktreeConfig`, chained to the repository's own hooks.
  - Code merges: `merge-tree --write-tree` / `commit-tree` / `update-ref <new> <old>` under the lock `merge:<common dir>`.
  - The gate's test runs on a commit in a temporary worktree with a scrubbed environment.
  - New tables `charters` and `team_tasks`; `team_members` gains state, repo, branch, task and retired_at.
  - `teams.json` adds `live_checkouts.<path>.policy`, `guard.gate_fails_max`, `guard.blocked_minutes` and `gc.snapshot_min`.
- be2a5479 charters, briefs, the task gate and merges as system jobs:
  - `charter.mjs` and `team-flow.mjs`.
  - The runner gains the `gate` and `merge` jobs, and `runNow` for a CLI that waits on a merge.
- 7a67b5a0 wiring (`control.mjs`, `team-cli.mjs`, `delegate.mjs`):
  - New: `charter`, `tasks`, `verdict <member> accept|reject [--reason] [--override]`, `integrate`, `merge-main --evidence`.
  - `handoff --task/--after/--test` for a Lead.
  - The Lead starts from its charter.
  - A CANDIDATE raises the gate.
  - Accept: merge → retire → release the tasks waiting on it.
  - A Peer's Bus turn is snapshotted before and after; the Lead is alerted to edits made while answering, or outside scope.
  - `resolve` needs a decision and records it.
- aa6e0b45:
  - `pi-inbox.mjs` `tool_call`: a team member's destructive git is snapshotted first, never blocked.
  - Team gc runs inside `gc`.
  - Merge-what-passed: a branch that moved after the gate goes through it again.
  - S6 result in 05-risks §5.
- b8baf2ec: `index.mjs` dispatches the new commands.

Deviations / interpretations:
- A Lead needs a stored charter (`lead --name <team> [--charter <id>]`). The charter goes into the Lead's first turn (with its role card), not into an immediate prompt, so a Lead still starts idle.
  - Part (a) tests now store a charter first.
  - `charter` is class `create`: owner ok, agent pane confirm, Lead/Peer refused.
  - `critical` is stored but not acted on: no Supervisor yet, and the owner writes charters.
- Tasks exist only for handoff Peers; advisors and committees are unchanged. A task needs `--scope`: inside the charter's scope, and not overlapping another live task apart from the charter's `shared` files. There is no turn-lock for shared files yet: they must be in the task's scope to pass the gate.
- The gate requires commits; a non-empty snapshot diff alone does not pass. A merge takes the gated commit, and a branch that moved since then goes back to `running`.
- A Lead in a directory outside any git repository gets no worktree or branches. Its tasks have no branch, no gate is raised, and accept just retires (02 §7.1).
- If `team/<lead>/work` already exists, a new Lead start is refused. Rebuilding is part (c).
- `merge-main`:
  - It never moves a checked-out `main`, except with policy `ff-if-clean` on a clean tree whose HEAD is the old main (`git merge --ff-only` in that tree).
  - Otherwise the merged commit waits at `refs/herdgate/pending-main/<team>`, and the owner gets the exact command. Running `merge-main` again after the owner fast-forwards records the merge.
  - The old main is kept at `refs/herdgate/premerge/<team>/<at>` (artifact `snap_ref` with retention).
  - The default stays `notify` (Q1 not chosen).
- A Lead may `merge-main` only after the owner's `verdict <lead> accept`, which runs the workstream gate (§4.4) and needs `--evidence`. The owner may merge at any time.
- Accept leaves the Peer's branch in place; gc deletes it once it is contained in int or main or in a live snapshot, and only if recorded as herdgate's.
- The before/after snapshot check covers turns the Bus delivers to a Peer (not its first brief). The turn-end snapshot (`withTreeEnd`) is the "after" when present.
- BLOCKED/DEPENDENCY_REQUEST/REOPEN_REQUEST that the Lead leaves unacted for `guard.blocked_minutes` are escalated to the level above, once per result. Any later message from the Lead to that Peer counts as acting.
- The Lead's log-only reference-transaction hook is not done.

Commands and results:
- `node --test test/agents-*.test.ts`: 351 tests, 349 pass, 0 fail, 2 skip (baseline 317/315/0/2).
  - New: team-git 9, team-flow 16, team-cli +8, runner +1. Part (a) tests were updated for charters.
- `npx tsc -p tsconfig.json`: 278 errors (baseline 278; none in new or changed files).

For part (c):
- Orphans: a Lead or Peer row whose pane is gone, a `waiting` task whose Lead is gone, an existing `team/<lead>/work` on a relaunch, a `pending-main` ref never taken.
- Team board: `tasks` exists (state, branch, gate reasons). The batch header from part (a) is still not done.
- Memory layers T, R, L: `briefFor` takes the last 10 `team_decisions` only. No T/R/L layers and no lessons yet.
- Supervisor: the owner plays it (Lead verdict, `critical` charters, escalation target).
