# Glossary

Terms for the herdgate teams feature (`plugin/agents/`, `herdgate agents`). Definitions follow the design in `docs/specs/2026-12-15-herdgate-teams/`.

**Supervisor** — The optional LLM agent that coordinates several Leads for one team: it sets boundaries, order, and arbitration, and only wakes when code wakes it. It is read-only (no edit tool, no shell, no external MCP) and never writes to a repository.

**Lead** — A long-lived "ordinary" agent that the owner chats with directly and that builds its own team of Peers. It owns one workstream, runs its work on `team/<lead>/work`, and is the only role that merges into `main`.

**Peer** — A short-lived worker that a Lead (or Supervisor's Lead) starts for one task, usually in its own worktree on `team/<lead>/t/<task>`. It may commit only on its own branch, cannot push, and cannot start agents; its results pass the gate before the Lead accepts them.

**charter** — The written brief for one workstream, submitted through `herdgate_charter`. It holds the goal, `scope` (globs the workstream may change), out-of-scope items, `done_when` criteria, the test name, and `after` ordering; the registry stores it as-is.

**int branch** — The integration branch `team/<lead>/int`, where accepted Peer work is merged. No worktree ever checks it out, so moving its ref cannot desynchronise anyone's files; `merge-main` takes its code from here.

**turn label** — The first-line label an agent ends a turn with: `FINDINGS`, `CANDIDATE`, `BLOCKED`, `DEPENDENCY_REQUEST`, `REOPEN_REQUEST`, or `QUESTION`. Code reads it and routes the turn automatically; a turn with no label is treated as `FINDINGS` and flagged.

**approval** — A pending request for a privileged or confirmed action (accepting work, creating a Supervisor or Lead, raising a quota, approving a lesson). It is created as a row in `approvals`, pins a hash of the action, and runs only after the owner confirms it through a channel an agent cannot reach; it moves `pending → approved → executed`, or to `rejected` or `expired` (after 24 hours by default).

**lesson (P1)** — A project lesson approved by the owner and stored in `lessons` with its kind, evidence, and approver; every role loads the current P1 set (at most 40 entries) when it starts. Agents may only propose lessons, through `herdgate_lesson`, and only code can promote them to P1.

**handoff** — The packaging of a Lead's session state (`handoff/<lead>/<generation>.md`) into a new session before its context fills up, so a long-lived Lead continues without compaction. The old session is retired only after the new one confirms it received the package.

**watcher** — The per-machine background process that wakes periodically, holds the `watcher` lock with a timed expiry, and checks for expired approvals, overdue questions, pending merges, and budgets. If it dies, the lock expires and the next hook restarts it.
