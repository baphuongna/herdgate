# 02 · step1-core-extraction

**Status:** done · **Wave:** 02 · **Blocked by:** 01 · **Blocks:** 03

Bước 1: tách lõi, chỉ có Pi; refactor thuần (02 §1–§3, §5, §11).

## Acceptance

- [x] `AgentDriver` (02 §4) với driver Pi bọc logic hiện có.
- [x] Bảng `turns`, `events` (unique kind,subject,epoch), `artifacts`, cộng các bảng còn lại của 02 §2, tất cả thêm vào không bump `user_version`.
- [x] Danh tính thành viên theo cây tiến trình (02 §3); token chỉ lưu hash.
- [x] Bộ chạy hệ thống tách riêng với môi trường sạch, nhận việc qua `events` có lease (02 §5).
- [x] Bộ test hiện có giữ xanh; test mới cho mỗi bảng và cho danh tính.

## Comments

### 2026-12-15 — agent (worktree `herdgate-teams`, branch `herdgate-teams`, base ebe50319)

Commits:
- f4fe4edb `tables.mjs`: `turns`, `messages`, `approvals`, `events` (UNIQUE kind, subject, epoch; leased), `artifacts`, `locks`, `lessons`, `team_decisions`, `notes`, plus `member_processes`. All are `CREATE TABLE IF NOT EXISTS`, and `user_version` stays 1. An older registry that has only `workers` opens unchanged and gains the tables. Small accessors: message moves are compare-and-set along §2.1, so `sent` never goes back to `queued`; an approval is pinned to the canonical hash of its action and stores only the hash of its code, with a 24 h expiry; an artifact is recorded once per (kind, ref); a lock expires and is re-entrant for its holder; lesson and note writes over their caps are refused. **Turns are written twice**: every Store write (add, observe, control save, recover, finishReturn) reads the row back and upserts `turnOf(worker)` at that `rev`, so an older revision never overwrites a newer turn. This is best effort, and `request` remains the source of truth. Mapping: cause `assign`, or `owner` for a turn typed in the pane, or `retry`; state `open/settled/interrupted/provider_error/uncertain`, plus `rejected` for `dispatch_rejected`; label from the first word of the reply (03 §3.1).
- 6dc36155 `driver.mjs`: `piDriver` and `driverOf(worker)`, where a record without `kind` is Pi. The controller now calls the driver for the launch arguments, the identification of its own agent (4 places), the proof before a prompt, pane-turn adoption, the outcome, prompt delivery with target confirmation, and the interrupt keys. The Herdr arguments are byte-identical.
- 4611b6c5 `identity.mjs`: `resolveCaller` is pure, and its process table is injected. It walks `/proc/<pid>/stat` up to the nearest recorded process (pid plus start time, so a reused pid matches nothing), falling back to the shell of that member's pane. Results: `member`, `owner` (init is reached and no agent was met), `refused` (the env contradicts the ancestry, or makes a claim it cannot prove), or `unknown` (an agent with no record such as `pi`/`claude`/`codex` is in the chain, or the walk broke off). It is never `owner` because the env is missing. Pids are recorded in `member_processes` from two sources: (1) at `session_start`, `pi-inbox.mjs` writes its own `process.pid`; a worker's conversation is recorded under the worker id, and any other Pi as `legacy:<session>`, the legacy lead, without its shell, because that shell can outlive Pi and become the owner's shell; (2) after `agent start`, the launch reads `herdr pane process-info` (foreground process plus `shell_pid`). This is best effort and never makes a launch fail. Herdr's snapshot carries no pid.
- a08749f1 `runner.mjs`: `spawnRunner` (detached, `stdio: ignore`, env without `HERDGATE_*`, `HERDR_*`, `HG_AGENTS_*`, `PI_SESSION*`, `PI_CODING_AGENT`); `runOnce` (lock `runner`); `drain` (leases each event and records the result; a failure gives the lease back, and the event is abandoned after 3 attempts). One job: `probe`.
- f9712fc5 typings for `Store` (`db`, `add`, `control`, `syncTurn`).
- `install.mjs` bundles `tables.mjs`, `driver.mjs`, `identity.mjs` and `runner.mjs`, each added in the commit that introduces it.

Deviations from the design:
- The pids, roles and `tokenHash` are in the `member_processes` table, not in `workers.body`. The legacy lead is not a `workers` row either. Reason: `ls`/`status`/`gc`/`reconcile` iterate over `workers`, and `publicWorker` prints the whole body under `--json`. Adding a row or a key there would change behaviour and the CLI output.
- `herdr agent start` has no option for passing env, so `HERDGATE_TOKEN` cannot reach a Pi yet. The driver's `launch()` returns `env: {}`. The cross-check works whenever a token is present; issuing the token (`issueToken`) still has to be wired into launch (for Claude, or through a wrapper).
- `AgentDriver` does not yet have `classifyError` (for Pi it lives inside `outcome`), `contextUse`, `safeWaitMs`, `installHooks` or `setModel`, because nothing calls them before steps 2–3. `turns(transcript, since)` is replaced by `outcome(proof)` plus `adoptTurn`, which is how Pi already splits turns. `report`/`trace`/`recall`/`forget` still read Pi JSONL directly.
- Identity is not yet used to grant permissions to any command (step 2).

Commands and results:
- `node --test test/agents-*.test.ts`: 270 tests, 268 pass, 0 fail, 2 skip (baseline 231/0/2; +37 new: core-tables 14, driver 5, identity 12, runner 6).
- `npx tsc -p tsconfig.json`: 278 errors (baseline 284; 0 in new files; the `Store` typings removed 6 old errors).
