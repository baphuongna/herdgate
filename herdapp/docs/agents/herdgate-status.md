# `herdgate-status`

A block in the status row, a card under the sidebar's top, and a dialog: what the workers `herdgate agents` started on this machine are doing. Herdgate's own mod; not a clone of a Herdr mod.

## What is where

- `shape.js` reads the CLI's own attention verdict too: `attention` (`blocked_too_long`, `request_too_long`, `parent_gone`) means the CLI has already decided this worker needs a person — a blocked pane for ten minutes, a request running for thirty, or a parent pane that is gone — so `band()` puts it in Needs you without the panel guessing from `status`. A `different_agent` or a `pane_turn_untracked` warning is a fact about the pane and stays out. Each row also carries `model`, the `sessionModel` the CLI read off the worker's own Pi session (falling back to `profile.model`), which the dialog draws beside the request's phase.
- `shape.js` is the whole of the reading: band, word, age, label, `answered`, sections, the flat list the arrows walk, the summary, the widget's meter and its colour. Pure — no `herdr` import, no program, no file — so `shape.test.mjs` covers it by calling it.
- **The wire shape `ls` prints, which `shape.js` reads.** Two things there are not obvious, and getting either wrong misfiles every worker (see `publicWorker()` in `plugin/agents/server/control.mjs`):
  - **`request.result` is not in `ls`.** `publicWorker()` destructures `result`, `progress`, `brief`, `verification` and `settledSeq` out of the request and keeps the result's verdict as **`request.outcome`** — `"reply"`, `"provider_error"`, `"unverified_reply"`, `"interrupted"`, `"response_limit"`. `results --json` is the command that carries the whole `result`. `answered()` reads `outcome` and falls back to `result.status`, so both shapes work.
  - **`status` is Herdr's own word for the pane** (`READY`/`STATES` in `control.mjs`): `idle`, `done`, `working`, `blocked`, `unknown`, plus the plugin's `starting`, `different_agent`, `exited`, `gone`, `closed`, `launch_failed`, `launch_uncertain`. A worker that answered goes back to `idle` or `done`, so the *pane* being ready says nothing about the answer: `band()` bands `idle`/`done`/`closed`/`exited`/`gone` by the request, and only `blocked`/`launch_failed`/`launch_uncertain` as needing a person.
- **`--owner` is why this mod can read at all.** A mod runs inside herdr-app, which is a different program from the Herdr TUI and shares none of its environment: `exec()` sees only the app's own env (`HOME`, `PATH`, `DISPLAY`), never `HERDR_PANE_ID` or `HERDR_WORKSPACE_ID`. `plugin/agents/server/index.mjs` refuses every `agents` command without those ("Run this from inside the calling agent's Herdr pane"), and even with them `control.mjs`' `ownedBy` scopes a read to one terminal. `--owner` (owner.mjs) is the documented way out: it takes the socket from `herdr status --json`, opens the same controller with *no* scope, and serves reads only — `ls`, `status`, `report`, `trace`, `results`. The card and the status bar read `ls` (open workers); the dialog reads `ls -a` (the history it groups under Done and Closed).
- `gate-cli.js` finds `herdgate` and runs `agents <cmd> --owner --json` in its own process, with a 12 s timeout, and turns the answer into `{ ok, value }` or `{ ok: false, why }`. `agents(cmd, on, flags)` takes extra flags (`["-a"]`); the filter reads `$@` after shifting the program and command off, so a flag can never be taken for the program. `where()` searches once: PATH, then `~/.local/bin`, `~/.npm-global/bin`, `~/.bun/bin`, `/usr/local/bin`, `/usr/bin`, then a release tree under `node` at `~/.local/share/herdgate/bin/herdgate.mjs` and the two npm global paths. `command(verb, id)` returns the same program as an `argv` for a terminal: the report and the trace run by absolute path, never as a bare `herdgate` a fresh pane's PATH would not have.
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

Tried on Linux with Herdr 0.1.21 (the review began on 0.1.16 and the app updated itself), against the real CLI: the dialog reading all 324 records of this machine (28 need you, 246 done, 50 closed), each row's `parent gone` and the model beside its phase; the filter; the three views; folding; the row buttons under the pointer; Enter saying in the footer why a worker whose pane never opened has no report, instead of starting a program that would refuse; the arrows moving the selection while the filter kept the keyboard; Escape; the card reading "Need you 4" with its bar and the status bar showing `!4`; and every surface falling back to "herdgate is not installed on this machine" once the CLI was off PATH. Not tried by hand: a report pane (`terminal.open` fails under this machine's Xvfb even for `sh -c "echo hi"`), the release-tree branch of `where()` (`--shim` puts a PATH entry first), and a live worker mid-turn (the machine's records were all settled).
