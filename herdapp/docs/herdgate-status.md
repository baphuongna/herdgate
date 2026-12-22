# Herdgate Status

The subagents Herdgate started on this machine, in three places: a count in the status bar, a card under the sidebar, and a dialog with every worker and its section.

Herdgate starts its workers through `herdgate agents` — an advisor asked for a second opinion, a committee of two, a handoff that takes over a closed worker's work. They run in panes of their own, so without this mod the only way to see what they are doing is to find those panes. The card under the sidebar says how many need you; the count in the status bar says the same thing from the other end of the window; the dialog lists them all, grouped as the agents list groups its agents.

Nothing here changes a worker. The dialog reads and opens panes; the model, the brief and the verdict stay in `herdgate agents` itself and in the worker's own pane.

## What you see

**In the status bar**, beside Back and Forward: the gate, and the number of workers that need a person. It takes the theme's blocked ink while that number is not zero, the working ink while something is running and nothing needs you, and the dim ink otherwise. A click opens the dialog.

**Under the sidebar's top**, a card of rows — **Need you**, **Working**, **Done** — each with a glyph, a meter bar and the count. The bar is a share of the largest row, so one worker in a small herd still fills its bar. The card is 62 px tall and grows to 84 when a third row appears, as Agent Usage's card does, and scrolls past six rows. Its footer line says what is live — `2 need you · 2 working` — because four counts do not fit under a 268 px sidebar; when nothing is live it says what is history instead. Pointing at a row replaces the footer with that row's own line. A click anywhere on the card opens the dialog.

A sidebar narrower than 160 px gets the rail instead: each row a glyph and its figure, one above the other, the same shape Agent Usage's widget takes when the sidebar is narrow.

**The dialog** — <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd>, **Herdgate Workers…** in the command palette, or a click on either block:

- A header with the gate, the number of workers, and how long ago the read was: `Herdgate 7 workers … 3s ago`. The refresh button reads again at once.
- A filter field and three views: **All**, **Needs you**, **Working**. The filter searches the worker's label, its id, its role, its status and the phase of its request, so `dispatched` finds what is running and `critic` finds a committee's critic.
- The list, grouped as sections: **Needs you**, **Working**, **Done**, **Other**, **Closed**. A section header folds its rows; the count after its name is how many it holds. Inside a section the newest worker is first.
- A row: a mark, `role shortid`, the phase of its request, then on the right its state, its age and, under the pointer, two buttons — the report and the trace. **Done** means its request came back with a reply; a worker whose pane is closed without one, or whose reply the CLI could not verify, is in **Closed**.
- The footer: the whole herd in words — `2 need you · 2 working · 3 done · 1 closed` — and the keys that work here.

## How it behaves

- <kbd>↑</kbd> and <kbd>↓</kbd> move the selection and skip the section headers, wrapping at both ends. They work while the filter has the keyboard, so a list can be narrowed and walked without leaving the field. <kbd>Enter</kbd> opens the selected worker's report — or the first row the view shows when nothing is selected. A click selects a row, a second click opens it. <kbd>Esc</kbd> empties the filter, then gives the list the keyboard, then closes the dialog.
- The report and the trace open as terminals beside the sheet — `herdgate agents report <id>` and `herdgate agents trace <id>` — rather than being redrawn in the dialog. The CLI already prints them well, and a transcript parsed and re-drawn here could be wrong about a worker's own work. The terminal is started with the CLI's path, the one the panel itself reads with: a fresh pane's PATH is not the app's, and a bare `herdgate` there fails on a machine whose CLI is a release tree.
- A read that fails keeps the last count and says why in the header's place and in the footer: `herdgate is not installed on this machine`, or `herdgate exited 1`. The dialog shows a pink line above the list; the card shows two lines in place of its rows. A count that is not known is never drawn as a zero.
- Nothing is written: no setting, no order, no mark. The fold, the view, the filter and the selection live as long as the dialog does.
- The three surfaces read the same command, `herdgate agents ls --json`, on their own timers: 4 seconds in the dialog, 10 in the card, 15 in the status bar, and none of them while Herdr is not the visible app.

## Where it lives

