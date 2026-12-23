# Environment variables

Every `HERDGATE_*`, `HERDVIEW_*` and `HERDR_*` name the code reads or sets, where, with the default
the code gives on the line that reads it, and what it is for. The names, the places and the defaults
are read from the code by `node scripts/env-doc.mjs`; the *what* is kept in
`scripts/env-descriptions.json`. A test (`test/env-doc.test.ts`) keeps this file equal to what they
say — a name the code reads and this file does not list fails `npm test`.

Where: **gate** `src/cloud`, **protocol** `src/protocol`, **host** the standalone host and the agent SDK,
**publisher** the publisher plugin, **agents** the Agents plugin, **mirror** the Mirror plugin, **herdview**
Herdview v2, **cli** `bin/`, **windows** the Windows installer and updater, **scripts**, **templates**,
**app-mod** the Herdr app mod, **pwa** `src/web`, **dev**, **experiments**. A name ending in `_` is a
prefix: the code builds the rest of the name at run time.

174 names: HERDGATE_* 129, HERDVIEW_* 24, HERDR_* 21.

## HERDGATE_*

| Name | Read in | Default | What |
| --- | --- | --- | --- |
| `HERDGATE_ACCOUNT_NAME` | gate | `owner` | The Gate's single account's display name (the one-account setup in `src/cloud/main.ts`). |
| `HERDGATE_ACCOUNT_TOKEN` | mirror, publisher, gate, host | — | The account's token: what the PWA is given once, and what signs the mirror and the publisher in as the account. |
| `HERDGATE_ACCOUNT_TOKEN_FILE` | gate, templates | — | A file holding the account token instead of the environment; one of the two is required. |
| `HERDGATE_AGENT_BINARY` | publisher, host, protocol | — | `off` refuses binary frames on the agent leg; otherwise `ssh.data` may ride binary frames when both hellos agree. |
| `HERDGATE_AGENT_CLI_STATE` | herdview | — | The directory of Herdview's `agent-cli.json` — what `herdgate agents` remembers — when no state directory is given. |
| `HERDGATE_AGENT_LOOPBACK_PORT` | host | — | A publisher's co-located mode: the port its agent reaches the Gate on, on this machine, instead of dialing out. |
| `HERDGATE_AGENTS_INBOX` | agents | — | The Agents plugin's result inbox, where a worker's reply is delivered to its caller. |
| `HERDGATE_ALLOW_ACT` | host | — | `1` makes the standalone host approve an `act` device by itself; by default it denies. |
| `HERDGATE_ARM_ACK_TIMEOUT_MS` | experiments | — | pi-spawn: how long to wait for the arm→prompt acknowledgement (ms). |
| `HERDGATE_BIND` | gate, templates | `127.0.0.1` | The Gate's HTTP bind address; loopback by default, published through a tunnel. |
| `HERDGATE_BRIDGE_BIND` | gate | — | The standalone SSH bridge's local bind address. |
| `HERDGATE_BRIDGE_PORT` | gate | `2299` | The standalone SSH bridge's local port. |
| `HERDGATE_BRIDGE_PUBLIC_HOST` | gate | — | The standalone SSH bridge: the host it advertises to phones in the PWA's SSH hint. |
| `HERDGATE_BRIDGE_PUBLIC_PORT` | gate | — | The standalone SSH bridge: the port the PWA's SSH hint shows, when a public host is set. |
| `HERDGATE_BRIDGE_TOKEN` | publisher, gate, host | — | The standalone SSH bridge's account token; the plugin deletes it from a child's environment. |
| `HERDGATE_DEVICE_KEYS` | gate, templates | — | `0` is the emergency off switch for device sign-in keys and pairing by phone; passwords and tokens carry on. |
| `HERDGATE_DIFF_REPO_DIR` | publisher | — | A test's override of the only directory a `diff.get` may read; anything else refuses. |
| `HERDGATE_EDGE_CERT` | dev | — | The edge simulator (`npm run edge`): its TLS certificate file. |
| `HERDGATE_EDGE_KEY` | dev | — | The edge simulator: its TLS key file. |
| `HERDGATE_ENABLE_PUSH` | gate, templates | `0` | `1` enables wake by web push (VAPID); off by default. |
| `HERDGATE_ENTRY` | agents, cli | — | Set by the `agents install --shim` launcher: the entry that started the Agents plugin. |
| `HERDGATE_GID` | templates | `1000` | The Compose template: the group id the Gate runs as. |
| `HERDGATE_HC_BIN` | publisher | — | The `herdr-core` binary the publisher is to use, when it is not on PATH. |
| `HERDGATE_HERDR_BIN` | herdview, publisher, host, windows | `herdr` | The `herdr` binary to spawn — publisher, standalone host, Windows; `herdr` on PATH by default. |
| `HERDGATE_HERDR_POLL_MS` | host | `5_000` | The standalone host: how often it asks Herdr for a snapshot (ms). |
| `HERDGATE_HERDR_SESSION` | cli, publisher | — | The SSH bridge: the Herdr session a phone's SSH lands in. |
| `HERDGATE_HOOK_DEPTH` | agents | — | The Agents plugin's git hooks: how many herdgate hooks are chained above this one — chained once, never deeper. |
| `HERDGATE_HOST_ADAPTER` | host | `herdr` | The standalone host: the adapter that answers devices; `herdr` by default. |
| `HERDGATE_HOST_ID` | herdview | — | Herdview: the host id, for tests and the fleet view, instead of `/etc/machine-id`. |
| `HERDGATE_HOST_NAME` | publisher, host | — | The name this machine is announced under — publisher and standalone host; the hostname by default. |
| `HERDGATE_HTTP_PORT` | templates | `8787` | The edge template: the Gate's plain-HTTP port the edge forwards to. |
| `HERDGATE_INSTALL_BIN` | windows | — | The Windows installer: the directory the `herdgate` command is placed in. |
| `HERDGATE_KEEPALIVE_MS` | publisher | `20000` | The publisher: how often it pings the Gate (ms); after three silent intervals it redials. |
| `HERDGATE_MEMBER` | agents | — | The Agents plugin: the team member the calling pane claims to be — cross-checked, never trusted alone. |
| `HERDGATE_MIRROR_GRACE_MS` | mirror | — | The Mirror: how long a mirror pane waits for its Herdr session (ms). |
| `HERDGATE_MIRROR_MS` | mirror | — | The Mirror: how often it refreshes the room (ms). |
| `HERDGATE_MIRROR_ROOM` | mirror | — | The Mirror: the room it mirrors (required). |
| `HERDGATE_MIRROR_SCOPE` | mirror | — | The Mirror: `act` to let typing into the mirrors; `read` by default. |
| `HERDGATE_MIRROR_SESSION` | mirror | — | The Mirror: the Herdr session its mirrors open in. |
| `HERDGATE_MIRROR_TOKEN` | mirror | — | The Mirror: the token it signs in with, instead of the account token. |
| `HERDGATE_MIRROR_TYPE` | mirror | — | The Mirror: `1` lets a device that holds `act` type into the mirrored panes. |
| `HERDGATE_MIRROR_URL` | mirror | — | The Mirror: the Gate's URL (required). |
| `HERDGATE_MOBILE_HC_BIN` | publisher | — | The `herdr-core` binary the Mobile TUI adapter is to use. |
| `HERDGATE_MOBILE_TUI_ACT_DEVICE` | host | — | The Mobile TUI publisher: the one device whose keystrokes are taken as `act` (its exact id). |
| `HERDGATE_MOBILE_TUI_DEVICE` | publisher | — | The publisher: turns the Mobile TUI adapter on for this device id. |
| `HERDGATE_MOBILE_TUI_SCOPE` | publisher | — | The publisher: the Mobile TUI adapter's scope, `read` or `act`. |
| `HERDGATE_NO_PI_SKILLS` | cli | — | `1` stops `herdgate pi-skills` — and a global install's postinstall — from syncing skills into the Pi profile. |
| `HERDGATE_NO_PUSH` | gate, templates | `0` | `1` overrides the push opt-in and disables the push endpoints. |
| `HERDGATE_NO_SKILLS` | cli | — | `1` skips the third-party agent skills sync (`herdgate skills`). |
| `HERDGATE_NO_SSH` | gate | — | `1` disables both of the Gate's SSH listeners, TCP and WSS. |
| `HERDGATE_NO_WEB` | gate | — | `1` disables the PWA: the Gate serves its API only. |
| `HERDGATE_PI_ARM_TTL_MS` | experiments | — | pi-spawn: how long an armed request waits for its prompt (ms). |
| `HERDGATE_PI_RECAP` | experiments | — | pi-worker: `1` makes every tick also look for a session whose reply settled without a receipt. |
| `HERDGATE_PI_RECAP_AFTER_MS` | experiments | — | pi-worker's recap: how long after a reply to look (ms). |
| `HERDGATE_PI_RECAP_MAX` | experiments | — | pi-worker's recap: the most sessions one tick re-examines. |
| `HERDGATE_PI_RECEIPT_BODY` | experiments, publisher | — | `0` keeps the receipt journal from archiving request bodies. |
| `HERDGATE_PI_RECEIPT_DIR` | experiments, publisher | — | Where the receipt journal lives; the unit sets it under the state directory. |
| `HERDGATE_PI_RECEIPTS` | experiments, publisher | — | `1` turns the publisher's receipt ops on (experimental). |
| `HERDGATE_PI_ROOT` | experiments | — | experiments: the Pi installation to use, instead of the one found. |
| `HERDGATE_PI_WORKER` | experiments, publisher, pwa | — | `1` turns the publisher's worker ops on (experimental; a pi-worker must drain the queue). |
| `HERDGATE_PI_WORKER_COMMANDS` | experiments | — | pi-worker: `1` also runs command jobs from the queue. |
| `HERDGATE_PI_WORKER_DIR` | experiments, publisher | — | Where the pi-worker queue lives. |
| `HERDGATE_PINNED_HOST` | dev | `gate.local` | The edge simulator: the Host header it presents to the Gate. |
| `HERDGATE_PORT` | gate, templates | `8787` | The Gate's HTTP port; `0` picks a free one. |
| `HERDGATE_PROBE_ROOT` | experiments | — | The Windows probe (experiments): the `plugin/server` directory it checks. |
| `HERDGATE_PROVISION` | host | — | The standalone host: `1` pairs through the device flow, prints the room token and exits. |
| `HERDGATE_PUBLIC_HOST` | gate, templates | — | The public hostname the Gate expects in every request's Host header; any other is answered 421. |
| `HERDGATE_PUBLIC_URL` | gate, templates | `null` | The Gate's public URL, shown in pairing codes and QR payloads. |
| `HERDGATE_PUBLISH_GUARD_MS` | publisher | `20000` | The publisher: the shortest interval between two full snapshots while busy (ms). |
| `HERDGATE_PUBLISH_MAX_MS` | publisher | `60000` | The publisher: the longest a snapshot may take before it is abandoned (ms). |
| `HERDGATE_PUBLISH_MS` | publisher | `30000` | The publisher: how often it publishes a view snapshot (ms); the home unit sets 5000. |
| `HERDGATE_PUBLISHER_CHILD` | cli, publisher | — | `1` marks the process as a publisher the babysitter started. |
| `HERDGATE_PUBLISHER_SUPERVISOR` | publisher | — | `1` makes `serve` run the babysitter that keeps a publisher child alive. |
| `HERDGATE_PUSH_BACKUPS` | scripts | — | gate-push: where the state backups are kept. |
| `HERDGATE_PUSH_CONFIG` | scripts | — | gate-push: its configuration file. |
| `HERDGATE_PUSH_KEY` | scripts | — | gate-push: the key a backup is encrypted with before it is pushed. |
| `HERDGATE_PUSH_STATE` | herdview | — | Herdview: where the push subscriptions are stored. |
| `HERDGATE_PUSH_SUB` | gate, templates | `mailto:owner@herdgate.invalid` | The VAPID `sub`: the contact a push service may reach the owner at. |
| `HERDGATE_QUOTA_URL_` | publisher | — | Prefix: `HERDGATE_QUOTA_URL_<source>` replaces the URL the provider quota is read from for that source. |
| `HERDGATE_REAL_IP_HEADER` | gate, templates | `CF-Connecting-IP` | With the trusted proxy: the header that carries the client's address. |
| `HERDGATE_RELEASE_RECORDS_DIR` | herdview | — | Herdview's release view: where `herdgate release record` keeps its records. |
| `HERDGATE_REQUIRE_E2E` | publisher | — | `1`: the publisher answers a device nothing in the clear before its Noise session is up - only the handshake and `ping` (the hello then says `e2e-required`). Unset or `0`: the clear is closed to a device only once its session exists. |
| `HERDGATE_ROOM_TOKEN` | app-mod, publisher, host | — | The host's room token, from pairing: what the publisher and the standalone host authenticate with. |
| `HERDGATE_SETTINGS` | publisher | — | The publisher panel's `settings.json`; a test points it elsewhere. |
| `HERDGATE_SNAPSHOT_FRESH_MS` | publisher | `2000` | The publisher: how long a snapshot is replayed for a `view` op instead of asking Herdr again (ms). |
| `HERDGATE_SSH_AUTH_DEBUG` | gate | — | `1` makes the Gate's SSH server log its authentication steps. |
| `HERDGATE_SSH_BIND` | gate | `127.0.0.1` | The SSH leg's bind address; loopback by default, `0.0.0.0` for a LAN. |
| `HERDGATE_SSH_HOST` | gate, templates | — | The hostname phones dial for SSH: a DNS-only name that reaches the tunnel. |
| `HERDGATE_SSH_KEY` | gate | — | The SSH leg's host key file; beside the state file by default. |
| `HERDGATE_SSH_PORT` | gate | `2222` | The SSH leg's port for phones; `0` picks a free one. |
| `HERDGATE_SSH_PUBLIC_PORT` | gate, templates | `2299` | The port an external TCP edge maps onto the SSH leg, as advertised to clients. |
| `HERDGATE_SSH_TUNNELS_PER_IP` | gate, templates | `6` | SSH-over-WSS: the tunnels one client may hold. |
| `HERDGATE_SSH_TUNNELS_TOTAL` | gate, templates | `64` | SSH-over-WSS: the tunnels in all. |
| `HERDGATE_STALL_MS` | gate, protocol, templates | — | How long a sink may make no progress while the Gate holds bytes for it before it is closed `stalled`. |
| `HERDGATE_STATE` | gate, templates | — | The Gate's state file — rooms, devices; without it the state lives in memory only. |
| `HERDGATE_STATE_DIR` | publisher | — | Moves the state directory the quota back-off file is kept in. |
| `HERDGATE_TARGET_PORT` | dev | `0` | The edge simulator: the Gate's plain-HTTP port it forwards to. |
| `HERDGATE_TCP_EDGE_BIND` | gate | `127.0.0.1` | The tokenless TCP edge's bind address. |
| `HERDGATE_TCP_EDGE_PER_IP` | gate | — | The TCP edge: the most connections one client address may hold. |
| `HERDGATE_TCP_EDGE_PORT` | gate | — | The TCP edge: the port it listens on. |
| `HERDGATE_TCP_EDGE_TOTAL` | gate | — | The TCP edge: the most connections in all. |
| `HERDGATE_TOKEN` | agents | — | The Agents plugin: the token the calling pane presents with its member claim; cross-checked against the plugin's own answer. |
| `HERDGATE_TRUSTED_PROXY` | gate, templates | `0` | `1` takes a reverse proxy's header as the client's address for the abuse limits. |
| `HERDGATE_TUI_EVENT_MS` | publisher | `1500` | The publisher's TUI backend: how often it polls for events (ms). |
| `HERDGATE_TUI_ONLY` | publisher | — | `1` makes the publisher serve the TUI adapter alone. |
| `HERDGATE_TUI_POLL_MS` | publisher | `1250` | The publisher's TUI backend: how often it polls the TUI server (ms). |
| `HERDGATE_TUI_RUN_ID` | publisher | — | A TUI-only publisher: the run id of the TUI session it belongs to. |
| `HERDGATE_TUI_START_TIMEOUT_MS` | publisher | `10000` | The publisher: how long a TUI server may take to come up (ms). |
| `HERDGATE_TUI_SUPERVISOR` | publisher | — | `1` marks the process as the TUI publisher's supervisor. |
| `HERDGATE_UID` | templates | `1000` | The Compose template: the user id the Gate runs as. |
| `HERDGATE_UPDATE_CHECKOUT` | windows | — | The Windows updater: the checkout to update from, instead of the one found. |
| `HERDGATE_UPDATE_INSTALLED` | windows | — | The Windows updater: the version to report as installed, instead of reading it. |
| `HERDGATE_UPDATE_LATEST` | windows | — | The Windows updater: the version to take as latest, instead of asking npm. |
| `HERDGATE_UPDATE_PACKAGE` | windows | — | The Windows updater: the package to update, instead of `@bom0792/herdgate`. |
| `HERDGATE_UPDATE_POLICY` | windows | — | The Windows updater: `auto` applies an update without asking, when the installed version allows that policy. |
| `HERDGATE_UPDATE_STATE_DIR` | windows | — | The Windows updater: where it keeps its state. |
| `HERDGATE_URL` | app-mod, publisher, gate, cli, host, templates | — | The Gate's URL — what a host, a publisher, the Mirror and the command dial. |
| `HERDGATE_VIEW_STATE` | herdview, host | — | `herdgate view`'s state directory, where its pairings are remembered. |
| `HERDGATE_WAKE_HEARTBEAT_STALE_MS` | publisher | — | The publisher's wake: a child's heartbeat older than this means it is gone (ms). |
| `HERDGATE_WAKE_LOCK_STALE_MS` | publisher | — | The publisher's wake: a lock older than this is taken as abandoned (ms). |
| `HERDGATE_WAKE_MAX_WAIT_MS` | publisher | — | The publisher's wake: the longest it waits for a revision to settle (ms). |
| `HERDGATE_WAKE_RETRY_MS` | publisher | — | The publisher's wake: how long between two tries (ms). |
| `HERDGATE_WAKE_SETTLE_MS` | publisher | — | The publisher's wake: the quiet wait before a WAKE is typed (ms). |
| `HERDGATE_WATCHDOG_BACKOFF_BASE_MS` | publisher | — | The publisher's watchdog: the base of its restart back-off (ms). |
| `HERDGATE_WATCHDOG_BOOT_TIMEOUT_MS` | publisher | — | The publisher's watchdog: how long a child may take to come up (ms). |
| `HERDGATE_WATCHDOG_MAX` | publisher | — | The publisher's watchdog: the most deaths it tolerates in one window. |
| `HERDGATE_WATCHDOG_POLL_MS` | publisher | — | The publisher's watchdog: how often it checks on the child (ms). |
| `HERDGATE_WATCHDOG_WINDOW_MS` | publisher | — | The publisher's watchdog: the window deaths are counted in (ms). |
| `HERDGATE_WEB_ROOT` | gate | `defaultWebRoot` | The directory of the PWA the Gate serves; `src/web` beside the Gate by default. |

