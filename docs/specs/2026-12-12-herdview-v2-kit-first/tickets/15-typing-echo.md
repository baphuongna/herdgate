# 15 — Typing in the live terminal is as quick as v1

**Status:** ready-for-human: built on branch (cb572f0b), deployed 2026-12-13 11:56 on main (32ef5798). **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13: typing Vietnamese straight into the terminal is not smooth, quite delayed; v1 does not lag.

## Finding

Measured on a disposable Herdr, Chrome mobile 390×844, the same harness against v1 and v2. The page and the server loop
cost the same in both. The gap was on the wire: from the key's frame leaving the browser to its echo coming back, v2
took 49 ms and v1 14 ms.

`adapter/core.ts` `Pump.push` flushes at once only when nothing is in flight; otherwise it waits a full `tickMs`
(40 ms). Ticket 12 (2026-12-11) made the client gather acks for up to 100 ms (`ACK_COALESCE_MS`, session.ts), so a
typed key's echo nearly always found the previous chunk unacknowledged and waited the whole tick. v1 acks each chunk at
once, so its pump was idle on every key.

## Fix

The tick counts from the last chunk that left (a leading-edge throttle): a key after a pause goes out at once, a burst
inside 40 ms still coalesces into one chunk. session.ts (Q6) is not touched; the ack coalescing that keeps a held key
under the bridge's 60 msg/s gate stays. herdgate's host agent loads v1's core, so it is unaffected.

## Acceptance

- [x] New core test: an echo after a pause longer than the tick leaves at once while a chunk is unacknowledged; a burst
      right behind it still coalesces on the tick. Red before the fix (waited 200 ms), green after.
- [x] Key to screen, plain keys, p50: v2 62 → 31 ms (v1 35); at 4× CPU throttle 32 ms. Wire echo 49 → 12 ms (v1 14).
- [x] Phone IME commit at 6× CPU throttle, p50 64 → 39 ms. The p90 (~640 ms, v1 ~740) is the composition itself: xterm
      sends at commit, as v1 does.
- [x] npm test 1423/0 (1 skipped); typecheck 0; verify --real 40/41, the miss workbench-frame (theme paint timeout under
      load) passed 3 of 3 on rerun with terminal-native.
- [ ] Owner types Vietnamese on the phone after deploy.

## Open

"Cannot act on the terminal directly" did not reproduce headless: a tap leases control, focuses the input and typed text
lands. Needs the owner's steps (which pane, which keyboard, after what) if it remains after this deploy.
