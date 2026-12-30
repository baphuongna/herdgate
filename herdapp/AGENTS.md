# Herdgate Mods — notes for agents

This tree holds Herdgate Mods: a layout and 19 mod packages for the Herdr app. The mod sources live
under `packages/<feature>/mods/<name>/` and the layout in `layouts/herdgate-mods.json`. Herdgate's
CLI copies them into the Herdr home (`~/.config/herdr-app`, or `HERDR_APP_HOME`) with
`herdgate mods`.

**Read Herdr's manual, `~/.config/herdr-app/AGENTS.md`, in full before changing anything, unless it
is already in your context.** It is the manual for the installed version. Herdr rewrites it on every
start, so it is never copied into this repository. The type files it names (`gpui-kit.d.ts`,
`herdr.d.ts`) are beside it. Where the manual says "this folder", it means the Herdr home, not this
checkout.

## What is custom

The mod sources are under `packages/<feature>/mods/<name>/`. Herdr reads real copies under the
home's `mods/`, alongside its shipped mods.

**Before changing a mod, or saying how it works, read its notes in full.** They are not loaded with
this file. Each says what the mod is, what each of its files does, where its state lives, how to try
it, and the behavior to preserve: what must keep working, why it is built the way it is, and what
was and was not tried by hand.

| Mod | What it is | Notes |
|---|---|---|
| `spaces-sidebar` | A clone of Herdr's `spaces` sidebar (from version 0.1.21), drawn as 0.1.19's `sheet-side` spaces list with its Space marks option, with one level of named, foldable folders of spaces, and each space's containers (DDEV, Docker Compose) and agents | `docs/agents/spaces-sidebar.md` |
| `machine-stats` | CPU, GPU, RAM, disk, power and temperature of every machine, collected for `spaces-sidebar` to draw under each machine header. Not a clone | `docs/agents/machine-stats.md` |
| `mark-agents-unread` | Agents Sidebar, a clone of Herdr's `agents` list (from version 0.1.21), drawn as 0.1.19's `sheet-side` agents list with its Helpers option, task lists, pins and unread marks | `docs/agents/agents-unread.md` |
| `file-explorer` | A clone of Herdr's `files` panel (from version 0.1.21) without its preview, with file type icons, a right-click menu, drag to move, drops from Finder and undo | `docs/agents/files-actions.md` |
| `file-editor` | A text editor that opens as a pane beside the terminals. Not a clone | `docs/agents/file-editor.md` |
| `editor-links` | A link handler: Cmd-click on a file path in a terminal opens it in `file-editor`. Not a clone | `docs/agents/editor-links.md` |
| `project-search` | Search and replace in every file of the project, in a panel beside Files and Changes. Not a clone | `docs/agents/project-search.md` |
| `go-to` | Switch to a waiting agent, preview its message or search open panes | `docs/agents/go-to.md` |
| `go-to-file` | Go to a file of the project by its name, in a popup. Not a clone | `docs/agents/go-to-file.md` |
| `database-explorer` | Local database panel and SQL pane | `docs/agents/database-explorer.md` |
| `git-panel` | The Git panel, in the place of Herdr's `changes`. Not a clone | `docs/agents/git-panel.md` |
| `git-diff` | The diff pane beside the terminals, opened by the Git panel. Not a clone | `docs/agents/git-diff.md` |
| `pane-menu` | A clone of Herdr's terminal right-click menu with Equalize panes | `docs/agents/pane-menu.md` |
| `back-and-forward` | History of spaces, tabs, focused panes and side panels, kept between restarts, adapted from PostHog's mod | `docs/agents/back-forward.md` |
| `herdgate-settings` | The preferences dialog for features, External Apps, Quick Actions and Agent Usage, and the Herdgate tab bar (`herdgate-tabs`) with its toolbar | `docs/agents/herdgate-settings.md` |
| `jira` | Jira issues in a side panel beside Files, Git, Search and Workers: the sprint, your issues, what you watch, a search, an issue's detail, Start an Agent on an issue. Jira Cloud and Server / Data Center; read-only but the watch list. Not a clone | `docs/agents/jira.md` |
| `quick-actions` | A picker for saved project commands from the Quick Actions gallery mod | `docs/agents/quick-actions.md` |
| `agent-usage` | The dialog, settings and sidebar widget for AI agent limits and usage. Not a clone | `docs/agents/usage.md` |
| `herdgate-status` | The workers `herdgate agents` started on this machine, in a Workers panel beside Files, Git and Search and a status-row block that also manages the optional feature blocks. Not a clone | `docs/agents/herdgate-status.md` |

