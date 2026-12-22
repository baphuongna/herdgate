# Gate data plane — a photo crosses, a terminal fills, nothing is killed for being slow

Asked for on 2026-12-20, the day after the Gate's security review: *"không truyền ảnh được"*, *"terminal hiển thị
không đẩy đủ"*, then *"nếu lấy RustDesk làm core thì hiệu năng và bảo mật tốt hơn không"* and *"làm plan theo khuyến
nghị"*. Every number below was measured on this machine that day (`01-measurements.md`); the harnesses that produced
them lived outside the tree (`/tmp/hg-tunnel/`, `/tmp/hg-bench/`) — ticket 01 brings them in so the fixes have loops.

Code goes to the branch `gate-data-plane`, merged on the owner's word. Ticket 02 is a hotfix candidate on its own.

## What was found

| | Measured 2026-12-20 [Đ] |
|---|---|
| A 300 KiB photo from the PWA | **never crosses.** The PWA sends the whole photo base64 in one text frame (`src/web/app.js:1744-1780`): 410 KB, over the gate's `MAX_FRAME_BYTES` 256 KiB (`src/protocol/envelope.ts:15` → `maxPayload`, `src/cloud/gateway.ts:689`) → the device socket is closed **1009**. The host allows 4 MiB (`plugin/server/attachments.mjs:23`), so anything over ~190 KiB raw is lost. Deterministic: `upload-frame` harness, red; the old attachment test is green because it bypasses the gate. |
| The gate's data path, text JSON + base64 (`gateway.ts:966` shape), 180 KiB blocks | 0.61 Gbps, **event-loop block up to 18.4 ms per frame**, +33% bytes on the wire (i5-6300HQ, loopback, 512 MiB) |
| Same path, 64 KiB blocks | 0.99 Gbps, block 9.2 ms |
| Binary frames — what `ssh-tcp-edge.ts:66-74` already does | **1.39–1.44 Gbps, block 0.02 ms, 0% overhead** |
| 12 MiB through the SSH leg with the reader paused 2 s, `SO_RCVBUF` 16 KiB | green, every byte in order — the SSH window + `ssh.flow` (`src/cloud/sshd.ts:376,414`) is sound; what is not sound is the policy around it |
| Where the data plane kills or drops instead of waiting | `gateway.ts:528` terminate when `bufferedAmount + size > 1 MiB`; `gateway.ts:1028` terminate when the sshd socket's `push` returns false; `ssh-tcp-edge.ts:66` destroy over 512 KiB buffered; `src/cloud/sshd.ts:484` and `plugin/server/ssh.mjs:489` **silently drop** a `ssh.data` whose `b64` is over 400 000 characters; `ssh-bridge.ts:60-78` pumps with no backpressure at all |
| A `read` device's `hc <verb>` | `ssh.granted` for `hc run id`, `hc exec -- sh -c …`, `hc send …`, `hc server stop` — `plugin/server/ssh.mjs:470-477` spawns any `hc` argv for both scopes; `READ_METHODS` (`:22-34`) filters only the JSON-RPC inside `hc connect`. **CRITICAL-1** of the review, and it is the control plane, not the data plane. |
| Would a Rust relay exe fix any of this? | Throughput ceiling yes (~5–10×, estimated, not measured), the user's symptoms no (traffic is 1–5 Mbps against a 600–1000 Mbps path); security findings **none** — `02-rust-relay.md`. |

## Decisions, one line each (the long form is `00-decisions.md`)

1. The gate's 256 KiB frame cap stays; things that are bigger travel in blocks under it.
2. A slow reader is paused and given a deadline; it is never terminated for buffering.
3. Binary frames replace JSON + base64 on the hot paths, negotiated in `hello`, text kept as the fallback.
4. Every inbound frame is checked against one table; an oversized `ssh.data` is answered and logged, never dropped.
5. `hc` argv is an allowlist per scope; anything not on the list is `ssh.denied`.
6. Rust only at the written thresholds, and then it **replaces** the pump — it is never a third implementation beside the Node fallback. No AGPL code.

## The tickets

- `01-the-harnesses-live-in-the-tree.md` — **done** (`175df401`): the two tunnel harnesses and the bench move from
  `/tmp` into `test/`; the photo stays red as a `todo` until 03.
