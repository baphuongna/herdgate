# Ovis upstream source

- Repository: https://github.com/devswha/ovis
- Commit: `fe3058a39947f73fdcca3ef50aaacb55dc5f326b`
- Commit date: `2026-11-26T11:49:40+09:00`
- Version: `0.5.9`
- License: [MIT](LICENSE)
- Excluded: `docs/`, `.github/`, `app/`
- Herdgate patches: `frontend/patches/0001-herdgate-access.patch`, `frontend/patches/0002-herdgate-fork-server.patch`, `frontend/patches/0003-herdgate-fork-app.patch`, `frontend/patches/0004-herdgate-fork-app-review.patch`, `frontend/patches/0005-herdgate-fork-seen-shutdown-env.patch`, `frontend/patches/0006-herdgate-fork-review-round-2.patch`, `frontend/patches/0007-herdgate-fork-usage-vendors.patch`, `frontend/patches/0008-herdgate-web-identity.patch`, `frontend/patches/0009-herdgate-herdr-machine-tree.patch`, `frontend/patches/0010-herdgate-native-geometry.patch`

Generated with `scripts/frontend/vendor-import.sh` using `git archive` from the
local bare mirror. [SOURCE-MANIFEST.txt](SOURCE-MANIFEST.txt) hashes the unpatched
image after the following renames, so upstream ignore rules do not apply in Herdgate.

| Upstream path | Image path | SHA-256 of the original |
| --- | --- | --- |
| `.gitignore` | `.gitignore.upstream` | `237c980e2507fe671d7fb5ad6b46e734d9370274f1aa84eab5bd1ea40216d150` |
| `crates/acp-keeper/.gitignore` | `crates/acp-keeper/.gitignore.upstream` | `306fd52e74fca6746e12acc750f232de15e71da917756a1270d74c91f5eb7368` |
| `crates/ovis-tui/.gitignore` | `crates/ovis-tui/.gitignore.upstream` | `f722ddd9da7ac5cae5a4b9a93ecd0fa8b2c4b3021e24975b73836b5c57222c58` |
| `crates/pty-sidecar/.gitignore` | `crates/pty-sidecar/.gitignore.upstream` | `306fd52e74fca6746e12acc750f232de15e71da917756a1270d74c91f5eb7368` |

## Build expectations

The fork lane brands the shell and PWA as **Herdgate**, emits the upstream
`OVIS-LICENSE.txt`, and reuses the Gate PWA artwork from `src/web/icons/`. It
retains manifest identity, app storage and worker protocol. The upstream build
stays Ovis. See `docs/specs/2026-11-27-herdgate-web-identity.md`.
The fork draws a machine tree with saved Herdr catalog rows from the Herdgate
proxy. Those rows are display-only; the active Ovis roster remains local-only.
See `docs/specs/2026-11-27-herdgate-herdr-machine-tree.md`.

Patch 0010 uses Ovis's existing ANSI mirror for Herdgate Web panes. The native
Herdr client owns pane geometry; viewing or resizing a browser viewport never
claims Herdr's exclusive terminal attachment. Drive still sends text and keys
through the existing authorized RPC path. Standalone Ovis is unchanged.

`frontend/DIST-MANIFEST.sha256` records the SHA-256 of every file in the
pristine dist. Keep it for the reference build; a patched image uses the separate
`frontend/PATCHED-DIST-MANIFEST.sha256`. `$T/ovis-build.git` is disposable
Git metadata, not source: delete it when no build is running and the next build
will recreate it from the mirror.

## Typecheck baseline

This image keeps `relay/` and `site/` for imports by upstream tests. Upstream
typecheck passes on the full pin. With `app/` excluded there are four measured
diagnostics from missing `app/electron` imports in `scripts/plugin.ts`,
`src/components/UpdateControls.test.tsx`, `server/herdr-core/install.test.ts`
and `server/updater-plugin-binary.test.ts`. Run the upstream typecheck in a
disposable tree: it emits vendor declarations.

## Re-pin and patch

