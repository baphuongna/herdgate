# 06 — `ssh.data` on the agent leg is binary

**Status:** done
**Wave:** 3
**Blocked by:** 05
**Blocks:** —

## Today, measured 2026-12-20 [Đ]

Every byte of every terminal travels the agent leg (publisher ↔ gate) as a text envelope
`{ v: 1, t: "frame", payload: { op: "ssh.data", ch, b64 } }`: base64 on the host (`plugin/server/ssh.mjs:234,349`
— `outBuf.toString("base64")`) and on the gate (`src/cloud/sshd.ts:360`), parsed and decoded at the other end
(`ssh.mjs:489`, `sshd.ts:482-490`). Same shape as bridge row A of `01-measurements.md` §1: +33% on the wire, an
18 ms loop block per 180 KiB frame on a box like this one — and the mobile adapter's line budget is counted in these
characters (`src/cloud/mobile-tui-stream.mjs:10`). The agent-leg budget (`SSH_STREAM_LIMITS`, `envelope.ts:33-36,47`)
is 16 MiB/s.

## Target

1. **Negotiation.** The publisher's agent `hello` adds `binary: true`; the gate's hello — the one that already
   carries `limits.ssh` — answers `binary: true` only when asked. Both sides can be forced off:
   `HERDGATE_AGENT_BINARY=off` on either. Without both, today's text path, unchanged.