- `02-a-read-device-runs-only-the-probes.md` — **done** (`44fc6dc1`), hotfix candidate: the `hc` argv allowlist per
  scope. No wire change. Closes CRITICAL-1.
- `03-a-photo-crosses-the-gate-in-blocks.md` — **done** (`736ee25b`): `attachment.begin / chunk / commit`,
  64 KiB raw blocks, reassembled on the host by the code that saves today. Turns 01's red test green.
- `04-a-slow-reader-is-paused-not-killed.md` — **done** (`5147c4d4`, + the hold race under 06): every kill point on the data plane
  becomes pause + 30 s no-progress deadline, closed with a reason.
- `05-bridge-frames-are-binary-like-the-tcp-edge.md` — **done** (`91ce0523`, `a8935287`): the `herdgate-via` bridge
  socket carries `bridge.data` as binary frames after a negotiated `hello`; text stays for old bridges.
- `06-ssh-data-on-the-agent-leg-is-binary.md` — **done** (`87bdf795`): the publisher↔gate leg carries
  `ssh.data` bytes in binary frames, negotiated in the agent `hello`; pacing and `ssh.flow` unchanged.
- `07-every-frame-is-checked-against-one-table.md` — **done** (`e1c132d3`, `0bb9bc5f`): one shape table for every
  inbound `t` and `payload.op`; the 400 000-character `ssh.data` becomes an answered, logged `ssh.error`.
- `08-attachments-need-act-and-a-quota.md` — **done** (`3efcf756`; the owner confirmed both proposed answers on
  2026-12-20, each one constant): uploads are a write on the agent machine; a `read` device is refused, each
  device gets 20 files / 40 MiB an hour (M-2 of the review).
- `09-a-big-herdr-frame-is-read-not-refused.md` — **done** (`01e655b8`): the native Herdr reader's cap is 32 MiB,
  not 1 MiB (a 300×100 truecolour repaint is 1,442,220 bytes on the line); it joins a line once; a stream that
  ends early says why on stderr. F2's H2c.
- `10-a-phone-is-offered-the-cores-credit-window.md` — **done 2026-12-21**: the window is 256 KiB (was 64); a
  clock-free test proves eight pieces before any credit (was two).
- `11-the-gate-offers-ssh-compression-to-a-device-that-asks.md` — **ready-for-human**: the gate offered zlib all
  along (the 2026-12-20 "offers none" was wrong) and now says in its journal when a device negotiated it; a 16 MiB
  repaint crosses at 0.46 % of its bytes for no measurable CPU. What is left is one connection from the owner's phone.
- `12-an-image-needs-core-or-remote-not-the-adapter.md` — **ready-for-human**: README says images are not on the
  adapter's wire (2026-12-21); the ask to Herdr for image placements on the controller stream is the owner's to send.

## Open questions — F2, "terminal hiển thị không đẩy đủ"

Ranked hypotheses and where each is settled:

| | Hypothesis | Settled by |
|---|---|---|
| H2a | A 180 KiB frame blocks the loop for 18 ms while another session's output waits | 05 + 06 (binary frames), measured by 01's bench |
| H2b | `framed:true` is downgraded to line mode for `read` devices (`plugin/server/ssh.mjs:293-297`) | **a door that does not open** (2026-12-20): a `read` device is refused at `herdr machine add` — "remote platform detection failed: exit status: 111" — the bridge answers Herdr's stdin probe only for `act` |
| H2c | The mobile adapter throws on a line over 1 MiB (`plugin/server/mobile-tui-stream.mjs:10,70-71`) | **reproduced, fixed — 09**: 92,709 bytes on the line at 80×24, 1,442,220 at 300×100, against a 1 MiB cap and a core that asks for 500×300 |
| H2d | A `ssh.data` over 400 000 characters is dropped in silence | 07 |
| H3a | The TUI adapter's credit window (64 KiB) is tighter than the link at the phone's round trip | **re-evaluated 2026-12-20 — `08-f2-reevaluation.md` §2, ticket 10**: 0.33 MiB/s against the link's 1 MiB/s at ~180 ms; a 300×100 repaint 4.5 s |
| H3b | The home link itself | **measured — `08` §4, the owner's hand**: the wired NIC negotiated **10 Mb/s** on a cable that should give 100 or 1000 (8.5 Mbps up measured; the 5 GHz Wi-Fi idle) |
| H3c | An image never reaches the phone | **by Herdr's design — `08` §3, ticket 12**: the controller stream carries text only; images ride Core or `herdr --remote` |

