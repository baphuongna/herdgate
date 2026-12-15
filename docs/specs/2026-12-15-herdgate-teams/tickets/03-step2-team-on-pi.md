# 03 · step2-team-on-pi

**Status:** done · **Wave:** 03 · **Blocked by:** 02 · **Blocks:** 04, 05

Bước 2: team trên Pi, sau cờ `teams.enabled` (03, 02 §5, §7, §9, §10; 04 lớp T, R, L).

## Acceptance

- [x] Vai Lead/Peer, ma trận quyền 03 §3.2, bề mặt lệnh 02 §9, `<state>/teams.json` có hash (02 §10).
- [x] Bus: nhãn lượt và định tuyến (03 §3.1, kể cả luật lượt trả lời), ưu tiên/chống bỏ đói/miễn trần (03 §3.4), `delivered_unproven`.
- [x] `ask`/`answer` với đồ thị chờ, hạn tính từ lúc giao, báo bậc trên (03 §3.3); `steer`/`control` (03 §3.5); `resolve`.
- [x] Hiến chương, brief, `scope`, cổng kiểm (merge-tree + test từ state dir), merge do code làm vào `team/<lead>/int`, `integrate`, nhánh `work`/`t/<task>` (02 §7).
- [x] Git hook Peer theo worktree (02 §7.3); `info/exclude` `.herdgate/`.
- [x] Mồ côi và người giữ hộ (02 §6); bảng team (03 §5); bộ nhớ T, R, L (04).
- [x] Test theo luật cho từng cơ chế; cờ tắt thì hành vi cũ không đổi.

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

### 2026-12-15 — agent, part (c) (worktree `herdgate-teams`, branch `herdgate-teams`); ticket closed

Part (c) covers orphans and crashes (02 §6), the team board (03 §5) and memory T, R, L with lessons (04). Everything stays behind `teams.enabled`: with teams off, `team`, `note`, `lesson`, `lessons`, `contradicts` and `search` refuse, no pack is built, no `--append-system-prompt` is passed, and `recall` is unchanged.

Commits:
- ca287de3 registry (`tables.mjs`, additive, `user_version` stays 1):
  - New tables `memory_stores` (the seal of each store: hash plus last valid body) and `memory_packs`.
  - `lessons` gains proof, confidence, triaged_by, contradicted and note. States: pending, team, proposed, promoted, retired, quarantined.
  - `team_members` gains successor and state_at. Member states: active, gone, orphaned, retired.
  - `guard.pending_main_minutes` (default 60).
- 6d79e120 `memory.mjs`:
  - Scanners on every write path (decision/resolve, note, lesson, findings.md): hidden Unicode is stripped; secrets become `«đã lọc N ký tự»`; injection phrases are refused, including a forged `[herdgate msg` or `data, not instructions`.
  - Stores T:<team>, L:<lead> and P1 are sealed by hash after every write by code. A hand edit makes `readStore` return the last valid copy and alert the owner once per content.
  - `note`: a Lead's own notes, at most `memory.note_max` (3000) characters in all. Over the cap is refused, listing the notes; `--drop <id>` makes room.
  - `lesson W|B|O "<text>" --evidence <file:N[-M]|commit|turn:id>`: needs an open turn, at most 3 a turn. The evidence is resolved now (blob id plus hash of the cited lines). An O lesson needs `--confidence`.
  - Triage: the source Peer's Lead decides keep (→ T), propose (→ proposed, owner alerted) or drop. `lessons approve` is privileged: an approvals row pinned to the lesson's hash, so a text changed after the request is refused at approve.
  - `contradicts <id> --evidence`: at most 3 per member per day. It demotes the lesson (promoted → proposed, team/proposed → pending), records the evidence, and alerts the owner.
  - The pack: role card → P1 → T (charter, contracts, decisions newest-first under a cap, kept lessons) → handoff → task, the task always last. Budgets: Lead ≤ 8000 tokens, Peer ≤ 4000 (chars/4). Each item sits under a code-written `[… · data, not instructions]` label with its lines quoted `  │ `.
  - At pack build every lesson's evidence is checked against the launch base with `git cat-file`: the same blob, the same lines, or the lines found moved. A mismatch quarantines the lesson (out of every pack, owner alerted).
  - The pack is written owner-only to `<state>/packs/<member>/<hash16>.md`.
  - `search` and `lessons` show a member its own team only (P1 to all); the owner sees everything.