Update the local bare mirror and the pin in `scripts/frontend/ovis-common.sh`.
Preserve the old image before re-importing: the importer will not overwrite a
non-identical tree. Keep the generated manifest for the pristine image. Record
any Herdgate changes as `frontend/patches/000N-*.patch` (outside this image),
apply them with `git apply --3way` from the repository root. Replace `none.`
in the patch list above with comma-separated, backtick-quoted repo-relative patch
paths in application order. List the affected paths (relative to `frontend/ovis`,
one per line) in `frontend/PATCHED-FILES.txt`. Review and re-run vendor and build checks
on each re-pin. Do not put Herdgate patches in Ovis's own `patches/` directory.

### Patch 0001: Herdgate access

`0001-herdgate-access.patch` is `git diff HEAD` of the paths in
`frontend/PATCHED-FILES.txt`, taken with the build cache's Git metadata
(`GIT_DIR=$T/ovis-build.git GIT_WORK_TREE=frontend/ovis`), so its base is the pin.
It lets the server recognize Herdgate's proxy. The supervisor creates a unique `0600`
handoff file per spawn in its `0700` state directory and passes only its path in
`HERDGATE_PROXY_SECRET_FILE`. `server/access.ts` validates the file, unlinks it and
loads exactly 64 hex characters into memory once at startup. A configured invalid
handoff aborts startup; without a handoff, standalone access is unchanged. The
supervisor removes any remaining file on readiness or teardown. The server believes
`x-herdgate-proxy` (compared in constant time) together with `x-herdgate-access:
drive|watch` from a loopback peer only; `decideAccess`
grants that before every credential of Ovis's own, `server/dispatch.ts` asks for it,
and `shared/access.ts` adds `herdgate` to `AccessVia`. Four files outside that list
are forced by upstream checks: `src/components/DevicesPanel.tsx` (`VIA` is a
`Record<AccessVia, string>`: the typecheck fails without `herdgate`) and
`src/lib/i18n/devices.{ko,ja,zh}.ts` (`src/lib/i18n.test.ts` requires every `VIA`
label in each dictionary). Upstream's typecheck of the patched image shows the four
baseline diagnostics above and nothing else.

### Patch 0002: Herdgate's local-only profile (F3)

`0002-herdgate-fork-server.patch` stacks on 0001 (its base is the pin with 0001 applied)
and touches `server/fork.ts` (new), `server/fork-alerts.ts` (new), `server/index.ts`,
`server/dispatch.ts`, `server/static.ts`, `server/core/status.ts` and `server/machines.ts`.
Spec: `docs/specs/2026-11-26-ovis-f3-f5-delivery.md` F3.

- **Profile, fail closed** (`server/fork.ts`): `forkProfile` is the one decision rule,
  asked once by `serve()` (before anything is spawned or read) and by `createServer()`
  (before the state dir is resolved). `HERDGATE_FORK=ovis-local-only` is the fork; an
  empty or other marker is refused (one message, exit 1); no marker is upstream
  behavior only with `OVIS_FORK_TESTS_PRISTINE=1` (the labeled reference lane), and
  refused otherwise. The answer is latched: the environment is read on the first call
  alone, so a marker cleared or set mid-run changes nothing. Under the profile
  `createServer` refuses any cloud or remote-PC option (`forkEntry`). The module has
  no value imports (types only), so it loads under Node's strip-only TypeScript too.
- **Absent services** (`server/fork.ts`): the relay, device store, join notices,
  tailnet nodes, account mailbox/holds/introductions/catch-up and the herdr-profile
  roster state are not constructed. Their places hold a Proxy over the class's own
  prototype with a `Pick`-typed surface (every signature is the class's; `instanceof`
  holds; no cast): the readers dispatch, health and the core ask on every request
  answer "none"/"off", and any other member throws `RemovedInHerdgate`. No file is
  read or written, no timer, helper or socket exists. `index.ts` also skips, under the
  profile, the account pin/removal reads, Step 2, the safety log/journal/removals
  evidence, the LAN HTTPS listener, the bridge registration, the Tailscale identity
  source (`tailscale` CLI never asked), the legacy state-dir move, the SSH sweep, the
  updater, telemetry and Portal.