The owner's two conditions, asked again on 0.21.0 — *đủ nhiều data* and *hiển thị được ảnh* — are answered in
[`08-f2-reevaluation.md`](./08-f2-reevaluation.md): what each path can carry, the window measured with
`test/tools/mobile-credit-bench.mjs`, the image probe `test/tools/herdr-image-paint.mjs`, the link and the round trip
measured with `ethtool`, `curl` and one SSH round trip through the tunnel, and the order of work.

## Not in this spec

- The Rust relay — `02-rust-relay.md` holds the evaluation, the thresholds, the npm packaging model and the license
  boundary. Nothing is built until a threshold is met.
- Gate identity (B2–B4 of the review: Gate Key, sshd on the host, `e2e-required`, a scoped bridge token, per-IP caps
  with `trustedProxy` on by default): the review itself now lives in
  [`../2026-12-22-gate-security-review/`](../2026-12-22-gate-security-review/README.md) (recovered 2026-12-22 from the
  Pi session of 19/12, verbatim, with the status of every finding), and the sibling spec is
  [`../2026-12-22-gate-identity/`](../2026-12-22-gate-identity/README.md) — six tickets, written 2026-12-22.

## Release record

- **2026-12-20 — 0.19.3** (tag `v0.19.3`, commit `3c290c00`, `@bom0792/herdgate@0.19.3` on npm): ticket 02's fix
  released alone, cut from `v0.19.2` — one commit, `243853a0`, the code of `44fc6dc1` — plus the version strings.
  `main` carries the same fix as `7bc16d67`. Tickets 01 and 03–08 (`gate-data-plane`) are not on that line; they
  merge into `main` and ship with the next release. Proof record `rel_3c290c0_0.19.3`.
- **2026-12-20 — license**: the repository is Apache-2.0 (`LICENSE` at the root, on `main`); `herdapp/` keeps its own.
- **2026-12-20 — the branch after `main` was merged into it** (`9c667c0b`): root check clean; root test 1,117 —
  1,101 pass, 0 fail, 16 skipped (the live suites, run apart: 27/27, `agents-plugin-e2e` test 1 failing once under
  load as it does and passing alone). Merge-ready: `git merge-tree` reports no conflict left with `main`.
