# 07 — Every inbound frame is checked against one table, and an oversized `ssh.data` is answered, not dropped

**Status:** done
**Wave:** 2
**Blocked by:** 01
**Blocks:** —

## Today, measured 2026-12-20 [Đ]

- `decode()` (`src/protocol/envelope.ts:82-93`) checks `v` and `t`; from there every `case` in
  `src/cloud/gateway.ts` checks its own fields by hand (`typeof m.sid === "string"`, `typeof m.b64 === "string"`,
  `:965`), and so do `src/cloud/sshd.ts:482-490` and `plugin/server/ssh.mjs:482-495` for `payload.op`. Nothing
  enumerates the wire; a new `t` is a new `case` with its own hand-written checks or none.
- Two of those checks drop in silence: `b64.length > 400_000 → return true` (`sshd.ts:484`, `ssh.mjs:489`). The one
  error a user would notice — a terminal that stops filling — leaves no reply, no log, no close (hypothesis H2d).
- This is the Rust argument of `02-rust-relay.md` §4 — the wire validated by construction — and it costs an
  afternoon in TypeScript.

## Target

1. **One table**, `src/protocol/envelope.ts`: `FRAME_SHAPES` — for every `t` the gate, sshd or plugin accepts on a
   socket, the fields with their types and limits (`maxLen`, `maxBytes`, `int`, `scope`); and `PAYLOAD_SHAPES` for
   every `payload.op` of `frame`. `checkFrame(env, socketKind)` returns `{ ok: true, msg }` or
   `{ ok: false, reason }`; `decode()` stays as the syntactic step.
2. **Every entry point uses it**: agent socket (`gateway.ts:752`, `case "frame"` `:811`), bridge (`:904`),
   device (`:1130`, `case "frame"` `:1261`), `/v1/ssh/ws` (binary — header only), sshd (`sshd.ts:482`), plugin
   (`ssh.mjs:482`, `index.mjs` dispatch). A frame that fails
   gets the existing `fail(ws, "bad-message", t)` on sockets (close 1008), and on `payload.op` paths an
   `error { code: "bad-message", op }` reply to the device; a log line names the field.
