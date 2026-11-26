# Ovis fork: Usage vendor access behind a default-off operator setting

Status: proposal for critic review. Predecessors: `2026-11-26-ovis-full-fork.md` (P1 trust boundary),
`2026-11-26-ovis-f3-f5-delivery.md` (F3 cloud cut is on `main`, F4 ingress is live at `bom.phuongnb.io.vn`, role `watch`).

## Why

F3 removed the Ovis cloud plane, but the retained **Usage** feature still gives the hosted fork the abilities below,
exactly as upstream does, on the operator's machine (measured in F3 egress attribution: opening Usage on a machine with a
signed-in `gh` runs `gh auth status` / `gh auth token` and resolves `api.github.com`):

| surface (upstream file) | what it touches |
| --- | --- |
| `server/usage.ts` providers Claude, Codex, Cursor, GitHub Copilot, Grok, Antigravity, OpenCode | credential files under HOME/XDG (`~/.claude/.credentials.json`, `.claude.json`, Codex `auth.json`, `gh/hosts.yml`, `~/.grok/auth.json`, Cursor `state.vscdb`, OpenCode store), keychain (`security`, `secret-tool`, `launchctl`, `mkfifo`), CLIs (`gh auth status/token`, `agy`), vendor endpoints `api.anthropic.com`, `api.openai.com`, `chatgpt.com`, `api.github.com`, `claude.com`, `api2.cursor.sh`, `cli-chat-proxy.grok.com`, `auth.x.ai`, `*-cloudcode-pa.googleapis.com`, `opencode.ai`, `console.opencode.ai`, `auth.openai.com` |
| `server/usage-login.ts` routes `/api/usage/login`, `/login/prompt`, `/login/code`, `/login/cancel` | sign-in flows to those vendors started from the browser through the server |
| `server/usage-account-list.ts` `/api/usage/accounts` | lists, hides and restores accounts by reading the same credentials |
| `server/cliproxy.ts`, `server/cliproxy-routes.ts` `/api/cliproxy`, `/api/cliproxy/login`, `/api/cliproxy/callback` | a local CLIProxyAPI "Hub" (default `http://localhost:8317`, management key) whose vendor usage is read and whose vendor OAuth sign-ins are started from Usage |

The operator approved: **vendor access of Usage is locked unless the operator turns it on**. The lock is a property of the
host deployment, not of a browser session: a remote client must never be able to switch it on.

## Setting

- Herdgate: `HERDGATE_FRONTEND_USAGE_VENDORS` = `off` (default when unset) | `on`. Any other value, empty included, is a
  configuration error that refuses to start the frontend (same class as the other `HERDGATE_FRONTEND_*` validations).
- `on` makes the Herdgate supervisor put `HERDGATE_FORK_USAGE_VENDORS=1` into the Ovis child env itself. `off` never
  puts it there, and the child env passthrough list (`CHILD_ENV`) does not carry `HERDGATE_FORK_*`: a stray
  `HERDGATE_FORK_USAGE_VENDORS=1` in the manager's own environment changes nothing.
- Ovis fork server: `forkProfile()` latches, once at boot, `usageVendors: "locked"` unless the child env holds exactly
  `HERDGATE_FORK_USAGE_VENDORS=1`; then `usageVendors: "unlocked"`. Unset, empty, `0`, `true`, `yes` are all locked.
  The pristine lane (`OVIS_FORK_TESTS_PRISTINE=1`) ignores the marker and never sets it.
- `herdgate frontend status --json` gains `usage_vendors: "off" | "on"`. The unit template comment names the setting.
  There is no UI toggle in this change (it would need persisted operator state and a drive-gated API; recorded as deferred).

## Server behavior, fork lane

**Locked** (`usageVendors: "locked"`):

1. `createServer` constructs `UsageService` with **no providers** and without the Hub report hook. Nothing can be
   probed: no credential file is opened, no keychain helper or CLI is spawned, no vendor endpoint is fetched. Recorded
   usage of other tools (pi/omp/gjc journals) is attached to providers upstream, so it is not listed while locked; this is
   a known limitation, not a defect.
2. `GET /api/usage[?refresh=1]` → `200` `{ server_time, providers: [], vendors: "locked" }`. `UsageReport` gains the
   optional field `vendors?: "locked"` in `shared/usage.ts` (additive; the pristine lane never sends it).
3. `/api/usage/accounts` accepts only `POST` (restore) and `DELETE` (remove) upstream; locked, both →
   `403 { error: { code: "usage_vendors_locked", message } }` before the body is read. Other methods keep the upstream `405`.
4. `/api/usage/login`, `/login/prompt`, `/login/code`, `/login/cancel`, every method → the same `403 usage_vendors_locked`
   before the body is read or any flow is started.
5. `/api/cliproxy`, `/api/cliproxy/login`, `/api/cliproxy/callback`, every method → the same `403 usage_vendors_locked`;
   the Hub client is never constructed with a configuration and never connects to `127.0.0.1:8317`.
6. `GET/POST /api/usage/statusline` is unchanged: it reports or installs a local status line and touches no vendor.
7. Every refusal carries `Cache-Control: no-store`. The refusal is decided inside the fork lane's server, not only at the
   Herdgate proxy: the loopback proxy context and any future caller get the same answer.
