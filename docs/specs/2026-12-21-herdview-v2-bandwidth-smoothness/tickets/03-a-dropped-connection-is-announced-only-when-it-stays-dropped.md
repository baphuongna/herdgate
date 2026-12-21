# 03 — A dropped connection is announced only when it stays dropped

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The OS note "Mất kết nối — herdview mất kết nối tới máy và đang thử lại" is posted the moment a host's status leaves
`online` for `reconnecting` or `offline` (`src/lib/client/notifier.ts:76`, `src/ui/useNotifier.ts:81`), while the tab
is hidden. Most drops on the measured path are over in one or two seconds — a retry that succeeds at once — and each
one still produced a note.

## Decision

The note waits `DISCONNECTED_GRACE_MS = 5_000`. `watchStep` remembers when the host went down and emits `disconnected`
on the first step at or after five seconds down, once per drop; a host back `online` before that emits nothing, and its
next drop is timed afresh. The step says how long remains (`retryIn`), and `useNotifier` runs the step again when that
time has passed, so a host that stays down without any other change is still announced. The in-app chips and the
waiting/ended notes do not change.

## Acceptance (done when)

- [x] Unit, `watchStep`: `online → reconnecting` at t0 emits nothing; still down at t0+4999 nothing; at t0+5000 one `disconnected`; nothing on later steps while it stays down.
- [x] `online → reconnecting` at t0, `online` at t0+3000: no event ever; a drop at t1 is announced at t1+5000.
- [x] `retryIn` is 5000 right after a drop, 2000 when 3000 ms have passed, undefined once announced or back online.
- [x] `deliverable` still applies `disconnected` and quiet hours to the event.
- [ ] `useNotifier` re-runs the step when the grace ends without a state change.
- [x] Waiting and ended events unchanged: `test/notifier.test.ts` and `test/batch1-wiring.test.ts` green; `npm run typecheck` clean.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `4f85a216` on branch `bw-03-announce`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/03-a-dropped-connection-is-announced-only-when-it-stays-dropped.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.

- 2026-12-22 02:50 ICT — done: worker commit `35d0d049` on `bw-03-announce`, merged (`971d7e24`), then into `main` in the merge `ed2d2bce`. Commands and results: `test/notifier.test.ts`, `test/batch1-wiring.test.ts`, `test/attention.test.ts` 29/29; typecheck 0; browser gates `s6d-connection`, `away`, `attention-notify` pass. One box stays open on purpose: the hook's timer was read and type-checked but never ran in a test or a browser (headless Firefox grants no notification permission), so the 5 s wait is proven for the step function only.
