# Decisions

Each one: what, why, what it costs, what would change our mind. Measurements are in `01-measurements.md`.

## D1 — The 256 KiB frame cap stays; big things travel in blocks under it

**What.** `MAX_FRAME_BYTES` (`src/protocol/envelope.ts:15`) is not raised. The PWA sends a photo as
`attachment.begin → attachment.chunk* → attachment.commit`, each chunk 48 KiB raw (64 KiB base64), under the cap.

**Why.** The cap bounds the gate's memory per socket and survives a Cloudflare proxy in front of it. Raising it to
4 MiB would make one socket able to make the gate hold 4 MiB × sockets, and `JSON.parse` of a 4 MiB string is a
100 ms+ loop stall for everyone. RustDesk's P1 lesson: framing that scales is framing with many small blocks, not a
bigger block.

**Cost.** A per-device upload session on the host (bounded: 2 concurrent, 4 MiB total, 2 min TTL) and a PWA that
reads a file in slices. `attachment.upload` (one frame) stays for ≤ 190 KiB so an old PWA keeps working.

**Changes our mind.** A payload class that cannot be blocked (none known).

## D2 — A slow reader is paused and given a deadline, never terminated for buffering

**What.** Every place that today destroys a socket for buffering (`gateway.ts:528`, `:1028`,
`ssh-tcp-edge.ts:66`, the bridge in `ssh-bridge.ts`) pauses the source instead and resumes on `drain`. If the sink
makes no progress for `HERDGATE_STALL_MS` (default 30 s), **that one channel** is closed with the reason `stalled`;
the socket and the publisher stay up.

**Why.** The SSH leg already does this correctly in one direction (`holdChannel` → `ssh.flow paused` → `drain` →
resumed, `sshd.ts:376,414`) and the slow-reader harness proves it. The other kill points were written as
"fail fast" guards and became the user's "terminal stops updating" when a phone crossed a dead spot. RustDesk's P2:
backpressure plus a no-progress timeout, never a buffer kill (`tcp.rs:93-95`, `relay_server.rs:542-610`).

**Cost.** A deadline timer per paused sink; a close reason that the clients must show instead of a generic error.

**Changes our mind.** A stall that the deadline turns into a leak (none expected — the close path exists).

## D3 — Binary frames on the hot paths, negotiated, with text as the fallback

**What.** On the `herdgate-via` bridge socket (`/v1/bridge/ws`) and on the agent leg, `bridge.data` / `ssh.data`
bytes travel in **binary** WebSocket frames after both sides said so in `hello`. The envelope stays `{v, t, …}` JSON
for every other message.

**Why.** Measured: the JSON + base64 path costs +33% on the wire, 0.6–1.0 Gbps, and an 18 ms loop block per 180 KiB
frame; binary is 1.4 Gbps with a 0.02 ms block. `ssh-tcp-edge.ts` already does it. The block is the mechanism
behind "another session's terminal stops" (H2a). RustDesk's P1 and P5: binary framing, protobuf payloads.

**Cost.** A versioned header, two codecs per leg for a release, and the pacing accounting must count raw bytes.

**Changes our mind.** A client that cannot do binary frames (none — all three legs are Node or browsers).

## D4 — One shape table for every inbound frame; an oversized `ssh.data` is answered, never dropped

**What.** `src/protocol/envelope.ts` owns a table: for every `t`, the fields and their limits; for `frame`, for every
`payload.op`, the same. The gate, the sshd and the plugin validate through it. A `ssh.data` over the budget gets a
`ssh.error { ch, reason: "frame too large" }` back and a log line; the channel closes with that reason.

**Why.** `decode()` checks `v` and `t`, then each `case` checks its fields by hand, and two of them
(`sshd.ts:484`, `ssh.mjs:489`) return `true` in silence on the one error a user would notice. This is the Rust
argument ("the type system validates the wire") bought in TypeScript for an afternoon.

**Cost.** A table to keep in step with the protocol types; a test that walks it.

## D5 — `hc` argv is an allowlist per scope

**What.** `plugin/server/ssh.mjs` gets one table (`HC_ARGV`), re-exported by `src/host/ssh.ts` (which already imports from
it): `read` → `connect` (its JSON-RPC filtered by `READ_METHODS`, as today) plus the probes herdr-core's
`machine add` sends through the tunnel — `--version`, `-V`, `server status`; `act` → the same plus `run`, `exec`,
`send`, `kill`, `file`. Any other verb — `server stop`, `update`, `machine add`, `rm`, `put`, `attach`… — is
`ssh.denied`, whatever the scope. The owner widens `act` by adding a verb to the table, never by removing the check.

**Why.** A `read` device today runs `hc exec -- sh -c …` on the host. The list is the smallest that keeps `act`
useful; `server stop`, `update` and `machine add` change the trust boundary itself and do not belong to a remote
device of any scope.

**Cost.** An `act` device that used `hc machine add` through the tunnel loses it (none known).

**Changes our mind.** A documented workflow that needs a verb from the deny side.

## D6 — Rust only at the written thresholds, and then it replaces the pump

**What.** No Rust in this spec. `02-rust-relay.md` names the thresholds (relay > ~2 Gbps, > ~200–500 concurrent
sessions, multi-tenant, video) and the rule for the day one is met: the binary stands where the Node pump stands
today (`ssh-tcp-edge`'s place), the Node implementation is deleted in the same change, not kept beside it.

**Why.** Measured: the user's symptoms are policy, not throughput; all security findings are control plane. Two
implementations drift, and the fallback is where drift hides.

## D7 — No AGPL code, in any language

RustDesk client, `rustdesk-server` and `hbb_common` are AGPL-3.0 (`LICENSE` in each, read 2026-12-20). Ideas
(framing, backpressure, QoS, the identity record) are free; lines of code, translated or not, are not. herdgate has
no `LICENSE` today — the owner picks one (MIT or Apache-2.0) before anything native is published under its name.

## D8 — Branch and landing

Code on `gate-data-plane`, merged on the owner's word. Ticket 02 is the exception the owner may take to `main`
alone and release as 0.19.3: it closes an RCE, changes no wire, and the publisher pin (0.16.6, `pin.conf`) is not
involved — the plugin ships with the npm package.
