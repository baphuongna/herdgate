# Ovis fork: Usage vendor access behind a default-off operator setting

Status: v1.3 after critic rounds 1–3 (`critic-f4b`). Predecessors: `2026-11-26-ovis-full-fork.md` (P1 trust boundary),
`2026-11-26-ovis-f3-f5-delivery.md` (F3 cloud cut is on `main`; F4 ingress is live at `bom.phuongnb.io.vn`, role `watch`).

## Why

F3 removed the Ovis cloud plane, but the retained **Usage** feature still gives the hosted fork the abilities below,
exactly as upstream does, on the operator's machine (measured in F3 egress attribution: opening Usage on a machine with a
signed-in `gh` runs `gh auth status` / `gh auth token` and resolves `api.github.com`):

| surface (upstream file) | what it touches |
| --- | --- |
| `server/usage.ts` providers Claude, Codex, Cursor, GitHub Copilot, Grok, Antigravity, OpenCode | credential files under HOME/XDG (`~/.claude/.credentials.json`, `.claude.json`, Codex `auth.json`, `gh/hosts.yml`, `~/.grok/auth.json`, Cursor `state.vscdb`, OpenCode store and `auth.json`, Antigravity token file), keychain (`security`, `secret-tool`, `launchctl`, `mkfifo`), CLIs (`gh auth status/token`, `agy`), vendor endpoints `api.anthropic.com`, `api.openai.com`, `chatgpt.com`, `api.github.com`, `claude.com`, `api2.cursor.sh`, `cli-chat-proxy.grok.com`, `auth.x.ai`, `*-cloudcode-pa.googleapis.com`, `opencode.ai`, `console.opencode.ai`, `auth.openai.com` |
| `server/usage-login.ts` routes `/api/usage/login`, `/login/prompt`, `/login/code`, `/login/cancel` | sign-in flows to those vendors started from the browser through the server |
| `server/usage-account-list.ts` `/api/usage/accounts` (`POST` restore, `DELETE` remove) | hides and restores accounts by reading the same credentials |
| `server/cliproxy.ts`, `server/cliproxy-routes.ts` `/api/cliproxy`, `/api/cliproxy/login`, `/api/cliproxy/callback` | a local CLIProxyAPI "Hub" (default `http://localhost:8317`) whose saved configuration holds a management key (`cliproxy.json` in the state dir, read in the constructor), whose vendor usage is read and whose vendor OAuth sign-ins are started from Usage |

The operator approved: **vendor access of Usage is locked unless the operator turns it on**. The lock is a property of the
host deployment, not of a browser session: a remote client must never be able to switch it on.

## Setting

- Herdgate: `HERDGATE_FRONTEND_USAGE_VENDORS` = `off` (default when unset) | `on`. Any other value, empty included, is a
  configuration error that refuses to start the frontend (same class as the other `HERDGATE_FRONTEND_*` validations).
- `on` makes the Herdgate supervisor put `HERDGATE_FORK_USAGE_VENDORS=1` into the Ovis child env itself. `off` never
  puts it there. The child env passthrough list (`CHILD_ENV`) does not carry `HERDGATE_FORK_*`: a stray
  `HERDGATE_FORK_USAGE_VENDORS=1` in the manager's own environment changes nothing.
- Ovis fork server, `forkProfile()` latches once at boot: marker absent → `usageVendors: "locked"`; marker exactly
  `1` → `"unlocked"`; marker present with any other value → **refuse to start** (same rule as the fork marker
  `HERDGATE_FORK=ovis-local-only`). The browser cannot change the latched value. The pristine lane
  (`OVIS_FORK_TESTS_PRISTINE=1`) ignores the marker and never sets it.
- `herdgate frontend status --json` gains `usage_vendors: "off" | "on"`, taken from the **running service's** latched
  configuration (a `stopped` reply carries no value). The unit template comment names the setting.
- There is no UI toggle in this change (it would need persisted operator state and a drive-gated API; deferred).

## Server behavior, fork lane