- **Alerts** (`server/fork-alerts.ts`): `createPushService` does not run (no VAPID
  key, no subscription, no endpoint). The status hub builds `createWebhookAlerts`
  instead: the same alert logic (waits, call-off on a status change, mute list,
  in-use rule, moves, gone/closed) driving the opt-in alert webhook alone
  (`createAlertWebhook`, kept: a local destination with no device in it). Every web
  push member throws `RemovedInHerdgate`; `onAlertDelivered: telemetry.tally` is gone.
- **Machines** (`server/machines.ts`): `MachineManager` takes `remote: false` and an
  injected `profileState`; under the profile no saved remote PC, remote-PC setting or
  roster state file is read, and nothing reconnects. The local alias is kept.
- **Removal guard** (`server/dispatch.ts` → `removedRoute`): under the profile, before
  upstream auth/dispatch/workers, retired routes answer `410
  {"error":{"code":"removed_in_herdgate",…}}` with `Cache-Control: no-store`, every
  method. Retired: `/api/{auth,account,devices,relay,portal,telemetry,push,updates,access}`
  and children, `/api/herdr/update`, `/api/runtime/move{,/stop,/stop-all,/install}`,
  `/api/machines/{tailnet,address,ssh-candidates,relay,setup,settings,install,update-all,runtime}`,
  remote machine routes `/api/machines/<id>/…` (not `events`, `local`), and `/callback`.
  Order: `/api/machines/local/<retired>` → upstream's same-origin and `x-herdr-machine`
  checks (403), then 410; non-canonical `/api/` spellings → upstream's `not_found`
  before any 410; retained and unknown routes are untouched. The measured matrix is
  `test/frontend-fork-profile.test.ts` (both proxy roles).
- **Shell** (`server/static.ts`): under the profile `accountShell` injects no
  `ovis-pc-account-service` meta and the CSP's `connect-src` is `'self'` alone, even if
  `OVIS_ACCOUNT_SERVICE_URL` is set.

The supervisor names the profile (`src/frontend/config.ts` childEnv: `HERDGATE_FORK`),
never the browser or a request header; a supervisor environment carrying another
marker is not believed.

### Patch 0003: the fork's app bundle (F3)

`0003-herdgate-fork-app.patch` stacks on 0001 and 0002 (its base is the pin with both
applied) and touches `src/lib/fork.ts` (new), `src/theme-regional.ts` (new),
`src/main.tsx`, `src/App.tsx`, `src/lib/api-request-id.ts`, `src/lib/useRelay.ts`,
`src/lib/push.ts`, `src/lib/usageCounters.ts`, `src/components/SettingsDialog.tsx`,
`src/components/MachineSidebar.tsx`, `src/theme-bootstrap.ts`,
`scripts/theme-bootstrap-build.ts`, `public/sw.js` and `vite.config.ts`.
Spec: `docs/specs/2026-11-26-ovis-f3-f5-delivery.md` F3 item 4.

- **A build-time flag, never a runtime one** (`vite.config.ts`): `HERDGATE_FORK_BUILD=1`
  in the build environment (set by `scripts/frontend/build-frontend.sh --fork` alone)
  defines `__HERDGATE_FORK__` as `true`; the pristine build defines it `false`.
  `src/lib/fork.ts` binds it once (`HERDGATE_FORK`); no request, header, saved record or
  server build turns it on. The pristine bundle takes none of the branches below.
- **Entrypoints unchanged, planes excluded** (`src/main.tsx`): the app still mounts
  `App` from `src/App.tsx`. The hosted relay shell (`lib/relay/boot.ts`) and the account
  sign-in return (`lib/account/ownWindow.ts`, `components/SignInReturn.tsx`) are
  dynamic imports behind the flag, spelled `/callback` exactly as `ownWindow.ts` does.
  The return is captured synchronously at module load (`lib/account/signInReturn.ts`,
  dependency-free: `takeReturn(location, history)` reads and strips the `return` and
  `state` parameters of `/callback` before the first render, so no later code sees them
  in the address bar), and the lazy modules import only the captured value.
