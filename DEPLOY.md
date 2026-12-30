> **FROZEN after 0.24.17.** Historical remote distribution only. See the root README for current packages.

# Deploying Herdgate

Every `HERDGATE_*`, `HERDVIEW_*` and `HERDR_*` variable a unit or a command here may set, with its
default and who reads it: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).

## Deploying a clean Gate

From a checkout with Node 22+, Go 1.24+, npm, Bash, `tar`, `zip` and `sha256sum`:

```sh
npm ci --ignore-scripts
npm --prefix herdview_v2 ci --ignore-scripts
npm run build:release
# Or stage into a new directory without changing the PWA currently being served:
npm run build:release -- /path/to/new-output
```

The release set builds the npm package's Herdview v2 too — its pages and its server as plain JS, what
`herdgate view` serves from an install — so it needs `herdview_v2`'s dependencies. Without them the script
stops and says which install is missing; it does not ship a package whose `herdgate view` has nothing to serve. Go is needed on the build machine to produce the npm package's Database Explorer binaries, not on the target machines.

The default `dist/<version>/` contains `herdgate-cloud-<version>.tar.gz`,
`herdgate-host-<version>.zip`, the npm tarball and `SHA256SUMS`. Verify the set
with `sha256sum -c SHA256SUMS`. The Cloud archive contains compiled JS, the PWA
with the matching host ZIP, a dependency lockfile, and Compose/systemd examples.
The standalone npm command `herdgate cloud serve` is also available from a full
npm installation. From 0.15.0 the package carries the compiled cloud
(`dist/cloud-runtime/`), which is what the command runs: Node refuses to strip
TypeScript for files under `node_modules`. In a checkout (no `dist/`) the command
runs `src/cloud/main.ts` instead, like `npm start`.

Extract the Cloud archive and follow its [README](templates/cloud/README.md)
to deploy via Docker Compose or systemd. Create credentials on the destination:
no build step copies state, tokens, SSH or VAPID keys, or modifies a running Gate.
The old `scripts/deploy-vps.sh` is retired and does not connect to the target.
For an existing Gate, back up and migrate explicitly, keeping the public origin,
owner token, state, SSH key and any VAPID keys. A clean Gate starts with no rooms.

From v0.9.33, Push wake is off by default. If you need it, set `HERDGATE_ENABLE_PUSH=1`
(and optionally `HERDGATE_PUSH_SUB` to a VAPID contact URI); `HERDGATE_NO_PUSH=1`
takes precedence. Existing VAPID keys are untouched while wake is off.

On the phone, notifications are opt-in by a tap: PWA → **⋯ → Enable notifications** (iOS: add the
app to the Home Screen first). Until 0.15.0 the app subscribed without ever asking, every browser
refused, and no device had a subscription. To prove the path end to end, sign in to `/admin` →
Devices → *Gửi thử* on that device; a notification appears with the PWA closed.

A PWA room with a Noise host pin no longer accepts plaintext pane data or a different
host key.

### Where the two fingerprints are read

Both are `SHA256:` + 43 characters, the way `ssh-keygen -l` prints a key. Neither is a secret.

| Line | Where | What it is |
| --- | --- | --- |
| `E2E host key` | `herdgate status` on a host; `/admin` → the rooms table, under the host's name | The SHA-256 of the host's E2E public key. A device's PWA shows this line on the room's first handshake and asks the owner to confirm it before it pins anything; a skipped question comes back on the next load. |
| `Khoá SSH host của gate` | `/admin` → the gate's facts; the comment `herdgate connect` writes under `Host …` | The SHA-256 of the Gate's SSH host key — what every ssh client is asked to pin on its first connection. |

The publisher writes `identity.json` (these two lines, the Gate's URL, the room, the time) in its
state dir at every hello the Gate answers; `herdgate status` only prints it. The Gate forwards the
host's line in every roster (`e2eFp`), and a PWA refuses — without asking — a handshake whose key is
not the one the host advertised there.

A device's own Noise identity is a non-extractable `CryptoKey` in IndexedDB (database
`herdgate.e2ekey`, one record), the way the sign-in key already lives; only its public point is in
localStorage (`herdgate.e2epub`). A browser upgraded from an older version has its old
`herdgate.e2ekey` record — the whole JWK — deleted at the next handshake, and a fresh identity is
minted: no host pins its devices' keys, so nothing is lost. A browser without IndexedDB gets no E2E
(the banner, never the exportable form). **Forget token** drops the identity too; the next
handshake mints a new one.

### Client addresses behind a proxy (v0.9.34)

