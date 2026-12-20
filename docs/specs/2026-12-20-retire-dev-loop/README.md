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

A second, exhaustive grep (every name the first map had found: `loop.status`, `LoopStatus`, `ux.learn.*`,
`HERDGATE_LOOP_STATE_DIR`, `devloopd`, `disk-guard`, `AUTO.md`, …) found five more places the table above
did not list — and the root test run found a sixth that no text grep could (`test/loop-boot.test.ts`, 54
lines, 4 tests, reaches `plugin/loop/server/boot.mjs` through a path built with
`join(…, "plugin", "loop", "server", …)`):

| Found by the second grep | What it is |
| --- | --- |
| `scripts/disk-guard.sh` (34 lines), `test/disk-guard.test.ts` (58 lines, 7 tests) | the disk guard of the dev-loop **timer** (`ExecCondition`: skip a cycle when `/home` is ≥ 90 % full, 2026-11-25). Nothing in the repo uses it but that timer, which lives on the machine, not in the tree |
| `test/loop-boot.test.ts` (54 lines, 4 tests) | the plugin's boot text, tested through `plugin/loop/server/boot.mjs` |
| Herdview v2's Insights sub-view | `ActivityScreen.tsx`: `"loop"` in the sub-view type and the `#loop` hash, the "Loops" button, the frame that holds the card |
| `herdview_v2/scripts/testids.ts` | `insights.loop`, `insights.activityLoopBtn` |
| the words | 20 `ux.learn.*` keys and `activity.loopTitle`, in `i18n.ts` and `i18n.vi.ts` alike |
| `herdview_v2/test/alive-keys.test.ts` | pins how many dictionary keys `src/lib` reaches by plain match (215): the card's code named 19 of them |

What the second grep found and this spec leaves alone: `experiments/ovis-fork/evidence/*.json` (test runs
recorded on 2026-12-05, names included), comments in `experiments/pi-spawn/sdd.mjs` that cite `AUTO.md` (a
document that stays), and one old string inside a fixture (`herdview_v2/test/release-protocol.test.ts:41`).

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
- On this machine the leftovers are the owner's word, each measured 2026-12-20 [Đ]:
  - the installed plugin `dev.herdgate.loop` (enabled; two event hooks still fire on every settle) — disable,
    then uninstall; keep `~/.local/state/herdr/plugins/dev.herdgate.loop/` (the evidence above).
  - the driver that came before it, from 2026-11-23: `~/.config/systemd/user/herdgate-dev-loop.service`
    (`static`, inactive; a oneshot `pi -p --mode text "$(<docs/DEV-LOOP/AUTO.md)"` run **in the live
    checkout**), `~/.config/systemd/user/herdgate-devloopd.service` (`disabled`, inactive; runs
    `~/.local/bin/herdgate-dev-loop.sh`, which exists, 2026-11-25), and the drop-in
    `~/.config/systemd/user/herdgate-dev-loop.service.d/30-disk-guard.conf` whose `ExecCondition` names
    `scripts/disk-guard.sh` — the file this spec removes from the tree. No timer starts either unit (the
    four timers installed are `herdgate-ddns`, `herdgate-gate-backup`, `herdgate-gate-push`,
    `herdgate-tunnel-ab-expire`).
  Other machines lose the plugin at their next `herdgate update`.

## Not this spec

- A successor that runs an agent overnight in a worktree — if wanted, it is a new plugin against
  `plugin/agents`, not a revival of this one.
- The release that carries the removal (a version bump, publish and deploy are separate, on the owner's word).

## Result — branch `retire-dev-loop` @ `60f8fc6b`, 2026-12-20 [Đ]

Cut from `remove-old-herdview` @ `3238b438`; one commit, 36 files, +22 / −3,831 (20 files gone, 16 edited).
Gates on the final tree: root cold `npm run check` 0; root `npm test` **1,074 = 1,058 pass / 0 fail / 16
skipped** (−77); v2 cold typecheck 0, `tsc -p tsconfig.test.json` 66 = the baseline 73 minus the removed
test's seven, unit **1,985 = 1,984 / 0 / 1** (−10), clean build 40 s, `verify` 62 = 58 pass / 0 fail / 4
skipped (611 s); shape tests green, the tarball 1,915 files (−5).

## Merged, pushed, and this machine — 2026-12-20, on the owner's "thực hiện tiếp" [Đ]

- **Merged into `main`**: `a14dc5e9` (Merge remove-old-herdview — this branch is stacked on it) then
  `a8700aa3` (Merge retire-dev-loop). The code of `main` after both merges is byte-identical to the gated
  tip `60f8fc6b` outside `docs/specs` (`git diff retire-dev-loop main -- . ':!docs/specs'` is empty), so the
  gates above are the gates of the merged tree.
- **Pushed**: `origin/main` `afc1206e` → `a8700aa3` (12 commits: the two merges, three code commits, seven
  docs commits; 5,157 files, +1,143 / −130,728, 4,444 of them renames at 100 %).
- **Not released, not deployed.** npm still serves 0.19.2 (with `plugin/loop` and Herdview v1), and the
  public site runs the live checkout, which is still on the other worker's `gate-data-plane`.
- **This machine**:
  - `herdr plugin disable dev.herdgate.loop` → `herdr plugin list` shows `dev.herdgate.loop (herdgate-loop)
    disabled [local:/home/bom/source/herdgate/plugin/loop]`. In Herdr's source (ref `9450b16`,
    `src/app/api/plugins/runtime.rs:228`) event hooks are offered only to a plugin that is `enabled`, read
    at each dispatch — so the two hooks stop at the next settle without a reload (read in the source, not
    instrumented on the installed 0.9.5).
  - Removed, after a copy into `evidence/` here: `~/.config/systemd/user/herdgate-dev-loop.service`,
    `herdgate-devloopd.service`, `herdgate-dev-loop.service.d/` (one drop-in) and
    `~/.local/bin/herdgate-dev-loop.sh`; then `systemctl --user daemon-reload`. Both units: `LoadState=
    not-found`, listed by neither `list-units --all` nor `list-unit-files`. Nothing else referenced them
    (no timer, no cron, no shell rc). The five units in `failed` state on this machine were failed before
    and are unrelated (`herdgate-frontend`, `mya-gateway`, two portals, `xfce4-notifyd`); the two
    `herdview-v2` units stayed `active`, 7475 answers 200, the public site 302.
  - Then, on "làm luôn các phần chưa làm": `herdr plugin uninstall dev.herdgate.loop` → "Uninstalled
    dev.herdgate.loop."; `herdr plugin list` no longer names it. The uninstall leaves the files behind, so
    they were removed by hand after their copies here were checked against the originals (sha256, the log
    `c2282800d2c7ba3a…`): the config `~/.config/herdr/plugins/config/dev.herdgate.loop/`, the state
    directory (the evidence), a config directory of a plugin id no longer installed
    (`~/.config/herdr/plugins/config/dev.herdgate.devloop`, 2026-11-23), and the first driver's log
    `~/.local/state/herdgate-dev-loop.log` (1,133 bytes, 2026-11-23 — not kept: a run of "waiting"/"paused"
    lines of the shell loop). The log of the evidence is `plugin-loop.log.txt` because `.gitignore` keeps
    `*.log` out of the tree — the first push of the evidence silently lacked it.

## Evidence

`evidence/` — the plugin's log, state and config, and the older driver's two units, its drop-in and its
script, copied before anything was removed from the machine.

## Tickets

- `tickets/01-retire-the-loop-plugin.md` — the removal, the docs line, the gates.