- **Hide names.** The former `hide-names` package is no longer in the bundle: none of its mods,
  keys or pages ship. Its tab bar toolbar survives as `herdgate-tabs` in `herdgate-settings`: Files,
  Search, Git, Databases, Workers, Jira and Editor buttons, the toolbar-labels switch and the toggle
  keys. The layout keeps Herdr's own `sheet-tabs` as its fallback. Several mods still read shared
  `names.hidden` and carry `alias.js` for it; nothing in the bundle sets that key except
  `agent-usage`'s own `h` / `agent-usage.names`.
- **Files kept the same in several mods**, since a mod imports only from its own folder: `alias.js`
  (in `spaces-sidebar`, `mark-agents-unread`, `agent-usage`, `herdgate-settings`, `back-and-forward`,
  `go-to`, `machine-stats` and `jira`), `attention.js` (in `go-to` and `mark-agents-unread`), `fieldkeys.js`
  (in `file-editor`, `project-search`, `go-to`, `go-to-file`, `database-explorer` and
  `herdgate-status`; not in `jira`, where every action is a button and the field binds nothing), `remote.js` (in `file-editor` and `project-search`), `external-apps.js` (in
  `file-explorer`, `project-search` and `spaces-sidebar`), `app-config.js` (in those three mods and
  `herdgate-settings`), `agent-row.js`, `agent-name.js`, `glint.js`, `agent-menu.js`, `agent-pins.js`, `multi-select.js`,
  `unread.js`, `read.svg`, `unread.svg`, `agent-colors.js`, `agent-color-menu.js`, `color.svg`,
  `filter.js`, `multi-select.js` and `sidebar-tabs.js` (an agent's row, its title parsing, the
  working-name glint, its menu, the unread and color marks, the color popup, the filter query, the
  shared Shift/Cmd/Ctrl selection rules and the sidebar's two tabs, in `mark-agents-unread` and
  `spaces-sidebar`),
  `shortcut.js` (Herdr's `formatShortcut`, in `spaces-sidebar`, `mark-agents-unread`, `file-editor`,
  `file-explorer` and `pane-menu`), `git-guard.js` (in `git-panel` and `git-diff`), `stats-row.js`
  and its `stat-*.svg` icons (the machine stats row, in `machine-stats` and `spaces-sidebar`) and
  `sh.js` (`exec("sh", ...)` that works on Windows, with Git for Windows' `sh.exe`: in `agent-usage`,
  `file-editor`, `file-explorer`, `git-diff`, `git-panel`, `go-to-file`, `machine-stats`,
  `pane-menu`, `project-search`, `spaces-sidebar` and `jira`). Change every copy together.
  `python3 docs/check-shared.py` verifies these and the Agent Usage settings files.
- **Agent Usage settings** ship in both `agent-usage` and `herdgate-settings`. Edit the panel modules
  listed in `USAGE_PANEL` in `docs/check-shared.py` under `agent-usage`. Run
  `python3 docs/check-shared.py --sync-usage` to refresh the copies under `herdgate-settings`,
  including `alias.js`.
