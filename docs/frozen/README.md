> **FROZEN after 0.24.17.** Historical remote distribution only. See the root README for current packages.

# herdgate

**A cloud relay hub: host agents and devices meet behind one gate.**

```
Herdr (herdr.dev) ──local── herdgate agent ──WSS──▶ cloud gate ◀──WSS── browser/PWA
                             owns host policy       Cloudflare Tunnel

Both remote connections are outbound; the cloud gateway binds loopback.
```

- **One gate, three identities** — accounts (people), rooms (hosts), devices (browsers). Hosts pair by a
  GitHub-style device flow; devices pair into a room; `act` scope needs the host's own approval.
- **Separate payload and SSH channels** — the relay routes application frames without interpreting their
  contents, and the payload channel supports Noise_XX between device and host. SSH terminates at the Gate;
  it is not client-to-publisher Noise E2E.
- **No inbound ports on publishers** — they dial out over WSS. Use a public HTTPS Gate for desktop TUI
  connections. For Herdr Mobile on cellular, a [tokenless TCP edge](DEPLOY.md#deploy-the-tokenless-tcp-edge-on-a-vps)
  can forward SSH to the Gate without VPN, without storing room or owner credentials on the VPS.

## Status

| Client | What it connects to | What it can do |
|---|---|---|
| **Herdview v2** (Next.js, `herdview_v2/`; served from a checkout, or from the static build the npm package carries) | The Herdr TUI server through the v2 bridge — loopback (`herdgate view`, port 7475), an operator window behind a Cloudflare Tunnel, or the Gate | The full terminal: text mirror or native PTY, input, splits, files and Git, machines, the agents fleet; Vietnamese and English |
| Browser/PWA (device side, `src/web/`) | Herdgate publisher over HTTPS/WSS | View Herdr metadata and read pane snapshots; no terminal input |
| Sign-in key + pairing by phone (PWA, `src/web/devicekey.js`) | The Gate's device routes, signed by a key the browser made (WebCrypto, kept in IndexedDB) | Sign in without the owner token; pair a new browser by typing, on an `act` phone, the code it shows; the owner sees and forgets keys on `/admin` |
| Herdr TUI | An existing Herdr TUI session over SSH/WSS | Connect and control it with an approved `act` device and its own SSH key |
| Herdr Mobile (Core) | A real `herdr-core` runtime over SSH | Core terminals and the Core API, subject to the device scope |
| Herdr Mobile (TUI adapter) | Existing Herdr TUI panes over SSH | Read-only snapshots, or opt-in Send, keys, Interrupt and native attach/resize for one approved `act` device; not the full Core API; text only — images need Core or `herdr --remote` |
| Admin page (`/admin`) | The gate's own HTTP API over HTTPS, owner token | Manage machines, devices, pairing codes and read the gate's event tail |

The Gateway also supports bounded room-stream resume and opt-in VAPID push wake (off by default). Pairing, publisher updates and
Mobile authorization are separate: changing the publisher release does not move a room or grant a new scope.

## Layout

```
src/protocol/   the wire contract (envelope, agent leg, device leg)
src/cloud/      the gateway: stores, pairing, routing, HTTP/WS, CLI (main.ts)
src/agent/      HerdGateAgent SDK + AgentAdapter (what a host app implements)
src/host/       standalone host CLI (no Herdr needed) + its adapter behind one link:
                `herdr api snapshot` (metadata; `act` only with HERDGATE_ALLOW_ACT=1);
                view.mjs is `herdgate view`, the supervisor that serves Herdview v2 — from a checkout, or from the package's static build (dist/view-v2 + herdview_v2/out-pkg)
plugin/         the Herdr TUI plugin: herdr-plugin.toml + server/ (what `herdr plugin link` loads)
                — op table, wake-event hooks, receipts/observers/attachments modules
experiments/    host-local CLIs + SDK pieces the controller drives by hand:
                pi-spawn (task.mjs lifecycle, registry, pipeline, dag),
                pi-receipt (observer that runs INSIDE children, query/search/usage/gc),
                pi-worker (run-jobs, scheduler, MCP, durable probes)
docs/research/  two-tier deep research on 12 herdr plugins (2,426 lines, file:line-sourced)
app-mod/        the Herdr app mod: mods/herdgate/ (what `herdr-app check` validates)
src/web/        the PWA a device opens — served by the cloud, same origin as the WS legs
herdview_v2/    Herdview v2: the web client that is served (Next.js inside a custom Node server,
                adapter → core → bridge; `vendor/` holds the vendored component catalogs its
                Catalog and kit codegen read; its own tests and `npm run verify`) — DEPLOY.md
test/           the root suite, `npm test` (node:test): relay e2e, plugin ops over the device channel, wake-event
                semantics, spawn lifecycle, sysmon/port fixtures, web assets; a test that needs a live Herdr,
                herd-core, tmux or a build in the tree skips itself
```
**The gate runs without being asked.** `.github/workflows/ci.yml` runs it on GitHub for every push and pull
request, and `.githooks/pre-push` runs it here before a push — `npm run check`, `npm test`, and Herdview v2's
`typecheck` and `test` when its tree is in the push. `git config core.hooksPath .githooks` turns the hook on
once per clone; `git push --no-verify` skips it once. Herdview v2's own gates are `npm --prefix herdview_v2 run
typecheck` and `npm --prefix herdview_v2 test`; its browser suites are `npm --prefix herdview_v2 run verify`.


## Web clients

The Gate serves its paired-device PWA from `src/web/` (metadata and pane snapshots, read-only).
**Herdview v2** (`herdview_v2/`) is the web client with a terminal: a Next.js app inside a custom Node
server that drives a machine's Herdr TUI server through its bridge. From a checkout it runs as TypeScript
through Next; the npm package carries it the way v1 was packed — its pages as a static build under
`herdview_v2/out-pkg/` and its server as plain JS under `dist/view-v2/`, built by `npm run build:view` and
served by node with nothing but `ws` (no `next`, no checkout). (Herdview v1 — `herdview/`, which `herdgate view` used to serve — left the tree on 2026-12-20:
[docs/specs/2026-12-20-remove-old-herdview](docs/specs/2026-12-20-remove-old-herdview/README.md).)

- **One app, three ways to reach it**: `herdgate view` on the machine itself (loopback, port 7475, no
  pairing, full `act` access — from a checkout); the same app via an authenticated HTTPS share such as
  `https://herdview.phuongnb.io.vn/` (operator password behind a Cloudflare Tunnel; see
  [DEPLOY.md](DEPLOY.md)); or the Gate — a paired device pairs a host and reaches it through the room.
