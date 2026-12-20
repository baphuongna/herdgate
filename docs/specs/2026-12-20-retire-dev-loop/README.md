# Retire the dev-loop plugin — the workflow moved to Agents and worktrees

Decided on 2026-12-20: the loop re-evaluation offered three ways (retire, disable on this machine, revive
with a worktree cwd) and the owner chose **A — retire**. Everything below was measured that day on
`main` @ `36d244c3` with the code of `remove-old-herdview` beside it (Herdview v1 gone). Nothing is merged,
pushed, released, or uninstalled on a machine by this spec on its own: those are the owner's word.

## What the loop is

`dev.herdgate.loop` 0.13.3 — a Herdr plugin that opened a workspace "⚙ dev-loop", booted pi with the prompt
`docs/DEV-LOOP/AUTO.md`, nudged the next cycle from a `pane.agent_status_changed` hook and paused itself
after two no-op cycles. It was the way this repo ran an overnight agent from 2026-11-23 (cutover C9). The
workflow has since moved to Herdgate Agents (`plugin/agents`) and one worktree per worker.

## Why retire — the loop has been dead for 26 days [Đ]

- Its log on this machine (`~/.local/state/herdr/plugins/dev.herdgate.loop/loop.log`) has 94 lines, all
  written on 2026-11-23 and 2026-11-24: 8 nudges, 3 auto-pauses. The last line is 2026-11-24 03:02Z,
  *"auto-pause: 2 no-op cycles in a row — resume with the resume action"*.
- `state.json` (mtime 2026-11-24 10:02): `paused: true, pausedBy: "auto", cycles: 8, noopStreak: 2,
  paneId "wQ:p2"` — a pane whose session is gone.
- The plugin is still installed and enabled, with its cwd pointing at the live checkout (which the
  shared-checkout law says may sit on another worker's branch), and its two `[[events]]` hooks
  (`plugin/loop/herdr-plugin.toml:45–51`) still start a short-lived `node server/index.mjs event` on every
  agent settle of every pane.
- `docs/DEV-LOOP.md:9` still names the plugin as "the current driver" — stale.

## What points into it (the map)

| Kind | Where | Lines |
| --- | --- | --- |
| The plugin | `plugin/loop/` — `herdr-plugin.toml` 51, `server/index.mjs` 645, `server/audit.mjs` 169 (+ `audit.d.mts` 19), `server/boot.mjs` 38 | 922 |
| Its prototype | `experiments/devloop-plugin/` — `herdr-plugin.toml` 19, `loop-event.mjs` 60, `loop-pane.sh` 35 | 114 |
| The publisher's read-only op | `plugin/server/index.mjs:43–44` (the two tail caps), `:938–976` (`loop.status`: reads the plugin's `state.json`, answers `unknown` without it) | 41 |
| The Gate PWA's worker box | `src/web/app.js` `:187` (state), `:1702–1710` (the line), `:1868`, `:1885` (asks `loop.status` with `worker.health`), `:1961–1963` (the words), `:3306–3307` (the reply); `test/web.test.ts:137, 180–190` | ~25 |
| Herdview v2's Insights card | `adapter/loop-status.ts` 113, `src/lib/protocol/loop.ts` 91, `src/lib/client/loop-status.ts` 117, `src/components/insights/LoopStatusCard.tsx` 45; the wiring in `adapter/tui-backend.ts` (`:26–27, 98–100, 209, 248–249, 339`), `src/lib/protocol/hv.ts` (`:21, 126–128`), `ActivityScreen.tsx` (`:57, 500`); the `ux.learn.*` loop strings in `i18n.ts` / `i18n.vi.ts` | ~400 |
| v2 tests | `test/loop-status.test.ts` (188 lines, 10 tests); the wiring row `test/batch1-wiring.test.ts:74`; comments in `test/release-protocol.test.ts`, `scripts/kit-usage.mjs:352`, `adapter/release-records.ts:7` | ~190 |
| Root tests | `test/loop-plugin.test.ts` 1,414, `test/loop-status-op.test.ts` 252, `test/loop-audit.test.ts` 247, `test/devloop-docs.test.ts` 28 — 65 tests | 1,941 |
| The package | `package.json` `files`: `plugin/loop/herdr-plugin.toml`, `plugin/loop/server/*.mjs`; README.md `:310` lists `loop.status` | — |
| Docs | `docs/DEV-LOOP.md` 211 lines (the per-cycle prompt: principles, backlog, lessons, the Cycle Log table), `docs/DEV-LOOP/AUTO.md` 84 (the prompt the plugin booted pi with), `docs/DEV-LOOP/LOG-2026-11.md`, `LOG-2026-12.md` (the history) | — |

About 3,600 lines leave the tree; roughly 2,100 of them are the plugin's own tests.

## What changes

- The plugin, its prototype, the publisher's `loop.status` op, the PWA's loop line, v2's LoopStatusCard and
  its adapter/protocol/client files, and their tests are removed. A paired device that still asks
  `loop.status` (a PWA cached before this change) gets no answer: the publisher ignores an op it does not
  know — the `if (op === …)` chain ends without a reply (`plugin/server/index.mjs`, last branch
  `pane.focus` at `:1484`) — and that PWA's loop line already stays blank without a reply.
- `docs/DEV-LOOP.md` stays as the record of how the repo was run — with line 9 saying the plugin is retired
  and where the workflow lives now — and the monthly logs stay as written. `test/devloop-docs.test.ts`
  (the 32 KiB cap and the Cycle Log shape) goes with the plugin: nothing appends to that table any more.
  The size of `docs/DEV-LOOP.md` is measured, not assumed, before that test is dropped.
- README.md and `package.json` no longer list the plugin or the op.
- On this machine, the installed plugin is disabled and its state directory kept (the owner's word; it is
  the evidence above). Other machines lose it at their next `herdgate update`.

## Not this spec

- A successor that runs an agent overnight in a worktree — if wanted, it is a new plugin against
  `plugin/agents`, not a revival of this one.
- The release that carries the removal (a version bump, publish and deploy are separate, on the owner's word).

## Tickets

- `tickets/01-retire-the-loop-plugin.md` — the removal, the docs line, the gates.
