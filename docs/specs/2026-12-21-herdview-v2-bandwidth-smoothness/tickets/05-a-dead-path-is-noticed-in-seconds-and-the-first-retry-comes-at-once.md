# 05 — A dead path is noticed in seconds, and the first retry comes at once

**Status:** done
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
- **Liveness from the client:** while online, when nothing has arrived for 10 s the session asks the adapter one cheap
  read on the first backend the hello reports online: `ping` on `tui` (2.4 ms, 221 B on loopback), `server.status` on
  `hc` (about 430 B). It travels through the Gate too, where a frame is routed and never parsed. No answer in 5 s is a
  miss; two misses in a row drop the socket and reconnect now. Any inbound message proves the path. An envelope-level
  `{t:"ping"}` was rejected: the Gate has no answer for it. (The first text of this ticket had `ping` on both backends:
  `hc` answers it `unknown_method`, as the worker showed before writing a line.)
- **Diagnostics:** the transport reports the extensions it negotiated (`websocket.extensions`), and the report and
  the dialog show it, so the owner can tell whether Cloudflare negotiates `permessage-deflate` on the public path.

## Acceptance (done when)

- [x] `transport.ts`: the delays are the schedule above (a table the test reads); the existing first-retry test is updated.
- [x] Session, with an injected opener: no traffic for 10 s → one `ping` sent; answered → no reconnect. Two pings unanswered 5 s apart → the transport is told to drop (once), with the reason; the status is `reconnecting`.
- [x] Traffic within 10 s → no ping. The watch stops while offline and restarts on the next hello.
- [x] Each backend's probe method is a read for that backend under the protocol (`classify` says `read`), and so is not refused behind the operator: a test says so.
- [x] A transport without `drop` (the test openers) is handled: nothing thrown.
- [x] `Transport.extensions` is read from the socket after the handshake; the diagnostics report has one line for it (`permessage-deflate` / `none` / `unknown`), covered in `test/diagnostics-report.test.ts`.
- [x] `test/bridge-transport.test.ts`, `test/session.test.ts`, `test/diagnostics-report.test.ts` green; `npm run typecheck` clean.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `f03ee7bd` on branch `bw-05-liveness`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/05-a-dead-path-is-noticed-in-seconds-and-the-first-retry-comes-at-once.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.

- 2026-12-22 00:10 ICT — the worker stopped before changing a file: `hc ping` is `unknown_method` (`HC_READ_METHODS` has no `ping`), and the lead's live probe had misread that answer. Answered: `ping` on `tui`, `server.status` on `hc`; the ticket's decision and acceptance are corrected above.

- 2026-12-22 01:20 ICT — accepted: `1e8e9fc0` on `bw-05-liveness` (nine files; `hv.ts` untouched). The lead re-ran
  bridge-transport 8, session 34, diagnostics-report 8, health-gate-hello 4, session-expiry 6 = 60/60 and a cold
  typecheck (0). `LIVENESS_METHOD` is `{ tui: "ping", hc: "server.status" }` with a test that each is a read. The
  worker named a gap it was not allowed to close: the Gate transport (`cloudTransport.ts`) had neither `drop` nor
  `extensions`, so on the Gate path a silent socket was never dropped and Diagnostics said `unknown`. The lead closed
  it on the integration branch (`af8c3383`): `drop` keeps the cursor and reconnects at once, `extensions`, and one
  retry table for both paths; two tests. Not yet seen: the watch running in a browser against a suspended bridge.

- 2026-12-22 02:20 ICT — seen in a browser: Firefox on `/w` against a bridge from the integration branch, the bridge
  frozen with SIGSTOP 8.0 s after the page said "Connected"; the page said "Reconnecting" 30.2 s after the freeze
  (10 s idle + 5 s deadline, twice); SIGCONT, and "Connected" again 0.8 s later, no reload. The first-retry table is
  covered by the unit tests only; no live close was timed.

- 2026-12-22 02:50 ICT — done: worker commit `1e8e9fc0` on `bw-05-liveness` after the amendment (probe `ping` on `tui`, `server.status` on `hc`), merged (`9335e5ef`) with the lead's `af8c3383` (the Gate transport's `drop`, `extensions`, one retry table), then into `main` in the merge `ed2d2bce`. Commands and results: bridge-transport 8, session 34, diagnostics-report 8, health-gate-hello 4, session-expiry 6 = 60/60; cloud-fake 9/9; typecheck 0. In a browser against a frozen bridge the page said "Reconnecting" 30.2 s after the freeze and "Connected" 0.8 s after it thawed.
