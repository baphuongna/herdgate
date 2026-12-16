# 08 — Models, allowed kinds, and Leads that use their Peers

**Status:** ready-for-agent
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
  14 in the teams area. The rest are modules without a `.d.mts` across the repo, outside this ticket.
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
- Seen, not fixed: a Lead whose provider refuses at its first prompt sits as `done · keep open · unknown: provider
  error`, not as a failed start; and the board prints a closed Lead's kind as `(pi)` (`team-board.mjs:44` falls back
  when no live worker holds the kind).
- Seen, not fixed: when a Peer's branch moves after it passed the gate, `mergeTask` returns the task to `running`
  but never steers the Peer to a new CANDIDATE, and the inform still reads "has not passed the gate".