- **Windows.** Herdr's `exec` starts programs from the Windows PATH, where there is no `sh`: a script
  that runs on this computer goes through `sh()` from `sh.js`, never `exec("sh", ...)` (one only for
  another machine, `on`, may stay `exec`). The Windows shortcuts are `keys.windows.json`: a new
  shortcut goes into it too, with no plain Ctrl+letter in `global` (the terminal's programs use them)
  and no Ctrl+Alt (AltGr). A test that evaluates a module with `functionsFrom` gives its host an `sh`
  (`discard.test.mjs`).
- **Keep the notes true.** A change to what a mod does, to where its state lives or to something
  under its "Behavior to preserve" goes into its notes in the same change. A note about one mod goes
  in its file, not here; a new mod gets a file and a row in the table.
- **Layout `herdgate-mods`** (`layouts/herdgate-mods.json`): a clone of Herdr's `main` from version
  0.1.21, with the sheet look, main's four options `pane_gaps`, `sidebar_button`, `space_marks` and
  `helpers`, its own `agents` (`tabs`, the default: the sidebar's Spaces and Agents tabs share
  the column through `sidebar-tabs.js`, one block 0 px tall with `min: 0`, the `sidebar-lists`
  divider gone; `list`: the agents in a separate list; or `spaces`: the agents under their spaces
  in `spaces-sidebar`, the `agents` block 0 px tall and the `sidebar-lists` divider gone) and its
  own `space_tabs` (`off`, the default; `tabs`: each space's tabs listed under it in the Spaces
  tab; `terminals`: also its plain terminal panes, through `space-tabs.js`). Their choices are
  saved under `layouts.herdgate-mods` in the home's `settings.json`. Its root has
  `"title": "Herdgate Mods"` and its own `preview`. The differences:
  - The sidebar: `sidebar-top` and `sidebar-footer` show Herdr's own `sheet-side` with
    `{ part: "top" }` and `{ part: "foot" }`. The last row, `sidebar-foot` (32 px),
    holds `sidebar-footer` (weight 1) and `usage-foot` (34 px, the mod `agent-usage` with props
    `{ role: "foot" }`: one icon, a press opens its list); the mod resizes `usage-foot` to 0 px in
    the rail and back. The `spaces` block shows `spaces-sidebar` and the `agents` block shows
    `mark-agents-unread`. What Herdr's `main` shows in each of these blocks is kept in
    `mods.manifest.json` under `layoutFallback`, by block id: `herdgate mods` puts it back in a home
    that has not the package. Blocks that name Herdr's own mods (`sheet-side`, `sheet-tabs`,
    `sheet-pane`, `workspace-status`) stay as the bundle has them.
  - The tabs: the `tabs` block shows Herdr's own `sheet-tabs`. The tab block's pane header is
    Herdr's `sheet-pane`. Its `veil` is 0.3, where main has 0.15: the panes you're not in
    fade, mod panes too.
  - The panel: the `files` block shows `file-explorer` and the `changes` block shows `git-panel` (the
    block keeps its id, so the tab bar's Git button opens it). The panel's stack has a third child,
    `search`, which shows `project-search`. The optional fourth child, `database`, shows
    `database-explorer`; the optional fifth, `jira`, shows `jira`. None of the five gets main's
    `bare` prop: a mod's `localStorage` is keyed by its props, so each draws bare when it finds its
    block inside the `sheet` node of `layout()`.
  - The bottom: main's empty 8 px `work-bottom` is replaced by the 28 px `status-row` (below). The
    `work` column ends with two blocks 0 px tall, each with a second copy of a panel mod that only
    takes a key: `search-keys` (`project-search`) and `jira-keys` (`jira`).
  - The root: `link_handlers: ["editor-links"]` (Herdr added it when it first saw that mod), and
    `"terminal_menu": "pane-menu"` for terminal right-clicks. No toast slot: Herdr's own toast
    draws notifications.

The 28 px status row, under the sheet, holds `status` (Herdr's own `workspace-status`, since Agent
Usage shows the usage figures), `herdgate-status` with props
`{ "part": "status", "manageFeatures": true }`, then Back and Forward and the
Quick Actions launcher. Both ship with the full layout. The `herdgate-status` block's
`manageFeatures` makes it manage the optional blocks (`database`, `jira`, `machine-stats` and
`usage-foot`). The sidebar column ends with
`machine-stats`, a 0 px block with props `{ "headless": true }` for the collector whose figures
`spaces-sidebar` draws.

Keep appearance and UI options in Settings → Look. Feature preferences live in Herdgate Settings →
Features, in shared `herdgate.features` (see `docs/agents/herdgate-settings.md`). Keep `machine-stats`
hidden in the file and keep the pane gaps option's `set`. `usage-foot` ships shown; `herdgate mods`
hides it in the home layout while `agent-usage` is not installed, and `layoutRetired` takes the
earlier `usage-side` block (rows above Spaces) out of a home when that package is installed or
updated. A block the bundle added around other blocks (`sidebar-foot`) is added too, when a block
inside it shows the package's mod. When it goes in, the blocks the bundle now nests inside it that
the home had flat beside it (`sidebar-footer`) are taken out of that level too: two nodes with one
id are a layout Herdr cannot key its sizes to, and it draws both (the duplicated footer row of
#19, `put inside the row that replaced it`). The row goes where the bundle has it among the
blocks the home has too, once the retired ones are out: at the bundle's index it landed over the
lists while the home still had the retired rows block (#19, the icon on top and no footer). A
subtree that went in counts as in the home, so the package's next mod does not add a block the
subtree brought. What the subtree's blocks show is settled once more by what is installed: the
row names the footer of another package, and with that package off the block would name a mod
that is not there (#19, a footer nothing could draw). A retired block whose mod is gone goes as
well, whatever the command is about: left in place it outlived a remove, and drew the old rows on
top again at the next install (#19). Herdr's own node state (`layouts/.state/<layout>.json`)
overrides the layout by node id, and outlives both: a stale id, and a size saved for a block now
showing Herdr's own in place of a bundle mod (the Agents block at 0 px, so the list was not drawn
at all), are pruned; sizes of blocks that still show what the bundle has stay (#19). A session
that removes every package drops the layout file, its saved node state and, with Herdr closed,
the name in shared.json, as `remove` (all) does. Herdr checks optional
dependencies only for a layout using option sets. The status row shows installed, enabled blocks
(`docs/agents/herdgate-status.md`). Each mod checks its own switch too, since a hidden copy stays alive.

Every block of the layout names a mod of this repository. Herdr leaves a layout out of the picker, and
starts on `main` with a notice, when the mod of one of its blocks is missing, unless the block is
`hidden` in the file or some layout option's `set` hides it or a node above it (`missing_mods()` in
`src/window.rs`, `mod_dependencies()` in `src/layout/option_sets.rs`). `layout.switch` with the name
still shows such a layout, with the missing mod's name in red in its block. Tests check the hidden
defaults and the status row's handling of missing packages.

## Working here

- Edit under `packages/` and `layouts/`. Install the tree into a Herdr home with
  `herdgate mods install` (or the live `herdgate mods` list). `herdgate mods` copies the files into
  the home, merges the keys, and runs `herdr-app check` on each mod; with a name it does that for
  that package only. The `herdgate-mods` layout is the frame the panel mods sit in: it comes with
  the first package that has its place in it, and the copy in the home follows what is installed
  (a block whose package is missing shows Herdr's own panel again, or goes hidden), so one package
  can be installed or removed on its own. `herdgate mods update` replaces every installed package
  whose copy or version differs from the bundle; `remove` removes them. Installing and updating
  also tidy the old names in `LEGACY_*` in `src/mods/index.mjs`. The copies are real files, never
  symlinks: Herdr does not reload a mod it reaches through a link.
- Every mod's `mod.json` carries `version`, synced from `package.json` by
  `node scripts/sync-plugin-versions.mjs` (`npm version`, `prepack` and the package-shape test run
  it). `herdgate mods list` shows installed/not, new version, and the bundled and installed
  versions.
- The live list draws an apply as it runs (`applySession` reports a `Progress` per step): the bar
  counts packages, layout, keys and checks; the running row is bold cyan, finished rows green, a
  failed check red. Keep `s.steps` and `s.progress` in step when adding a stage.
- After a change, run the mod tests (`node --test packages/*/mods/*/*.test.mjs` from `herdapp/`) and
  `python3 docs/check-shared.py`, then `herdr-app check <home>/mods/<name>` for the mods you touched
  and `herdr-app status`. Herdr reloads mods as files change.
- The root `keys.json` is the reference keymap; `keys.windows.json` holds the Windows shortcuts. The
  keys Herdr reads are the home's `keys.json`, which is the person's. To try a new shortcut, bind it
  in both. `herdgate mods` merges the reference bindings without overriding a binding you set.
- Write a new mod's `mod.json` before anything else in its folder: a package is only discovered once
  its mod has a manifest.
- After an `await`, `props()` may answer for another copy (the one that drew last). Read it in `init`
  or `render` and keep what it said.
- `cx.spawn(body)` runs `body` up to its first `await` at once. Called from `render()`, that first
  step is inside the draw: `cx.notify()` there is refused and ends the task without a word. A task
  begun in `render()` that does more than read should first `await cx.sleep(0)`, with its own `cx`,
  never `await null`. Promise continuations wait in one queue that every mod shares, and Herdr runs
  all of them after a render in the scope of the view that rendered (`drain_after_render` in
  `crates/herdr-shell/src/engine/quickjs/scheduler.rs`). A task resumed by `await null` can go on as
  another mod: what it then creates (an `EditorState`, an `InputState`, key bindings, `localStorage`
  writes) belongs to that mod, and its reload releases it. A sleep is resumed by the scheduler in the
  task's own scope.
- `herdr-app check` shows nothing a mod logs. To time code in Herdr's own engine, make a throwaway
  mod whose `init` does the work and throws an `Error` with the timings as its message: the check
  prints it. `init` is stopped at 500 ms like an event handler, so time a few things a run. `node`
  is many times faster and says nothing about it.
- A menu, a dialog or a request can be driven from a shell with a throwaway mod in the home's
  `mods/`: `mod.json` `{ "place": "none", "overlay": { "width": 60, "height": 30 } }`, opened with
  `herdr-app do mod.open --name <mod>`, whose `init` reads a JSON file and calls `openOverlay(...)` or
  `setShared("file-explorer.request", ...)`, then closes itself. A request carries its own `root`, so
  the live panel runs it against a scratch folder. A mod can only import from its own folder: copy
  the modules it needs into it. Every overlay takes the keyboard from the owner while it is open, so
  keep these runs few and short, and delete the mod afterwards.
- An overlay opened for a test is closed with `herdr-app do overlay.close` (the top dialog or popup),
  or `--id o<n>` for a window: the ids count up from `o1`.
- Keys in a mod's text fields. A field (and the editor's text) binds Up, Down, Tab, Cmd+F and more,
  and passes nothing on, so a binding has to sit as deep as the field to win. Up to Herdr 0.1.16 a
  `keys.json` section called `mod:<x> > Input` did that, because Herdr pasted the name into a
  key-context expression. Since 0.1.17 (`src/keys.rs`, `tab()`) a section's name is one literal mod
  name: such a section is still valid and listed by `keys()`, binds nothing, and writes no
  `keys.error`. So `go-to`, `go-to-file`, `project-search`, `file-editor`, `database-explorer`,
  `herdgate-status` and `jira` install that section's keys themselves with `cx.bind_keys`, under the context
  `mod == <x> > Input` and with the same actions (`fieldkeys.js`). Herdr runs every script action at
  the window root (`run_action`), as it runs one from `keys.json`, so the command reaches
  `nextCommand()` unchanged.
  Herdr drops all bindings whenever `keys.json` changes and puts back only its own: the mods bind
  again when `keys()` changes, from `render()` through a task (binding is refused in `render()`).
- What people read: `README.md` is the tour and `docs/<feature>.md` is each feature's whole
  reference. A change to what a feature does goes into its page, and into the README only when the
  tour's few lines are no longer true. Say a thing once: what holds for every feature is in the
  README's "The same everywhere".
- When a question is about how Herdr delivers an event or a key, read its source at the installed
  version's tag instead of guessing: the GPUI fork is under `vendor/gpui-pre`, the script bridge
  under `crates/herdr-shell` (since 0.1.19; `vendor/gpui-kit/crates/shell` before), and the mod API
  as released under `api/released/`.
- Tests run under `node --test` (the usage tests take about 20 seconds). A test that runs git drops
  every `GIT_*` variable itself, so it cannot touch the outer repository. On Windows, a test must not
  assume a Unix machine (a `#!` script, `chmod`, `/` between a path's parts, a long command line).
- Pointer drags and typing cannot be driven from a shell. Say so when a change to those paths was not
  tried by hand.

## Git

- Commit messages follow Conventional Commits: `<type>(<scope>): <description>`, then an optional body
  and footers.
- **Nothing personal in a commit.** No secrets, tokens, passwords, API or SSH keys; no personal
  information, home or project paths, machine or host names, or client names. The deliberate
  exception is the copyright line in `NOTICE`.
- Nothing of a Herdr home belongs here: no state (`shared.json`, `view.json`, `data/`,
  `layouts/.state/`), no one's `settings.json`, nothing Herdr ships.