Abuse limits (failed-hello strikes, pairing-code minting, SSH-over-WSS caps) key on
the client address. Connections arriving over loopback — a same-host proxy such as
cloudflared — automatically get a **per-connection** budget, so one abusive client
cannot lock everyone behind the proxy out, and the Gate admits SSH tunnels up to its
global total rather than a collapsed per-address cap. If your edge forwards a real
client IP header, set `HERDGATE_TRUSTED_PROXY=1` (and optionally
`HERDGATE_REAL_IP_HEADER`, default `CF-Connecting-IP`) to restore per-client budgets;
a raw TCP edge cannot convey real addresses, so size the shared budget with
`HERDGATE_SSH_TUNNELS_PER_IP` and `HERDGATE_SSH_TUNNELS_TOTAL`. Pairing-code minting
is bounded per client (10 per 10 minutes), per address (2 pending) and globally (1024 pending). Matching legacy pins are upgraded without re-pairing. Keep the publisher’s
`e2e-host.json` in backups; on a key-change warning verify the identity with the host
admin rather than clearing browser data. Noise does not cover the separate SSH leg.

## Legacy Ovis installations

Current source no longer includes the Ovis fork or `herdgate frontend`. Existing
pinned Ovis installations are not migrated or stopped by this source change. The
Gate PWA and the separate Herdview client do not depend on that service.

## Share Herdview over HTTPS (`act`)

Herdview v1 — `herdview/`, its loopback view on 7474, its operator window on 7847 and
`herdview-operator.service` — left the tree on 2026-12-20; on this machine it had been off since
2026-12-15 (`docs/specs/2026-12-20-remove-old-herdview/README.md`). `herdgate view` now serves Herdview v2
on loopback 7475, from a checkout or from the npm package's static build (README, "Web clients"). What follows is the operator window: its own
port, own unit and own share directory ("Herdview v2" below), with the same security model.

The operator window is an authenticated listener: a Cloudflare named tunnel routes the HTTPS hostname
to it (`http://127.0.0.1:<HERDVIEW_OPERATOR_PORT>`); no inbound port is opened. Never point a tunnel at
a loopback bridge (7475): it has no login. The unit sets `HERDVIEW_OPERATOR_ORIGIN` to the exact HTTPS
origin, `HERDVIEW_OPERATOR_PORT`, and `HERDVIEW_OPERATOR_PASSWORD_FILE` to a user-owned, mode-`0600`
file holding a random base64url password of 32–96 characters. Configure `HERDVIEW_HERDR_BIN` in the
unit for native terminals.

Password login issues a `Secure`, `HttpOnly`, `SameSite=Strict` session cookie. The endpoint checks
the host and HTTPS metadata, and requires the exact `Origin` for login, logout and WebSocket upgrades.
Its CSP restricts scripts to the same origin and blocks framing. HTTP accepts only GET/HEAD and the
login/logout POSTs. After login, the bridge serves the full app and applies the same `act` RPC contract
as loopback. The login is equivalent to granting shell access: share it only with someone you trust to
administer the host. Authenticated assets are `no-store`; the same service worker honors that policy
rather than caching behind the login. A bounded window revokes sessions and shuts down automatically
at its deadline; for a window that stays open, see "Resident window" below.