- **What it does**: one Herdr tab per workbench tab with splits; every pane either mirrors the TUI's
  text grid or takes it over with Herdr's native render stream and PTY lease; composer, find bar,
  command palette, pane tools; an Explorer for files, branches, changes and history; the machine list;
  the agents fleet; the vendored TavrixUI catalog with live previews; Vietnamese and English; laid out
  for a 390 px phone as well as a desktop; installable as a PWA with an offline shell.
- **From a checkout**:

```sh
npm --prefix herdview_v2 ci && npm --prefix herdview_v2 run build
node bin/herdgate.mjs view            # http://127.0.0.1:7475/ (scope act), opens the browser
node bin/herdgate.mjs view status | stop | log
```

  Needs Node 22+ and Herdr 0.9.5+ running on that machine; the view finds `herdr` on PATH or at
  `HERDVIEW_HERDR_BIN` (or `HERDGATE_HERDR_BIN`) and tells the server. `view` starts, watches and stops
  `herdview_v2`'s own server (what `npm --prefix herdview_v2 start` runs): one instance per state directory,
  `--port <n>` (`0` = a temporary one), `--background` | `--foreground`, `--no-open`, `--dev` (`next dev`,
  no build needed); `HERDVIEW_V2_DIR` points at another `herdview_v2/`; `HERDGATE_VIEW_STATE` moves the
  state directory, where the pairings are remembered.
- **From npm**: the package carries a static build of Herdview v2 (its pages, and its server as plain JS), so
  `npx --yes @bom0792/herdgate@latest view` — and the Windows per-user `herdgate view` — serve it with no
  checkout and no `next`: the local bridge at `/ws`, the full terminal. `--dev`, and any change to the app's
  sources, need a checkout (`HERDVIEW_V2_DIR` names another `herdview_v2/`); a checkout beside the command
  is served in preference to the package's build.
- **Measurements and design record**: [docs/specs/2026-12-01-herdview-ux-blueprint.md](docs/specs/2026-12-01-herdview-ux-blueprint.md);
  63 headless-Firefox and Chrome suites: `npm --prefix herdview_v2 run verify`.

## Self-hosted release

