# Measurements, 2026-12-20

Machine: i5-6300HQ laptop (4 cores, 2.30 GHz), Node v22.23.5, herdr 0.9.5, hc 0.1.21, ssh2 1.17.0. Every row
was produced by a script named beside it; after ticket 01 those scripts are in the tree.

## 1. The gate's data path, text JSON + base64 against binary

`bench.mjs` (→ `test/tools/gate-data-bench.mjs`): a `ws` server does the per-frame work of `gateway.ts:966` on
every message — `JSON.parse(data.toString("utf8"))` then `Buffer.from(m.b64, "base64")` — or, for the binary rows,
nothing; a client sends 512 MiB of raw payload in frames of the given block size, pausing itself at 1 MiB
`bufferedAmount` (as `gateway.ts:528` does, minus the terminate). `maxPayload` 256 KiB, no compression, loopback.
"Loop block" is the longest single `message` handler, i.e. how long every other session on that gate waited.

| Path | Block | Frame on the wire | Throughput | Per frame | Longest loop block | Wire overhead |
|---|---|---|---|---|---|---|
| A — text JSON + b64 (today, the largest block that survives the cap) | 180 KiB | 240 KiB | **0.61 Gbps** | 2.41 ms | **18.40 ms** | +33% |
| B — text JSON + b64, 64 KiB blocks (R1) | 64 KiB | 85 KiB | 0.99 Gbps | 0.53 ms | 9.19 ms | +33% |
| B — text JSON + b64, 16 KiB blocks | 16 KiB | 21 KiB | 0.97 Gbps | 0.14 ms | 2.63 ms | +34% |
| C — binary frames (what `ssh-tcp-edge.ts` does) | 64 KiB | 64 KiB | **1.39 Gbps** | 0.38 ms | **0.02 ms** | 0% |
| C — binary frames | 180 KiB | 180 KiB | 1.44 Gbps | 1.03 ms | 0.01 ms | 0% |

Second run, same box, `npm run bench:gate` after ticket 01 (the script in the tree): 0.67 / 1.05 / 1.03 Gbps for
the text rows, 1.49 / 1.55 for binary; the text rows' longest block was 9.4 / 2.1 / 1.4 ms this time (the V8 heap's
schedule varies between runs; the binary rows' 0.02 ms does not).

Read: the per-frame parse is a fraction of a millisecond; the long blocks are the V8 heap catching up after a
hundred large strings. Binary frames do not allocate strings, so the block disappears. On a current VPS core the A
row is 2–3× these numbers; a Rust `copy_bidirectional` is estimated at 5–10 Gbps per core (not measured here).
Herdgate's real traffic — a terminal at 10–100 KB/s, a photo ≤ 4 MiB, one owner, a handful of sessions — is 1–5 Mbps.

## 2. The photo that never crosses

`upload-frame.test.ts` (→ `test/tunnel-upload-frame.test.ts`): a device socket through a real gate sends
`attachment.upload { name, dataBase64 }` for a 300 KiB photo (410 KB base64). The gate closes the socket **1009**
`WS_ERR_UNSUPPORTED_MESSAGE_LENGTH`. Deterministic; red. `test/attachments.test.ts` is green because it calls the
plugin handler directly.

The three numbers that disagree: PWA cap 4 MiB (`src/web/app.js`, `picked.size > 4 * 1024 * 1024`) = host cap 4 MiB
(`plugin/server/attachments.mjs:23`) ≠ gate cap 256 KiB per frame (`src/protocol/envelope.ts:15` → `maxPayload`,
`src/cloud/gateway.ts:689`). Photos up to ~190 KiB raw cross; the rest never do.

## 3. The SSH leg is sound under a slow reader

`slow-reader.test.ts` (→ `test/tunnel-slow-reader.test.ts`): 12 MiB through the gate's TCP (or the TCP edge with
`VIA_EDGE=1`), the reader paused for 2 s, `SO_RCVBUF` 16 KiB. Green: every byte, in order. `holdChannel`
(`src/cloud/sshd.ts:395-414`) asks the host to hold the channel, `drain` releases it (`:376`).

What is not sound is the policy around it — the kill and drop points:

| Where | Today | Ticket |
|---|---|---|
| `src/cloud/gateway.ts:528` | agent socket: `bufferedAmount + size > 1 MiB` → `terminate()` | 04 |
| `src/cloud/gateway.ts:1028` | device SSH bytes: `sock.push()` returns false → `terminate()` | 04 |
| `src/cloud/ssh-tcp-edge.ts:66` | `writableLength + data.length > maxBuffered` (512 KiB) → `destroy()` | 04 |
| `src/cloud/ssh-bridge.ts:60-78,121` | `bridge.data` written with no backpressure; no pause of the local TCP socket | 04 |
| `src/cloud/sshd.ts:484`, `plugin/server/ssh.mjs:489` | `b64.length > 400_000` → `return true`, nothing said | 07 |
| `src/cloud/gateway.ts` agent leg | over `SSH_STREAM_LIMITS` → 1008 `rate`, the whole publisher | keep — the pacer (`ssh-pacer.test.ts`) keeps inside it; 04 makes a stalled device not trip it |

## 4. A `read` device runs any `hc` verb

Fixture against the plugin's `ssh` handler with `hc` 0.1.21, scope `read`:

| argv | reply |
|---|---|
| `hc connect` (stdin JSON-RPC) | `granted`, methods filtered by `READ_METHODS` (`plugin/server/ssh.mjs:297`) |
| `hc run <id> …` | **`granted`** |
| `hc exec -- sh -c 'id'` | **`granted`** |
| `hc send …` | **`granted`** |
| `hc server stop` | **`granted`** |

`plugin/server/ssh.mjs:470-477`: after the `tuiOnly` and `parts[0] !== "hc"` checks, `start(device, ch, scope, hc,
parts.slice(1))` spawns whatever followed `hc`. `src/host/ssh.ts` re-exports the same module (`:3`). `read` pairs
without the host's approval (`gateway.ts:1515`), so this is remote code execution for a paired phone. The `hc` verbs
in 0.1.21: `run ls get attach read kill rm label keep send keys interrupt wait put exec file templates events server
update machine connect schema`.

## 5. Rust against Node, on this evidence

- Throughput: Node 0.6–1.4 Gbps here; the traffic is 1–5 Mbps. The ceiling is not where the user is.
- Stall: binary frames take the longest loop block from 18 ms to 0.02 ms — a Node change.
- Security: all findings of the review are control plane (`README`). A relay in any language fixes none.
- Supply chain: the gate's production tree is 19 packages (4 direct: `qrcode-terminal`, `skills`, `ssh2`, `ws`); a
  Rust binary would add ~50–100 locked crates, a build matrix, signing and provenance — and the gate keeps Node, so
  two runtimes to patch.
- Process isolation, the real argument for a separate pump, already exists in Node: `ssh-tcp-edge.ts` is its own
  systemd unit with binary frames and backpressure.

## 6. Before and after — filled in by the tickets

Same box, same bench (`test/tools/gate-data-bench.mjs`), same 512 MiB. Empty until the ticket that owns the row
runs it.

| Path | Before | After | Ticket |
|---|---|---|---|
| Bridge socket, `bridge.data`, 64 KiB blocks (`gate-data-bench.mjs bridge`) | text: 0.91 Gbps, +33% wire | binary `[n][sid][payload]`: **1.48 Gbps, 0%** | 05 done |
| Agent leg, `ssh.data`, 64 KiB blocks (the bridge's `FLUSH_BYTES`; `gate-data-bench.mjs agent`) | text: 0.54 Gbps, 0.97 ms/frame, 5.4 ms loop block, +33% wire | binary `[len][header][bytes]`: **0.82 Gbps, 0.64 ms/frame, 0.5 ms loop block, 0%** (180 KiB: 0.51 → 0.82 Gbps, 6.7 → 0.1 ms loop block) | 06 done |
| Longest loop block on the gate during a 4 MiB upload | — | | 03 |
| Reader paused 10 s on the gate's TCP / the edge | closed (1 MiB terminate / 512 KiB destroy) | open, whole — `test/tunnel-slow-reader.test.ts` | 04 done |
| A reader that never returns | closed with no reason | channel closed `stalled` after `HERDGATE_STALL_MS`, publisher up | 04 done |
| `SSH_FLOW_BACKLOG_LIMIT` at 4 MiB (tried) | — | a 12 MiB stream through a 2 s pause cut at 6.06 MiB on both roads — reverted to 64 MiB (the host's burst budget) | 04 |
| Kernel, a paused loopback socket | — | ~3.5 MiB absorbed before any user-space buffer grows | 04 |

## 7. F2 — the native reader's cap, and the door that does not open (2026-12-20)

Two ad hoc probes on Herdr 0.9.5, each on an isolated server and home (nothing of the owner's sessions touched);
the regression tests of ticket 09 carry the claim from here. A third probe of that day did touch them — it stopped
the live Herdr server (README, release record, 2026-12-20 23:16).

**How long is one Herdr frame?** One pane whose program repaints every cell in its own truecolour foreground and
background every 150 ms; the controller attached with `herdr terminal session control <pane> --takeover --cols C
--rows R` for 3 s; every line of its stdout measured.

| geometry | lines in 3 s | largest `terminal.frame` line | past 1 MiB (1,048,576) |
|---|---|---|---|
| 80×24 | 40 | 92,709 bytes | 0 |
| 300×100 | 61 | 1,442,220 bytes | 2 |

A frame is one JSON line, `bytes` the paint in base64: 48 bytes of ANSI per styled cell, 64 on the line. Herdr
accepted 1000×300 without a word (a blank shell pane there is 403,312 bytes — a blank cell is one byte when its
neighbours share the style; the cap was about *styled* cells). The mobile reader refused everything past 1 MiB —
about 22,000 styled cells — while the core asks for up to 500×300.

**What does a `read` device see of the Herdr TUI?** Nothing: `herdr machine add` answers "remote platform
detection failed: exit status: 111; machine was not saved". Herdr's platform detection is a script on stdin; the
bridge answers a stdin probe only for `act` (`plugin/server/ssh.mjs:560-568`). The same flow with an `act` device
runs end to end — machine saved, workspace listed, pane read, the TUI client drawing the host's pane. H2b's
downgrade (`framed:true` to line mode for `read`) is behind that refusal.

**What is left for the owner.** If the failing session was the native app's TUI, 09 is the fix: update the
publisher and try the same pane. If it was the Herdr TUI on an `act` device, it is none of H2a–d as written — the
publisher and gate log lines around one failure would say. By its arithmetic the next limiter for big panes on a
phone is the transport's credit window (`windowBytes`, 64 KiB): a 1.4 MB repaint is 44 pieces and about 22 credit
round trips — above a second at 50 ms RTT.
