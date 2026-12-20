# 05 — Bridge frames are binary, like the TCP edge

**Status:** done
**Wave:** 2
**Blocked by:** 01
**Blocks:** 06

## Today, measured 2026-12-20 [Đ]

The `herdgate-via`/mobile bridge socket (`/v1/bridge/ws`, `src/cloud/ssh-bridge.ts:54`) carries SSH bytes as
`bridge.data { sid, b64 }` text frames: `JSON.stringify` + base64 on one side (`:73`), `JSON.parse` +
`Buffer.from(b64, "base64")` on the other (`src/cloud/gateway.ts:962-966`, `ssh-bridge.ts:109-121`). Measured on that
exact shape (`01-measurements.md` §1): +33% on the wire, 0.61–0.99 Gbps, loop blocks of 9–18 ms **for every session
on the gate**. `/v1/ssh/ws` and the TCP edge (`ssh-tcp-edge.ts:66-74`) already carry raw bytes: 1.4 Gbps, 0.02 ms.

## Target

1. **Negotiation.** The bridge's `hello` adds `binary: true`; the gate answers `hello { ok: true, binary: true }`
   only when it was asked. From then on both directions send `bridge.data` as **binary** WebSocket frames; every
   other message on the socket stays a text envelope. A bridge that does not ask — or a gate that does not answer
   `binary` — keeps today's text path, unchanged (an old `herdgate-via` on a phone keeps working against a new
   gate, and the reverse).
2. **Frame layout** (both directions): `[1 byte sid length n, 1..64][n bytes sid UTF-8][payload bytes]`. No JSON, no
   base64. A binary frame whose header is malformed closes the socket 1002 `bad-frame`.
3. `ssh-bridge.ts` stays zero-dependency: Node's global `WebSocket` sends a binary frame when given a `Uint8Array`
   (`binaryType = "arraybuffer"` on receive). The pacing/deadline of ticket 04 applies to the binary path as it
   does to the text path.
4. `gateway.ts:962-966`: the binary branch writes the payload straight into the session socket, through the pause
   and deadline of ticket 04; the `maxPayload` of the socket (256 KiB) is unchanged.
5. The bench gains the bridge shape: `node test/tools/gate-data-bench.mjs bridge` prints the text and binary rows
   for a `[sid][payload]` frame; the before/after goes into `01-measurements.md` §6.

## Words

- **Binary path** — a bridge socket whose two `hello`s both said `binary: true`.
- **Text path** — today's `bridge.data { sid, b64 }`, kept as the fallback.

## Files

- `src/cloud/ssh-bridge.ts` (hello, both send sites, the receive branch), `src/cloud/gateway.ts` (`:917-970`:
  the bridge hello and the `bridge.data` cases), `templates/herdgate-via.mjs` only if it speaks `/v1/bridge/ws`
  (it speaks `/v1/ssh/ws`, already binary — verify, then leave it).
- `test/tools/gate-data-bench.mjs` (from 01), `test/ssh-bridge.test.ts`, `test/herdr-bridge.test.ts`.

## Tests

- `test/ssh-bridge.test.ts`:
  - a bridge that sends `binary: true` gets `hello { ok, binary: true }` and its next `bridge.data` is a binary
    frame with the §2 layout; the gate's `bridge.data` back is binary too; bytes arrive whole through a real gate;
  - a bridge that does not send `binary` gets no `binary` in the reply and text frames both ways (today's
    behaviour, asserted);
  - a malformed binary header → 1002 `bad-frame`;
  - mixed: a text `bridge.close` on a binary socket still works.
- `test/herdr-bridge.test.ts` and the live suite unchanged in behaviour.
- The bench's bridge rows: binary within ±20% of §1 row C on this box; text within ±20% of row A.

## Acceptance

- [ ] Old bridge ↔ new gate and new bridge ↔ old gate both work (text fallback), asserted.
- [ ] The binary path carries a 12 MiB stream whole (`BURST_BYTES=12MiB` of the slow-reader harness routed through
      the bridge, or a case of its own).
- [ ] `npm test` green; bench rows recorded.
- [ ] Commit: `gate: bridge.data rides binary frames after a negotiated hello — text stays for old bridges`.

## Comments
- Closing commit: `gate: bridge.data rides binary frames after a negotiated hello — text stays for old bridges`.
- `src/protocol/envelope.ts`: `encodeBridgeBinary` / `decodeBridgeBinary` (`[n][sid][payload]`, sid ≤ 64 bytes).
  `src/cloud/gateway.ts` `attachBridge`: `binary: true` echoed only when asked; binary frames only after both
  hellos (before: 1003), malformed header: 1002 `bad-frame`; text `bridge.data` still accepted on a binary socket.
  `src/cloud/ssh-bridge.ts`: the same codec copied (ships alone); `binaryType = "arraybuffer"`; asks `binary: true`
  in its hello and uses it only when the gate answered so; reset on reconnect. `templates/herdgate-via.mjs` speaks
  `/v1/ssh/ws` (already binary) — untouched.
- Commands: `test/ssh-bridge-binary.test.ts` 4/4 (codec; binary both ways through a fake gate; text fallback both
  ways; the gate's four refusals); `test/ssh-bridge.test.ts` + `test/herdr-bridge.test.ts` 9/9 through the binary
  path; `npm run check` green.
- Bench (`gate-data-bench.mjs bridge`, 64 KiB blocks): text 0.91 Gbps, +33% wire → binary 1.48 Gbps, 0% — §6.