## HERDVIEW_*

| Name | Read in | Default | What |
| --- | --- | --- | --- |
| `HERDVIEW_BACKENDS` | herdview | — | The Herdview bridge: the backends to start, comma-separated; both by default, empty for neither. |
| `HERDVIEW_DEV_ORIGIN` | herdview | — | The Herdview bridge under `--dev`: the origin the dev server may be reached from. |
| `HERDVIEW_DEVICE_STORE` | herdview, host | — | `0` turns the device store off: the bridge and the operator then remember no pairing. |
| `HERDVIEW_HERDR_BIN` | herdview, host | — | Herdview's `herdr` binary; HERDGATE_HERDR_BIN and HERDR_BIN_PATH are read after it. |
| `HERDVIEW_NODE` | herdview | — | `operator-run.sh`: the node binary to run the server with; else the one the share recorded. |
| `HERDVIEW_OPERATOR_DEV` | herdview | — | Refused when set: the operator window serves the production build only. |
| `HERDVIEW_OPERATOR_DIR` | herdview | — | The operator window's app directory — the built `.next/` and `public/`. |
| `HERDVIEW_OPERATOR_EXPIRES_AT` | herdview | — | The operator window's expiry, an RFC 3339 time; unset makes it resident. |
| `HERDVIEW_OPERATOR_ORIGIN` | herdview | — | The operator window's exact public origin: the tunnel's hostname. |
| `HERDVIEW_OPERATOR_PASSWORD_FILE` | herdview | — | The file that holds the operator window's password. |
| `HERDVIEW_OPERATOR_PORT` | herdview | — | The operator window's loopback port; never 7474, 7475 or 7847. |
| `HERDVIEW_OPERATOR_RESIDENT` | herdview | — | `1` makes the operator window resident: it does not expire. |
| `HERDVIEW_OPERATOR_SHARE` | herdview | — | `operator-run.sh`: the share directory it stages a build into. |
| `HERDVIEW_PUSH_SUBJECT` | herdview | — | Herdview: the VAPID subject for its push subscriptions. |
| `HERDVIEW_RPC_COUNT` | herdview | — | Herdview: `1` makes the bridge count the Herdr calls it makes. |
| `HERDVIEW_SCOPE` | herdview | — | The loopback bridge's scope, `read` or `act`; `act` by default, it being the user's own machine. |
| `HERDVIEW_TOKEN` | herdview | — | The loopback bridge: when set, a device's hello must carry it. |
| `HERDVIEW_V2_DIR` | host | — | Another `herdview_v2/` for `herdgate view` to serve. |
| `HERDVIEW_V2_EXPORT` | herdview | — | At build time: `1` exports the pages for the Gate — the other static build. |
| `HERDVIEW_V2_HOST` | herdview, host | — | The Herdview bridge's bind address. |
| `HERDVIEW_V2_PACKAGE` | herdview | — | At build time: `1` builds the npm package's static pages (`out-pkg/`). |
| `HERDVIEW_V2_PORT` | herdview, host | — | The Herdview bridge's port. |
| `HERDVIEW_V2_STATIC` | herdview, host | — | Set by `herdgate view`, or by an operator unit that runs from an npm install: the static build the packaged server (and the operator behind it) serves. It is stripped from an inherited environment. |
| `HERDVIEW_V2_VENDOR` | herdview | — | `operator-run.sh`: the vendored catalogs directory, when it is not `vendor/` under the checkout. |

