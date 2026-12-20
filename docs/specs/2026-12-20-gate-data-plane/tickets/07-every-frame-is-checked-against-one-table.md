# 07 — Every inbound frame is checked against one table, and an oversized `ssh.data` is answered, not dropped

**Status:** ready-for-agent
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

- [ ] No hand-written `typeof` field check remains in an entry `case` (grep in the diff) — they all went into the
      table.
- [ ] An oversized `ssh.data` is answered and logged on both legs; nothing is dropped in silence.
- [ ] The table walk is part of `npm test`.
- [ ] Commit: `gate: one shape table for every inbound frame; an oversized ssh.data is answered, never dropped`.

## Comments