- **The one browser boundary** (`src/lib/api-request-id.ts` → `retiredRefusal`):
  `apiFetch` refuses a retired path before any request leaves the page, with the
  server's own shape (410 `removed_in_herdgate`, `Cache-Control: no-store`), so the
  caller's `errorFrom` makes the `ApiError` every hook already handles. A retired
  request attempted by remaining code is a defect of the bundle: it is logged once per
  path (`console.error`, "still asked for it"), never accepted as a result. The
  inventory is the server's (`server/fork.ts`), including the local alias
  `/api/machines/local/<retired>`; nothing else changes for any other path, and `fetch`
  is never replaced.
- **Hook and mount boundaries** (measured in Chrome: `scripts/frontend/f3-browser.mjs`):
  `useRelay` does not poll; `useUpdates`, the herdr self-update, the usage counters
  (`COUNTS_ON && !HERDGATE_FORK`: nothing counted, kept, asked or told), the telemetry
  notice and controls, `useSetupGuide` and `useOtherDevice` (device lists), the own
  window (`useOwnJoins`, `useTailnetNodes`, `useListAdd`), `SidebarAccountPcs` (even
  under a saved sign-in) and `pushSupported()` (no web push, whatever a saved
  subscription says) are off. Settings draws this PC and its machines with the local
  access facts alone: no account, relay, devices, pairing, add-a-connection,
  remote-PC settings (`/api/machines/settings`), runtime move, hosted update or
  telemetry controls. Other Settings pages are as upstream.
- **Boot script** (`src/theme-bootstrap.ts`, `src/theme-regional.ts`,
  `scripts/theme-bootstrap-build.ts`): the regional-relay redirect moved to its own
  module, taken by one import line; the pristine boot script is byte-identical to the
  pin's, and the fork's build takes that module as empty (a Bun `onLoad` on the module,
  not the entry), so it holds no regional table and calls no other origin.
- **Worker** (`public/sw.js`): one marker line, `const HERDGATE_FORK = false;`, is
  rewritten to `true` by the fork build (`swForkBuild`, after the build's own stamping).
  Under the flag no `push` or `pushsubscriptionchange` handler is registered, the
  `notificationclick` answer path and its `/api/telemetry` call are not taken, and a
  `message` handler answers `{type:"sw-identity", build:"herdgate-fork", version: BUILD}`
  on the port the asker transferred (to the asker alone). `skipWaiting()` on install and
  `clients.claim()` on activate are upstream's, kept.
- **Upgrade boundary** (`forkWorkerGate` in `src/lib/fork.ts`): under the flag the page
  mounts nothing and opens no socket until the worker that controls it answers the
  handshake through a `MessageChannel` of the page's own; the bound is 15 s, and the
  failure state is the app's load-failed view with a reload action (never the app under
  another worker). Measured: 2.4 s from navigation to fork control over an installed
  upstream worker.