## HERDR_*

| Name | Read in | Default | What |
| --- | --- | --- | --- |
| `HERDR_APP_HOME` | cli, publisher | — | The Herdr app's home — mods, layouts, keys; `~/.config/herdr-app` unless set. |
| `HERDR_BIN_PATH` | cli, experiments, herdview, agents, mirror, publisher, scripts | `herdr` | The `herdr` binary the plugins and herdgate spawn. |
| `HERDR_ENV` | experiments, agents | — | `1` tells a process it was started from a Herdr pane, so it may read its pane id. |
| `HERDR_HOME` | publisher | — | Herdr's home directory, as the Windows PowerShell discovery finds it. |
| `HERDR_NO_COLOR` | herdview | — | `1` tells Herdr to print no colour; Herdview sets it when it reads a pane. |
| `HERDR_PANE_ID` | experiments, agents | — | The Herdr pane a process was started from. |
| `HERDR_PLUGIN_ACTION_ID` | agents | — | Herdr: the id of the action that started this plugin process. |
| `HERDR_PLUGIN_CONFIG_DIR` | app-mod, cli, herdview, agents, mirror, publisher | — | Herdr: the plugin's configuration directory; `herdgate.env` lives there. |
| `HERDR_PLUGIN_CONTEXT_JSON` | agents | — | Herdr: the context of an invocation — workspace, pane, selection — as JSON. |
| `HERDR_PLUGIN_ENTRYPOINT_ID` | agents | — | Herdr: the id of the pane or entrypoint the plugin is shown in. |
| `HERDR_PLUGIN_EVENT` | agents, publisher | — | Herdr: the name of the event that woke the plugin. |
| `HERDR_PLUGIN_EVENT_JSON` | agents, publisher | — | Herdr: that event's payload, as JSON. |
| `HERDR_PLUGIN_ID` | app-mod, cli, herdview, agents, publisher | `dev.herdgate.host` | Herdr: the id of the plugin being run. |
| `HERDR_PLUGIN_STATE_DIR` | app-mod, cli, herdview, agents, publisher | — | Herdr: the plugin's state directory; `pairing.json` lives there. |
| `HERDR_RPC_COUNT` | herdview | — | Herdview: `1` makes the bridge count the Herdr calls it makes — the same switch as HERDVIEW_RPC_COUNT. |
| `HERDR_SDD_SESSIONS_ROOT` | experiments | — | Where the SDD sessions are read from; `~/.pi/agent/sessions` unless set. |
| `HERDR_SDD_SETTLE_POLL_MS` | experiments | — | experiments: how often an SDD session is polled for a settle (ms). |
| `HERDR_SESSION` | cli, herdview, publisher | — | Herdview: the Herdr session a bridge attaches to; the machines adapter strips it from a child's environment. |
| `HERDR_SHELL` | publisher | — | The shell a bridge may run a command in; none means none. |
| `HERDR_SOCKET_PATH` | cli, herdview, agents, scripts | — | Herdr's server socket. |
| `HERDR_WORKSPACE_ID` | agents | — | Herdr: the workspace the calling pane belongs to; needed before a worker is started. |

