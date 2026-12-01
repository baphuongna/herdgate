# Bridged streams through the Gate: budgeted by bytes, paced by the publisher

Scale: **LỚN** (protocol surface on the agent leg + production behaviour of every publisher). Status: **applied** on
`fix/ssh-stream-rate` (2026-12-01) and **live on the gate's own host** since 22:41 as a pinned hotfix over v0.15.2 (see
Rollout); other hosts get it with the next release.

## Symptom (live, 2026-12-01 11:00)

An image drawn in a Herdr pane (Kitty graphics, the way Herdr 0.9.5 carries pane images) never arrived on a remote
Herdr client attached through herdgate, and every bridged session on the host dropped with it. The gate's journal:

```
11:00:17 herdgate: refused agent 127.0.0.1#k_910811a9 rate
11:00:17 herdgate: agent r_8bf9e457 (bom-Inspiron-7559) disconnected code=1008 reason="rate" after=32652s
11:00:33–11:00:55  both remote clients (browser, DESKTOP-37QJAHC) re-probe and re-attach, three times each
```

At that moment two `herdr remote-client-bridge` channels were open on the publisher (since 09:15). Nothing else on an
agent socket produces hundreds of frames in a second: `view` replies are one frame every 5 s, pings one every 20 s.

## Phân tích

**Cause, in code.** `src/cloud/gateway.ts` charged every agent-leg message one token out of `RATE_BURST` 120 and
`RATE_MSG_PER_S` 60 — the budget written for `view` replies — *before* decoding it, so a 64 KiB `ssh.data` chunk of a
bridged stream cost the same as a pong. `plugin/server/ssh.mjs` sent each chunk the moment 64 KiB had accumulated,
with no pacing and no backpressure (`src/agent/index.ts` writes straight to the socket). One 10 MiB image is ~160
chunks; in 300 ms that is 160 "messages" against a 120-token bucket. The gate closed the socket (`1008 rate`), the
publisher killed every bridged child, redialled a second later, and the remote clients re-attached into a screen that
no longer carried the image. Isolated reproduction (real cloud, real sshd, real agent + bridge, stand-in bridge
writing N MiB): 4 MiB × 1 and 8 MiB × 1 arrive whole (128 frames in 290 ms — right at the edge); **10 MiB × 1: dropped
after 8.5 MiB, the client hangs**; **6 MiB × 2 (two clients): dropped after 3.75 MiB**. The ceiling for a whole host
was ≈ 120 × 64 KiB ≈ 7.5 MiB per second across every channel.

**What is not the cause.** Under the ceiling the bridge is byte-transparent (8.00 MiB of 8 arrived, no byte lost), and
the Herdr client is unchanged by herdgate; the Kitty graphics bytes ride Herdr's own remote protocol. Herdview, the
PWA and Herdr Mobile on the read-only TUI adapter cannot show pane images at all — they mirror `pane.read` text
(Herdr has no image API: "no replacement socket image API"), A09–A11 are deferred in the herdview SDD; that is a
separate, known gap.

**Options.**

1. *Gate only: exempt `ssh.*` frames from the message bucket.* Smallest diff, but an unpaced publisher against an
   un-updated gate (the laptop's, a VPS edge's) still dies on the next image, and a flood of bytes then has no
   ceiling at all. Rejected.
2. *Publisher only: pace `ssh.data` under the old 120/60 contract.* Works against every gate, but caps a host at
   ~3.5 MiB/s and keeps a rule that was never meant for streams; the gate still lies in wait for any other publisher
   (Herdview's host adapter, a future one). Kept as the compatibility half.
3. *Both, by what a stream costs.* The gate budgets `ssh.*` frames **by bytes** (and by a generous message ceiling
   so tiny-frame floods stay bounded), keeps the per-message budget for everything else, and **names the budget in
   its agent `hello`**; the publisher starts inside the old contract and paces inside the published one. **Chosen.**
   Risks: the gate's byte budget lets one publisher push more through the gate (bounded: 16 MiB/s, 64 MiB burst —
   relay work it exists for; the frame ceiling stays 256 KiB). What a slow SSH client does not absorb, ssh2 buffers
   at the gate until its window opens — as before at a quarter of the rate; a compromised publisher flooding a
   stalled client is the residual, bounded by the byte budget. The publisher's queue holds base64 in memory
   (bounded at 16 MiB, then it stops reading its children); two clocks (the gate's and the host's) — the publisher
   uses nine tenths of what it is told, and never less than two frames and one maximum frame per burst.