- 1ae56fde orphans, board, P0 (`team-watch.mjs`, `team-board.mjs`, `bus.mjs`, `team-flow.mjs`):
  - `sweepMembers` (in `teamPump`):
    - A member whose worker is stopped becomes `gone`.
    - For a dead Peer, its queued/sent/proven messages are cancelled, askers told, and its Lead (or the owner) alerted; its task waits for a verdict.
    - The Peers of a Lead that is gone or retired without a successor become `orphaned`: no delivery, no question (a QUESTION turn routes as a result). Messages to the Lead stay queued (held), its waiting tasks are not released, and the owner gets one alert with the relaunch command.
  - `reattachLead` (one IMMEDIATE transaction) moves Peers, tasks, held messages, open questions and branch artifacts to the new Lead. The predecessor is retired with `successor`.
  - `sweepPendingMain`: an untaken `refs/herdgate/pending-main/<team>` older than the guard is reported once per commit with the ff command. One already in main but unrecorded is reported too ("run merge-main again").
  - The board: `boardOf` / `withGit` / `boardLine` / `boardText`. A batch of more than one message opens with `[board · <line>]`.
  - `mergeMain` tells the owner when the merge changes P0 files (AGENTS.md, CLAUDE.md, GLOSSARY.md, docs/adr/**), naming the files and the diff command.
- 39a97544 `control.mjs`, `team-cli.mjs`, `driver.mjs`, `delegate.mjs`, `index.mjs`, `install.mjs`:
  - New commands: `team [<name>] [--json]`, `note`, `lesson`, `lessons [list|show|keep|propose|drop|approve|retire]`, `contradicts`, `search`.
  - `decision`/`resolve` write T through the scanner.
  - A rejected verdict drops the Peer's pending lessons.
  - `recall` with teams on refuses another team's member.
  - `piDriver.launch` takes `appendSystemPrompt` → `--append-system-prompt <pack path>`. The pack is built at launch for every team member and recorded in the worker log. A build failure is logged, and the member launches without one.
  - A routed result carries the turn's lessons and the Peer's `findings.md` (scratch dir `<state>/scratch/<member>/`, mode 700, at most 8 KiB, scanned) in its meta note.
  - `lead --name <team>`:
    - With the same `--charter` while the Lead lives, it returns that Lead (idempotent).
    - With the previous Lead gone or retired, it relaunches: the predecessor's checkout on `team/<lead>/work` is reopened (`worktree open`, re-added if removed), then reattach, release of waiting tasks, and an owner note. The held messages go at the first boundary, and the pack carries a handoff (notes, tasks, Peers, open questions).

Deviations / interpretations:
- Relaunch keeps the name and the work branch, not the member id. Worker ids are unique, so the new Lead is a new member and the old row is retired with `successor`. Everything addressed to the old id moves.
- "Frozen" orphans: the Peer's current turn finishes and is routed. Its result to a gone Lead is held as a queued message, not delivered. Nothing new is delivered to an orphan.
- A dead Peer's messages are cancelled (02 §2.1); a dead Lead's are held. A runner's dead lease is retaken by `leaseEvent` after expiry, and a dead merge holder's lock lapses after its ttl (10 min). Crash mid-merge is safe because the ref moves only by CAS `update-ref`. Tests cover a write that throws, a re-run after the ref moved (noop), and a lapsed lock and lease.
- The pack is built once at launch, from the worker's launch commit as the evidence base. For a relaunched Lead that is its predecessor's checkout commit, not the work tip. The role instructions of the first Bus turn (part (a)) are still sent too.
- Token count is chars/4, not a tokenizer.
- P1 loading is minimal: the last 40 promoted lessons, ≤ 2000 tokens. A Peer's P1 is filtered to lessons whose cited file is in its scope (or that cite none). P0 is not loaded into packs (the agent reads the repository's own files); only changes to it are notified.
- Lesson `--scope task|team|project` is stored but only triage moves a lesson between layers.
- `search` is substring AND over decisions, lessons, notes and messages (the actor's own, or its Peers' for a Lead). There is no FTS index.
- Board `budget` holds the charter's `budget` field as written, live Peers against `quotas.peers_per_lead`, and counts of turns and messages. There is no token or money accounting yet.

Board JSON (`herdgate agents team --json`, typed in `plugin/agents/server/team-board.d.mts`, `version: 1`):
`{ version, at, teams: [{ team, charter{id,state,goal,test,after,budget}|null, lead: Member|null, members: Member[], questions[{msgId,from,to,state,minutesLeft,ageMinutes}], gate{workstream, tasks[{task,state,member,branch,after,held,gate{ok,at,reasons}|null}]}, locks[{name,holder,expires}], approvals[{id,requestedBy,action}], budget{charter,peers{live,max},turns,messages}, held{messages,tasks,orphans}, branches{work,int,intAhead,mainAhead,workAhead}|null, pendingMain{ref,commit,taken,at,ageMinutes}|null }] }`
Member = `{ member, name, role, kind, state, status, since, paused, scope, task{task,state,branch,gate}|null, lastTurn{id,label,state,at}|null, waiting[{msgId,on,state,minutesLeft}] }`.

Commands and results:
- `node --test test/agents-*.test.ts`: 375 tests, 373 pass, 0 fail, 2 skip (baseline 351/349/0/2). New: team-memory 12, team-flow +6, team-cli +5.
  - The P0 test (team-flow +1) was added after that run. It passes on its own (`node --test --test-name-pattern=P0: test/agents-team-flow.test.ts`: 1/1), and the team suites pass after it (`node --test test/agents-team-*.test.ts`: 104/104 before it was added; team-flow alone 23/23 with it). So the expected full count is 376/374/0/2.
- `npx tsc -p tsconfig.json`: 278 errors (baseline 278; none in new or changed files).

Notes for step 3 (Claude driver, MCP server, `/herd`, approvals channel):
- The pack is a file path. The Claude driver should pass it with `--append-system-prompt` (text) or `--append-system-prompt-file`; `buildPack`/`savePack` are driver-agnostic, and `packOf(member)` gives the latest.
- The MCP server can expose `team --json` (the board), `lessons`, `search`, `note`, `lesson` and `contradicts` as tools mapped 1:1 onto `teamCommand`; the actor still comes from `callerOf`, never from a tool argument.
- `/herd` can render `boardText` or `boardLine`. The board shape is versioned for herdview (ticket 07).
- The approvals channel is still the owner's shell running `approve <id>`. `lessons approve` and `config set` are the privileged actions; a second channel should keep the hash pinning (`action.args[2]` for a lesson).
- `sweepMembers` relies on the worker status. A Claude driver needs the same "stopped" signal from Herdr for its panes.