8. Boot is silent: no DNS lookup, no connect, no child process from the Usage surface (measured).

**Unlocked** (`usageVendors: "unlocked"`): the fork behaves exactly as upstream for every route above; the report has no
`vendors` field. Unlocked does not re-enable anything F3 removed (account, devices, relay, portal, telemetry, push,
updates, access stay `410`).

**Pristine lane**: byte-for-byte the pinned upstream behavior; `vendors` is never set.

## App behavior, fork build only

The lock is runtime state, so the app learns it from the report, never from a build-time flag:

- Where Usage meters or the "No accounts yet." hint would render (`UsageMeters`, `AgentsSettings` usage section), a
  locked report renders one note: "Vendor usage is locked on this host. Herdgate reads no AI subscription sign-in and
  calls no provider unless the operator turns it on." Translations in the existing locale files (`ja`, `zh`, `ko`).
- While locked, the sign-in entry points (add account, local login, sign-in dialog, Hub connect, SetupGuide sign-in)
  are not rendered, and the app sends no request to `/api/usage/login*`, no `POST`/`DELETE` to `/api/usage/accounts`
  and none to `/api/cliproxy*`. A request that the app itself issues to one of those while locked is a defect (it must
  not lean on the server's 403).
- An unlocked report renders the upstream UI unchanged.
- The pristine build is unchanged: no fork code path runs without `__HERDGATE_FORK__`.

## Patch hygiene

- New patch `frontend/patches/0007-herdgate-fork-usage-vendors.patch` on top of `0006`; the series still reverse-applies
  to pin `fe3058a3` with zero difference; `DIST-MANIFEST.sha256` (pristine) is unchanged; `FORK-DIST-MANIFEST.sha256`
  and the build id are rebuilt offline (`--unshare-net`).
- Upstream tests are not edited to pass. Fork-only tests live next to the code with the fork-lane opt-in used by F3.
- Herdgate tests cover the setting in `test/frontend-fork-profile.test.ts` (or a sibling file): default, `on`, invalid,
  no passthrough, `status --json`.

## Acceptance (controller measures on a clean tree; agent "PASS" is not a verdict)

| # | state | measurement | expected |
| --- | --- | --- | --- |
| E1 | locked | `GET /api/usage`, `GET /api/usage?refresh=1` | `200`, `providers: []`, `vendors: "locked"`, no `missing_commands` |
| E2 | locked | 4 login routes × GET/POST/DELETE (Claude/Codex/Antigravity bodies) | `403 usage_vendors_locked`, `no-store`, no flow started |
| E3 | locked | `/api/usage/accounts` POST / DELETE / GET | `403 usage_vendors_locked` / `403` / upstream `405` |
| E4 | locked | `/api/cliproxy` GET/PUT/DELETE, `/login` GET/POST/DELETE, `/callback` POST | `403 usage_vendors_locked`; 0 connect to 8317 |
| E5 | locked | `/api/usage/statusline` GET | unchanged `200` state |
| E6 | locked | offline netns + strace, canary credential files in HOME/XDG (`gh/hosts.yml`, `.claude/.credentials.json`, `.claude.json`, Codex `auth.json`, `.grok/auth.json`) and PATH shims `gh`, `agy`, `secret-tool`, `security`, `launchctl` that touch a marker; drive E1–E5 and open Usage in Chrome on the fork build | 0 canary opened, 0 shim executed, 0 `connect` AF_INET/AF_INET6, 0 DNS |
| E7 | unlocked | fork server unit test with an injected `UsageContext` (as upstream tests do) | providers listed, `vendors` absent, login route reaches the flow with a fake |
| E8 | pristine | `OVIS_FORK_TESTS_PRISTINE=1` | no `vendors`, upstream behavior |
| E9 | app | Chrome on the fork build against a locked server, then an unlocked one | lock note shown / 0 locked-surface requests; unlocked shows the upstream controls |
| E10 | Herdgate | config parsing, child env, `status --json` | default `off` without the marker; `on` → `HERDGATE_FORK_USAGE_VENDORS=1`; stray manager env not passed; invalid → refuse; `usage_vendors` in status |
| E11 | build | patch series, manifests, three build lanes | as in Patch hygiene; `--fork --check`, `--check`, `--reference --check` all match |
| E12 | suites | full Herdgate suite; upstream fork-lane unit suite on a clean tree | no new failure versus baseline (515 pass / 10 skip; 27572 pass / 167 fail / 388 skip) |

Evidence: `experiments/ovis-fork/evidence/f4b-usage-vendors.json`, counts/booleans/enums only, no credential content.

## Rollout (operator, after merge and full suite)

1. Build a new pinned runtime from the merged commit (clean export), rebuild the fork dist offline, `--fork --check`.
2. Point `herdgate-frontend.service.d/10-pinned.conf` at the new runtime; no `HERDGATE_FRONTEND_USAGE_VENDORS` → locked.
3. Restart the unit; on loopback: `/herdgate/health` ready, `/api/usage` → `vendors: "locked"`; `status --json` → `usage_vendors: "off"`.
4. Rollback: point the drop-in back at the previous runtime dir and restart.

## Out of scope (recorded)

- A UI toggle (deferred, see Setting).
- Recorded usage of other tools while locked (known limitation).
- `/api/usage/statusline` (local only).
- Anything F3 already removed.