**Locked** (`usageVendors: "locked"`):

1. *No injectable bypass.* `forkEntry()` rejects `options.usage`, `options.usageLogin` and `options.cliProxy` with a
   `ForkRefusal` before anything is constructed, exactly as it rejects `CLOUD_OPTIONS` today.
2. *No providers, no probing.* `createServer` constructs `UsageService` with **no providers** and without the Hub report
   hook. No credential file is opened, no keychain helper or CLI is spawned, no vendor endpoint is fetched. Recorded
   usage of other tools (pi/omp/gjc journals) is attached to providers upstream, so it is not listed while locked; this is
   a known limitation, not a defect. `usage.report()` called outside HTTP (`server/index.ts` when a preference changes)
   therefore also probes nothing.
3. *No Hub client, no login service.* The real `CLIProxyService` (which reads `cliproxy.json` in its constructor) and the
   real `UsageLoginService` are **not constructed**. The fork supplies inert typed implementations for every retained
   caller (`index.ts` hidden-account wiring, `createCore`, dispatch): `absentCliProxy` and `absentUsageLogin`, in the
   style of the existing `absent*` surfaces in `server/fork.ts`. Every retained member is inventoried, including
   persistence, pane-ended and shutdown calls: harmless typed results where a lifecycle call needs one, a throw on any
   forbidden operation. `UsageAccountList` keeps its own state file only. Boot, pane events, preference changes and
   shutdown are exercised with the inert surfaces.
4. *Route guard.* In `server/dispatch.ts`, fork lane only, a single guard refuses the locked surface for **every method,
   including `HEAD` and `OPTIONS`**: `/api/usage/login`, `/api/usage/login/prompt`, `/api/usage/login/code`,
   `/api/usage/login/cancel`, `/api/usage/accounts`, `/api/cliproxy`, `/api/cliproxy/login`, `/api/cliproxy/callback`.
   Precedence: `nonCanonicalPath` → `404` first (as for retired routes); then this guard → `403`
   `{ error: { code: "usage_vendors_locked", message } }` with `Cache-Control: no-store`; only then the existing
   origin, role and auth checks for whatever is not locked. At the fork server the answer is therefore the same for
   every caller. Through the Herdgate proxy the proxy's own refusals come first, as today: an unauthenticated public
   request or an invalid origin is refused by the proxy and never reaches the fork server; an authenticated caller of
   either role with a valid origin gets the guard's `403`. The guard lives in the fork server, not only in the Herdgate
   proxy: the loopback proxy context and any future caller get the same answer.
5. *Unchanged:* `GET /api/usage[?refresh=1]` → `200` `{ server_time, providers: [], vendors: "locked" }` with
   `Cache-Control: no-store`; `UsageReport` gains the optional field `vendors?: "locked"` in `shared/usage.ts`
   (additive; the pristine lane never sends it). `GET`/`POST /api/usage/statusline` stays upstream: it reports or
   installs a local status line, which modifies Claude's local configuration and can later run the previously configured
   status command when Claude runs; it initiates no vendor request itself.
6. *Boot and runtime are silent*: no DNS lookup, no connect, no child process from the Usage surface (measured).

**Unlocked** (`usageVendors: "unlocked"`): upstream behavior for every route and service above, including injection of
test doubles through `options.usage`, `options.usageLogin`, `options.cliProxy` as upstream tests do; the report has no
`vendors` field. Unlocked re-enables nothing F3 removed: account, devices, relay, portal, telemetry, push, updates,
access stay `410`.

**Pristine lane**: byte-for-byte the pinned upstream behavior; `vendors` is never set, no fork string ships.

## App behavior, fork build only

The lock is runtime state, so the app must learn it at runtime and must not guess:

- New fork-only endpoint in the fork lane: `GET /api/herdgate/fork` → `200`
  `{ fork: "herdgate", usage_vendors: "locked" | "unlocked" }`, `Cache-Control: no-store`. It is readable by every
  authenticated caller (both roles), changes nothing, and exists only in the fork lane.