**The other end of the same pipe: a device slower than its host.** Option 3 lets a host push 14 MiB/s; a phone on
a cellular link may read 2. What the device does not absorb, ssh2 holds *at the gate* (its channel window shuts,
`Channel._write` keeps the chunk and every later one in the stream's write buffer) — the gate never looked at
`write()`'s answer, so the backlog grew with the whole stream: four phones asking for a 50 MiB scrollback at once
was ~190 MiB in a gate the size of a small VPS. Nothing told the host to stop. Fixed the same way, in the gate's
own frame vocabulary (no new message type):

- `src/cloud/sshd.ts`: when `write()` to a device's channel returns `false` (2 MiB held, past ssh2's mark) the gate
  sends the host `ssh.flow { paused: true }` once, and `paused: false` on the stream's `drain` (the device reads
  again). Past `SSH_FLOW_BACKLOG_LIMIT` (64 MiB) it closes that one channel instead — exit 111, `ssh.close` to the
  host, `ssh: <device>/<ch> closed: device too slow (held N MiB for it)` — so a host that predates or ignores the
  hold costs the gate a bounded backlog and one channel, never its memory. Only the data stream holds; stderr is a
  trickle with a drain of its own.
- `plugin/server/ssh.mjs`: `ssh.flow paused` stops reading that channel's child (it blocks on its pipe) and keeps
  its queued frames in the lanes while other channels pass; `paused: false` resumes both, in order. The
  queue-pressure pause lifts around a held channel without unholding it.

SSH semantics worth knowing: a stalled client learns of a close only once it has drained what was already sent its
way — the device sees the `111` the moment it reads again, with the gate's memory already freed.

## Decision

- `src/protocol/envelope.ts`: `RATE_SSH_MSG_PER_S` 600, `RATE_SSH_BURST` 1200, `RATE_SSH_BYTES_PER_S` 16 MiB,
  `RATE_SSH_BURST_BYTES` 64 MiB, `SSH_STREAM_LIMITS`, `isSshFrame` (a `frame` whose `payload.op` starts with `ssh.`).
- `src/cloud/gateway.ts`: the agent leg decodes first (a bad envelope still closes at once; an over-budget one costs
  one parse), then charges a stream frame to the stream buckets and anything else to the reply budget. The agent
  `hello` carries `limits.ssh`. `startCloud({ sshStreamLimits })` overrides the numbers (small hosts, tests).
- `plugin/server/ssh.mjs`: one pacer per host. Every frame a channel produces — data, stderr, then `ssh.closed` —
  waits in a queue and leaves inside the budget: a burst up to `msgBurst`/`burstBytes`, then the sustained rate;
  each channel's order is kept while other channels' small frames go ahead of a channel that is carrying something
  big (two lanes, a channel joins the bulk lane while it has a > 16 KiB frame waiting); past 16 MiB of waiting
  base64 the host stops reading its children and resumes at a quarter; a dropped device's frames never leave.
  `LEGACY_SSH_LIMITS` (54/s, 96 burst — inside the old contract with room for replies and pings) is the default;
  `setLimits(limits.ssh)` takes a gate's published budget at 0.9. The plugin's own socket code calls it on hello;
  `HerdGateAgent` calls the adapter's new `onCloudHello(hello)` and exposes `agent.limits`.
- Unchanged: the frame ceiling (256 KiB), the device and bridge legs' budgets, the sshd's frame cap (frames over
  400 KB of base64 are still dropped), scopes and the allow-list.
- `src/cloud/sshd.ts` + `plugin/server/ssh.mjs`: the hold (`ssh.flow`) and the backlog cap (`SSH_FLOW_BACKLOG_LIMIT`
  64 MiB) for a device that stopped reading — above.

## Acceptance (measured)

| Check | Where | Result |
|---|---|---|
| 20 MiB in one burst through the real publisher arrives whole; no `rate`, no redial; hello names the budget; the bridge took it (540/s, 1080 burst, 14.4 MiB/s, 57.6 MiB) | `test/ssh-stream-rate.test.ts` | pass (2.0 s) |
| A publisher that outruns the byte budget is still cut: `1008 rate`, `refused agent … rate` said once | same | pass (2 MiB burst override) |
| 1000 stream frames do not touch the reply budget; 300 replies still do | same | pass |
| Old gate + new publisher: 10 MiB × 1 arrives whole (paced: 96 frames, then ≈54/s; 2.8 s) — was 8.5 MiB then a hang | `/tmp/hg-rate-repro/repro.ts` against base `src/cloud/gateway.ts` | pass |
| Pacer: burst then sustained rate, per-channel order, `ssh.closed` last | `test/ssh-pacer.test.ts` | pass |
| Pacer: bytes are their own budget; frames whole | same | pass |
| Pacer: another channel's keystroke ahead of bulk; own order holds | same | pass |
| Pacer: pause/resume of the children's stdout at the queue bound | same | pass |
| Pacer: dropped device's frames never leave | same | pass |
| Pacer: default is the old contract; `setLimits` at 0.9; garbage changes nothing | same | pass |
| Pacer: `ssh.flow` holds one channel (child unread, its frames wait, others pass), releases it in order; a hold survives the queue-pressure pause lifting | same | pass |
| A stalled device on a real link: the gate asks for the hold once, nothing more reaches the device, releases once it reads, every byte of 12 MiB arrives, no `rate`, no redial | `test/ssh-stream-rate.test.ts` | pass (0.9 s) |
| A host that ignores the hold: `ssh.flow` once, then `ssh.close`, the channel closed with 111, `too slow` in the gate's log, the publisher socket untouched | same | pass (72 MiB, ~5 s) |
| Related suites (ssh, bridge, mobile, publisher, gateway, e2e…): 86 tests | targeted run | 85 pass, 1 environment artefact (below) |

