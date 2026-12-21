# 05 — A dead path is noticed in seconds, and the first retry comes at once

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

After a close the client waits 1 s before it dials again, then 2, 4 … 30 s (`src/lib/client/transport.ts:127`). Worse,
nothing on the client notices a socket that has gone silent — which is what a lost route or a long stall looks like —
until the server's 25 s heartbeat ends it or an RPC hits its 15 s deadline (`session.ts:149`), with the page still
saying `online`. What a reconnect costs once it starts was found to be already right: the inventory is kept as stale
data and every terminal re-attaches on the new hello; nothing there is changed.

## Decision

- **Retry schedule:** 150 ms, 500 ms, 1, 2, 4, 8, 16 s, then 30 s.
- **Liveness from the client:** while online, when nothing has arrived for 10 s the session asks the adapter `ping`
  (an RPC on the first online backend; 2 ms and 221 B on loopback, answered on both backends and through the Gate,
  where a frame is routed and never parsed). No answer in 5 s is a miss; two misses in a row drop the socket and
  reconnect now. Any inbound message proves the path. An envelope-level `{t:"ping"}` was rejected: the Gate has no
  answer for it.
- **Diagnostics:** the transport reports the extensions it negotiated (`websocket.extensions`), and the report and
  the dialog show it, so the owner can tell whether Cloudflare negotiates `permessage-deflate` on the public path.

## Acceptance (done when)

- [ ] `transport.ts`: the delays are the schedule above (a table the test reads); the existing first-retry test is updated.
- [ ] Session, with an injected opener: no traffic for 10 s → one `ping` sent; answered → no reconnect. Two pings unanswered 5 s apart → the transport is told to drop (once), with the reason; the status is `reconnecting`.
- [ ] Traffic within 10 s → no ping. The watch stops while offline and restarts on the next hello.
- [ ] `ping` is not refused behind the operator (check the method policy; if it is, stop and answer `QUESTION`).
- [ ] A transport without `drop` (the test openers) is handled: nothing thrown.
- [ ] `Transport.extensions` is read from the socket after the handshake; the diagnostics report has one line for it (`permessage-deflate` / `none` / `unknown`), covered in `test/diagnostics-report.test.ts`.
- [ ] `test/bridge-transport.test.ts`, `test/session.test.ts`, `test/diagnostics-report.test.ts` green; `npm run typecheck` clean.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `f03ee7bd` on branch `bw-05-liveness`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/05-a-dead-path-is-noticed-in-seconds-and-the-first-retry-comes-at-once.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.
