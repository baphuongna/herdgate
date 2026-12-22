# 08 — The bridge says why a connection closed

**Status:** ready-for-agent
**Wave:** 2
**Blocked by:** —
**Blocks:** —

The bridge writes two lines about a socket: `<device> connected (<scope>)` when the hello is answered
(`herdview_v2/server/bridge.ts:351`) and `<device> left` when it goes (`:321`). "left" is the same word for every
ending: the client closed the tab, the tunnel dropped the socket, the 25 s heartbeat gave up on a silent peer
(`:277`), a frame sat behind more than 1 MiB (`:310`), the operator's lease was revoked ("Sign in again", 4003), the
hello did not come in time (4001), a close the bridge asked for itself (1008 rate, 1002 envelope), or a socket
error; a socket that never said hello leaves no line at all. Tickets 03 and 05 teach the client to announce a drop
and to notice a dead path, and the Diagnostics dialog to show the negotiated extension — but when the public path
misbehaves after 0.23.2, the journal on this side cannot say which of these happened, to whom, after how long, or how
much had gone through. In the liveness rehearsal of ticket 05 (SIGSTOP on the bridge) the journal kept only `left`.

## Decision

- One line per ending, where `left` is written now, in a fixed shape that can be counted:
  `<device> left <cause> code <code> after <s>s in <n> out <n> <operator|loopback|gate>`.
  `cause` is a closed set: `client` (the peer sent a close frame), `bridge` (the bridge called `disconnect`, with
  the code and text it sent), `heartbeat` (no pong), `overflow` (`bufferedAmount`), `error` (the error's `code`, else
  its name), `drop` (`dropConnections()` or `close()`), `eof` (the socket went without a close frame — what 1006
  looks like from this side).
- Counted, never sampled: frames in and out on that socket (two integers beside the pacer) and the time since the
  socket opened.
- A `terminate()` from this side raises no close code, so the cause is written down where it is decided — the
  heartbeat, the overflow check, `dropConnections` — and read when the `close` event follows.
- Nothing else goes on the line: no envelope token, no cookie, no payload, at most 80 characters of the peer's close
  text, no address (the loopback bridge sees `127.0.0.1` behind cloudflared either way). The device id is the
  bridge's own random UUID, as today.
- A socket that ends before its hello is logged in the same shape, so a refused or silent peer is countable too.
- On the public path the peer is cloudflared, not the browser: `client` there means "the tunnel closed it", and the
  code is whatever Cloudflare forwarded, if anything. That limit is written in the ticket so nobody reads `client`
  as "the user left".

## Acceptance (done when)

- [ ] `server/bridge.ts`: every path that ends a socket writes the line, through the existing `log` seam
  (`createBridge`'s `log`); no other line changes its words.
- [ ] A test captures lines through the seam (`test/helpers.ts:297` passes `() => {}` today): a client that closes →
  `left client code 1000`; a rate close → `left bridge code 1008`; no hello within the timeout → `left bridge code 4001`;
  a heartbeat without a pong → `left heartbeat`; `dropConnections()` → `left drop`; each with the frames it carried
  and a duration.
- [ ] A line never carries what it must not: a test sends a hello with a token, a cookie header and a 2 KB close
  reason, and asserts on the captured line's length and content.
- [ ] `connected (<scope>)` and `left` keep their words as prefixes, so `journalctl | grep ' left '` still works on
  old and new lines alike.
- [ ] `npm run typecheck` clean; `test/bridge-server.test.ts`, `test/bridge-hardening.test.ts` and
  `test/operator.test.ts` green (the operator builds the same bridge with an `access` lease, `server/operator.ts:214`).

## Comments

- 2026-12-22 — opened by the lead after 0.23.2 shipped, from the caveat the public-path work left: "bridge WS close
  reasons unlogged". The owner's word for the ticket: "làm" (with the network proposals of that day).