The environment artefact: `plugin: serve is a no-op until paired` runs `serve` with `process.env` copied, and this
shell is a publisher's child (`HERDGATE_PUBLISHER_CHILD=1`), so `serve` became the publisher and read no URL. With
that variable unset the file passes 10/10; nothing in the fix touches that path.

## Rollout

Both halves are independent and safe in every combination: a new publisher on an old gate paces itself under the old
contract (images arrive, slower); an old publisher on a new gate no longer trips the message budget but still has no
pacing of its own. The hold is the same: a new gate asks an old publisher and gets no answer (bounded by the cap:
that channel closes past 64 MiB, as an unpaced stream deserved); a new publisher on an old gate never hears `ssh.flow`
and behaves as before. The fix reaches a host only when its gate *and* its publisher are updated (the plugin under
`plugin/`, the npm package, the Windows/Linux publisher). Nothing to configure.

### Deployed on the gate's own host (2026-12-01 22:41) — a pinned hotfix, not a release

- `hotfix/ssh-stream-rate` = tag `v0.15.2` + this fix cherry-picked (clean: none of the touched source files changed
  between v0.15.2 and `herdview`), built with `scripts/build-release.sh` into `dist/0.15.2` (SHA256SUMS ok;
  `console/dist` byte-identical to the staged 0.15.2 build; `cloud-release` + console tests 18/18 on the artifact).
- Gate `~/apps/herdgate-gate/herdgate-cloud-0.15.2-hotfix-d3f805a9` (npm ci --omit=dev --omit=optional, patch-ssh2);
  publishers `~/apps/herdgate-release/v0.15.2-hotfix-d3f805a9` (npm tarball + package-lock, the same 8 modules as
  v0.15.0, patch-ssh2). `pin.conf` of `herdgate.service`, `herdgate-home-tui.service`,
  `herdgate-mobile-tui-control.service`; rollback is `cp pin.conf.0-15-1.bak pin.conf` (gate) /
  `pin.conf.0-15-0.bak` (publishers), `daemon-reload`, restart.
- Live: `gate started (v0.15.2)`, healthz ok, three agents back within 2 s, DESKTOP-37QJAHC re-attached over
  `remote-client-bridge` at 22:41:55; both publishers logged `ssh: stream budget 540/s (1080 burst, 14.4 MiB/s,
  57.6 MiB burst)`; no `rate`, `refused` or `too slow` since. Artifact rehearsal — the deployed gate binary on a
  temp state and the deployed publisher package, 10 MiB × 1 and 6 MiB × 2: whole in ≈0.8 s, no `rate`
  (`/tmp/hg-rate-repro/repro-artifact.ts`).
- Still the owner's: bump/tag/publish (0.15.3) so every other host gets it through `herdgate update`, and merge
  `fix/ssh-stream-rate` (or the hotfix branch) into the main line.

## Not covered

Images in Herdview, the PWA and the read-only Mobile adapter (text mirrors by design — herdview SDD A09–A11), and
the bridge leg's own `bucket(600, 1200)` for phones through the VPS edge, which counts the phone's small SSH packets,
not the host's stream.

The upstream direction — an image *pasted* from the remote client into the host (`herdr remote-client-bridge`
upstream, Herdr's own upload worker) — rides device → gate → publisher `feed()` → the child's stdin, with a 1 MiB
kill threshold on the child's stdin backlog (`input queue limit`). Arrivals are bounded by the device's upload
link (32 KiB SSH packets, no gate budget on that leg) and the bridge's consumption is a Rust parser writing a
temporary file, so the threshold was left as it was; if a paste ever cuts a channel with `input queue limit`, that
is the number to revisit.