- **Review round 1** (`0004-herdgate-fork-app-review.patch`, stacking on 0003; spec F3
  item 4, review findings BLOCK1, BLOCK2, SHOULD2):
  - **Fail closed without a container**: with no service worker container (a plain http
    LAN address, an insecure context) the gate does not open. The page shows the
    load-failed view with the reason ("needs a secure context (HTTPS or localhost) with
    service-worker support") and a reload action, and asks nothing.
  - **One build id, one computation** (as revised by patch 0006): the page's build id is
    the worker's `BUILD`, from the one computation `buildId` runs (file names and, since
    0006, the fork worker's own bytes), written into one `<meta>` of `index.html` and read
    by the page at module load (`servedBuildId`). The gate accepts a reply only when
    `version` is that id (another build's worker is refused: it never settles the gate,
    which waits for a new controller and times out otherwise), and only while
    `container.controller` is the worker it asked (a reply from a worker that lost control
    meanwhile is discarded and the new controller is asked). A shell without the meta is
    `unstamped`: fail closed.
  - The sign-in return capture above (`SHOULD2`), with `ownWindow`/`SignInReturn`
    still lazy imports: the audit counts the chunks `SignInReturn-*.js`, `boot-*.js`
    and `shell-*.js` requested by the fork page (zero).
- **What is not claimed**: statically imported components stay in the bundle (bytes);
  what the spec asks at hook and mount boundaries is that they never run, which the
  audit measures as zero retired requests and zero defect lines on mount, every
  Settings page, 30 s of use, a warm reload, a server restart and the upgrade.

### Patch 0006: review round 2 (F3)

`0006-herdgate-fork-review-round-2.patch` stacks on 0001–0005 and touches
`scripts/build-id.ts` (new), `scripts/service-worker-build.ts`, `scripts/fork-build.ts`
(new), `vite.config.ts`, `src/lib/fork.ts`, `src/main.tsx` and `server/fork.ts`.

- **The build id covers the worker** (`scripts/build-id.ts`): `buildId(fileNames,
  workerSource?)` hashes the fork worker's own bytes after the file names —
  `public/sw.js` with its marker rewritten, its two stamped lines left as the source
  holds them (the id must not be a function of itself). Measured: one byte added to
  `public/sw.js` moves the id (`a0cf1d324c62` → `b8125c43149d`) with `assets/`
  byte-identical. The app build passes nothing (upstream's computation, its test
  unchanged).
- **The id rides in `index.html`, never in a chunk** (`scripts/fork-build.ts`): a
  content-named chunk cannot carry the id and be named after it in one build — the
  entry is imported by six lazy chunks, so renaming it would cascade through names
  the id is a function of. `index.html` is the one served file not named after its
  contents, and the worker's navigation handler fetches it from the network first
  (`public/sw.js`), so no page ever carries a stale id from a cached chunk. The plugin
  runs after `vite:build-html` (`enforce: "post"`), stamps one `<meta
  name="herdgate-fork-build">` after `<head>`, and in `writeBundle` rewrites the
  worker's marker and checks its `BUILD` against the page's (the build fails on
  disagreement). `serviceWorkerBuild(shell, workerSource?)` hands the worker's bytes to
  its own `BUILD` computation under the fork mode alone.
- **The hosted relay shell is retired whole** (`server/fork.ts` `hostedShellPath`):
  `/s`, `/s/`, a scope root `/s/<id>/` and everything under it (`~render`, the relay's
  `~<target>` resources, the shell's assets, worker and API) answer 410
  `removed_in_herdgate`, `no-store`, every method, before the static shell. Measured on
  the pristine build first (booted and asked by `test/frontend-fork-profile.test.ts`):
  52 shape/method pairs answer the app shell, 200 HTML — that fall-through was the
  defect. A spelling that is no route (a child's trailing slash, an empty segment, an
  encoded separator) is 404 `not_found` first, as under `/api/`; the prefix root and a
  scope root keep their own slash. `//s/…` is not under the prefix: the proxy's answer
  for a leading empty segment (`400 invalid_target`) stands.

### Patch 0005: the upstream bridge test's environment (test-only)

`0005-herdgate-fork-seen-shutdown-env.patch` touches `server/seen-shutdown.test.ts`
alone: its subprocess (the bridge entry, `server/remote-entry.ts`) is given
`OVIS_FORK_TESTS_PRISTINE=1`, the labeled pristine test lane, so the upstream test
runs its own entry in the pristine lane under the fork image (2/2 measured, isolated
HOME). The fork lane refuses that entry's options (`bridgeOnly`, `profile: "machine"`):
measured in `test/frontend-fork-profile.test.ts`, both lanes, and the entry under the
marker starts no bridge. No other upstream expectation is changed.

Tests: `test/main-fork.test.ts` (unit and source contracts; a fork dist when
`HERDGATE_FRONTEND_TEST_FORK_DIST` is set), `test/frontend-fork-profile.test.ts` (the
server side, both proxy roles, the bridge entry's refusal), `scripts/frontend/f3-browser.mjs`
(the Chrome audit, both roles, the upgrade boundary and an insecure origin).

