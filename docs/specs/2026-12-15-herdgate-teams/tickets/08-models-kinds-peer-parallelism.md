# 08 — Models, allowed kinds, and Leads that use their Peers

**Status:** done
**Asked by the owner on 2026-12-16, during the real-pane trial:**
- "với test thì chỉ chạy với model bé nhất là haiku low thôi"
- "supervisor phải điều phối được lead nên dùng model nào, peer thì nên dùng model nào — phải hỗ trợ control được model thinking linh hoạt"
- "lead cũng phải tận dụng được các peer để hoàn thành task nhanh hơn chuẩn chỉnh hơn"
- "trên herdview cũng phải có cấu hình để bật tắt herdgate agents được phép dùng những agent nào — pi, claude, opencode, agy, codex…"

These rules are enforced by code. Prompts explain them but cannot widen them (`enforce-by-code-not-context`).

## A. Models: who chooses, and within what limits

- `teams.json` gets a new `models` key, set by the owner through `config set`; every change needs approval:
  - `allowed`: the model ids a Supervisor or a Lead may pick (empty means any).
  - `max_thinking`: the highest thinking level they may pick.
  - `supervisor` / `lead` / `peer` → `{ pi|claude|codex: { model, thinking } }`: the default for each role, used when nobody types one.
- Order of precedence (`pickModel`):
  1. what the chooser typed;
  2. the role's default in `teams.json`;
  3. for a Pi only, the `agents.json` profile.
- Who chooses:
  - the owner, for a Supervisor;
  - the owner or the Supervisor, for a Lead;
  - the Lead, for a Peer.
- Limits:
  - A Supervisor or Lead choice is held to `allowed` and `max_thinking`.
  - The owner is held only to model/kind fit.
  - A Claude member never runs a Pi model.
- Changing the model of a running member: its direct manager uses `model <id> --model … --thinking …`.
  - A Pi relaunches on the same conversation.
  - A Claude member gets a new session with its pack and the current brief.
- The board and history show the model, the thinking level, and who chose them (`chosenBy`).

## B. Leads use their Peers

The Lead card (its pack) is rewritten to teach the workflow that already exists:
- Split the charter into tasks with disjoint scopes.
- Start one Peer per task, `handoff --task <t> --scope <glob> [--after <t>] [--kind] [--model] [--thinking]`, up to `quotas.peers_per_lead`. Tasks run in parallel unless one needs another (`--after`).
- Choose models by difficulty: a small model for mechanical work, a large one for design or debugging.
- Review each CANDIDATE, then `verdict <peer> accept|reject`. Accepting merges the Peer's work into int.
- `tasks` shows progress; `integrate` and the gate come last.

The Supervisor card gets the matching guidance: which model each Lead should use.

## C. Allowed kinds, set from herdview

- `teams.json` gets a new `kinds` key: the agent kinds herdgate agents may launch. The default is every kind that has a driver.
- A start (Lead, Peer, or Supervisor) of a kind that is not in `kinds` is refused before any pane opens.
- herdview Settings gets an "Agents" section:
  - one switch per kind: pi, claude, codex, opencode, agy;
  - each kind also shows whether a driver exists and whether its CLI is found on the host;
  - a kind without a driver shows "no driver yet" and cannot be switched on;
  - a switch is an owner `config set kinds …` action, confirmed like other privileged changes.
- Drivers for codex, opencode, and agy are separate tickets: each needs that CLI's own launch, session, and proof rules (the way spike S1 did for Claude).

## Done when

- `pickModel` and `memberProfile` have tests covering: the default, a typed choice, the `allowed`/`max_thinking` refusals, the owner being exempt, and kind fit.
- A real-pane run where a Lead starts two Peers in parallel on disjoint scopes with different models, gates them, and integrates.
- herdview shows the switches and the result of a change. Gates pass: typecheck, kit-usage, tests, build.
- Tests use Claude haiku with thinking low.

## Comments

**2026-12-16 — the real-pane run (done), and what the trial found.**