**Remembered pairings (from 0.16.7).** Herdview's bridges — the loopback bridge and the operator
window — remember pairings on the machine, not only in the browser that made them: the file
`<state dir>/devices.json` (`~/.local/state/herdgate/view/` on Linux, `%LOCALAPPDATA%\herdgate\view\` on
Windows; `HERDGATE_VIEW_STATE` moves the whole directory), mode `0600`, owner-only, at most 64 devices,
never logged. A browser that ticks "Remember" hands its device to that file and keeps no copy; every
page this machine serves boots those hosts and offers their Forget. Through the operator window that
means **whoever signs in can use the remembered pairings — `act` on those rooms — without pairing**;
the same password already gives `act` on this machine. `HERDVIEW_DEVICE_STORE=0` in the unit's (or
shell's) environment turns it off: pages then keep pairings per browser. `herdgate view status`
repeats where the file is.

## Herdview v2 (own port, own unit)

`herdview_v2/` (Next.js inside a custom Node server) has its own port, its own systemd user unit
`herdview-v2-operator.service` and its own share directory `~/.local/share/herdview-v2-operator`. Its
loopback listener is 7475 (`HERDVIEW_V2_PORT`) and its operator window defaults to 7485. `deploy.mjs`
refuses 7474, 7475 and 7847 (the first was v1's loopback port, the last v1's operator window).

```bash
cd herdview_v2
node scripts/deploy.mjs --resident --checkout "$PWD" --sha "$(git rev-parse HEAD)" --dry-run   # read the plan first
node scripts/deploy.mjs --resident --checkout "$PWD" --sha "$(git rev-parse HEAD)"
```

It runs `npm run build`, stages `.next/` (without its build cache), `public/`, `package.json` and `next.config.ts`
into `<share>/app`, links the checkout's `node_modules` beside them (Next resolves itself from there), writes the
window/checkout/port/pinned files, installs `scripts/operator-run.sh` as `<share>/run.sh`, restarts **only**
`herdview-v2-operator.service`, and checks that `/shell.json` on the new port equals the staged one. The base unit
(`ExecStart=%h/.local/share/herdview-v2-operator/run.sh`, `HERDVIEW_OPERATOR_ORIGIN`,
`HERDVIEW_OPERATOR_PASSWORD_FILE`) is written once by hand. A cloudflared config is optional: put its
path in `<share>/tunnel`, otherwise the listener stays on loopback.

Go back: `systemctl --user disable --now herdview-v2-operator.service`. Remove
`~/.local/share/herdview-v2-operator` to forget it.

**From an npm install (after 0.21.0).** An install of the `herdgate` package carries the operator compiled:
`node <install>/dist/view-v2/herdview_v2/server/operator-main.js`, with `HERDVIEW_V2_STATIC=<install>/herdview_v2/out-pkg`
beside the unit's three variables above, serves the package's build behind the same password gate — no checkout,
no `next`, no build on the machine. The unit is the base unit with that `ExecStart`, `WorkingDirectory=<install>` and
the one `Environment` line. `test/npm-pack-boot.test.ts` boots it from the real tarball: the password page, a 401
for the build's assets before it, and the package's document (its CSP hashes) after the sign-in.

## Live shape since 2026-12-15 (this machine)

- v1 is off for good: `systemctl --user disable --now herdview-operator.service` (its `run.sh` also used to start
  cloudflared as a child with no supervisor — the tunnel died with it and raced DNS at boot).
- The tunnel is its own user unit, `~/.config/systemd/user/herdview-tunnel.service`:
  `cloudflared --no-autoupdate --config ~/.cloudflared/herdview-operator.yml tunnel run herdview-operator`,
  `Restart=always`, `RestartSec=5`, `After=network-online.target`, enabled. The ingress points at the v2
  operator window `127.0.0.1:7848` (`HERDVIEW_OPERATOR_PORT=7848`, `HERDVIEW_OPERATOR_RESIDENT=1`,
  `WorkingDirectory=<repo>/herdview_v2`); the loopback listener is 7475 (`herdview-v2.service`).
- Both v2 units run **from the source checkout** (not `deploy.mjs`): a deploy is merge → `npm run build` in
  `herdview_v2/` → `systemctl --user restart herdview-v2.service herdview-v2-operator.service` → probe
  `/shell.json` on 7475 and 7848 for the new shell id. The build rewrites `.next` under the running servers, so
  the window is down from the build's start until the restart; restart both right after the build (the servers
  cache `shell.json` and `sw.js` at boot).

## Source checkout behind cloudflared

If you are developing or already run from the checkout, bind the cloud to
`127.0.0.1` and publish it through a Cloudflare tunnel. Two shapes:

### A. Quick tunnel (no DNS setup, throwaway URL)

```sh
# terminal 1 — the cloud
# From the checkout; use a disposable private directory.
trial=$(mktemp -d)
(umask 077; openssl rand -base64 32 > "$trial/owner-token")
HERDGATE_ACCOUNT_TOKEN_FILE="$trial/owner-token" HERDGATE_STATE="$trial/state.json" npm start

# terminal 2 — a trycloudflare URL (random, changes every run)
cloudflared tunnel --url http://127.0.0.1:8787
```

Use the printed `https://<random>.trycloudflare.com` as the public URL. Nothing to configure; fine for testing.

### B. Named tunnel + your domain (stable hostname)

```sh
cloudflared tunnel login                     # once, picks a zone
cloudflared tunnel create herdgate
cloudflared tunnel route dns herdgate herd.example.com

cat > ~/.cloudflared/herdgate.yml <<'YML'
tunnel: herdgate
credentials-file: /absolute/path/to/.cloudflared/<TUNNEL-ID>.json
ingress:
  - hostname: herd.example.com
    service: http://127.0.0.1:8787
  - service: http_status:404
YML

cloudflared --config ~/.cloudflared/herdgate.yml tunnel run
```

Then start the cloud with the hostname pinned:

```sh
install -d -m 700 "$HOME/.herdgate"
# First install only; preserve the token file on upgrades.
(umask 077; set -C; openssl rand -base64 32 > "$HOME/.herdgate/owner-token")
export HERDGATE_ACCOUNT_TOKEN_FILE="$HOME/.herdgate/owner-token"
export HERDGATE_STATE="$HOME/.herdgate/state.json"
export HERDGATE_PUBLIC_HOST=herd.example.com
export HERDGATE_PUBLIC_URL=https://herd.example.com
npm start
```

`HERDGATE_PUBLIC_HOST` makes the gateway answer **only** that Host (421 otherwise); `HERDGATE_PUBLIC_URL` builds
the pairing links shown to hosts.

### Funnel vs Tunnel

- **Tunnel** (above): the hostname resolves for everyone, but traffic only flows for this tunnel — which is
  what we want, because herdgate authenticates every request and socket itself (hello-first tokens). Use this.
- **Funnel** (`cloudflared tunnel --url … --hello-world` variants / funnel ingress) would additionally let
  arbitrary internet clients terminate at your origin without a CF account — herdgate's gate is the only
  protection then. It works with the same code (the gate never trusts CF headers), but adds no value and more
  exposure. Not recommended.

## Rehearse before going live (edge-sim)

`npm run edge` runs a local Cloudflare-edge simulator: TLS termination + `Host` rewrite +
WebSocket Upgrade splice — byte-for-byte the origin-side job cloudflared does. It lets you
exercise the public contract (`expectedHost` pinning → 421 on wrong host, the PWA over
TLS, both wss legs) on this machine, with a throwaway dev cert:

```sh
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
  -keyout /tmp/edge-key.pem -out /tmp/edge-cert.pem -days 2 -nodes -subj "/CN=127.0.0.1"

# terminal 1, reuse a local test token file
HERDGATE_ACCOUNT_TOKEN_FILE=/path/to/test-token \
HERDGATE_PUBLIC_HOST=gate.local HERDGATE_NO_SSH=1 npm start
HERDGATE_TARGET_PORT=8787 HERDGATE_PINNED_HOST=gate.local \
  HERDGATE_EDGE_CERT=/tmp/edge-cert.pem HERDGATE_EDGE_KEY=/tmp/edge-key.pem \
  npm run edge                                                          # terminal 2
# → https://127.0.0.1:<port>  (trust the cert or pass --ignore-certificate-errors)
```

Verified by `test/edge.test.ts` and a full headless-Chrome run: sign in → `online` →
machine online → pair read → live Herdr view + SSH hint, all over TLS with both wss legs
through the splice.

For a permanent deployment, prefer a named tunnel on a domain you control. If a quick tunnel
registers but returns 404, check the active tunnel and ingress settings before changing DNS.

### The SSH leg — passwordless logins (publickey)

`hc machine add` shells out to the system `ssh`, which prefers keys and the agent and
refuses to answer prompts when it has no terminal. A device whose machine should add
it non-interactively registers that machine's public key first:

1. In the PWA, open the host's room → **SSH for the Herdr app**, select the exact device ID,
   and add the controlling machine's public key. For Herdr Mobile, add the phone's public key to
   its device ID instead. Do not edit the publisher's `authorized_keys` or copy a private key.
2. Confirm the fingerprint presented by the client matches the Gate's known SSH host fingerprint.
   Pin that key; the TCP edge does not present the VPS admin SSH key.
3. Use the room's device ID as the SSH username. For example, a Core client can run
   `hc machine add d_device@ssh.example.com:2299`. On Mobile, use the reachable TCP edge
   hostname or IPv4 address and port in the machine settings. Password auth with the paired
   device secret also works.

The REST surface (same two identities as `/v1/device/push`: the device's own secret,
or the account token): `GET/POST/DELETE /v1/device/sshkey`. Ed25519, RSA and ECDSA
(nistp256/384/521) keys are accepted; signatures are verified per RFC 4252 §7.

### Sign-in keys on the phone, and pairing by phone

A device (the PWA in a browser) signs in with its password. It can also hold a **sign-in
key**: a P-256 WebCrypto key pair generated in the browser — the private half is
non-extractable and never leaves it, the public half sits on the device's record at the
Gate. The browser proves possession against a one-use, 30-second challenge; the Gate holds
no secret on that path. One key per gate per browser (IndexedDB), so it survives reloads.

**Three identities, one device** — the `Danh tính` column of `/admin` → *Thiết bị*:

| Identity | How it signs in | Column says |
|---|---|---|
| `password` | the device password, as before | `mật khẩu` |
| `password+key` (the default once a key exists) | password **or** key | `mật khẩu + khoá` |
| `key-only` (the person's choice, **one way**) | key only — the password is deleted at the Gate | `chỉ khoá` |

- **A key is made only on a click, never by itself**: PWA → ⋯ → Settings → **Create and
  attach sign-in key**. A browser paired by phone (below) gets one with the pairing.
- **Rotate key** (Settings) makes a new key current and forgets the old one on the next
  connection. A device holds at most 3 keys.
- **Key only** (Settings) deletes the device's password for good, after a confirmation that
  says what dies with it: SSH **by password** for that device. Herdr Mobile must then use a
  public key registered for the device (the recommended path above). A WebCrypto key cannot
  do SSH — an SSH client needs an OpenSSH private key — so **SSH itself is unchanged**:
  password or publickey.
- **The browser lost its IndexedDB** (site data cleared, private mode): it cannot prove the
  key, and Settings says it has none. Pair the device again (owner token, or by phone below)
  and revoke the old record on `/admin`; a public key left behind is harmless without its
  private half.
- **The owner forgets a key**: `/admin` → *Thiết bị* → **Khoá đăng nhập (n)** → **Quên**
  (`DELETE /v1/device/signkey {device, kid}`). If it is the device's last way in, the Gate
  answers `409 last credential` and the panel says so: revoke the device instead. **Key (n)**
  on the same row is the SSH key count — the two buttons are unrelated.
- **Rolling the Gate back** to a release without G2 while a device is `key-only`: that Gate
  knows no hello by key, so the browser is locked out. Keep a password on devices you may
  need under the old Gate, or pair them again after the rollback.
- **Emergency off switch**: `HERDGATE_DEVICE_KEYS=0` in the Gate's environment. A hello by
  key or a pairing proposal becomes a bad hello, `key.*` answers `unsupported`,
  `/v1/auth/challenge` is 404; passwords and tokens work exactly as before, and the log says
  `device sign-in keys are OFF`. A `key-only` device cannot sign in while it is off. Any
  other value leaves the keys on and is said in the log — only exactly `0` switches off.

**Pairing a new browser by phone** — no owner token to copy. On the new browser's sign-in
screen, **Pair by phone**: paste the room link (`…/#room=r_…`) or the room id, a name, read
or act, **Show the code**. The browser makes a key if it has none, proves it, and shows a code
(`XXXX-XXXX`, valid for 5 minutes). On a phone that is paired to that room **with `act`**
and holds a sign-in key, the **Pair a new device?** dialog opens: type the code, **Approve**
(or **Deny**). `read` is granted at once; `act` still asks the host, exactly as the owner's
pairing does. The new browser lands in the room with a password *and* its key. The code is
shown on the proposing screen only and typed on the phone — never sent to it — so a right
code means a person is looking at that screen. Limits: 60 s to propose after proving the key,
5 proposals per key per 10 minutes, 2 open proposals per address, 256 pending in all.

**Reading the log** (stderr / the journal — never a code, signature, challenge, password or
token):

- `device d_… (owner) connected by key k_…` — a hello by key. By password:
  `device d_… (owner, device secret) connected`.
- `device d_… attached key k_… (name)` · `device d_… removed key k_…` (a rotation) ·
  `device d_… removed key k_… by owner` (the admin's Quên) · `device d_… dropped its secret
  (key-only)`.
- `pair offer po_… room r_… (name, scope, key k_…) by <address>`, then
  `… approved by device d_… → device d_…` · `… denied (<reason>)` · `… expired` ·
  `… cancelled (proposer gone)`; `device d_… refused offer po_… (<reason>)` — a wrong code
  costs nothing, a wrong proof also strikes the address.

### Resident window

Use resident mode only when Herdview must be reachable continuously. This is a
long-lived public `act` endpoint behind Cloudflare Access and the operator
password: anyone who passes both gates can administer the host. Keep using a
bounded `--expiry` window for temporary access. A resident session ends after
12 hours without an authenticated request or 30 days from sign-in, whichever
comes first. An open page's session polls count as requests. Sessions are held
in memory and are lost on restart.

Deploy from a durable, pinned checkout outside `/tmp` (on this machine both units run from the source
checkout instead — see "Live shape since 2026-12-15"):

```bash
cd /path/to/pinned/herdgate/herdview_v2
node scripts/deploy.mjs --resident --checkout "$PWD" --sha "$(git rev-parse HEAD)"
```

The deploy records the SHA in `share/pinned` and writes a systemd drop-in with
`Restart=always` and `RestartSec=3` without changing the base unit's environment.
The launcher sets `HERDVIEW_OPERATOR_RESIDENT=1`; do not set
`HERDVIEW_OPERATOR_EXPIRES_AT` in the unit. The deploy restarts the unit but does
not enable it at login. Use `--dry-run` to inspect the plan without applying it.

Stop and disable it with `systemctl --user disable --now herdview-v2-operator.service`. To return to
a bounded window, stop and disable first, remove the `resident.conf` drop-in and
resident `window` marker, reload the user unit configuration, then deploy with
`--expiry`. Confirm the effective restart policy is `Restart=no` before starting
a bounded window.

**The pin is checked at start.** `deploy` writes the SHA it served into
`share/pinned`; `run.sh` compares it with `git -C <checkout> rev-parse HEAD`
before starting the tunnel or the server, so a checkout left on another commit
(the window would serve code nobody deployed, against a `dist` built from the
pinned one) refuses to start:

```
checkout /path/to/pinned/herdgate/herdview_v2 is <sha>, pinned is <sha>: refusing to start
```

Fix by moving the checkout back to the pin (`git -C <checkout> checkout <sha>`)
or by deploying the commit that is checked out (`--sha <sha>`); a deploy prints
`pin moves <old> → <new>` when it changes it. With no `pinned` file — a bounded
window — the check does not run.

### Checking the public site through Cloudflare Access

If Cloudflare Access sits in front of the hostname (unauthenticated `GET /`
answers `302` to `<something>.cloudflareaccess.com`), `verify-public.mjs` and the
smoke script stop with exit **2** and
`Cloudflare Access is in front — GET / → 302 <host>; cần service token: …`.
That is not a broken window: nothing on this machine can read the site without a
service token. Exit **1** is still "the window is wrong"; exit **0** is
"checked, correct".

Create the service token (repo owner, in the Cloudflare dashboard):

1. Zero Trust → Access → Service Auth → Service Tokens → **Create Service
   Token**. Copy the Client ID and Client Secret now — the secret is shown once.
   Name it for the host it serves, e.g. `herdview-smoke`.
2. Zero Trust → Access → Applications → the application for
   `herdview.phuongnb.io.vn` → **Policies** → **Add a policy**: Action
   **Service Auth**, `Include` → **Service Token** → that token. Leave the
   existing human policy (email/IdP) in place; policies are OR-ed.

Then hand the pair to the run, from the shell of that run or from an
`EnvironmentFile=` in the drop-in — both in the unit's environment, never in a
file next to the build, never on the command line:

```bash
# the same 0600 file a drop-in would load; nothing typed on the command line lands in the shell history
set -a; . ~/.config/herdview-operator/access.env; set +a
node ~/.local/share/herdview-operator/smoke-public.mjs; echo $?
```

In a drop-in, `EnvironmentFile=%h/.config/herdview-operator/access.env` (mode
`0600`, created and kept by the repo owner; the deploy scripts never write or
print `Environment=`). Both variables or neither: setting only one is an input
error (exit 2) naming the missing one. The values are never printed, not in a
check line, an error or the `detail` field — a token that leaks into a cron log
is a token that has to be rotated.

The WebSocket leg is the exception: Node's global `WebSocket` cannot carry
headers, so an Access-protected smoke run marks the four socket checks `skip`
with the reason `Access headers cannot reach the WebSocket` instead of failing
them. The HTTP checks (gate, cookie, byte-for-byte build, session, logout) still
decide the verdict. Running the smoke from the host with a header-capable
transport (`ws`, the default for the script) checks the socket too.

## The SSH leg is not a Cloudflare-TCP leg — three ways in

Phones speak plain SSH to `host:port`; Cloudflare Tunnel only carries TCP for clients
running `cloudflared access`, which the phone does not. Reachability options, in order
of setup cost:

1. **LAN / same network** — `HERDGATE_SSH_BIND=0.0.0.0`, phones dial the machine.
2. **IPv6 AAAA** — a DNS-only `AAAA` record to the gate machine's global IPv6;
   `~/.local/bin/herdgate-ssh-ddns` + the `herdgate-ddns` timer keep it current (needs a
   Cloudflare API token + `ufw allow`). This only works where the router passes inbound
   IPv6: the home gate's does not (checked from the phone's cellular network many times,
   last on 2026-11-25), so it is not an option there.

3. **Tokenless TCP edge (recommended for a VPS)** — one TCP connection from Herdr
   Mobile maps to one WSS connection to the public gate. The edge never terminates
   SSH. Use the existing Herdgate SSH host key on the phone, not the VPS admin key.

**None of the three available? Keep the default `HERDGATE_SSH_BIND=127.0.0.1`.** Every phone
reaches the sshd through the Cloudflare Tunnel anyway (`/v1/ssh/ws`, the `ssh-ws` leg, piped into
the sshd in-process), so a public listener buys nothing and exposes the SSH port to the Internet.
That is the home gate's configuration since 0.15.0.

### Deploy the tokenless TCP edge on a VPS

Use a public IPv4 VPS with Node 22+ installed system-wide. The Cloud release
includes the compiled TCP edge and a separate systemd unit. See the
[Cloud README](templates/cloud/README.md#optional-native-herdr-mobile-on-cellular).
For an existing standalone deployment, its old unit and config still work.
The edge caps concurrent sessions at 3 per IP and 6 total by default; the
Gate's tunnel caps still apply, and it may see several clients as one source
behind a proxy. Test the edge directly from Mobile over cellular and verify
the pinned Gate SSH key before switching any DNS-only records. Keep the HTTPS
Gate hostname unchanged.

### Legacy authenticated SSH bridge

The older SSH bridge is also available, but requires an account owner token on
its VPS and shares one upstream connection:

```sh
# on the VPS (Node ≥ 22, one file, no dependencies):
node ssh-bridge.ts   # env: HERDGATE_URL, HERDGATE_BRIDGE_TOKEN (the account token),
                     #      HERDGATE_BRIDGE_BIND/PORT (default 0.0.0.0:2299),
                     #      HERDGATE_BRIDGE_PUBLIC_HOST/PORT — advertise what phones dial
```

The bridge dials the cloud over an OUTBOUND WebSocket and pipes raw SSH bytes both
ways; the cloud feeds them into its sshd through ssh2's `injectSocket`. Device-key
auth, act-scope enforcement, the read-only allowlist and brute-force strikes all stay
in the cloud. The legacy bridge credential is the account (owner) token. While a bridge with an advertised address is connected, the
device hello's `ssh {host, port}` points phones at it; disconnect it and the hello
falls back to the gate's own address. Verified end to end through the real Cloudflare
tunnel: pair over wss → SSH the bridge → `hello` (32 methods), `server.status`, and
`terminal.send` refused with the act-scope error.

The public HTTP/WSS surface continues to go through the tunnel.

### When the publisher and gateway run on the same machine

Set `HERDGATE_AGENT_LOOPBACK_PORT=8833` in the publisher's `herdgate.env`
(use the gateway's actual port). Keep `HERDGATE_URL` set to the canonical public
URL. The publisher dials `127.0.0.1` with the public `Host` header, so gateway host
validation and room-token authentication still apply. This opt-in mode uses the
existing `ws` dependency from the npm installation; the standalone plugin uses
Node's native WebSocket by default. Restart only the publisher. Remove the line
to restore the public transport. No client SSH configuration changes are needed.

For the standalone Linux Mobile TUI publisher (`src/host/mobile-tui.ts` up to 0.21.0;
`dist/host-runtime/src/host/mobile-tui.js` in a release after it, which ships no TypeScript),
set `HERDGATE_AGENT_LOOPBACK_PORT` in its **process environment** (for systemd,
a drop-in with `[Service]` and `Environment=HERDGATE_AGENT_LOOPBACK_PORT=8833`,
using the actual local port). Keep the public `HERDGATE_URL`, the existing room
and the device scope. Only enable this when the Gate is on the same machine.
Restart that Mobile publisher alone in a maintenance window and verify its
journal reports `cloud hello: … via loopback 127.0.0.1:…`. Reconnect Mobile
and test the existing entry. Remove the drop-in setting and restart the same
publisher to roll back. This does not change the public WSS leg on the VPS,
the SSH host key, or the Herdr server.

## Check the serving bytes before and after a pin change

`herdgate release` collects evidence on the host that publishes. It is read-only:
nothing in it publishes, deploys, restarts a unit or writes a pin.

```sh
# before: what the pinned release claims
herdgate release record --version 0.16.11 --tag v0.16.11 --commit <40-hex> \
  --tgz /path/to/bom0792-herdgate-0.16.11.tgz \
  --pinned ~/apps/herdgate-gate/herdgate-cloud-0.16.11 \
  --unit herdgate.service --host gate.example.com --environment gate

# after the switch: re-read the process, the pin digests and the served bytes
herdgate release prove deploy rel_<commit7>_<version> \
  --pinned ~/apps/herdgate-gate/herdgate-cloud-0.16.11 \
  --unit herdgate.service --environment gate
herdgate release prove probe rel_<commit7>_<version> --host gate.example.com
```

Exit codes: `0` every step that ran passed, `1` a step failed, `2` bad input,
`3` nothing failed but evidence is incomplete. `3` is the normal answer before the
owner has approved a deploy (`pending`) or when the registry has not propagated the
version yet; it means *not proven*, not *broken*. A `fail` on `deploy` means the
running process, its working directory or the pinned version does not match — stop
and read the table before touching anything. The probe compares every file under
`runtime/web` of the pinned release against what loopback serves for that `Host`;
HTTP 200 alone is not a match.

Records live in `~/.local/state/herdgate/release-proof/records/` (mode 0600, one
file per release) and hold no absolute paths, unit bodies, environment variables or
tokens: release directory, timestamp, `NRestarts` and sha256 digests only.

`herdgate release approve` writes the owner's word only when the newest
`bump`/`tag`/`package`/`registry` proof passed and the newest proof of every suite
name passed; otherwise it refuses and names each step that is red or missing, and
the file is left untouched. A red record is re-proven (`record`/`prove`), never
approved past — there is no skip flag. Re-approving an approved record still writes.

## Measure Mobile latency

For a local baseline with an isolated Herdr 0.9.5 server, pane, Gate and TCP
edge (no live rooms or keys), run:

```sh
TEST_HERDR_BIN="$(command -v herdr)" node scripts/bench-mobile-tui.mjs 25
```

Compare native Herdr, the Core adapter over local pipes, and the full Mobile
transport over loopback. The script reports key-to-ANSI, Send-to-ACK and
Send-to-ANSI separately; attach is measured separately from steady-state
input. This does not include cellular RTT or the official app's rendering.
An observe/read-only TUI attachment instead polls every 1.25 seconds; its
refresh interval is not comparable to the native interactive stream.

## Keep the Gate running

Use the packaged [systemd unit or Compose](templates/cloud/README.md) on Linux.
For a foreground source/npm install, set a persistent state file and use
`HERDGATE_ACCOUNT_TOKEN_FILE` instead of storing the token in a unit, plist, or
shell history. Run the reverse proxy or tunnel separately.

## Migrate the Linux TUI publisher

On the host, use Node 22+ and run as the user who owns the running Herdr TUI
and the systemd user unit. Verify publisher/remote access before starting and
pick a window when a short remote disconnection is acceptable:

```sh
systemctl --user is-active herdgate-home-tui.service
herdr status server --json
npx --yes @bom0792/herdgate@latest migrate
npx --yes @bom0792/herdgate@latest status
```

**A restart ends everything in the unit's cgroup — list it first.** systemd stops a unit by
signalling every process in its cgroup, children of children included. Herdr's remote client
starts `herdr server` itself when none is running, from a bridge that is the publisher's child:
on such a machine the Herdr server and every pane's program live in the publisher's cgroup and
die with it (measured 05/12: a publisher restart took a 9-pane Herdr TUI down; the phone's
reconnect started a new server 23 s later — the layout came back, the running programs did not).
Before any restart or `update`, read the whole cgroup, not only what a name pattern finds:

```sh
cat /sys/fs/cgroup/user.slice/user-$(id -u).slice/user-$(id -u).service/app.slice/herdgate-home-tui.service/cgroup.procs
```

Either run the Herdr server under its own unit, or set `KillMode=process` on the publisher unit
so a publisher restart leaves the Herdr server alone (the server is started with `setsid`, and
the bridge that started it may end at any time — it is meant to outlive the bridge). With
`KillMode=process` the publisher's own shutdown still ends its bridges (`ssh.closeAll()`), and
systemd logs one "remains running after unit stopped" / "Found left-over process … Ignoring"
line per surviving process at each restart: noise, not an error. The mobile-tui-control unit
deserves the same drop-in: a remote client can start a Herdr server under any publisher.

For a new host with no previous publisher unit, use `herdgate setup` after
pairing instead. Migration only adopts the known legacy Herdgate home unit.
It stages the publisher under `${XDG_DATA_HOME:-$HOME/.local/share}/herdgate/home-tui/releases`,
reuses the existing room config, and checks for a Gate hello from the new
systemd invocation. If the new publisher cannot connect, it attempts to
restore the previous service. It does not stop or update the Herdr server.
If Herdr's executable or socket is not at the default path, pass
`HERDR_BIN_PATH` and/or `HERDR_SOCKET_PATH` when running setup or update.

After success, reconnect from the remote Herdr TUI and confirm the existing
session is reachable. If migration fails, check
`journalctl --user -u herdgate-home-tui.service` locally; do not re-pair or
share tokens or keys. Use `herdgate update` for later main-publisher updates.

### Upgrade boundaries

- The publisher CLI updates the main TUI service only. It does not deploy
  the Gate, web/PWA, Cloudflare tunnel, VPS TCP edge, or independent Mobile
  read/control services. Maintain and verify those separately.
- Herdr Mobile Core, Mobile TUI read and Mobile TUI control are different
  targets. Preserve the room, SSH key and scope of each entry. Do not turn a
  read device into an interactive device just to resolve a connection issue.
- If several phone entries use the same public IP and a new one cannot
  connect, close unused entries and retry. Check the TCP edge logs before
  attributing the failure to the connection limits.

## Operational notes

- Preserve the Gate state and SSH host key in protected backups. Deleting
  state loses room/device registrations; replacing the host key invalidates
  clients' pins.
- **Keep a copy off the machine.** `node scripts/gate-push.mjs push --to <user@host>
  --path <dir>` ships the newest `gate-backup` archive as an AES-256-GCM blob and
  verifies the remote sha256; `auto` reads `~/.config/herdgate/backup-remote.json`
  and is a no-op until that file exists (the `herdgate-gate-push.timer` pattern).
  Run `export-key` once and store the base64 key in a password manager — the remote
  only ever holds ciphertext, so the key is the only way back.
- **Rotate the account token** by replacing the private token file (or old token environment value) and restarting the Gate. Update browsers that use the owner token; browsers holding a sign-in key, or paired by phone, do not use it and need nothing.
- **Logs** go to stderr (agent connect/pair events). Payloads are never logged — keep it that way.
- **Watch the exposure**: `curl -s https://host/healthz` public; everything else needs tokens.
