# 04 — A slow reader is paused and given a deadline, not killed for buffering

**Status:** done
**Wave:** 2
**Blocked by:** 01
**Blocks:** —

## Today, measured 2026-12-20 [Đ]

The SSH leg survives a 2 s reader pause (`test/tunnel-slow-reader.test.ts`, green) because `holdChannel` asks the
host to hold and `drain` releases it (`src/cloud/sshd.ts:376,395-414`). Around it, four places destroy a connection
for holding bytes, and one holds too much:

| Where | Today |
|---|---|
| `src/cloud/gateway.ts:528` `sendText` | `ws.bufferedAmount + size > 1 MiB` → `ws.terminate()` — on an agent socket that is **every session of that host** at once |
| `src/cloud/gateway.ts:1028` `/v1/ssh/ws` | `sock.push()` returns false → `ws.terminate()` |
| `src/cloud/ssh-tcp-edge.ts:66` | `sock.writableLength + data.length > maxBuffered` (512 KiB) → `sock.destroy()` — although `:67` already pauses the socket on a failed `write` |
| `src/cloud/ssh-bridge.ts:60-78,121` and `templates/herdgate-via.mjs` | the local TCP socket is never paused; every `data` becomes a frame; the far side is written with no check. Both run on Node's global `WebSocket` (zero dependencies, "ships alone"), which has no `pause()` |
| `src/cloud/sshd.ts:45` `SSH_FLOW_BACKLOG_LIMIT` | 64 MiB — what the gate will hold **per channel** for a device that stopped reading, before it closes the channel |

A phone crossing a dead spot trips one of these and the session dies with no reason; the user sees "terminal
ngừng đẩy". RustDesk's relay never kills for buffering — it waits with a no-progress timeout
(`relay_server.rs:542-610`).

## Target

1. **Pause, resume, and a deadline — the same three numbers everywhere.** `HERDGATE_STALL_MS` (default 30 000,
   read once at start, overridable in tests). A paused sink is checked every second; if its buffered bytes have not
   fallen by at least 1 KiB since the previous check, the deadline clock runs; at `HERDGATE_STALL_MS` **that one
   channel or tunnel** is closed with code 1013 and reason `stalled`, and a log line
   `ssh: <device>/<ch> closed: no progress for <s> s`. The socket and the publisher stay up.
2. `gateway.ts:528` `sendText`: no `terminate()`. Over the mark, the caller's source is paused — for an agent
   socket, the device sockets of that room (`ws.pause()`), resumed when the agent socket's `bufferedAmount` is
   under 256 KiB again (a 100 ms poll while paused); for a device socket, that socket. The deadline of target 1
   applies; the close is `ws.close(1013, "stalled")` — the publisher's reconnect logic is unchanged.
3. `gateway.ts:1028` `/v1/ssh/ws`: `push()` false → `ws.pause()`, `sock.on("drain", () => ws.resume())`; deadline
   as in 1.
4. `ssh-tcp-edge.ts:66`: the `maxBuffered` check becomes a pause, not a destroy; the deadline closes the pair.
5. `ssh-bridge.ts` and `templates/herdgate-via.mjs`: the local TCP socket is paused when the WebSocket's
   `bufferedAmount` is over 512 KiB and resumed when under 256 KiB (100 ms poll); the WebSocket→TCP direction
   writes through a bounded queue (≤ 1 MiB, then the deadline) because the global `WebSocket` cannot be paused.
   Both files stay zero-dependency.
6. `sshd.ts` `SSH_FLOW_BACKLOG_LIMIT` drops from 64 MiB to **4 MiB** per channel; the message a device sees
   (`herdgate: closed: your link is too slow for this stream`) now means the deadline passed.
7. The agent-leg budget (`SSH_STREAM_LIMITS`, 1008 `rate`) is kept as it is; the pacer is untouched.

## Words

- **Sink** — whatever is slow: a device, agent or bridge WebSocket, or a local TCP socket.
- **Progress** — the sink's buffered bytes fell by ≥ 1 KiB between two checks.
- **Deadline** — `HERDGATE_STALL_MS` without progress; closes the one channel, with the reason `stalled`.

## Files

- `src/cloud/gateway.ts` (`:528`, `:1028`), `src/cloud/ssh-tcp-edge.ts` (`:34,66-74`), `src/cloud/ssh-bridge.ts`
  (`:60-78,109-121`), `templates/herdgate-via.mjs`, `src/cloud/sshd.ts` (`:45`).
- `src/protocol/envelope.ts` — `STALL_MS` beside the other limits (so the docs have one home).
- Tests: `test/tunnel-slow-reader.test.ts` (from 01), `test/edge.test.ts`, `test/ssh-bridge.test.ts`,
  `test/gateway-limits.test.ts`, `test/gateway-resilience.test.ts`.

## Tests

- `test/tunnel-slow-reader.test.ts` grows two cases, run with `HERDGATE_STALL_MS=3000`:
  - **10 s pause** (past every old buffer kill): the stream arrives whole after the pause; no close.
  - **Stalled reader** (`sock.pause()`, never resumed): the channel is closed with 1013 `stalled` within
    `STALL_MS + 2 s`, the publisher socket is still open, the log line is written.
  Both through the gate's TCP and, with `VIA_EDGE=1`, through the edge.
- `test/gateway-limits.test.ts`: an agent socket whose `bufferedAmount` is held over 1 MiB (a fake `ws`) is not
  terminated; the device sockets of the room are paused and resumed.