Workstream `adr-08` (charter `hc-adr-08-f44ecaa8`, Lead `hg-lead-adr-08` on zai/glm-5.3-flash low) split its charter into two
ADR tasks with disjoint scopes and ran two Peers in parallel: `hg-handoff-6f8b9552` on zai/glm-5.3-flash
(`docs/adr/0001-models-chosen-by-role.md`, `6a86b957`) and `hg-handoff-042eeaf7` on chiase/deepseek-v4.1-flash
(`docs/adr/0002-gate-runs-on-herdgate-node.md`, `f3faabc6`). The Lead reviewed both CANDIDATEs, `verdict accept`
brought them into int (`6a86b957` ff, `76f49598` merge), the workstream gate (the agents suite) passed, the owner
accepted, and merge-main put them on `main` at `86f13f41`. Each claim was checked against git and the registry,
not taken from the Lead's report.

Bugs the real panes exposed, each fixed test-first:

- `656da00b` — a gate refusal was recorded as the merge's outcome, so every later `verdict accept` replayed "has
  not passed the gate". A refusal (`gate`, `after`, `no_git`) is now re-run under the caller's lease; a real outcome
  (merge, conflict, error) stays recorded.
- `2e16117e` — an approver grant to a recorded agent (the legacy lead) was not honoured: `resolveCaller` attached
  the grant only on the `unknown` branch.
- `90b3a258` — an answered question stayed `queued` and unread, and the board kept "waiting: owner".
- `471decf3` — the `.d.mts` files lagged the teams code (a lent grant on `Caller`/`Actor`, `activeApprovers`, the
  `models`/`kinds` surface); `tsc` reported 14 errors on lines the teams tests use.

Lessons for the next trial:

- Never run test suites beside a gate. Under load, `not ok 213` (native menu) failed once and passed alone.
- `main` moving during the 13-minute gate leaves a stale `pending-main`. Take a fresh one with
  `git merge --ff-only refs/herdgate/pending-main/<team>`, then have the Lead run `merge-main` once more to record
  it. A stale one is merged by hand, then recorded the same way.
- A Lead's Pi keeps the code it loaded: `/reload` it before re-driving it after a fix.

Commands and results:

- `node --test test/agents-*.test.ts` → 476 tests, 474 pass, 0 fail, 2 skipped (also the gate on `team/adr-08/int`).
- `npm run build:view` → exit 0.
- `npm run check` → 315 errors, red before this work (329 at `8ec70e72`); the workstream added none and cleared the
  14 in the teams area. Cleared to 0 later the same night — see "the debts, worked through" below.
- kit-usage: no script by that name in this repo; not run.

**2026-12-16, later — section C's switches, shown.** They have been in the build since `787781c1`
(`herdview_v2/src/components/settings/AgentsSection.tsx`, over `adapter/teams.ts`, which runs the installed plugin's own
commands; `test/teams-adapter.test.ts` covers that side). An earlier note here said they were presumed not built: wrong —
the search was for the copy "no driver yet", which lives behind the i18n key `agents.kinds.noDriver`. Nothing had shown
them, so `2902a970` adds the browser suite `settings-agents` (manifest: desktop and phone): one switch per kind with its
driver and whether its CLI is on the host; a kind without a driver says so and cannot be switched on; the owner's click
is one `team.act kinds` with the whole new list, then the state is read again; a refused change shows the plugin's reason
and moves no switch. Shots: `tickets/08-shots/settings-agents-*.png`.

- `node scripts/verify.mjs --only settings-agents --builds web` (in `herdview_v2`) → `next build` clean (the three
  Turbopack tracing warnings are older than this ticket), suite pass in 8 s.
- `npm run typecheck` (in `herdview_v2`) → 0 errors.
- `npm test` (in `herdview_v2`) → 1673 tests, 1671 pass, 1 skipped, 1 fail: the colour-literal lint sees
  `herdview_v2/public/review/teams/index.html`, a ticket 07 sketch that exists only on this machine (`.git/info/exclude`).
  On a clean checkout `main` is green there; the file was left alone.

