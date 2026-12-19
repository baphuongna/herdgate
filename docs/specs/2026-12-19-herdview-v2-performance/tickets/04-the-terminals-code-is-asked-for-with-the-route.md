# 04 — The terminal's code is asked for with the route

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-19 [Đ]

A cold visit of `/w` (fresh browser profile, loopback), from the page's own resource timing:

- 26 scripts asked at 34–37 ms, all done by ~230 ms; FCP ~200 ms; DOMContentLoaded ~150 ms.
- The terminal's code — `@/lib/client/attach` and xterm with it, one chunk of 376 KB raw / 98 KB gzip — is asked for
  at **530–720 ms**: `herdview_v2/src/components/workbench/use-terminal-mount.ts:110` imports it when the first pane
  mounts, which is after hydration, after the socket, after the pane list.
- On `/` (same mount, no pane on 7475): LCP 832 ms with the chunk asked at 719 ms; nothing large paints before it.
- On a bridge where the pane attaches: first text in the terminal 3.8–4.1 s after navigation, with ticket 01's
  storm in the way.

## Target

The module that mounts the terminal asks for `@/lib/client/attach` as soon as the route's scripts run, so the chunk
travels while the page hydrates; the mount's `import()` then resolves from what is already loaded. A route without
the Workbench evaluates that module only when the Workbench's own chunk loads, so `/agents` and the rest load
nothing more. A failed warm-up is not an error by itself: the mount's own import retries.

## Tests

- `herdview_v2/test/ui/terminal-preload-firefox.mjs` — on a cold `/w` against the fake Herdr, the attach chunk's
  request starts before the page's socket opens (an order, not a duration), and the terminal still mounts.
- The terminal suites (`terminal-native`, `observed-pane`, `whole-screen`) stay green.

## Acceptance

- [ ] Cold `/w`: the attach chunk is asked for before the socket opens.
- [ ] Cold `/w` on a bridge with a pane: time to the first text in the terminal, measured before and after.
- [ ] `/agents`, `/machines`: no attach chunk in the resource list.
- [ ] The budget lane (`scripts/budget.mjs`) re-run on `/`, `/w`, `/agents` and recorded under Comments.

## Record: two claims of the first report, corrected

The evaluation named a 29.5 KB chunk "marked" and a 12 KB chunk "the xterm addon", both said to load on every
route. Both were read off a weak marker (the word in the file). Checked against the files: the 29.5 KB chunk is the
English message table (`src/lib/i18n.ts`; the Vietnamese one is already lazy, `:2260`), and the 12 KB chunk is the
find/IME code that names xterm's helper textarea. Neither is a library loaded for nothing; nothing to split.
