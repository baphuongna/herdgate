# Herdview — the web terminal for Herdr

Herdview is a PWA that drives [Herdr](https://herdr.dev) from any browser or phone: the tabs, panes and
sessions of a Herdr TUI server (`tui` backend) and the machines and terminals of a herd-core runtime
(`hc` backend), through one small bridge that speaks Herdr's own socket APIs. It is the web client of
the `herdgate` package and lives in this directory; the cloud relay, the publisher and the device PWA
of the gate are documented in the [repository README](../README.md).

```
browser / phone (PWA) ──HTTPS/WSS──▶ Herdview bridge ──NDJSON over socket──▶ Herdr TUI server (herdr 0.9.5+)
                                   (adapter → core →       └──────────────▶ herd-core 0.1.21+
                                    server/bridge.ts)      same core as the cloud host, loopback or Gate link
```

## What it is for

- **Use Herdr where it is, from anywhere.** No inbound port on the machine: the bridge binds loopback
  and you reach it over an SSH tunnel, a Cloudflare Tunnel, or the herdgate cloud.
- **A real terminal, not a screenshot.** Each pane mirrors the TUI's text grid (xterm) and, when you
  focus it, can take the pane over with Herdr's native render stream and PTY lease — same keys, same
  resize, mouse and scroll, on desktop and phone.
- **The workbench around the terminal**: tabs and splits, a workspace Explorer with files and Git, the
  machine list, the agents fleet, a command palette — in Vietnamese or English, sized for a 390 px phone
  and a 1440 px desktop alike.
- **Installable**: add it to the home screen or dock; the shell is cached and comes back offline.

## Three ways to reach it

| Way | Who can open it | Access | Setup |
|---|---|---|---|
| **Local — `herdgate view`** | processes on your own machine (loopback, no token by design) | full (`act`) | checkout build, one command (below) |
| **Operator window** — `https://herdview.phuongnb.io.vn/` (or your own hostname) | whoever has the operator password, for at most 2 hours | full (`act`), limited to the methods on the operator's allow-list | `npm run deploy`, a Cloudflare Tunnel and a systemd user unit — see [DEPLOY.md](../DEPLOY.md) |
| **Cloud (Gate)** | devices paired into your room | `read` at once; `act` after the host approves the device | any herdgate host publisher — the Herdr plugin's publisher (answers Herdview in its room; `HERDGATE_HERDVIEW=0` turns it off) or the standalone host with `HERDGATE_HOST_ADAPTER=herdview` (its default `herdr` adapter is metadata-only) — then pair from the connection dialog — [README Quickstart](../README.md#quickstart) |

## Features

**Workbench (terminals).** One Herdr tab per workbench tab; split a pane in any direction with the
split chooser and drag the dividers. Every pane shows its state in words (idle, agent,
running, needs you, re-checking, done) and a one-line decision card when a native terminal is available: *mirror* is the TUI's text grid as
Herdr renders it, *native* leases the PTY so the terminal follows your frame — observe keeps the TUI's
own size, control resizes it. Per pane: the ⋯ menu (Viewport, History, Re-read pane, Keyboard, Show/Hide
prompt bar, Open session…), find bar, copy pane ID, rename, close; a failing split offers Retry; the
composer sends one chip = one input event; quick replies and notification words come from the dictionary.

**Several hosts at once.** The local bridge and every paired host are connected together, each on its
own session. The header's host card lists them (status dot, "Needs you" count); picking one moves the
Workbench to it — its tree, its tab, its pane — with no reconnect and nothing closed. The Explorer shows
every host's tree with the host on screen marked; a pane of another host opens beside the primary one
from the split chooser; the Agents board is the fleet's — every host's agent rows on one board, each
card naming its host, with a host switch for one host's board (a card of the fleet's board opens that
host's own board on the card); the Machines view has one row and one connection line per host. A host
is called by its own name (the Gate room's), remembered when pairing. A host that has kept trying for
45 seconds without answering reads offline while it keeps trying, and comes back by itself. Without a
local bridge (a phone) the first host to come online takes the screen; each host keeps its own
device-local marks and drafts.

**Insights › Trends.** Five tabs: Overview, Activity, **Trends**, Notes, Lab. Trends reads the host's own
`metric.series` (one read per tab mount, period change or "Read again" — no polling) and shows, over 7/30/90
days in your browser's time zone, a day-by-day table for Verify and for Release plus a summary per metric.
The table is the source of truth: a measured `0` prints `0`, an incomplete source prints `≥ n`, and a day the
source never covered prints `–`, never a zero. Pane reads only the session's current snapshot and compares
the views you have watched in this session.

**Insights › Milestones.** The host's milestone wire, newest first: requests, verdicts, verify runs and each
release step, 50 at a time (`milestone.list`). One read per action — opening the tab, "Load more" with the
source's own cursor, and "Read again" back at page one — and the group filter only narrows the rows already
loaded. Picking a row opens the sheet of that row alone: a release opens its checklist, a request opens its
report by that request's own two ids, and a row that does not carry its id says so instead of opening a
neighbour. Offline the wire stays on screen, with the time it was read.

**Explorer.** The session's workspaces, tabs and panes as a tree, with the branch's worktrees; open a
folder to browse its files (`fs.list`), its branches, changes and history (`git.*`), and open a terminal
there.

**Machines.** Every Herdr, fleet and gate the runtimes report (`machine.list`), with health, version,
panes summary, connect/disconnect, and the pairing dialog for a Gate. Below the roster, a section of
its own lists the **Herdr TUI's saved SSH machines** (`herdr machine list` — a separate list from the
herdr-core fleet): Herdr's own reachability and the copyable `herdr --machine <label>` command. Listed
only: opening a terminal there stays in Herdr TUI (see `adapter/herdr-machines.ts` for the measured
reason: ~1 s per `herdr --machine` call even on Herdr's shared SSH connection). The section never
silently disappears: it says so while the bridge connects or while the Herdr TUI backend is offline.

**Agents.** The workers `herdgate agents` started (`agents.list`, read every 5 s) as a tree per pane
and space; selecting one opens its detail — model and thinking profile, state, phase, the attention
flags. Read-only here; control stays with the `herdgate agents` CLI.

**Catalog.** The vendored [TavrixUI](vendor/tavrix/UPSTREAM.md) catalog (269 items, 216 with a live
preview built from source; its 51 whole-page screens and 2 captured-demo blocks are shown as source) plus the source-only registries — shadcn/ui, 21st.dev, Aceternity UI, Magic UI,
Cult UI, Animate UI, Motion Primitives, React Bits and a Libraries.dev link list — with search, filter by
"used in the app", and the source of every item. TavrixUI's `access: free | pro` flag is provenance only: the
catalog shows no access mark and does not filter by it (TavrixUI's own site badges every item "Free").

**Settings.** Language (Tiếng Việt / English), theme and colour style (TavrixUI's neutral tokens or
Herdview amber), density, notifications, machines and connection, keyboard — terminal chords the
browser does not own, refused when it does — and quick replies. Diagnostics and a setup guide are one
menu away.

**Phone.** A 390×740 layout of its own: the pane's actions live in a "Pane tools" slot, the composer is
a door you open, the key bar and toasts stack above the keyboard, touch targets are 44 px.

**PWA.** Install from the browser and run as a window. The worker precaches the shell listed in
`shell.json` on cacheable origins. An authenticated share uses the same worker, but serves the
app `no-store` so offline storage cannot outlive the session.

## Install

Requirements: Node.js 22+, and on the machine Herdr runs: `herdr` 0.9.5 or newer (TUI server) and/or
`herd-core` 0.1.21 or newer. The bridge finds their sockets by each runtime's own rules
(`adapter/discovery.ts`): `HERDR_SOCKET_PATH` / `~/.config/herdr/sessions/<session>/herdr.sock`,
`HC_SOCKET` / the `socket` key of herd-core's config / its runtime directory; on Windows the named pipes.

### From this checkout

```sh
npm ci --ignore-scripts            # repo root: the herdgate package
npm --prefix herdview ci            # Herdview's own dependencies
npm --prefix herdview run build     # the Herdview app → herdview/dist

node bin/herdgate.mjs view          # foreground, port 7474, opens the browser
```

`herdgate view` serves the built app and the bridge on `http://127.0.0.1:7474/` with full access — it
drives the Herdr that is already running on this machine, so there is no pairing and no read-only mode:

```
usage: herdgate view [--no-open] [--port <0..65535>] [--foreground|--background]
       herdgate view status | stop | log
```

`--background` detaches (the launcher returns once the server listens); `status` confirms the running
instance by its own id before reporting; `stop` asks that instance to exit through a file in its private
state directory (`$XDG_STATE_HOME/herdgate/view`, `LOCALAPPDATA` on Windows) and never signals a PID it
read from disk; `log` shows the lifecycle of the last run. `--port 0` picks a temporary port (tests);
the default 7474 is fixed on purpose — it is the PWA's origin. The web build is served from
`herdview/dist`: after pulling new code, run the build again before `view`.

**Live terminals need the Herdr TUI executable.** A Herdr pane you focus is Herdr's own render stream,
and the focus leases the PTY size (the terminal follows your frame, the cursor is the pane's own) through
`herdr terminal session …` run beside the session's client socket. `view` looks for it in this order:
`HERDVIEW_HERDR_BIN`, `HERDGATE_HERDR_BIN`, then on Windows `%LOCALAPPDATA%\HerdrPilot\v*\herdr.exe`
(newest first — where the Windows TUI publisher looks) and `herdr.exe` on PATH, elsewhere `herdr` on PATH.
The second line it prints says what it found — `Herdr: <path> (live terminals)`, or `Herdr: not found —
panes are mirrors …` with the variable to set — and `herdgate view status` repeats it. Without the
executable every pane is the polled mirror: readable and typable, but set at a small size to fit the whole
grid, never resized on focus. That is what `herdgate view` 0.16.1 looked like on a machine where `herdr`
is not on PATH (found on Windows, 2026-12-04; 0.16.2 fixed the lookup). The operator unit sets
`HERDVIEW_HERDR_BIN` for the same reason (`DEPLOY.md`, operator window).

For development: `npm --prefix herdview run dev` (Vite) or `npm --prefix herdview start` (build + the
plain bridge `server/main.ts`, `HERDVIEW_PORT`, default 7474).

### From the npm package

Starting with Herdgate 0.16.1, the npm package includes the built web app and bridge:

```sh
npx --yes @bom0792/herdgate@latest view
```

On Windows, for a per-user command, run `npx --yes @bom0792/herdgate@latest install`, then open a
new PowerShell and run `herdgate view`. Use Node 22+ and a running Herdr session (desktop app or
`herdr` on PATH) and/or herd-core. Catalog live previews are bundled; Catalog **Source** requires a
checkout build.

### Share the same app over HTTPS

```sh
npm --prefix herdview run deploy -- --expiry 2h
```

Stages the normal Herdview build in `~/.local/share/herdview-operator/dist`, records the window
length, checkout and Node to use, restarts the authenticated listener and verifies the URL against
the build. The Cloudflare Tunnel points to that listener, not to the passwordless loopback port.
After login it is the full local app, not a different edition; only the share ends after at most two
hours. Setup and the read-only probe: [DEPLOY.md — Share the local Herdview over HTTPS](../DEPLOY.md#share-the-local-herdview-over-https-act-up-to-2-h).

## Use

Desktop: click a tab or pane to focus it; the ⋯ button on a pane header opens its tools;
Explorer, Machines, Agents, Catalog and Settings are the views in the side navigation.

The composer at the bottom writes to the focused pane — Enter sends, Shift+Enter adds a line — and the
palette searches commands, views and saved machines; terminal chords and the rest of the keyboard are
configured in Settings → Keyboard.

Phone: open the public URL (or the local one while on the same machine), install it from the browser
menu, and use the pane's **Pane tools** ⋯ for actions and **Show prompt bar** to open the composer; the
key bar sits above the keyboard.

## Security model

- **Scopes.** `read` observes; `act` also sends input, resizes, renames, splits, writes files and Git.
  The bridge tells every client its scope in the `hello` frame and answers `act_required` for a write
  under `read`. The cloud host grants `read` to a paired device and `act` only after the host approves.
- **HTTPS share.** Password login with a `Secure`/`HttpOnly`/`SameSite=Strict` cookie, exact-origin
  checks for the session and WebSocket, same-origin scripts, and a two-hour ceiling. The gate
  controls who reaches the app; after login, the bridge and RPC checks are the same as local
  `act`. Share only with someone you trust with the host's shell. This does not stop or restrict
  `herdgate view`.
- **Local `view`.** Loopback only, no token: any process of your user can open it. That is the design —
  it is the same trust as your shell — not an oversight.
- **Remembered pairings (from 0.16.7).** A pairing is remembered on the machine that serves the page
  (`herdgate view`, the operator window), not only in the browser that made it: `<state
  dir>/devices.json`, mode `0600`, at most 64 devices, never logged; the browser keeps no copy. Every
  page that machine serves boots those hosts and offers their Forget. On the HTTPS share that means
  whoever signs in can use the remembered pairings — `act` on those rooms — without pairing: the same
  trust as the share itself. `HERDVIEW_DEVICE_STORE=0` keeps pairings per browser instead (static
  hosting always does).
- **Vendor code.** `vendor/tavrix` is a byte-for-byte image of cavaldos/TavrixUI `main` at `7a8b511` (re-pinned
  2026-12-10 with `node vendor/tools/fetch-tavrix.mjs`). TavrixUI calls itself "free for everyone": the 75 items
  its manifest flags `free` are packaged for shadcn with the MIT notice; the other 194 are local demos whose
  file headers carry the same notice. It ships no root licence — see `vendor/tavrix/UPSTREAM.md`.

## Layout

```
adapter/     core.ts (one RPC surface for both backends), tui-backend.ts, hc-backend.ts, discovery.ts,
             tui-terminal.ts (native render stream + PTY lease), pacer.ts, git*/fs/subagents.ts
server/      bridge.ts (HTTP + WebSocket bridge, scopes, loopback/Gate), static.ts (assets, CSP),
             operator.ts (password, cookie, allow-list, window), main.ts / operator-main.ts
src/         the React app: components/{terminal,workbench,workbench-ops,explorer,machines,agents,
             catalog,kit,settings,pane-tools,…}, lib/client (session, attach, roster, prefs),
             lib/i18n.ts (vi + en), styles/
public/      manifest, service worker, offline.html, icons
vendor/      TavrixUI image + the source-only registries; never edited, changes go to the build layer
scripts/     catalog-vite.ts (previews, hoisted styles), verify.mjs (suite runner), deploy.mjs
test/        unit tests (node:test) and the Firefox suites under test/ui/
```

## Verify

```sh
npm --prefix herdview test                      # unit tests (two need a live herd-core)
node herdview/scripts/verify.mjs --out /tmp/hv  # 28 Firefox suites: build, run, report.md
node herdview/scripts/verify.mjs --real --only terminal-real,terminal-native,terminal-pi --out /tmp/hv
                                                # the three suites against a disposable Herdr session:
                                                # needs herdr, herd-core and a Pi TUI release (found
                                                # automatically; HV_HERDR_BIN / HV_PI_TUI_DIST override)
```

The runner builds the web, operator and kit apps, runs each suite in headless Firefox, writes
`report.json`/`report.md` with a hash, and — with `--real` — starts and stops a fixture Herdr session
of its own under `/tmp/hv-real.*`, never touching yours. Conventions for agents working here:
[AGENTS.md](AGENTS.md); the design record and measurements:
[docs/specs/2026-12-01-herdview-ux-blueprint.md](../docs/specs/2026-12-01-herdview-ux-blueprint.md).