2. **Layout.** A binary frame on the agent leg is
   `[2 bytes LE: header length][header JSON: { v, t: "frame", payload: { op, ch, … } } without b64][raw bytes]`.
   Only `frame`s whose payload has `b64` go binary (`ssh.data`); everything else stays text. A text `ssh.data`
   on a binary socket is still accepted (the gate's own `toHost` and a plugin of another version may send it).
3. **Consumers.** Every reader of `payload.b64` on this leg takes the bytes as a `Buffer` (`payload.bytes`),
   without a base64 round trip: `plugin/server/ssh.mjs:482-495` (device → host), `src/cloud/sshd.ts:482-490`
   (host → device), `src/cloud/mobile-tui-stream.mjs`, `src/host/ssh.ts`. The senders attach `bytes`, never `b64`,
   on the binary path. Grep `b64` in `src/cloud/*.ts`, `plugin/server/*.mjs`, `src/host/*.ts` and list every hit
   in the test of target 5.
4. **Budgets keep their meaning.** The pacer (`ssh-pacer.test.ts`) and the gate's byte bucket count **raw bytes**
   on the binary path; where today they count base64 characters, the threshold is multiplied by 4/3 once, so
   16 MiB/s means the same bytes as before. The mobile adapter's `maxLine` (1 MiB) counts raw bytes. The 400 000
   drop becomes 300 000 raw bytes — and ticket 07's answer instead of silence.
5. **Test of every consumer.** A table test: for each consumer, a text frame and a binary frame with the same
   bytes produce the same `Buffer`.

## Words

- **Binary path** — an agent socket whose two `hello`s said `binary: true` and neither side was forced off.
- **Header** — the JSON part of a binary frame; everything but the bytes.

## Files

- `plugin/server/ssh.mjs`, `plugin/agents/server/control.mjs` (if it speaks the leg), `src/host/ssh.ts`,
  `src/cloud/sshd.ts`, `src/cloud/mobile-tui-stream.mjs`, `src/cloud/gateway.ts` (agent hello, inbound `frame`),
  `src/protocol/envelope.ts` (the codec: `encodeBinary` / `decodeBinary`), `src/protocol/agent.ts` (types).
- Tests: `test/ssh-ws.test.ts`, `test/ssh-stream-rate.test.ts`, `test/ssh-pacer.test.ts`, `test/ssh.test.ts`,
  `test/mobile-tui-stream.test.ts` (if absent, new), `test/agent-binary-frames.test.ts` (new: negotiation, layout,
  forced-off, the consumer table).

## Tests

- `test/agent-binary-frames.test.ts`:
  - negotiation both ways, forced off on either side, old publisher ↔ new gate and the reverse;
  - layout: round trip of `[len][header][bytes]` for 0, 1, 64 KiB, 300 000 bytes; a truncated header → 1002;
  - the consumer table of target 5;
  - a text `ssh.data` on a binary socket is accepted.
- The live loop: `test/tunnel-slow-reader.test.ts` with the publisher on the binary path (default after this
  ticket) — 12 MiB whole, 10 s pause survives (04).
- The bench gains `agent` rows (text vs binary on the leg's layout); recorded in `01-measurements.md` §6.
- `npm test` green; the live suite (`TEST_HERDR_BIN=… node --test --test-concurrency=1 …`, 27 tests) unchanged.

## Acceptance

- [x] On the binary path no `JSON.parse` touches a terminal byte on the gate (asserted with a spy in the test — on
      `Buffer.from(…, "base64")`, the only way a text frame's bytes become bytes: 0 calls while a 4 MiB stream
      crosses, > 0 on the text path).
- [x] The budgets mean what they meant (16 MiB/s in bytes), asserted for both paths (`frameChars` /
      `streamCharge`: a raw frame is charged as its base64, ×4/3 + the envelope).
- [x] Old publisher ↔ new gate works (text), asserted (a hello without `binary` gets a text socket; a binary
      frame on it is 1003; the text path carries the 12 MiB burst whole with the gate forced off).
- [x] `npm test` green (1191 tests, 1175 pass, 16 skipped — the live ones) and the live suite 27/27.
- [x] Commit: `protocol: ssh.data rides binary frames on the agent leg after a negotiated hello` (the module is
      `protocol`, not `gate`: the change is the publisher's and the gate's alike).

## Comments

### Closed 2026-12-20 — commit `87bdf795` (branch `gate-data-plane`)

**Files.** `src/protocol/envelope.ts` (`SSH_DATA_BYTES_MAX`, `agentBinaryEnabled`, `binaryFrameHeader`,
`sshDataBytes`, `encodeAgentBinary` / `decodeAgentBinary`, `streamCharge`; `PAYLOAD_SHAPES["ssh.data"]` carries
`b64` **or** `bytes`, one row, both limits; `FRAME_SHAPES.agent.hello.binary`); `src/protocol/agent.ts`
(`AgentHello.binary`, `CloudHelloAgent.binary`); `src/cloud/gateway.ts` (the agent hello answers `binary: true`
only when asked and not forced off; a binary message on a negotiated socket is a `ssh.data` and nothing else —
1003 before the negotiation, 1002 when malformed or another op; `sendAsDevice` frames an `ssh.data` binary on a
binary socket and makes the base64 once, itself, on a text one; the stream bucket charges a binary frame as the
text it would have been); `src/cloud/sshd.ts` (the device's bytes go to the gate as `bytes`, never base64;
`onHostFrame` takes `b64` or `bytes`, and the "frame too large" reason is read from the length, not the field
name); `src/agent/index.ts` (`HerdGateAgent`: `binary` option, `agent.binary`, `send` encodes, `sendText` for
the text shape whatever was negotiated); `plugin/server/agent-binary.mjs` + `.d.mts` (the publisher's copy of
the codec and `frameChars`; `test/agent-binary-frames.test.ts` rounds one side's encoder through the other's
decoder); `plugin/server/ssh.mjs` (every `ssh.data` the bridge produces carries `bytes`; the device → host
`ssh.data` takes either; the pacer charges raw frames as their base64); `plugin/server/index.mjs` (`binaryType
= "arraybuffer"`, the hello asks, the reply decides; `sendFrame` — binary for an `ssh.data` on a negotiated
socket, the text envelope otherwise; a binary message is decoded in `onmessage`; the log line says `binary
ssh.data`); `plugin/server/ssh.d.mts`; `test/tunnel.helper.ts` (`mintRoom`, `binary` option);
`test/tools/gate-data-bench.mjs` (`agent` rows).

**Tests.** `test/agent-binary-frames.test.ts` 9/9: the layout round-trips through the other side's codec (0, 1,
64 KiB, 192 KiB) and refuses what is malformed (both copies); the publisher's decoder takes an ArrayBuffer, a
view, a Buffer; negotiation (asked → binary; gate forced off → text; host forced off → not asked; option off;
not asked → text and 1003 for a binary frame; malformed → 1002; binary is for `ssh.data` only); the consumers
(plugin bridge device → host, sshd host → device, the agent client's `bytes`, `b64` and `sendText`) — the same
Buffer from a text frame and a binary one; no base64 of a terminal byte on the binary path, some on the text
path, the burst whole on both; the budgets (pacer, gate, the table's two limits, a bridge frame carries raw
bytes); the publisher's `sendFrame` both ways; the live loop 12 MiB whole on the binary path. Updated:
`test/ssh-pacer.test.ts` (reads `bytes`; a new test for the hold race below), `test/herdr-bridge.test.ts`
(reads `bytes`), `test/ssh-stream-rate.test.ts` ("held first, released last, alternating" — see 04's note).

**Bench** (`npm run bench:gate -- agent`, `01-measurements.md` §6): agent leg, 64 KiB blocks — text 0.54 Gbps,
0.97 ms/frame, 5.4 ms loop block, +33% wire; binary **0.82 Gbps, 0.64 ms, 0.5 ms, 0%**. 180 KiB: 0.51 → 0.82
Gbps, 6.7 → 0.1 ms loop block.

**Commands.** `node --test --test-timeout=90000 test/agent-binary-frames.test.ts`; `node --test
test/ssh-pacer.test.ts test/herdr-bridge.test.ts test/ssh-stream-rate.test.ts`; `node --test
--test-concurrency=4 --test-force-exit test/*.test.ts` → 1191 tests, 1175 pass, 16 skipped (the live ones);
`TEST_HERDR_BIN=$(command -v herdr) TEST_PI_BIN=$(command -v pi) node --test --test-concurrency=1
test/agents-plugin-e2e.test.ts test/herdr-tui-e2e.test.ts test/pi-pipeline.test.ts test/pi-receipt-gate.test.ts
test/pi-worker.test.ts` → 27/27; `npm run check` clean.

**Deviations from the target.**

1. *The binary cap is 192 KiB, not 300 000 bytes.* The agent socket's `maxPayload` is 256 KiB, so a 300 000-byte
   frame could never be sent; 192 KiB is the largest block the text path carried whole (262 144 base64
   characters). The text cap stays 400 000 characters — it is live on the device leg, whose socket cap is larger.
2. *`src/cloud/mobile-tui-stream.mjs` does not exist.* The adapter is `plugin/server/mobile-tui-stream.mjs`;
   it reads the Herdr TUI adapter's own stdout (raw bytes, `maxLine` 1 MiB as before) and its output goes through
   the bridge's `enqueue` — raw `bytes` now. `plugin/agents/server/control.mjs` does not speak the leg.
3. *Budgets: a raw frame is charged as its base64 (×4/3 + 96)* rather than "raw bytes with every threshold ×4/3" —
   the same meaning, one multiplication, and the gate's and the publisher's buckets stay in the same units.
4. *The spy is on `Buffer.from(…, "base64")`, not `JSON.parse`*: the gate's binary path parses the ~100-byte
   header only; a base64 decode of a terminal frame is the one thing the text path does that the binary path
   must not, and nothing else in the flow does it.
5. *Before the negotiation a binary frame is 1003, a malformed one after it 1002* (the target said 1002 for a
   truncated header — kept; the un-negotiated case needed its own code so an old publisher's stray frame is not
   read as "malformed").
6. *Found while proving this ticket*: the publisher's bridge deleted a channel on its child's exit before queueing
   its final frames, so a channel the gate held at that moment kept them forever (a terminal with its last byte
   and no close — 4 hangs in 12 of the edge road with a 10 s pause, on the text path). Fixed in
   `plugin/server/ssh.mjs` (`retire`), tested in `test/ssh-pacer.test.ts`; written up on ticket 04. And the real
   publisher's `send` referenced `sendFrame` out of scope — caught by the live suite (`herdr-tui-e2e`), not by the
   1175: the publisher tests that pass through `index.mjs` never exercise the ssh bridge's send.