- **2026-12-20 — merged (`17bb0993`), released in 0.21.0 (`422ebdfc`, on npm 22:13), deployed here 22:49–22:52** (the owner's
  "merge", then "làm"): the gate 0.16.11 → 0.21.0 (`herdgate.service`, `~/apps/herdgate-gate/herdgate-cloud-0.21.0`, built by
  `scripts/build-release.sh` from `git archive v0.21.0`; its runtime is the registry package's `dist/cloud-runtime`, 17 files by
  bytes); the home-TUI publisher and the mobile control 0.16.6 → 0.21.0 (`~/apps/herdgate-release/v0.21.0`: the registry package
  + the tag's lock, `npm ci --omit=dev --ignore-scripts`, patch-ssh2). Rehearsed first on a copy of the state and the SSH host key
  (ports 18833/12299): publishers 0.15.3, 0.16.6 and 0.21.0 and both mobile controls connect, the SSH leg carries both ways, the
  gate's log holds no refusal; on that copy a `read` device ran `hc run` through the 0.16.6 publisher — CRITICAL-1, live until
  then — and 0.21.0 refuses it. State and keys backed up under `~/.local/state/herdgate/backup-pre-0.21.0/` first. After the
  switch: three agents back within a second (the laptop's old publisher among them), the phone's TUI on the 0.21.0 core,
  `release prove probe` pass (17/17 files, healthz), `prove deploy` pending only on the record's approval — its suites were
  never recorded, so `approve` would refuse. Each unit's `pin.conf.<old version>.bak` is the 30 s rollback.
- **2026-12-20, 23:16 and 23:24 — a probe of the F2 re-evaluation stopped the owner's live Herdr server, twice.**
  `image-paint.mjs` retyped the isolated-server environment from a display cut at column 200 and lost
  `HERDR_SOCKET_PATH`, `HERDR_CLIENT_SOCKET_PATH`, `HERDR_SESSION`, `HERDR_ENV` = `undefined`. Run from a pane inside
  Herdr, where those four name the live server (`~/.config/herdr/herdr.sock`), every `herdr …` of the probe went there:
  four workspaces created in the live TUI (`w33`–`w36`, closed again since), a script run in a pane, and `herdr server
  stop` in its `finally` — the TUI died both times and the publisher answered `server_not_running` from 23:16 to 23:24;
  the twenty minutes 17:52–18:12 carry the same signature (`closed-why.mjs` lacked the same four and left `w33`
  behind). The owner restarted Herdr each time. **Since:** one place knows the list — `test/herdr-isolated.helper.ts`
  (`isolatedHerdrEnv`; and `stopIsolatedHerdrServer`, which asks the status with that same environment and runs
  `server stop` only when the socket lies inside the harness's own directory). `test/herdr-tui-e2e.test.ts` uses both
  (3/3 with a real Herdr); `test/herdr-isolated-env.test.ts` proves it with a stand-in and, opt-in, with a real Herdr
  started from an environment that carries the live pane's variables (5/5, the live server untouched). The ad hoc
  probes are deleted; a harness takes its Herdr environment from the helper, never from a retyped line.
- **2026-12-20, after 23:30 — F2 re-evaluated on 0.21.0** (the owner: "đánh giá lại phần truyền dữ liệu, phần terminal phải
  đủ nhiều data và phải hiển thị được ảnh") — [`08-f2-reevaluation.md`](./08-f2-reevaluation.md). Three findings, each
  measured: the TUI adapter's credit window is the tighter of today's limits (64 KiB at a ~180 ms round trip is
  0.33 MiB/s; the link's 1 MiB/s; 256 KiB — a real core's window — would make the repaint 4.2× faster: ticket 10);
  the home link is a **10 Mb/s negotiation** on the wired NIC (8.5 Mbps up, the Wi-Fi idle at 433 Mbit/s: the owner's
  hand); and **no image is on Herdr's controller stream** — the TUI adapter cannot show one, by Herdr's design, while
  the Core and `herdr --remote` paths carry them (ticket 12). Two tools joined `test/tools/`; three tickets opened
  (10 ready-for-agent, 11 needs-info, 12 ready-for-agent). Every Herdr the probes touched was the helper's own.
- **2026-12-21, 07:01 — a test of ticket 11 ran the machine out of memory, and systemd stopped Herdr with it.** Not a
  `herdr server stop` this time: no Herdr was touched by a command. `test/tunnel-compression.test.ts` compared the
  4 MiB it received with the 4 MiB it expected using `assert.deepEqual` on two Buffers that differed by one byte per
  64 KiB (the stand-in herdr-core restarted its cell's phase at every chunk): Node builds the diff of two unequal
  buffers in memory, faster than their size — 1 MiB takes 2–3 s, 4 MiB took **8.2 GiB in 40 s** on a 15 GiB machine
  with no swap. The kernel's OOM killer took the test (`Out of memory: Killed process 1795390 (node) … anon-rss:8437612kB`,
  07:01:26.0). The test ran in a Herdr pane, so it lived in `gotty-tmux.service`'s cgroup with the owner's TUI and
  server and all nine panes; the unit's `OOMPolicy=stop` then terminated the whole unit ("A process of this unit has
  been killed by the OOM killer" → `herdr exiting pid=1156906`, every pane `Hangup`). The owner restarted Herdr at 07:13;
  the other three agent sessions died with it. The first attribution — "another probe stopped the server" — was wrong;
  the kernel log (`journalctl -k`) and the unit's (`journalctl --user -u gotty-tmux.service`) are what name an OOM.
  **Since:** the stand-in's phase runs on across chunks (the two buffers are equal); big buffers are compared by
  length and `Buffer.prototype.equals`, never `deepEqual`; and on this machine a test or probe that moves megabytes
  runs under `systemd-run --user --scope -p MemoryMax=… -p MemorySwapMax=0`, where a runaway dies inside its own
  cgroup — the reproduction and the fix were both run that way (the failing test dies at a 600 MiB cap in 10 s; the
  fixed one peaks at 206 MiB). Two things are the owner's, not code: `OOMPolicy=continue` (or a memory limit) on
  `gotty-tmux.service`, so one runaway child costs its own life and not the TUI's; and swap — there is none.