3. **The silent drop becomes an answer.** A `ssh.data` over the budget (`b64` > 400 000 characters, or 300 000 raw
   bytes on ticket 06's binary path) → `ssh.error { ch, reason: "frame too large" }` to the sender, log
   `ssh: <device>/<ch> frame too large (<n> bytes)`, the channel closed. Same for `ssh.open` with a `cmd` over its
   limit and `attachment.*` payloads over theirs (after 03).
4. The table is walked by a test, so a `t` accepted in a `case` but absent from the table — or the reverse — fails
   `npm test`.
5. After 06 lands, the table counts raw bytes where the path is binary (one row per op, two limits: text and
   binary).

## Words

- **Shape** — one row: the fields of a `t` or an `op`, with types and limits.
- **Socket kind** — `device` | `bridge` | `agent` | `ssh-ws`: which table rows a socket accepts.

## Files

- `src/protocol/envelope.ts` (the table, `checkFrame`), `src/cloud/gateway.ts`, `src/cloud/sshd.ts`,
  `plugin/server/ssh.mjs`, `plugin/server/index.mjs`.
- Tests: `test/frame-shapes.test.ts` (new), `test/ssh.test.ts`, `test/ssh-ws.test.ts`, `test/gateway-resilience.test.ts`.

## Tests

- `test/frame-shapes.test.ts`:
  - the walk: every `case "<t>"` string in the three entry files is a key of `FRAME_SHAPES`, and every key is
    accepted somewhere;
  - one bad frame per `t` and per `op` (missing field, wrong type, over limit) → `bad-message` / `error`, with the
    field named;
  - the 400 001-character `ssh.data` → `ssh.error { reason: "frame too large" }`, channel closed, log line — on
    both legs (`sshd.ts` and `ssh.mjs`), through a real gate for the gate side;
  - a 300 001-byte binary `ssh.data` (after 06) → the same.
- Existing malformed-frame tests stay green.

## Acceptance

- [x] No hand-written `typeof` field check remains in an entry `case` — they went into the table (plus `minLen`:
      an id is never empty). What is left in a `case` is dispatch, which the table does not describe: the device
      hello's choice of credential mode (`device`+`kid` / `deviceSecret` / `accountToken`), `payload.op`, and the
      nested `note` / `advertise` objects.
- [x] An oversized `ssh.data` is answered and logged on both legs; nothing is dropped in silence.
- [x] The table walk is part of `npm test` (`test/frame-shapes.test.ts`, test 1: every `t` of the four gateway
      handlers and every `ssh.*` / `attachment.*` op of sshd, the plugin bridge and the plugin dispatch is on the
      table, and the table lists nothing else).
- [x] Commit: `e1c132d3` + `0bb9bc5f` (the message differs from the one named above — see Comments).

## Comments

### Closed 2026-12-20 — commits `e1c132d3`, `0bb9bc5f` (branch `gate-data-plane`)

**Files.** `src/protocol/envelope.ts` (`SocketKind`, `FieldShape {type, optional, maxLen, minLen}`,
`FRAME_SHAPES` for agent / bridge / device, `PAYLOAD_SHAPES` for `ssh.*` and `attachment.*`, `checkShape`,
`checkFrame`, `checkPayload`, the caps `SSH_DATA_B64_MAX` / `SSH_CMD_MAX` / `SID_MAX` / `CH_MAX` /
`ATTACHMENT_*`); `src/cloud/gateway.ts` (each of the four `ws.on("message")` handlers runs `checkFrame` after
`decode()` and answers `fail(ws, "bad-message", "t.field")`; the `case` bodies read the typed fields);
`src/cloud/sshd.ts` (`onHostFrame` → `checkPayload`: `ssh.error {reason: "bad shape: <field>" | "frame too
large"}` + `ssh.close` to the host, the device's channel ends, a log line names the field — the oversize
case was a silent drop, H2d); `plugin/server/ssh.mjs` (the device→host `ssh.data` is `checkPayload`-ed:
`ssh.error "frame too large"` + `ssh.close`, logged, the child killed); `plugin/server/index.mjs`
(`attachment.chunk` blocks over `ATTACHMENT_BLOCK_B64_MAX` are refused); `test/tunnel.helper.ts` (`tap`,
`hostReceived`, `sentToHost`, `chans()` — a fake host's view of both directions).

**Tests.** `test/frame-shapes.test.ts` 5/5: the walk; `checkFrame`/`checkPayload` (a missing or mistyped field is
named, caps hold, good frames pass); the gate answers `bad-message` naming the field on the device and agent
sockets; an oversize `ssh.data` from the host is answered on both ends and the channel closes with the reason;
the same from the device, on the plugin. Regression: 123/123 on the device-socket set (keys, pairing, web
pairing, devices, admin api, e2e, keepalive, wake, push), 104/104 on ssh / bridge / gateway limits /
resilience / tunnel set. `npx tsc -p tsconfig.json` clean.

**Commands.** `timeout 300 node --test --test-timeout=60000 test/frame-shapes.test.ts`;
`node --test test/keys.test.ts test/device-key.test.ts … test/gate-push.test.ts`;
`node --test test/frame-shapes.test.ts test/act-pair.test.ts … test/tunnel-slow-reader.test.ts`.

**Deviations from the target.**

1. *`/v1/ssh/ws` is not on the table, on purpose.* The target said "binary — header only". Measured: that leg
   carries **raw SSH transport bytes** (`attachSshTunnel`, `gateway.ts:1138-1162` — the ws is piped into the
   sshd via `inject`); there is no herdgate header to check. The SSH protocol's own parser and limits apply.
2. *`checkFrame` returns `string | null`, not `{ok, msg}`.* One less allocation per frame, and the existing
   `fail(ws, "bad-message", reason)` takes the string as is.
3. *The reply on a bad payload is `ssh.error`, not `error {code: "bad-message", op}`.* The channel already has
   an answer path the two clients (`src/web/app.js`, `plugin/server/ssh.mjs`) render — `ssh.error {ch, reason}`
   then `ssh.close {ch, reason}` — so an oversize frame is told to the user in the words the UI already shows.
4. *A `t` that is not on the socket's list still closes the socket (1008)* — the gate cannot answer an unknown
   `t` on a channel it does not have; the target's "an `error` reply" applies to payload ops only.
5. *Target 5 (raw-byte limits on ticket 06's binary path) lands with 06* — one row per op, `b64` (text) and
   `bytes` (binary) limits together.
