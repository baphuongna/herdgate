# 06 — `ssh.data` on the agent leg is binary

**Status:** ready-for-agent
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

- [ ] On the binary path no `JSON.parse` touches a terminal byte on the gate (asserted with a spy in the test).
- [ ] The budgets mean what they meant (16 MiB/s in bytes), asserted for both paths.
- [ ] Old publisher ↔ new gate works (text), asserted.
- [ ] `npm test` and the live suite green.
- [ ] Commit: `gate: ssh.data rides binary frames on the agent leg after a negotiated hello`.

## Comments
