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
