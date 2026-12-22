# `herdgate-status`

A block in the status row, a card under the sidebar's top, and a dialog: what the workers `herdgate agents` started on this machine are doing. Herdgate's own mod; not a clone of a Herdr mod.

## What is where

- `shape.js` is the whole of the reading: band, word, age, label, `answered`, sections, the flat list the arrows walk, the summary, the widget's meter and its colour. Pure — no `herdr` import, no program, no file — so `shape.test.mjs` covers it by calling it.
- **The wire shape `ls` prints, which `shape.js` reads.** Two things there are not obvious, and getting either wrong misfiles every worker (see `publicWorker()` in `plugin/agents/server/control.mjs`):
  - **`request.result` is not in `ls`.** `publicWorker()` destructures `result`, `progress`, `brief`, `verification` and `settledSeq` out of the request and keeps the result's verdict as **`request.outcome`** — `"reply"`, `"provider_error"`, `"unverified_reply"`, `"interrupted"`, `"response_limit"`. `results --json` is the command that carries the whole `result`. `answered()` reads `outcome` and falls back to `result.status`, so both shapes work.
  - **`status` is Herdr's own word for the pane** (`READY`/`STATES` in `control.mjs`): `idle`, `done`, `working`, `blocked`, `unknown`, plus the plugin's `starting`, `different_agent`, `exited`, `gone`, `closed`, `launch_failed`, `launch_uncertain`. A worker that answered goes back to `idle` or `done`, so the *pane* being ready says nothing about the answer: `band()` bands `idle`/`done`/`closed`/`exited`/`gone` by the request, and only `blocked`/`launch_failed`/`launch_uncertain` as needing a person.
- `gate-cli.js` finds `herdgate` and runs `agents ls --json` in its own process, with a 12 s timeout, and turns the answer into `{ ok, value }` or `{ ok: false, why }`. `where()` searches once: PATH, then `~/.local/bin`, `~/.npm-global/bin`, `~/.bun/bin`, `/usr/local/bin`, `/usr/bin`, then a release tree under `node` at `~/.local/share/herdgate/bin/herdgate.mjs` and the two npm global paths. `command(verb, id)` returns the same program as an `argv` for a terminal: the report and the trace run by absolute path, never as a bare `herdgate` a fresh pane's PATH would not have.
- `gate.js` is `sh()`, the Windows-safe `exec`. The same bytes are `sh.js` in the other mods that run programs; `docs/check-shared.py` compares them through `OTHER_NAMES`.
- `fieldkeys.js` installs the keys of the section `mod:herdgate-status > Input` (`up`, `down`) under the context `mod == herdgate-status > Input`: a text field binds the arrows for itself and passes nothing on, so the filter's arrows have to sit as deep as the field. The same file is in `go-to`, `go-to-file`, `project-search`, `file-editor` and `database-explorer`; the six must stay identical. The commands arrive at `nextCommand()` as `"up"` and `"down"` — the part after the dot, as `go-to` reads its own.
- `ui.js` is the shared panel grammar: `press`, `button`, `icon`, `segmented`, `field`, `finder`, `working`, `heading`, `empty`, `track`, `dot`, `line`, `mono`, `CHROME`, `ICON`, `tint`. Follows `database-explorer/ui.js`.
- `icons.js` draws a mark in the agents list's grammar: spinner (working), `!` in `t.blocked + "26"` (blocked), filled dot (done), empty ring (closed).
- `dialog.js` is the 880 px dialog; `side.js` the `{ role: "side" }` card and its rail; `statusbar.js` the `{ part: "status" }` block. `main.js` picks one from the props and holds what it read.
- `keys.json` binds `cmd-shift-g` in `global` and the filter's arrows in `mod:herdgate-status > Input`; `keys.windows.json` binds `alt-shift-g` and the same arrows. `mod.json` declares the palette entry and the dialog's width, no height.

## Behavior to preserve

- **Never invent a mark or a color.** Read `mods/agents/main.js` `status()` and `glance.js`: this mod draws what they draw. The status word is colored only when it needs a person (`t.blocked`); every other word is `t.muted`, because a list where every row is colored says nothing.
- **Never draw past a block's edge.** The status row's block is 28 px and the card starts at 62 px, both from the layout. The card grows the way Agent Usage's does (`fitBlock`, 62 → 84 for a third row, +20 a row to six) and scrolls beyond that with `overflow_hidden`, so nothing is drawn past the block's own edge. `layout.resize` does change the block in the running window; it does not write `layouts/<name>.json` (checked on 0.1.16), so the layout file keeps whatever it shipped with.
- **The card's footer says the live herd, not the whole one.** Four counts are cut off at the card's width: the footer shows what needs a person and what is running, and says history ("3 done") only when nothing else is. The dialog, which has the room, draws every count through `summary().words`, and the figures add up to what the list holds (`closed` and `other` included).
- **A failed read is said, not hidden.** The last good count stays, the reason replaces the header's count and the footer's words, and the dialog shows it above the list. A count nobody knows is never drawn as `0`.
- **No writes.** No `setShared`, no `localStorage`, no settings. Fold, view, filter and selection live as long as the dialog does.
- **Read `props()` once.** `main.js` keeps the props it was given, because after an `await` `props()` may answer for another copy; `dialog.js` and `side.js` take `given` as their first argument.
- **Timers are for data only**, and none runs while `window()?.visible === false`: 4 s in the dialog, 10 s in the card, 15 s in the status bar.
- **The report is not re-drawn.** The report and the trace open as terminals — `gate-cli.js`'s `command()`, so the program is the one this mod found, by path. A bare `herdgate` in a fresh pane fails with exit 127 on a machine whose CLI is a release tree; parsing a transcript here could be wrong about a worker's own work.

## Trying it

```sh
node --test packages/herdgate-status/mods/herdgate-status/*.test.mjs
python3 docs/check-shared.py
herdr-app check ~/.config/herdr-app/mods/herdgate-status
```

To see rows without starting workers, put a `herdgate` that answers a fixed `agents ls --json` on a probed path (`~/.local/bin/herdgate`, say) — the mod reads it like any other CLI. Or copy the installed mod to another folder under `mods/` and replace `gate-cli.js` with a fixed answer:

```js
export async function agents() { return { ok: true, value: { online: true, workers: [/* … */] } }; }
```

then `herdr-app do mod.open --name <copy>`. Delete the copy and its layout afterwards.

Tried on Linux with Herdr 0.1.21 (the review started on 0.1.16 and the app updated itself): the dialog with seven workers across five sections; the filter (`critic`, `dispatched`); the three views; folding a section; the row buttons under the pointer, with their tooltips; Enter on a selected row opening the report in a right-hand pane; the arrows moving the selection while the filter kept the keyboard; Escape; the card with three rows and its footer; the card with no workers; and the status bar with a count. The CLI was a stub on PATH during the review (`~/.local/bin/herdgate`), so the "not installed" state was seen before it was put there and the release-tree branch was not: `where()` answered from PATH.