**Still to do:**

- "Tests use Claude haiku with thinking low": the first trial ran on zai/glm-5.3-flash low and
  chiase/deepseek-v4.1-flash, the models named for it. A second round, all Claude haiku low, was started at 23:53 and
  **stopped on the host**: the Lead launched (kind `claude`, `anthropic/haiku`, effort low; charter `hc-haiku-08-604725c8`,
  two small real tasks) and Claude Code answered at its first prompt — "Your organization has disabled Claude
  subscription access for Claude Code · Use an Anthropic API key instead, or ask your admin to enable access"
  (`claude auth status`: logged in through claude.ai). Pi has no Anthropic provider either (`chiase`, `cliproxy`, `zai`).
  So no Claude member can run here until the owner enables access for their organisation, or gives the driver an
  Anthropic key (it inherits the Herdr server's environment), or adds a Pi provider with a haiku model. The Lead was
  closed, its worktree removed; the charter stays `active`, and `lead --name haiku-08` resumes it when that is done.
- Seen on that attempt, fixed — `6eee51f9`: `lead --model haiku` (a bare Claude name) typed from a pane was queued for
  the owner, approved, and only then refused by the launch ("Specify a model as provider/model-id"). The owner had
  confirmed a command that could never run. The shape of `--model` and the level of `--thinking` are now checked
  before the approval is queued, for `lead` and `supervisor`, with the launch's own regex and levels. A Claude Lead is
  started as `--model anthropic/<name>`: the driver strips the provider for Claude.
**2026-12-17 — the debts, worked through** (the owner: "làm luôn các tồn đọng kỹ thuật"). Each was done test-first where
behaviour changed, each commit names the evidence; `npm run check` is 0 errors and the root suite 1139 tests, 1122 pass,
16 skipped, 0 fail.

- Seen on the haiku attempt, fixed — `98b0db83`: a Peer whose branch moved after it passed the gate made `verdict accept`
  refuse with `reason: "gate"` while its task held a passed gate, so the Lead read "has not passed the gate (accept
  --override…)". The refusal now says `moved`, tells the truth, never invites an override, and the system steers the
  Peer to end with CANDIDATE again, where the gate re-checks.
- Fixed — `81a5b4c9`: a Lead the provider refuses for good (auth, billing) before it ever answered sat as `done ·
  unknown: provider error`. The transcript's auth refusal is now classified `auth` (`transcript.mjs`), a Peer refused
  for good has its task closed and its Lead told, a Lead refused for good tells the owner once, and the turn's result
  carries the class.
- Fixed — `f19eedb7`: the board printed a closed Lead's kind as `(pi)` because `memberEntry` fell back to it when no
  live worker held the kind; `kindOf` now reads the kind from the workers table, and the status stays unknown rather
  than faked.
- Fixed — `80ff0627` (herdview_v2): the colour-literal lint walked files off the disk, so a sketch git does not track
  turned the suite red on one machine; it now measures what the repo ships, with a probe written both ways.
- Fixed — `b77ca41f`: `test/background-windows-hide.test.ts` had been red on `main` since `1b247413` — the quota read's
  `execFile` had no `windowsHide`. Red on `origin/main`, green with the option.
- Fixed, in nine commits (`b96624b1` … `a2cf3652`): `npm run check`, 315 → 0. Twenty-eight modules had no declaration
  (`control.mjs`, `release-proof.mjs`, `skills.mjs`, `common.mjs`, the mirror, the loop audit, …) and nine
  declarations lagged their code (`spawn-registry`, `pi-worker`, `pi-receipts`, `e2e`, `ssh`, `panel`, `team-git`,
  `verify-proof`, `gate-push`). Every `.d.mts` was written by hand from the module beside it; where the declaration
  met a test, the test was the narrow side (an untyped helper, an exit code typed as a string, a record without the
  fields the code writes). `tsconfig` lib is ES2024 for the `Promise.withResolvers` the adapter already calls.