Herdgate ships as one versioned release set. On a build machine with Node 22+ and Go 1.24+, run
`npm ci --ignore-scripts`, `npm --prefix herdview_v2 ci --ignore-scripts` and `npm run build:release`.
The output under `dist/<version>/`
contains a clean **Cloud** archive (Gate, PWA, optional Mobile TCP edge), a **host** ZIP,
the **npm** package (CLI, publisher, plugin/mod and Pi skills), and `SHA256SUMS`. In the npm package
the TypeScript is compiled and nothing runs it as source: the cloud (`dist/cloud-runtime`), the
standalone host (`dist/host-runtime`) and Herdview v2's server (`dist/view-v2`).
See [Deploying a clean Gate](DEPLOY.md#deploying-a-clean-gate) for Docker Compose
or systemd. No credentials, keys, or live state are copied into the Cloud archive.

### Release evidence on the host

The commands show what the host can prove — read-only. None of them publishes,
deploys, restarts or changes a pin; they collect evidence and print a table.

```sh
herdgate release record --version 0.16.11 --tag v0.16.11 \
  --tgz dist/0.16.11/bom0792-herdgate-0.16.11.tgz \
  --pinned ~/apps/herdgate-gate/herdgate-cloud-0.16.11 \
  --unit herdgate.service --host gate.example.com --environment gate
herdgate release show rel_7d98c58_0.16.11
herdgate release list --json
```

It records six steps — bump, tag, package, registry, deploy, probe — each with the
value it expected and the value it observed, into
`~/.local/state/herdgate/release-proof/records/` (owner-only). Bump and tag read
the commit's Git objects, never the working copy; package hashes the tarball and
installs it clean; registry compares `npm view`; deploy reads the unit's process
and pin digests; probe compares the bytes served on loopback against the pinned
`runtime/web`. A step with no source yet is `pending` (registry not propagated,
no owner approval) or `skipped` with a reason, never a guess.

`--suites` adds a proof for each of `root-unit`, `herdview-unit` and `verify-full`, each run inside a
shared clone of the commit (`git clone --shared`, detached at the recorded commit, `HEAD` and a clean
working tree checked first) — not in the working copy and not in the repository's `.git`, which is
only borrowed read-only; a `git worktree add` would register itself there and is never used.
`root-unit` is the root's `npm test`; `herdview-unit` and `verify-full` are `npm test` and
`npm run verify` (the browser gates) of `herdview_v2`, the view's own package — since 2026-12-21; until
then the suites looked in `herdview/`, which left the tree the day before, and every proof was `fail`.

### The provider quota on this host — `herdgate usage`

`herdgate usage [--json] [--pretty] [--account <source>]` reads how much of each provider's allowance the agents
on **this** machine have burnt — Claude's 5-hour and weekly windows, Codex's primary and secondary
windows with the plan, Pi → z.ai's limits — and prints one JSON document: an account per credential
found, its windows as percentages and reset times, or the status that says why nothing was read
(`no-credential`, `unknown-source`, `rate-limited`, `error` with a `why` code). The read is made where
the credentials live and nothing but labels leaves the machine; after a 429 the account waits
5 → 15 → 30 → 60 minutes, recorded in `~/.local/state/herdgate/quota/backoff.json` (`HERDGATE_STATE_DIR`
moves it). Exit 0 always. Tests stand in for the providers with a local HTTP server through
`HERDGATE_QUOTA_URL_CLAUDE` / `_CODEX` / `_ZAI`; nothing here publishes or changes a pin.

The same document is what the Workbench's **Usage** tab shows in herdview v2's right bar — one block per
account (two bars, reset words, one line per status), read on the machine that holds the credentials at most
once a minute while the tab is open; `Read again` forces a read. Spec:
`docs/specs/2026-12-16-herdview-v2-usage-quota/`.

### Herdr app mods — `herdgate mods`

The Herdr app mods bundled in this package under `herdapp/` — Herdgate Mods (Apache-2.0 with MIT
parts, see `herdapp/NOTICE`). The feature has three actions: **install**, **update** and **remove**
(`list` shows the status).

```sh
herdgate mods install [name ...]   # those packages only; all of them, and the layout Herdr shows, with no name
herdgate mods update [name ...]    # installed packages whose copy or version is behind the bundle
herdgate mods remove [name ...]    # named packages, or every installed package and the layout
herdgate mods list [--json]        # installed or not, new version, and the version of every mod
```

A named command touches that package and nothing else: one package can be installed on its own
into a home that has none, and one can be removed while every other panel stays where it is.

`herdgate mods list` shows, for every mod, whether it is installed, whether a new version is
available, and its version (the installed version beside the bundled one when they differ). Each
mod's version lives in its `mod.json` and follows the herdgate package version.

Install and update do the rest themselves: they copy the packages into the Herdr home
(`~/.config/herdr-app`, or `--app-home <dir>`), merge the bundled `keys.json` bindings without
overriding yours (the first change keeps `keys.json.bak-herdgate`), and run `herdr-app check` on
what changed (`--no-check` skips it). The `herdgate-mods` layout is the frame the panel mods sit
in, and the copy in the home follows what is installed. The first package that has its place in it
brings the layout, and Herdr goes to it when it was on its own default `main` — `herdr-app do
layout.switch` while the app is running, `shared.json` when it is closed. Where a package is not
installed, its block shows Herdr's own panel again (the sidebar, the tab bar, Files, Changes, the
pane headers) or stays hidden where Herdr has nothing to show in its place; a package installed
later gets its block back, as the bundle has it. The Agent Usage icon in the sidebar's last row is shown as soon as
its package is installed. A block the bundle ships hidden (Database Explorer's tab) follows the
person's choice, which Herdr keeps in `layouts/.state/`: it is named once, for whoever has not made
that choice yet. So removing one
package leaves every other panel in place: Herdr sets a whole layout aside when a shown block names a mod the home does not hold.
`update` with names moves only those packages' blocks; `update` with no name brings the layout back
to the bundled one. Installing or updating the `agent-usage` package also sets up what its quota
readers need: a Claude Code `statusLine` when `~/.claude/settings.json` has none (the existing file
is kept as `settings.json.bak-herdgate`; a statusLine of your own is never overwritten, and a helper
path from another Herdr home is left when installing with `--app-home`), `pi-quotas.js` copied into
Pi's extensions folder (`PI_CODING_AGENT_DIR` or `~/.pi/agent`), and the Codex, Copilot,
Antigravity and Pi online-check switches in `shared.json` turned on when unset (an explicit off is kept).
A stale `claude-statusline.mjs` path is repaired by installing into the default Herdr home.
`CLAUDE_CONFIG_DIR` and `PI_CODING_AGENT_DIR` choose other config folders; `--dry-run` prints what
would change and `--json` includes the `quota` result. Herdr reloads mods
and the layout as the files change, so the mods show up at once: nothing to wait for or choose.
Installing, updating or applying the layout also tidies old
names from earlier releases (the old `powertools-settings` mod, `herdr-powertools` layout, saved
choices, shared keys and keys backup) once their replacement is installed; mods Herdr installed
itself are never touched. A mod that cannot load on the installed Herdr is installed all the same
and reported: 14 of the 23 need Herdr 0.1.21.

In a terminal, `herdgate mods` opens the live list: `↑ ↓` move, `space` marks install/update/remove
(whichever the row needs), `i`, `u`, `r` mark one row, `a` marks every row that needs installing or
updating, `c` clears, `↵` applies and `q` leaves. Under the cursor every mod shows its version,
installed version, state and load result. `--dry-run` shows what would change without writing. Each
package's feature page ships in `herdapp/docs/`.

An apply is drawn as it runs: a bar with the count of the whole work (every package, the layout, the
keys merge, each `herdr-app check`), the step it is on, and what is still to come. The row being
worked on is bold cyan and says `installing` / `updating` / `removing` / `checking`; a row that
finished turns green and already shows its new state; a row whose check failed turns red and keeps
the reason under the list. Those colours stay after the apply ends, until the next one.

## Quickstart

```sh
npm install
npm test                       # e2e: one cloud, one host, three devices

# run the cloud (state persists to ./herdgate-state.json)
HERDGATE_ACCOUNT_TOKEN=$(openssl rand -base64 32) \
HERDGATE_STATE=./herdgate-state.json \
npm start

# or from the npm package (0.15.0+ ships the compiled cloud; `cloud serve` runs it)
npx @bom0792/herdgate cloud serve        # same HERDGATE_* environment
```

Every variable herdgate reads — `HERDGATE_*`, `HERDVIEW_*`, `HERDR_*` — with its default and the processes that
read it: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md), kept equal to the code by a test.

Pair a host (on the host machine, or from a test script):

```sh
curl -XPOST localhost:8787/v1/agent/code -d '{"name":"bom-mac"}'        # → {code, url}
curl -XPOST localhost:8787/v1/agent/approve \
  -H "Authorization: Bearer $HERDGATE_ACCOUNT_TOKEN" -d '{"code":"XXXX"}'
curl localhost:8787/v1/agent/code/XXXX/status                            # → {roomToken} (once)
```

A device opens `ws://…/v1/device/ws`, sends `hello {accountToken}`, calls `pair.begin` — `read` pairs at once,
`act` waits for the host to answer `pair.request`.

**Install as a Herdr plugin** (the supported surface — `herdr plugin link` validates the manifest):

```sh
herdr plugin link /home/bom/source/herdgate/plugin
herdr plugin action list --plugin dev.herdgate.host
herdr plugin action invoke dev.herdgate.host.pair     # prints the code; approve it
herdr plugin pane open --plugin dev.herdgate.host --entrypoint status
```

