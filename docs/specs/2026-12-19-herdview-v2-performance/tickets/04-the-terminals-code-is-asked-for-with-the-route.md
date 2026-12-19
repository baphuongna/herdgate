# 04 — The terminal's code is asked for with the route

**Status:** wontfix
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

## Comments

### 2026-12-19 — wontfix: measured, asking for the chunk earlier does not bring the first terminal text earlier [Đ]

Both ways of asking earlier were built and measured, each against the deployed build and against the branch with tickets
01–03 only (which is what shipped). Cold `/w#pane=tui:w8:p1`, headless Chrome, a fresh profile per run, median of 4:

| | first text | attach chunk asked | the shell's 3rd paint (4,528 px²) |
|---|---|---|---|
| deployed 0.19.0 | 3,899 ms (3,758–3,940) | 541–614 ms | 592–716 ms |
| branch, tickets 01–03 | 1,946 ms (1,875–1,958) | 705–741 ms | 724–804 ms |
| + dynamic `import()` at the module's top | 1,875 ms (1,754–2,003) | 385–429 ms | 812–852 ms |
| + static `import` | 1,687 ms (1,514–1,697) | 23–31 ms | 1,012–1,156 ms |

On a throttled link (CDP, 150 ms latency, 5 Mbit/s down), median of 3: deployed 5,500 ms; branch 01–03 **3,350 ms**;
branch + the dynamic import at the top **3,865 ms** — the earlier ask competes with the page's critical scripts (1.8 MB raw
still downloading) and loses more than it gains.

Why: the first text is not waiting for that chunk. Once it is there, about 1.6 s pass before the first frame — the attach path
after the mount (the bridge's log shows ten `attach.resize` before `attach.ack` on one open; `attach.ready` was measured at
120–135 ms cold and ~800 ms on an immediate repeat, see the README). Asking earlier only moves xterm's parse (376 KB raw)
into the window where the shell paints. Also tried: `/* webpackPreload: true */` — Turbopack (Next 16.5.1) honours it, but
emits the preload for a shared 13.8 KB chunk, not the dynamic one.

What stays: `herdview_v2/test/ui/attach-chunk-firefox.mjs` (manifest `attach-chunk`, `5e9bcd25`): `/w` asks for the chunk that
holds `src/lib/client/attach` (the same hash as the deployed build's — the mount is unchanged) and the terminal mounts;
`/agents` and `/machines`, once their own scripts are done, never ask for it.

The budget lane on the branch as shipped (tickets 01–03), 5 runs, against the deployed build in the same session:
JS 536.1 → 536.5 KB gzip in 27 files on `/` and `/w`, 387.8 → 388.3 KB on `/agents`; click 56 → 56/48 ms, `/agents` 32;
page heap after GC 9.2 → 10.1 MB (the 311-row list now reaches the page). `LCP` from `scripts/budget.mjs` is not comparable
here: its window is 1.5 s, and on the deployed build the largest element — the terminal's first frame — arrives at ~3.9 s,
outside it, so the probe reports a shell element (344–440 ms); on the branch the frame arrives at ~1.55–1.75 s, inside it.
Read as what it is, the main content's paint went from ~3.9 s to ~1.6–1.75 s.