- `src/lib/fork.ts` gains a capability store fed by that endpoint (through `apiFetch`, `no-store`):
  `unknown` (not yet answered, failed, or an older server answering `404`) | `locked` | `unlocked`. A missing
  capability is **unknown, never unlocked**. On connection loss or a server identity change (the supervisor may have
  restarted the server under an open page with another latched value) the store becomes `unknown` at once, stale
  in-flight answers are discarded, and the capability is fetched again before any vendor control or request is allowed.
- Rules while the capability is not `unlocked` (`unknown` or `locked`): no vendor sign-in control is rendered (add
  account, local login, sign-in dialog, Hub connect/edit/remove, SetupGuide vendor sign-in step); no mount effect or
  dialog sends `/api/cliproxy*` (today `AgentsSettings` asks Hub status on mount), `/api/usage/login*`, or
  `POST`/`DELETE /api/usage/accounts`; retries and cleanup requests are gated the same way. A request the app itself
  issues to the locked surface in that state is a defect (it must not lean on the server's `403`).
- When `locked`: where Usage meters or the "No accounts yet." hint would render (`UsageMeters`, the `AgentsSettings`
  usage section), one note replaces them: "Vendor usage is locked on this host. The Usage feature does not read
  subscription sign-ins or call usage providers unless the operator turns it on." That exact scoped claim is translated
  in the four UI languages of `src/lib/i18n.ts` (`en`, `ja`, `zh`, `ko`), keeping the dictionary completeness,
  placeholder and partition tests green. When `unknown`: nothing of the vendor surface is rendered.
- When `unlocked`: the upstream UI unchanged.
- The pristine build is unchanged: no fork code path runs without `__HERDGATE_FORK__`.

## Patch hygiene

- New patch `frontend/patches/0007-herdgate-fork-usage-vendors.patch` on top of `0006`; the series still reverse-applies
  to pin `fe3058a3` with zero difference; pristine `DIST-MANIFEST.sha256` is unchanged and the pristine build output
  contains no fork marker string; `PATCHED-DIST-MANIFEST.sha256` (vendor lane) and `FORK-DIST-MANIFEST.sha256` and the
  build id are regenerated offline (`--unshare-net`) and verified by `--check`, `--reference --check`, `--fork --check`.
- Upstream tests are not edited to pass. Fork-only tests live next to the code with the fork-lane opt-in used by F3.
- Herdgate tests cover the setting in `test/frontend-fork-profile.test.ts` (or a sibling file): default, `on`, invalid,
  no passthrough, `status --json`.

## Acceptance (controller measures on a clean tree; an agent's "PASS" is not a verdict)

| # | state | measurement | expected |
| --- | --- | --- | --- |
| E1 | locked | `GET /api/usage`, `GET /api/usage?refresh=1`; `GET /api/usage/statusline` and `POST` (install and remove, fixture HOME) | report `200`, `providers: []`, `vendors: "locked"`, `no-store`, no `missing_commands`; statusline upstream codes, 0 vendor attempts |
| E2 | locked | 8 locked paths × GET/POST/DELETE (JSON code asserted) and × HEAD (status and `no-store` asserted, no body) and × OPTIONS, asked directly of the fork server (fixture, signed proxy header), and through the Herdgate proxy as authenticated loopback `drive` and as authenticated public-context `watch` with a valid origin; non-canonical spellings; an unauthenticated public request and an invalid-origin request to the same paths | `403 usage_vendors_locked` + `no-store` for every method at the fork server and for every authenticated proxy caller; non-canonical → `404`; unauthenticated / invalid-origin keep today's proxy refusals and never reach the fork server; `/api/usage/accounts` GET → upstream `405` with `Allow` when unlocked only |
| E3 | locked | injected `options.usage` / `usageLogin` / `cliProxy` in the fork lane | refuses to start (`ForkRefusal`) |
| E4 | locked | trace (strace) of the fork server process and its descendants from boot through E1–E2 and the app opening Usage, in an offline netns, with canary credentials for every provider (`gh/hosts.yml`, `.claude.json`, `.claude/.credentials.json`, Codex `auth.json`, `.grok/auth.json`, Cursor `state.vscdb`, OpenCode store and `auth.json`, Antigravity token) and a canary `cliproxy.json` with a fake management key in the state dir, and PATH shims `gh`, `agy`, `secret-tool`, `security`, `launchctl`, `mkfifo` that touch a marker | 0 canary open attempts (failed included), 0 shim executed, 0 `connect` to anything but the enumerated fixture loopback listeners, 0 DNS; scope, duration and counts recorded |
| E5 | locked | preference flip `showUsage` / `usageHidden` through the API (drives `usage.report()` outside HTTP) | no vendor attempt; report still locked |
| E6 | unlocked | real fork construction with disposable HOME/XDG files holding fake sign-ins and injected `UsageContext` doubles (fake fetch and commands, never real credentials) for both the usage service and the separately constructed login service; `/api/usage`, `/api/usage/login` for each supported provider, `/api/cliproxy` against a fixture Hub | providers listed, `vendors` absent, fake fetch/commands called as upstream; F3-retired routes still `410` |
| E7 | pristine | `OVIS_FORK_TESTS_PRISTINE=1` | no `vendors`, no `/api/herdgate/fork`, upstream behavior; pristine build contains no fork string |
| E8 | app | Chrome on the fork build: (a) capability delayed, (b) endpoint fails, (c) `404` (older server), (d) `locked`, (e) `unlocked`, (f) `unlocked` then a server restart as `locked` with a dialog and a request in flight (the deliberately initiated request is recorded and allowed); each with Usage open, Settings → Accounts open, SetupGuide open. Two independent counters: fork-build invocations of the locked surface recorded at `apiFetch` entry before any client guard, and CDP page/worker requests. The audit is self-tested: one locally blocked invocation and one server-blocked request must each fail it | a–d: no vendor control rendered and both counters `0`; f: at the capability transition to `unknown` both counters are snapshotted, and from then through locked-state stabilization zero **new** locked-surface invocations or CDP requests, including dialog cleanup and retries, the old request's late result is discarded and controls stay absent; d: scoped lock note; e: upstream controls and requests as upstream; note text matches all four locales; `GET /api/herdgate/fork` answered for both roles and directly |
| E9 | Herdgate | config parsing, child env, `status --json` | default `off` and no marker in the child env; `on` → exactly `HERDGATE_FORK_USAGE_VENDORS=1`; stray manager env not passed; invalid → refuse; `usage_vendors` reported by the running service, absent when stopped |
| E10 | build | patch series, manifests, three lanes | as in Patch hygiene |
| E11 | suites | full Herdgate suite; upstream fork-lane unit suite on a clean tree | no new failure versus baseline (515 pass / 10 skip; 27572 pass / 167 fail / 388 skip) |

Evidence: `experiments/ovis-fork/evidence/f4b-usage-vendors.json`, counts/booleans/enums only, no credential content.

## Rollout (operator, after merge and full suite)

1. Build a new pinned runtime from the merged commit (clean export), rebuild the fork dist offline, `--fork --check`.
2. Point `herdgate-frontend.service.d/10-pinned.conf` at the new runtime; no `HERDGATE_FRONTEND_USAGE_VENDORS` → locked.
3. Restart the unit; on loopback: `/herdgate/health` ready, `/api/herdgate/fork` → `locked`, `/api/usage` → `vendors: "locked"`;
   `status --json` → `usage_vendors: "off"`.
4. Rollback restores the previous runtime **and with it the previous Usage behavior, which has no lock** (the fork then
   reads vendor sign-ins and calls vendors as upstream does when Usage is opened). Disclose that before rolling back and
   verify the resulting state (`/api/herdgate/fork` → `404`).

## Out of scope (recorded)

- A UI toggle (deferred, see Setting).
- Recorded usage of other tools while locked (known limitation).
- Anything F3 already removed.