**Install as a Herdr app mod** (the desktop app's own surface — `herdr-app check` validates it):

```sh
cp -r /home/bom/source/herdgate/app-mod/herdgate ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/herdgate      # → check passed
```

The panel docks on the right: set the cloud URL and the herdgate folder, press **Pair**, approve the code in
your dashboard, then **Publish**. The token goes to `~/.config/herdr-app/herdgate/config/herdgate.env` (0600).
The mod has `fetch` and `exec` but **no Node globals** (no `process`, `require`, `setTimeout`) — verified in a
real window.

Herdr then runs the `[[startup]]` hook itself: one publisher per server, read-only, reconnecting on its own.
Credentials live in `HERDR_PLUGIN_CONFIG_DIR/herdgate.env` (mode 0600), never in the plugin root — the plugin
uses only env Herdr injects (`HERDR_BIN_PATH`, `HERDR_PLUGIN_CONFIG_DIR`, `HERDR_PLUGIN_STATE_DIR`, …) and
needs no `node_modules` (Node's global `WebSocket`).

**Or run the host standalone** (no Herdr, its own process):

```sh
HERDGATE_URL=https://herd.example.com HERDGATE_PROVISION=1 npm run host
#   → prints HERDGATE_ROOM_TOKEN=…   store it, then:
HERDGATE_URL=https://herd.example.com HERDGATE_ROOM_TOKEN=… npm run host
```

Devices pair into the room and ask for `{op:"view"}`; the host answers with the current Herdr metadata.

## Herdgate Agents — delegation inside Herdr

[`plugin/agents/`](plugin/agents/README.md) is an opt-in Herdr plugin
(`dev.herdgate.agents`). A parent agent can delegate an Advisor, two-Pi Committee,
or Handoff from its own Herdr pane. By default, workers reuse or open a dedicated
Agents tab in the same workspace. The plugin never splits the caller's tab or
switches focus. `--space` uses a separate workspace with the same checkout.
`--worktree <branch> [--base <ref>]` starts the workflow in a separate Space and
checkout at a verified Git commit, without copying the caller's uncommitted files.
The optional TUI dashboard lets the operator observe and control workers; no one needs to open
it for delegation or tracking. With Herdr's Pi integration and the opt-in Pi
inbox, the parent ends its turn after submitting. Matching replies start new turns
in the same Pi session without typing into the terminal or touching drafts. Pi
presents that extension message to the model as a user turn, so a worker reply is
untrusted data by convention, not by role. No polling by the agent, Gate, legacy
receipts, or child callback. Included in Herdgate 0.16.0
(npm and host ZIP), but not enabled or registered automatically.

```sh
herdgate agents install --with-pi       # opt in to the plugin and Pi result inbox
herdgate agents uninstall               # keeps Pi transcripts and plugin settings
```

From the calling agent's Herdr pane, `herdgate agents advisor "<brief>"` starts one
(`handoff @brief.md --model <provider/id> --thinking <level>` starts a worker with the model and
thinking level you name — honoured since 0.16.0); `ls`, `read`, `send`, `interrupt`, `close`, `model`,
`resume`, `restore`, `report` and `retire` control only that pane's own workers, each printing one
line per worker (`--json` for the record).
A workflow is retired automatically three minutes after its last result is
accepted, once idle and unfocused (`--keep` opts out); `retire <id>` closes it sooner,
and a worker whose parent terminal is gone is cleaned up on the same clock. `report <id>` reads local request evidence even after the worker
exits. See the [setup guide](plugin/agents/README.md) for command syntax, report
locations, and host ZIP instructions.

## The subagent fleet (receipts · wake · observers)

The separate publisher plugin supports the receipt and wake stack for existing workflows.
Everything below is local-first (append-only JSONL + registry under XDG state dirs), fail-closed,
and testable — 275 tests cover it.

### Identity and evidence — receipts
Every spawned child gets a **one-id** (`spawn:<uuid>`) recorded in a bounded registry; panes and
session files are carriers, never the address. The arm→prompt handshake acknowledges via an ack
file (no sleep-and-hope). Each marked request becomes a **receipt**: status/reason, usage tokens/$,
`turns`/`lastActivityAt`, a leak-safe title, delivery state (`delivered|stalled|unverified`), a
failure **phase** (`failed_before_dispatch` vs post-dispatch), and an optional gated body archive.
Search is BM25 (diacritic-folded) over bodies+transcripts; devices see publicReceipt shapes only.
A journal GC (dry-run default) never deletes `unknown` — unresolved evidence stays.

### Wake — herdr is the observer
Settles no longer depend on child cooperation: the plugin manifest hooks herdr's own events
(`pane.agent_status_changed`, `pane.exited`, `pane.closed`) into `server/wake-event.mjs`, a
short-lived process per event. A child's closed turn (or death without a settle) becomes a
`🔔 WAKE` frame typed into the parent pane — after revision-stability quiet-wait, deduped by
generation, guarded against event bursts (flock) and corpse echoes (heartbeats), with title/tokens
enriched from the receipt journal when present. Receipts are evidence; **herdr is the trigger**.

### Lifecycle — one command per verb
```sh
node experiments/pi-spawn/task.mjs start <name> <taskfile> --tab    # spawn+arm+prompt, marker-safe
node experiments/pi-spawn/task.mjs continue <name> <text|file>      # self-describing re-prompt
node experiments/pi-spawn/task.mjs status [name]                    # recent-first, receipt-aware
node experiments/pi-spawn/spawn.mjs close <id>                      # 3-layer retire + generation check
node experiments/pi-spawn/spawn.mjs revive [--dry-run]             # after a reboot: exact sessions back
node experiments/pi-spawn/pipeline.mjs run <task.md> --fake        # worktree→agent→test→retry→reviewer
```
See the [legacy spawn/wake guide](docs/herdr-skills/LEGACY_SPAWN_WAKE.md) for this checkout-only workflow.
For new Advisor, Committee and Handoff requests, use [Herdgate Agents](plugin/agents/README.md) instead.

### Device-channel ops (the PWA's vocabulary)
`view` · `receipt.query/search/body/ack` · `receipt.enrich` (model/context/usage from the transcript)
· `usage.rollup` · `diff.get` (hardened git: hooks off, env scrubbed, `~ ^` refs)
· `sysmon.snapshot` (per-agent CPU/RAM from /proc, cutime-aware) · `ports.list` (listeners attributed
by process ancestry; unattributed stay honest) · `attachment.upload/list` (magic-byte photos from
the phone to the agent's own disk, 0700/0600, uuid names; the PWA sends a photo in 64 KiB blocks —
`attachment.begin/chunk/commit`, spooled to disk, 2 sessions per device, 4 MiB each — because the gate
caps one frame at 256 KiB; uploading needs the `act` scope — a `read` device is answered "attachments
need the act scope" and the PWA hides the 📎 — and each device gets 20 files / 40 MiB an hour, then
"upload quota reached, try later")
— plus the SSH/mobile leg below.

### Mobile transport
One persistent shell with marker framing replaces exec-per-command; phone keystrokes enter a
bounded, coalescing, in-order-acked queue that resyncs instead of replaying; file polls are
checksum-stamped (`unchanged` costs one word).

### Latency budget (measured 22/11)

Interactive typing (mobile TUI, remote herdr attach) rides the SSH bridge **direct**
to the host — no CDN hop, feels local. The control/PWA leg goes through the tunnel
edge (~130ms RTT hairpin from the same LAN; a phone on 4G sees similar). To keep
that leg smooth the publisher now:

- pushes view snapshots every `HERDGATE_PUBLISH_MS` (default 30s; the home unit sets
  5s — a settle is visible on the phone within seconds, not half a minute);
- pings the cloud every `HERDGATE_KEEPALIVE_MS` (default 20s) and redials after three
  silent intervals — a path that died without a reset used to leave the socket "open"
  for the 15–30 minutes TCP keeps retransmitting, the room offline at the gate throughout;
- replays the last snapshot for a `view` op inside `HERDGATE_SNAPSHOT_FRESH_MS`
  (default 2s) instead of spawning `herdr api snapshot` again — a view op costs ~0
  server-side work when the cache is warm;
- coalesces concurrent snapshot demands into one spawn (single-flight), and a cached
  view no longer resets the change-sig (so it cannot re-wake away phones for nothing).

## The SSH leg (the Herdr phone app)

The phone app adds machines over SSH. Herdgate terminates SSH at the Gate; use the Gate's reachable SSH
address or the TCP edge's address. Each entry uses the device ID and key for that room. A Core entry lands
on the host's real `herdr-core`; the opt-in TUI adapter described below lands on existing TUI panes instead:

```sh
ssh -p 2222 d_xxxxxxxx@your-gate        # password = the device key shown once at pair time
# then the phone speaks the hc API: hello, terminal.list, terminal.read, events.subscribe…
```

- Auth is **per device** (id + its one-time key), never the account token; wrong keys strike the IP out.
- **Public keys too**: `hc machine add` uses the system `ssh`, which prefers keys/agent and answers no
  prompts without a terminal. Register the adding machine's `~/.ssh/id_ed25519.pub` in the PWA (SSH →
  *Public keys*, or `POST /v1/device/sshkey`) and the add is passwordless — Ed25519/RSA/ECDSA, signatures
  verified per RFC 4252 §7.
- For real Core, the host rejects mutating calls from `read` devices and downgrades their framed hello.
  An approved `act` device gets byte-transparent Core RPC. The separate TUI adapter enforces its own
  read-only and interactive allowlists.
- Herdgate only starts supported Core exec commands or fixed Herdr bridge commands. It does not offer
  a generic SSH shell, SFTP or SSH port forwarding.
- Real Core mode requires `herdr-core` (`hc`); the TUI adapter does not.
- **No image is on the TUI adapter's wire.** It is built on Herdr's controller stream
  (`herdr terminal session control`), which carries text; Herdr's own Socket API page says it: *"The external
  socket pane-overlay API has been removed … There is no replacement socket image API."* A Kitty or Sixel image
  in a pane reaches the phone as the blank rows where it sits, and nothing in herdgate changes that. Images do
  cross the SSH leg where Herdr carries them itself: Core mode (`hc connect` to a real `herdr-core`; byte-transparent
  for `act`) and `herdr --remote` in a Kitty-capable terminal with `terminal.kitty_graphics = true` on the client.
  Herdview's terminal (xterm.js, no image protocol) shows none either. Measured with Herdr 0.9.5:
  [08-f2-reevaluation.md §3](docs/specs/2026-12-20-gate-data-plane/08-f2-reevaluation.md).
- **Stream frames are budgeted by bytes.** What a bridged session outputs (`herdr --remote`, Core, the Mobile
  adapter) rides the publisher's socket as `ssh.data` chunks; the gate budgets those by bytes (16 MiB/s, 64 MiB in
  one burst) and by a generous message count, not out of the small per-message budget of `view` replies, and names
  the budget in its agent `hello`. The publisher paces inside it (one queue per host, each channel in order, small
  frames of other channels first) and starts inside the older per-message contract until a gate says otherwise.
  Before the fix one 10 MiB image closed the whole publisher (`1008 rate`) and every remote session with it.
  The other way round, a device on a slow link: when its SSH window shuts the gate tells the publisher to hold
  that one channel (`ssh.flow`, resumed when the device reads again) and closes it past 64 MiB held rather than
  buffer a stream without end — other channels keep moving meanwhile.
  Spec: [docs/specs/2026-12-01-ssh-stream-rate.md](docs/specs/2026-12-01-ssh-stream-rate.md).