- `shape.js` turns the CLI's JSON into rows, sections, the summary and the meter. It never runs a program, reads a file or asks Herdr anything. `shape.test.mjs` covers the bands, the words, the ages, `answered`, the sections, the filter, the fold, the arrow keys, the summary and the meter, on fixtures that are the records `herdgate agents ls --json` really prints: a request carries `outcome` (the verdict — `reply`, `provider_error`, `unverified_reply`), never `result`, which only `results --json` has.
- `gate-cli.js` finds the CLI and runs it in its own process. `herdgate` on the PATH first, then the places a global install lands (`~/.local/bin`, `~/.npm-global/bin`, `~/.bun/bin`, `/usr/local/bin`, `/usr/bin`), then a release tree run under `node` (`~/.local/share/herdgate/bin/herdgate.mjs`, and the two npm global paths). The answer is remembered for the run of the mod, failures included, so a machine without Herdgate asks once.
- `gate.js` is `sh()` — the `exec("sh", ...)` that also works on Windows, through Git for Windows' `sh.exe`. It is the same file as `sh.js` in the other mods that run programs; `docs/check-shared.py` keeps the copies the same.
- `fieldkeys.js` installs the filter's arrow keys under the key context of a text field (`mod == herdgate-status > Input`), the copy the other five mods with a field carry: a field binds <kbd>↑</kbd> and <kbd>↓</kbd> for itself and passes nothing on.
- `ui.js` is the panel grammar this mod shares with the panels beside it: a button, an icon button, a segmented control, a field, a finder, a heading, an empty state, a meter track, a status dot and a line. It follows `database-explorer/ui.js`.
- `icons.js` draws a section's mark in the agents list's own grammar: a spinner for what is working, `!` in a rounded box for what needs a person, a filled dot for done, an empty ring for closed.
- `dialog.js`, `side.js` and `statusbar.js` are the three surfaces. `main.js` picks one from the props Herdr gave the copy — `{ role: "side" }`, `{ part: "status" }`, or nothing for the dialog — and keeps the props it read, since after an `await` `props()` may answer for another copy.

## Behavior to preserve

- Before changing a mark, a color or a row's grammar, read the agents list (`~/.config/herdr-app/mods/agents/main.js`) and Agent Usage's widget (`packages/agent-usage/mods/agent-usage/glance.js`). This mod follows them rather than inventing a look: the same four marks, the same 12 px glyphs, the same meter track, the same two shapes by the sidebar's width, the same `fitBlock` heights (62, then 84, then 20 a row).
- The status row's block is 28 px and the sidebar's card starts at 62 px. Two rows and their footer fit 62; the card asks for 84 when a third row appears, through the same `layout.resize` Agent Usage uses, and only from the presets 62 and 84 — a height the person dragged themselves is theirs, and the rows scroll in it. `layout.resize` changes the block in the running window but does not write `layouts/<name>.json` on 0.1.16, so the file keeps whatever the layout shipped with. Nothing is ever drawn past the block's edge (`overflow_hidden` on the card).
- The status bar's color is the theme's ink for the state the herd is in, never a fixed color, and it says nothing when a read has failed: the tooltip carries the reason.
- The dialog's list is as tall as its rows, up to a bound, and the dialog is as tall as that: a short herd makes a short dialog. `mod.json` gives the overlay a width and no height.
- A read is not retried in a loop: a failure keeps the last good count and names its reason, and the next timer's read is the retry.

## Trying it

```sh
node --test packages/herdgate-status/mods/herdgate-status/*.test.mjs
python3 docs/check-shared.py
herdr-app check ~/.config/herdr-app/mods/herdgate-status
```

To see it with workers in it without starting any, put a `herdgate` that answers a fixed `agents ls --json` on a path the mod probes (`~/.local/bin/herdgate`, for instance): it is read like any other CLI, and every surface shows those rows. Copying the mod to another folder works too — keep its files and replace `gate-cli.js` with a fixed answer — but a copy is another mod, with its own key context and its own blocks in a layout.

Tried on Linux with Herdr 0.1.16 and then 0.1.21, against a stub `herdgate` on PATH: the dialog with seven workers across five sections, the filter typed into, the three views, a fold, the row buttons under the pointer with their tooltips, the arrows moving the selection while the filter kept the keyboard, <kbd>Enter</kbd> opening a report in a right-hand pane, <kbd>Esc</kbd> closing the dialog, the card with three rows and its footer, and the status bar with a count. The "not installed" state was seen before the stub was put on PATH; the release-tree branch of the search was not tried by hand. A real worker — one this machine's `herdgate agents` started — was not running during the review.

[Back to the README](../README.md)