- Left as found: the Claude round (above) and the registry leftovers — 10 approvals in `approved` state for commands
  that were approved and then failed (by design), one answer `64f5c75c7b66` still `queued` (its Lead closed before
  reading), 4 `launch_failed` worker records, and the merged `team/*` branches and the `herdgate-teams-ui` worktree,
  which belong to the owner's nod to delete.

**2026-12-17 — closed on the owner's decision** (asked whether to enable Claude access for the haiku round or to close
with a record that this host cannot run Claude, the owner chose the record). The acceptance list, item by item:

- [x] `pickModel` and `memberProfile` have tests covering the default, a typed choice, the `allowed`/`max_thinking`
  refusals, the owner being exempt, and kind fit — `test/agents-team-models.test.ts`.
- [x] A real-pane run where a Lead starts two Peers in parallel on disjoint scopes with different models, gates them,
  and integrates: the `adr-08` and `docs-pi` workstreams (`86f13f41`, `91058c88`). Bugs #6–#9 were found on those
  panes and fixed (`656da00b`, `2e16117e`, `90b3a258`, `6eee51f9`).
- [x] herdview shows the switches and the result of a change — `2902a970`, `f46afd7c`. Gates: `npm run check` 0 errors
  (315 at the start of the ticket), kit-usage (no such script in this repo), the root suite 1139 tests / 0 fail,
  `next build` clean.
- [ ] "Tests use Claude haiku with thinking low" — **not met, and not runnable on this host.** Claude Code refuses the
  subscription ("Your organization has disabled Claude subscription access for Claude Code") and Pi has no Anthropic
  provider; the round was started and stopped on that (2026-12-16 23:53, the Lead closed, its worktree removed).
  What it would have proven stays unproven on a real pane: a Claude member has been launched here but has never
  completed a task; the Claude driver is covered by `test/agents-claude.test.ts` only.

Commands run for this closing: `npm run check` → 0 errors; `node --test test/*.test.ts` → 1139 tests, 1122 pass,
16 skipped, 0 fail (2026-12-17, 13 min). Closing commits: `8d334917` (the debts) and the commit that sets this status.

Not this ticket's acceptance, left for the owner: the registry leftovers listed above, and the still-`active` charter
`hc-haiku-08-604725c8` of the round that will not run — nothing closes a charter except a merge, so it refuses any
new charter over its scope: ticket 09.

**2026-12-17 — cleaned, on the owner's word ("dọn").** What went, and by what:

- The eight `team/*` branches of retired members, by the plugin's own `agents gc --yes` (`teamGc`, 02 §8), each
  reported "contained in" its `int` or in `main`. The live worker checkout of another session was listed "in use" and
  not touched.
- `team/haiku-08/work` and `team/haiku-08/int`, both contained in `main` (`f46afd7c`), by `git branch -d`:
  `teamGc` skips them because their Lead is `gone`, not `retired` (ticket 10).
- The worktrees `herdgate-teams-ui` and `herdgate-teams` with their branches: clean, tips in `main`, no process or pane
  in them (`git worktree remove`, `git branch -d`).
- Four `serve` processes leaked by test runs of 2026-12-16 (ticket 11), idle for a day. One had its working directory
  in `herdgate-teams-ui`, which is why that worktree could not go before them.

Corrected from "left as found" above: the two `launch_failed` records of 2026-11-27 and 2026-12-01 predate this ticket,
and a worker record is history — nothing deletes one (`forget` drops a request, not a record). Kept on purpose: the
answer `64f5c75c7b66` (no command withdraws a queued message, and its recipient is retired); the 47 queued messages to
the owner — the owner's inbox, delivered and proven by `herdgate agents messages` in the owner's own shell, not by
this session. And the five `refs/herdgate/premerge/*` are not leftovers: snapshots of `main` before code-made merges
(02 §7.2), kept for `gc.snapshot_days` (14), until 2026-12-30.