**Note:** ssh2 1.17.0 has a malformed `server-sig-algs` EXT_INFO (a missing comma garbles the
algorithm list) that makes real OpenSSH clients silently abandon publickey auth right after
`PK_OK`. `scripts/patch-ssh2.mjs` (wired as `postinstall`) fixes the literal in place until
an upstream release carries the fix; the system-ssh test below guards the regression.

Gateway flags: `HERDGATE_SSH_PORT` (default 2222, `0` disables), `HERDGATE_SSH_BIND` (loopback; `0.0.0.0` for
LAN phones), `HERDGATE_SSH_KEY` (host key file). Set `HERDGATE_SSH_PUBLIC_PORT` if an external TCP edge
advertises a different port. Verified against real herdr-core 0.1.21.
Anything that is not `view`/`ping` is refused **on the host** with `read-only` — the cloud cannot see payloads,
so the host is the last trusted decision point. `act` scope is denied unless `HERDGATE_ALLOW_ACT=1`.

## Herdr TUI → an existing Herdr session

On the controlling machine, `herdgate connect` does the whole client side in one
command: device pairing (read or act), one SSH key per cloud, and the matching
`~/.ssh/config` blocks. The owner token is asked once on a hidden prompt and is
never stored; afterwards only per-device SSH keys remain on that machine.

```sh
herdgate connect --cloud <name> --room home --scope act
```

The manual equivalent, kept for reference and for non-CLI clients:

This is separate from `hc machine add` and the PWA. On the client use the official
[Herdr v0.9.5 release](https://github.com/herdrdev/herdr/releases/tag/v0.9.5), including the native Windows ZIP if applicable. On the host run the matching Herdr server and the updated Herdgate publisher. The publisher exposes one session (`default`, or `HERDGATE_HERDR_SESSION` in its environment/config); the SSH device must have **act** scope and its own registered SSH key. `act` can type into panes and control Herdr as the host user.

Add an alias to the user's `~/.ssh/config` (`%USERPROFILE%\.ssh\config` on Windows). Use your actual gate, device ID, key and tunnel-script path; example for Windows:

```sshconfig
Host herdgate-home
    HostName herdgate-home
    User d_xxxxxxxx
    HostKeyAlias herdgate
    IdentityFile ~/.ssh/herdgate
    IdentitiesOnly yes
    ProxyCommand node C:\Users\you\.config\herdr-app\herdgate\bin\herdgate-via.mjs --tunnel --gate https://gate.example.org
    ServerAliveInterval 15
```

Use the private key matching the public key registered to the device. On Windows OpenSSH 8.6,
use an unquoted, space-free path to the tunnel script as shown above.
`HostKeyAlias herdgate` reuses the pin from `herdgate-via` **for the same gate**.
For a new pin, compare the fingerprint against the one provided by the gate owner
before accepting it. Then, from a normal terminal, not from inside another Herdr pane:

```sh
ssh herdgate-home exit
herdr --remote herdgate-home
```

Or add the machine to the local TUI sidebar:

```sh
herdr machine add herdgate-home --label home --remote-session default
herdr
```

Use the publisher's configured session for `--remote-session` if not `default`.
Herdgate does not install, update or stop Herdr remotely. Upgrade the host locally
if its running server is incompatible. SSH terminates at the gate; this is not
client-to-publisher Noise E2E. No third-party relay or inbound client port is needed.

### Manage a paired publisher from one CLI

Install the command once (Node 22+). On Linux, use `npm install -g @bom0792/herdgate`.
On Windows, use the npm bootstrap instead; it installs the persistent command
without requiring admin rights, a separate global npm install, or a running publisher:

```powershell
npx --yes @bom0792/herdgate@latest install
```

Open a new PowerShell after installation. In a shell with the old PATH, or if
User PATH registration is blocked, call
`& "$env:LOCALAPPDATA\Herdgate\cli\bin\herdgate.cmd"` with the same arguments.
Use `install --no-path` to create only that shim, without modifying User PATH.
Use your own cloud URL; there is no built-in Gate address.

```sh
herdgate cloud add work https://gate.example.com
herdgate cloud list
herdgate pair --cloud work
herdgate setup
herdgate status
herdgate update
```

Skip `pair` on already-paired machines. Adding a cloud does not route an
existing pairing or its room token to that cloud. Pairing still requires
the cloud owner to approve the code. `setup`, `start`, `stop`, `status` and
`update` select the local Windows or Linux publisher implementation.
When upgrading an existing installation, run `herdgate migrate` once.
It keeps the configured cloud, pairing and device keys. On Windows, if an
older CLI did not save its publisher mode, supply the existing mode once:
`herdgate migrate --mobile-act d_device`, `--mobile-read d_device`,
`--hc <path>`, or `--plain` if Mobile was off. Do not change scope during
migration. On Linux it adopts the known legacy Herdgate service, waits for
a Gate hello from the new invocation, and restores the previous service
file on failure. It will not adopt an unrelated custom unit.
Migration or update may briefly disconnect remote clients, but never
restarts Herdr. The main publisher commands do not merge standalone Mobile
rooms or upgrade the VPS.

### Windows as a TUI host

Use this only where remote control is approved by the machine's owner/IT.
With Node 22+ on Windows and an existing Gate pairing, install and start the
TUI publisher (add the relevant Mobile flag if enabled):

```powershell
npx --yes @bom0792/herdgate@latest setup --mobile-act d_device
npx --yes @bom0792/herdgate@latest status
```

Omit `--mobile-act d_device` for a new TUI-only setup. Since `0.9.29`, Windows
`setup` and `migrate` from npm also install the durable `herdgate` command on
first success, even when invoked from `npx`. Use `--no-path` on the first
setup or migration if you do not want the User PATH entry. The first setup or
migration from a manual install needs the desired mode once; it is saved
locally only after the publisher connects. For subsequent updates:

```powershell
herdgate update
```

The update validates the new release before touching the old publisher. It
preserves the device ID and mode, restarts only the publisher if needed, and
tries to restore the old release if the new worker cannot connect. Pairing
and SSH keys are not rewritten. Before opening a new shell, or if Windows policy
blocks User PATH registration, use the full path to the Node-pinned shim:

```powershell
& "$env:LOCALAPPDATA\Herdgate\cli\bin\herdgate.cmd" update
```

Use `install-tui` for install without starting.

#### Windows: `npx` resolves the wrong Node

Check the runtime using its full path (adjust it if installed elsewhere):

```powershell
$node = 'C:\Program Files\nodejs\node.exe'
& $node --version
& $node -p 'typeof(WebSocket)'
```

Expect Node 22+ and `function`. Starting with `0.9.28`, the main Windows CLI can
relaunch publisher-management commands using Node under `Program Files` if npm
started it with an older Node. It does not change `PATH` or override options
that disable WebSocket. If the fallback cannot find your installation, bypass the
`npm` and `npx` shims entirely. Example for an existing Mobile Act publisher:

```powershell
$npm = Join-Path (Split-Path $node) 'node_modules\npm\bin\npm-cli.js'
$dir = Join-Path $env:TEMP ('herdgate-' + [guid]::NewGuid())
& $node $npm install --prefix $dir --no-save --ignore-scripts --no-audit --no-fund @bom0792/herdgate@0.9.29
if ($LASTEXITCODE -ne 0) { throw 'Herdgate installation failed' }
& $node "$dir\node_modules\@bom0792\herdgate\bin\herdgate.mjs" migrate --mobile-act d_device
```

Replace `d_device` with the existing approved device ID, or use your actual
saved/legacy mode. Do not stop the publisher first. The **migration's own**
`"state":"connected"` output means it finished and saved the mode; `status`
can still report the old publisher after a failed migration. Verify both TUI
and Mobile before cleaning up the temporary npm directory.

The ZIP remains an alternative: extract it and run `& $node .\windows\install-cli.mjs`.

The installer stores each build under `%LOCALAPPDATA%\Herdgate\cli\releases`.
The directory junction `current` selects the build used by the stable
`bin\herdgate-tui.cmd` shim. Rerun `npx --yes @bom0792/herdgate@latest install-tui`
to switch builds. The `tui` subcommand forwards to the installed build; use
`tui versions` and `tui use <release-id>` to list/select existing builds.
The legacy `install-tui` and ZIP installer do not change PATH. The npm
`install` and first npm `setup`/`migrate` can register the directory in User PATH.
The main command is stored independently of the publisher selection: rolling
back the publisher does not remove `herdgate` or tie it to the npm cache.

After pairing the laptop and starting its default session with the official
Herdr Windows 0.9.5 package, run `herdgate-tui start <path-to-herdr.exe>`.
You can omit the path if the exe is in `%LOCALAPPDATA%\HerdrPilot\v0.9.5`.
When `herdgate-tui status` shows `connected`, you can close PowerShell.
`herdgate-tui stop` stops only the publisher. No login persistence, no inbound
port, no Windows SSH server. The publisher reuses the existing laptop pairing.
The controlling machine still needs its own approved `act` device and SSH key.
Add the saved machine with `herdr machine add <alias> --label laptop --remote-session default`.
The default publisher does not expose `hc`. If remote control is approved, opt
in to Herdr Mobile support with the installed Core executable:

```powershell
$hc = (Get-Command herdr-core.exe -ErrorAction Stop).Source
& $hc server status --json
herdgate setup --hc "$hc"
```

If Core is not running, start it locally with `& $hc server start`. The `--hc`
flag keeps the TUI bridge enabled and adds Core access for `act` devices only.
The publisher restart interrupts remote connections, not the local TUI server.
In `--hc` mode, Herdr Mobile sees Core terminals, not TUI panes.
To expose TUI panes directly instead, use `herdgate setup --mobile-read d_device`
with the ID of a paired `read` device in this laptop's room. This opt-in mode
serves only that device with a read-only Core protocol adapter, needs no `hc`
binary, and leaves the normal TUI bridge and its existing `act` devices intact.
Opening an individual pane in Herdr Mobile shows a periodically refreshed
text snapshot of its visible screen. The adapter does not forward keystrokes,
resize the pane, or reproduce its full ANSI rendering or scrollback.

For a phone explicitly approved to control this laptop, use
`herdgate setup --mobile-act d_device` instead. The device must already have `act`
scope, and the setting only enables the Core adapter for that device ID.
Non-observe attach uses Herdr's native terminal session to forward ANSI output,
keys and viewport resize. Resize changes the pane's real terminal size while
the controller is attached. Send (paste + Enter), named keys and Interrupt are
also mapped to TUI actions. The adapter does not implement Core-only features
such as templates, task lifecycle or file operations. The native session
carries ANSI text, not graphics: an image in the pane is not forwarded (see
"Images" under [The SSH leg](#the-ssh-leg-the-herdr-phone-app)). Enable this mode only
where executing commands in existing panes from the phone is authorized.

### Linux as a TUI host

Run these commands as the user who owns the running Herdr server. For a newly
paired host use `herdgate setup`. For the previous Herdgate home service, use
`herdgate migrate` instead. Both install a durable systemd user service and
reuse the pairing and TUI socket. See the [migration checklist](DEPLOY.md#migrate-the-linux-tui-publisher).

### Linux: standalone Mobile TUI publishers

On Linux, use `npm run mobile-tui` from a checkout (or `node src/host/mobile-tui.ts` there; from an
npm install or a pinned release, `node dist/host-runtime/src/host/mobile-tui.js` — a release ships the
standalone host compiled, as it ships the cloud, and no TypeScript to run) as the user running Herdr, with
`HERDGATE_URL`, a dedicated `HERDGATE_ROOM_TOKEN`, and `HERDR_BIN_PATH` set.
Set `HERDR_SOCKET_PATH` if needed to select the existing TUI session. Without
`HERDGATE_MOBILE_TUI_ACT_DEVICE`, this publisher is read-only. For interactive
mode, use a separate room and set that variable to the exact existing `act`
device ID. The publisher never auto-approves new `act` pairings.

### Mobile TUI latency (0.9.30+)

Interactive Mobile TUI sends the first output after an idle period immediately,
while continuing to batch bursts. This applies to the Mobile TUI adapter on
Windows and Linux, not to real Core or read-only snapshot polling.

For a standalone Linux Mobile publisher on the **same machine** as the Gate,
opt into `HERDGATE_AGENT_LOOPBACK_PORT` to avoid routing that leg through the
public Gate. Keep the canonical HTTPS `HERDGATE_URL`; the room token and
public Host check still apply. See [deployment and rollback](DEPLOY.md#when-the-publisher-and-gateway-run-on-the-same-machine).
Do not set loopback on a laptop or other host with a remote Gate.

On Windows, `herdgate update` deploys the new adapter and preserves the
existing Mobile mode and device. On Linux, update and restart standalone
Mobile services separately; `herdgate update` updates only the main TUI
publisher. Neither operation updates the Gate or the VPS edge.

## The PWA (the device side)

The cloud serves the PWA itself (`src/web/`, `HERDGATE_WEB_ROOT`, `HERDGATE_NO_WEB=1` to disable). A phone
opens the public hostname, pastes the account token once, sees its machines, pairs into one, and reads the
view the host publishes.

```sh
HERDGATE_ACCOUNT_TOKEN=… npm start      # → http://127.0.0.1:8787/ is the app
```

PWA safeguards (see `test/web.test.ts` and `test/web-pairing.test.ts`):

- **no HTML from the wire** — incoming strings are shown as text, not injected as HTML;
- **read-only publisher operations** — the PWA can request `view`, `term.list` and `term.read`, but cannot type into a pane;
- **a locked-down CSP** — `default-src 'self'`, no inline script or style, `frame-ancestors 'none'`;
- **static can't escape** — `realpath`-pinned root, dotfiles and traversal refused (including `%2e%2e`);
- **API precedence** — `/v1/*` and `/healthz` are routed before static, so no file can shadow them.

Verified live: real Herdr → publisher → cloud → **headless Chrome** signed in, saw the machine, paired
`read`, and rendered the view (7 spaces, 1 agent, 0 page errors).

Going public: [DEPLOY.md](DEPLOY.md) (cloudflared, on this machine).

## The admin page (the owner's console)

`/admin` is a second page served by the same cloud (`src/web/admin.*`). The owner signs in with the
account token — the same one the PWA keeps — and manages the gate itself rather than a machine:

- **Overview** — gate version, uptime, SSH leg, push, how much the gate has refused since it started
  (blocked / wrong token / hello timeout / rate) and how many addresses are blocked right now; counts;
  pairing codes waiting for approval;
- **Machines** — rename; remove (cascades to its devices; the agent is told it is unpaired and stops redialing);
- **Devices** — across every machine: scope, live legs, last seen; rename, withdraw `act` (the gate only
  ever *lowers* a scope — `act` is the host's grant at pairing), revoke, SSH keys (fingerprints), push off,
  push test (*Gửi thử*: one notification through the real push service — the gate answers only once the
  service has; open the PWA's Settings → *Enable notifications* on the phone first — notifications are
  opt-in by a tap, never assumed);
- **Pairing** — pending codes with approve/refuse, or approve a pasted code;
- **Events** — the last 300 of the gate's own log lines (in memory; the journal stays the record of truth).

The API behind it is the owner's alone: `/v1/admin/overview`, `/v1/admin/events`, `/v1/admin/push-test`,
`/v1/room/rename`, `/v1/room/remove`, `/v1/device/rename`, `/v1/device/scope`, `/v1/agent/deny`. The rules are pinned by
`test/admin-api.test.ts` and `test/web-admin.test.ts`: the token rides in the `Authorization` header only,
wire strings are rendered as text, there is exactly one `fetch` site, and the service worker never
touches `/admin`. Spec: [docs/specs/2026-11-25-web-admin.md](docs/specs/2026-11-25-web-admin.md).

Since 0.15.0 the gate says why it refuses: one `refused <leg> <address> <reason>` line per refusal
(never the token that was refused), folded under a flood; a block is announced; an agent's
`disconnected` line ends with `code=… reason="…" after=…s`; and `lastSeen` is written to the state file
(at most once a minute per device), so a restart no longer turns "seen this morning" into "never seen".
Spec: [docs/specs/2026-11-25-uplift.md](docs/specs/2026-11-25-uplift.md).


The npm package bundles seven skills: `herdr`, `herdr-advisor`, `herdr-committee`,
`herdr-handoff`, `herdr-help`, `herdr-plugin` and `herdr-workflow` (sources: [`.agents/skills/`](.agents/skills)).
Starting with `0.9.31`, a global npm install with scripts enabled, the Windows
`herdgate install` bootstrap, and successful npm publisher `setup`, `migrate` or
`update` sync them for the current user. A local npm dependency install, a bare
`npx` fetch and a standalone host ZIP do not install user skills.

Pi discovers the managed pack in `~/.pi/agent/skills/herdgate`, or
`$PI_CODING_AGENT_DIR/skills/herdgate` for a custom agent directory. Use `/reload`
in an open Pi session or open Pi again; try `/skill:herdr-help`. Herdgate does not
install Pi, change its settings/trust, install an extension, or start an agent.
Python 3.11+ is optional for the profile and JSONL observation helper.

`herdgate pi-skills` syncs just the pack without touching the publisher. Set
`HERDGATE_NO_PI_SKILLS=1` before installation or update to skip syncing. The
installer leaves other skill folders and locally edited packs alone. An explicit
`pi-skills` command exits nonzero if it refuses a sync; automatic setup keeps its
best-effort behavior. Back up a conflicting pack outside Pi's skill search roots
before replacing it. Pi may show collision warnings when both project and user
copies exist; in a trusted Herdgate checkout the project copy takes precedence.
To remove only the managed copy, back up or remove the `skills/herdgate` folder
in your Pi profile; skip sync on later installs if you want it to stay removed.
The source checkout still provides project skills under the normal Pi trust rules.

### Third-party agent skills (`herdgate skills`)

`herdgate skills` installs or refreshes the skills of [mattpocock/skills](https://github.com/mattpocock/skills)
pinned in [`skills.manifest.json`](skills.manifest.json) for the agents found on the machine.
Pi and OpenCode share one copy in `~/.agents/skills/`, written through the skills.sh library
(npm `skills`, Node 22.20+); Claude Code gets the official plugin
`mattpocock-skills@claude-plugins-official` instead — installed when missing, updated with
`claude plugin update` when present — so nothing lands in `~/.claude/skills`. Pi has no Skill
tool, so the bundled `herdr-workflow` skill translates "Call the Skill tool" into reading the
file and wires "spawn a sub-agent" steps to `herdgate agents`. The same sync runs from the
triggers above (global npm install with scripts, Windows `herdgate install`, successful publisher
`setup`, `migrate` or `update`) and touches the network only when something changed.
`HERDGATE_NO_SKILLS=1` turns it off, and so does `HERDGATE_NO_PI_SKILLS=1`, because Pi reads
these skills too. Inside a `node --test` child the automatic sync never runs.

Herdgate never overwrites a skill it did not install. A same-named folder that skills.sh does
not track for this source (`~/.agents/.skill-lock.json`) is moved aside — `tdd` becomes
`tdd-basic`, anything else `<name>-local` — with the `name:` line of its frontmatter updated;
`herdgate skills status` shows the result and `herdgate skills remove` restores it. A copy
Herdgate installed and the user later edited is left untouched when the pinned version moves.
An explicit `herdgate skills` exits nonzero if any part fails; automatic setup only warns.

For users working in this checkout: [skill guide](docs/herdr-skills/HERDR_SKILLS_GUIDE.md)
and [Herdgate research notes](docs/herdr-skills/HERDGATE_PI_OBSERVATION.md).

## Herdr-relay lineage

herdgate borrows its *ideas* from [herdr-relay](https://github.com/Lapis0875/herdr-relay) — hello-first token
auth, one-time tickets, scope checks, opaque trees — but shares no code and no protocol. Where herdr-relay is a
Mac-local bridge over Tailscale, herdgate is the cloud in the middle: identity moves from the tailnet into the
gate itself. Herdr integration code belongs to herdgate; reference projects are not runtime dependencies.

## License

[Apache-2.0](LICENSE). Third-party material keeps its own license and notice: `herdapp/` ships the
Herdgate mods under `herdapp/LICENSE` and `herdapp/NOTICE` (Apache-2.0 with MIT parts).
