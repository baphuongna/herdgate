# 10 — A phone is offered the core's credit window

**Status:** done
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-20 [Đ] (`../08-f2-reevaluation.md` §2)

`plugin/server/mobile-tui-core.mjs:46` — `const windowBytes = 64 * 1024;`. A native stream starts with 64 KiB of the
adapter's own credit (`:751`), sends a paint in pieces of at most 32 KiB and never more than the credit, and waits for
the phone's CREDIT frame once the credit is spent (`pumpNative` → `sendPaint`, `:766-784`); each credit that comes
back is capped to 64 KiB again (`:902`). So at most 64 KiB are in flight on a stream, and the stream moves at most
`window / RTT` a second, whatever the link can do.

`test/tools/mobile-credit-bench.mjs` — the real adapter, a stand-in herdr, a viewer that credits every DATA frame
`RTT` ms after it arrived. Time from the attach request to the last byte of the paint, min of 2 runs:

| paint | RTT 40 ms | RTT 100 ms | RTT 200 ms | at 256 KiB, 200 ms |
|---|---|---|---|---|
| 92,709 B (80×24 full truecolour) | 88 ms | 147 ms | 253 ms | 51 ms |
| 1,442,220 B (300×100) | 962 ms | 2,294 ms | **4,491 ms** | 1,069 ms |
| 4 MiB | 2,677 ms | 6,468 ms | 12,772 ms | 3,105 ms |
| 12.8 MB (the worst frame of 500×300, ticket 09) | 8,160 ms | 19,883 ms | 39,356 ms | 9,822 ms |

The phone's round trip to this gate is about 155–190 ms — 140 of it the Cloudflare Tunnel, measured (`08` §4) — so the
200 ms column is the honest one: a 300×100 repaint crosses the adapter in 4.5 s, 4 MiB in 12.8 s, and the phone shows
the screen arriving in strips. The home link allows 1 MiB/s at the moment; the window 0.33 MiB/s. Typing never meets
it (frames of 50–500 bytes); a scroll, a `clear` or a fullscreen redraw does.

The real `herdr-core` holds a stream at 256 KiB unacknowledged — Herdview's Core client grants
`ATTACH_CREDIT_BYTES = 256 * 1024` (`herdview_v2/adapter/hc-backend.ts:15`) and notes "hc holds a stream at 256 KiB
unacknowledged" (`connection.ts:377`). A phone that talks to a real core already receives that much before it says a
word; asking it for no more than it gets from core is parity, not a new demand.

## Target

1. `plugin/server/mobile-tui-core.mjs`: `windowBytes` is 256 KiB — what a real core offers. Pieces stay at 32 KiB:
   measured no faster at 64 KiB (289 against 272 ms median at 40 ms RTT), and the phone is known to take 32. The
   events channel and the poll snapshots share the constant and simply get more room.
2. A regression test that needs no clock: a viewer that grants no credit until it has received N pieces. With a
   1.44 MB first paint, the adapter sends 8 pieces (256 KiB) before it first waits for credit — today it sends 2 —
   and the whole paint in 45 pieces once credit flows. Red on today's code, green after.
3. `test/mobile-frame-size.test.ts`, `test/mobile-tui.test.ts`, `test/mobile-transport.test.ts` stay green (their
   "32 KiB pieces" assertions are about pieces, not the window).

## Questions for the owner

- 1 MiB instead of 256 KiB: 3.8× better again at this round trip (2.6 s against 9.8 s on the worst frame), but it asks
  the phone for more than a real core ever sends uncredited. Proposed as an experiment for a day the phone can be
  watched, not as the default; one constant either way.

## Comments

- **2026-12-21 — done** (the owner's "làm luôn 1 2 3 4 5"), branch `terminal-window`.
  `plugin/server/mobile-tui-core.mjs`: `windowBytes = 256 * 1024` — one constant; pieces stay at 32 KiB. The events
  channel and the poll snapshots take the same number.
  `test/mobile-frame-size.test.ts` gains the clock-free test of target 2 — "through the core: a viewer that has not
  credited yet is offered 256 KiB — eight pieces — and the rest as it credits": a 1,444,110-byte paint (45 pieces); the
  adapter sends 8 before any credit, then one more per credit, and closes after Herdr's `terminal.closed`; the pieces
  concatenated equal the paint; its stderr is empty.
  Red on the old window: `2 pieces before any credit — the window is 32 KiB × this`. Green after:

  ```sh
  node --test --test-force-exit test/mobile-frame-size.test.ts test/mobile-tui.test.ts test/mobile-transport.test.ts test/herdr-child-env.test.ts
  # → # tests 24 / # pass 24 / # fail 0
  ```

  Not measured: a repaint's time on the phone at the new window — it needs a release with this change, deployed. The
  bench's number stands until then (300×100 at 200 ms: 4,491 → 1,069 ms), and after the window the link decides
  (`08` §4).
