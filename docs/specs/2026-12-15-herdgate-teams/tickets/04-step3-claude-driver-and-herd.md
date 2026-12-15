# 04 · step3-claude-driver-and-herd

**Status:** done · **Wave:** 04 · **Blocked by:** 03 · **Blocks:** 05

Bước 3: spike S1/S4/S6, driver Claude, MCP server herdgate, `/herd` và xác nhận đặc quyền (02 §3, §4.1).

## Acceptance

- [x] Ghi kết quả spike S1, S4, S6 vào 05 §5.
- [x] Driver Claude: `--session-id` mới, `--permission-mode dontAsk`, allowlist theo vai, `--setting-sources project,local` + `--settings`, hook `UserPromptSubmit` (/herd) và `PreToolUse` (snapshot trước lệnh git huỷ).
- [x] MCP server herdgate có các tool `herdgate_*`.
- [x] `approvals` với trạng thái pending/approved/executed/rejected/expired, mã xác nhận, hash hành động ghim.

## Comments

### 2026-12-15 — agent (worktree `herdgate-teams`, branch `herdgate-teams`)

Commits: `9f5ad31d` (S1/S4 in 05 §5), `fdeb0f57` (Claude driver), `7247c536` (approvals channel, `/herd`, owner path), `4dd13c26` (Claude hooks, MCP server, Pi `/herd` and tools), `2d70c57f` (controller wiring, install list), plus this ticket's close. S6 was already recorded under ticket 03 (b). Every path stays behind `teams.enabled`; Claude is only reachable as a team member (`--kind claude` on `lead` or a Lead's `handoff`).

What exists:
- **Driver** (`driver.mjs` `claudeDriver`, `claude-transcript.mjs`, `claude-member.mjs`): a new `--session-id` every launch (stored as `agentSession`), `--permission-mode dontAsk`, `--setting-sources project,local --settings <state>/claude/<member>/settings.json` (allow/deny per role from 02 §4.1, `autoMemoryEnabled:false`, both hooks), `--strict-mcp-config --mcp-config`, `--tools`, `--model` (provider prefix stripped), `--effort`, `--append-system-prompt-file <pack>`. Its checkout is pre-trusted in `~/.claude.json` unless a parent is trusted. turns/outcome, adopt, `labelOf`, `entries` (recall), `contextUse`, `safeWaitMs` 90 s, Esc. Report, recall, results and takeover read through `driver.locateTranscript`; `trace`, `model`, `restore`, `resume` refuse a Claude member (it is relaunched, never resumed).
- **Hooks** (`claude-hook.mjs`): `UserPromptSubmit` answers `/herd …` and blocks it; `PreToolUse` on Bash snapshots before destructive git (matcher moved to `snapshot.mjs`), keeps the reported context window, never blocks.
- **MCP** (`herdgate-mcp.mjs`): stdio JSON-RPC, 20 `herdgate_*` tools mapped onto `teamCommand`; schemas are closed (no identity field possible); the actor is the server's ancestry. Pi team members get the same table through `registerTool` (named in `--tools` for read-only roles), and `/herd` through `registerCommand` (answer in `ui.notify`, never a prompt).
- **`/herd`** (`herd.mjs`): reads run; everything else becomes an approval requested by `herd:<member>` — including privileged/create commands the member may not run itself (the owner runs them if confirmed); `approve`/`reject`/`approvals code` refused.
- **Approvals**: pending → approved → executed (result kept), rejected, expired (24 h, swept on read). `approvals code <id>` (owner only) issues a 6-character code (no 0/O/1/I) stored as sha256(code:actionHash), 10 min, one use; `/herd confirm <code>` executes as the owner with `decided_via code`; 5 wrong codes in an hour lock the code path. Lesson text pinning and `config set` validation hold (an invalid set now returns `ok:false` instead of throwing; nothing is queued).
- **Owner channel for herdview** (`team-context.mjs` `ownerCommand`, and `herdgate agents approvals|approve|reject|team` outside a pane with only `HERDR_SOCKET_PATH`): see the report surface below.

Deviations / interpretations:
- S4: Herdr notifications have no action, so channel 2 does not exist; herdview (button or code) and the owner's shell remain.
- The hook's block reason is in Claude's transcript (S1), so `/herd` output never carries a code; the typed code itself is in the transcript but is single-use and cleared.
- `[CHƯA KIỂM]` items need a real pane: prompt row format after `herdr agent prompt`, Herdr's `agent_session` for Claude, the interrupt row, the "stopped" signal (05 §5 S1).
- Claude usage per request (`report.usage`) is null; `contextUse` covers what step 4 needs.
- `ensureTrusted` does a read–modify–rename of `~/.claude.json`, which a running Claude also rewrites; a lost write only means the trust dialog shows once.

Surface for herdview (ticket 07): `ownerCommand(command, argv, { state })` from `<plugin_root>/server/team-context.mjs`, or the CLI: `herdgate agents approvals --json [--all]` → `{version:1, approvals:[{id, action:{command,args,options}, actionHash, requestedBy, state, decidedBy, decidedVia, createdAt, expiresAt, decidedAt, codeActive, codeExpiresAt, result}]}`; `approvals code <id> --json` → `{ok, approval, code, expiresAt}`; `approve|reject <id|8-char prefix>` (`decided_via herdview` through `ownerCommand`); `team --json` → board v1 (`team-board.d.mts`).

Tests: `test/agents-claude.test.ts`, `test/agents-herd.test.ts`, a Claude Lead/Peer launch in `test/agents-team-cli.test.ts`. Agents suite 399/0/2 (401 tests, baseline 372/0/2 with 1 cancelled); tsc 278 errors, as before.