- `test/ssh-bridge.test.ts`: a local TCP socket is paused while the bridge WebSocket is over 512 KiB, resumed
  under 256 KiB; a WebSocket→TCP flood past 1 MiB with the TCP end paused closes with `stalled`.
- The existing rate tests (`test/ssh-stream-rate.test.ts`, `test/ssh-pacer.test.ts`) stay green.

## Acceptance

- [x] No `terminate()` or `destroy()` on the data path is reached by buffering alone (grep: the only terminates
      left are hello/rate/protocol failures).
- [x] A 10 s reader pause survives on both roads; a never-resuming reader gets 1013 `stalled` with the log line
      — after the hold race fixed under 06 (see the last Comments entry): 0 hangs in 16 runs.
- [ ] ~~`SSH_FLOW_BACKLOG_LIMIT` is 4 MiB.~~ **Deviation, kept**: 64 MiB — see Comments (a 4 MiB backlog cut a
      lawful burst; the deadline is the fix).
- [x] `npm test` green.
- [x] Commit: `5147c4d4` `gate: a slow reader is paused and given a deadline, never terminated for buffering`.

## Comments
- Closing commit: `5147c4d4`.
- `src/cloud/gateway.ts`: `sendText` holds (FIFO, sources of an agent socket paused, resumed under a quarter of
  the mark), closes 1013 `stalled` on `HERDGATE_STALL_MS` without progress or past `HELD_MAX_BYTES` (4 MiB);
  `/v1/ssh/ws` pauses on a failed `push` and resumes when the sshd asks (`VirtualSshSocket._read` → `want`).
  `src/cloud/sshd.ts`: a held channel is watched — no progress for `stallMs` closes that one channel with the
  reason; the publisher stays. `src/cloud/ssh-tcp-edge.ts`: the 512 KiB destroy is a pause; a local client silent
  for `stallMs` loses its pair. `src/cloud/ssh-bridge.ts` and `templates/herdgate-via.mjs`: the local TCP socket is
  paused while the gate holds > 512 KiB; the gate→TCP direction is watched (the global WebSocket cannot be paused).
  `src/protocol/envelope.ts`: `STALL_MS`, `SEND_PAUSE_BYTES`, `HELD_MAX_BYTES`, `stallMsFromEnv`.
- **Deviation from target 6**: `SSH_FLOW_BACKLOG_LIMIT` stays 64 MiB. Measured: with 4 MiB a 12 MiB stream through
  a 2 s pause was cut at 6.06 MiB on both roads — the host may lawfully put a whole burst (`RATE_SSH_BURST_BYTES`,
  64 MiB) on the wire before `ssh.flow paused` reaches it. The deadline, not a smaller backlog, is the fix.
- Test seams: `CloudConfig.stallMs / sendPauseBytes / heldMaxBytes`, `EdgeOptions.stallMs`, `BridgeOptions.stallMs`.
  Measured on the way: the kernel takes ~3.5 MiB for a paused loopback socket before any user-space buffer grows.
- Commands: `test/tunnel-slow-reader.test.ts` → 6/6 (2 s and 10 s pauses whole on both roads; a reader that never
  returns is closed `stalled` with the log line, publisher up); `test/gateway-held-sinks.test.ts` 2/2;
  `test/ssh-bridge-backpressure.test.ts` 2/2; the ssh/gateway/edge/bridge/mobile set → 161/161; `npm run check` green.
- Acceptance "no terminate/destroy on the data path by buffering alone": the remaining `terminate()` calls are
  hello/rate/protocol failures and a send that throws on a closed socket.

### Found while proving 06 (2026-12-20) — a held channel's final frames could wait forever

`tunnel-slow-reader.test.ts`, the edge road with a 10 s pause, hung 4 times in 12 on the **text** path (1 in 12 on
the binary path of #06 — the new timing only made it easier to see). Captured with the publisher's pacer
instrumented: the gate held the channel (`ssh.flow paused:true`), the device resumed, the gate released, the
publisher's pacer — its budget refilled over the pause — put the rest of the stream on the wire in one burst, the
gate held again (the edge's buffer was still draining), **the child exited**, and `proc.on("close")` deleted the
channel from the bridge's map *before* queueing its last frame and `ssh.closed`. Those frames waited for the
release as every held channel's do — but the release (`ssh.flow paused:false`) looked the channel up in the map,
found nothing, and did nothing. The device had every byte (12 MiB) and a stream that never closed: the terminal
that stays open after its last output.

**Fix** (`plugin/server/ssh.mjs`): a channel retires — leaves the map — only once its last queued frame is gone
(`retire(c)`; `c.queued` counts frames in both lanes); `kill`, the child's `close`, and the device's `ssh.close`
queue their final frames before retiring; the `ssh.flow` handler releases the queue even when the child is gone;
a `ssh.close` for a channel already closing drops its waiting frames instead of stranding them.
`test/ssh-pacer.test.ts` "a channel the gate holds whose child exits — its final frames wait for the release,
then leave; the channel retires" 1/1. The edge road with a 10 s pause: 0 hangs in 16 runs (8 text, 8 binary).

Also: `test/ssh-stream-rate.test.ts` "a device slower than its host" asserted exactly one hold and one release;
under a loaded box the refilled pacer can fill the gate's buffer a second time (`[true, false, true, false]`).
The assertion now reads: held first, released last, never twice in a row.
- Status flipped to `done` on 2026-12-20 with the rest of the spec (the closing commit predated the flip).
