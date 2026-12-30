# Herdgate Mods

The Herdr app mods bundled with herdgate under `herdapp/`: a layout and 18 mod packages (20 mods)
for the Herdr app. Herdgate owns this fork (Apache-2.0; see [LICENSE](LICENSE) and [NOTICE](NOTICE)
for the upstream and Herdr attribution).

## Install

From the herdgate CLI — three actions, `install`, `update` and `remove`:

```sh
herdgate mods                     # live list: ↑ ↓ move, space marks install/update/remove, ↵ applies, q quits
herdgate mods list                # status table: installed or not, new version, version of every mod (--json too)
herdgate mods install git-panel   # that package only; every package and the herdgate-mods layout with no name
herdgate mods update --dry-run    # preview changed packages, bindings and layout without writing
herdgate mods update git-panel    # refresh and recheck this package, even if already current
herdgate mods remove git-panel    # that package, every other panel stays; every package and the layout with no name
```

A named command touches that package and nothing else: one package can be installed on its own
into a home that has none, and one can be removed while every other panel stays where it is.

`install` and `update` replace the selected mod folders, including local edits. Back up edits
first. A plain `update` only copies packages that need refreshing; name a package to retry a
failed check. Use `--app-home <dir>` to choose a different Herdr App home.

**Checking the result.** `--json` changes the output, not the checks. For example,
`herdgate mods install file-editor --json` writes one report. Its `check` array lists each mod's
`id`, `result` (`ok`, `fail`, or `skip` for helpers loaded by the layout) and `reasons`.
`herdr` is the detected app version; each checked mod's `herdr` is its minimum version.
`--dry-run` and `--no-check` leave `check` empty; only `--dry-run` avoids writing files.

A failed load exits **1** and leaves the copied files installed. If `herdr-app` is missing,
put it on `PATH`; if the mod needs a newer API, update Herdr App. Then run
`herdgate mods update <package>` with the same home to check again. If Herdr rejects the
layout, Herdgate restores its previous file and reports the error in `layout.rejected`.

While an apply runs the live list shows its progress — a bar of the whole work, the step it is on
and what is still to come — highlights the row being worked on in cyan, turns rows that finished
green and keeps a failed check red.

`herdgate mods install` copies the packages into the Herdr home (`~/.config/herdr-app`, or
`HERDR_APP_HOME`), merges their `keys.json` bindings without overriding yours, and checks each mod
with `herdr-app check`. The `herdgate-mods` layout is the frame the panel mods sit in, and the copy
in the home follows what is installed: the first package that has its place in it brings the
layout, and Herdr goes to it when it was on its own default `main` (while the app is running, or
`shared.json` when it is closed). Where a package is not installed, its block shows Herdr's own
panel again — the sidebar, the tab bar, Files, Changes, the pane headers — or stays hidden where
Herdr has nothing to show in its place; a package installed later gets its block back, as the
bundle has it. The Agent Usage icon in the sidebar's last row is shown as soon as its package is installed. A block
the bundle ships hidden (Database Explorer's tab) follows your choice in Settings → Features,
which Herdr keeps: it comes back with the package. `update`
replaces every installed package whose copy or version differs from the
bundle and brings the layout back to the bundled one; with names it touches those packages and
their blocks only. Installing or updating `agent-usage` also sets up its quota helpers: a Claude
Code `statusLine` when there is none (an existing one is left alone, a helper path from another
Herdr home is kept when installing with `--app-home`, and the default home repairs a stale
`claude-statusline.mjs` path; the first change keeps `settings.json.bak-herdgate`), the Pi extension
copied to the active PI_CODING_AGENT_DIR or
`~/.pi/agent/extensions/pi-quotas.js`, and the Codex, Copilot, Antigravity and Pi online-check
switches in `shared.json` when unset (an explicit off stays off). `CLAUDE_CONFIG_DIR` selects another Claude
config folder. `--dry-run` shows what would change without writing. Herdr reloads mods and the
layout as the files change, so the mods show up at once — nothing to restart or choose. Herdr
0.1.21 or newer loads every mod; older versions skip
the mods that need a newer API and report them. Installing and updating also clean up what earlier
releases left under old names (old mods, layout, saved choices and keys backup) once the
replacement is in the Herdr home; Herdr's own mods are never touched.

Each mod's version is in its `mod.json` and follows the herdgate package version; `herdgate mods
list` shows whether it is installed, whether a new version is available and both versions when they
differ.

The `herdgate-mods` layout puts the mods together in one window: a sidebar with Spaces, Agents,
Usage, Machine Stats and the Herdgate workers; Files, Search, Git and Databases on the tab bar; a
status row with Back, Forward, Quick Actions and the workers that need you; the editor and diff
panes beside the terminals.

## What's here

| Feature | What it does | Mods |
|---|---|---|
| [Agent Usage](docs/usage.md) | Subscription limits, token use and costs of Claude Code, Codex, Copilot, Pi, OpenCode and Antigravity | `agent-usage` |
| [Spaces Sidebar](docs/spaces-sidebar.md) | Group spaces, see agent activity and open local DDEV services | `spaces-sidebar` |
| [Machine Stats](docs/machine-stats.md) | CPU, GPU, RAM, disk, power and temperature of every machine, under its name in the sidebar | `machine-stats` |
| [Agents Sidebar](docs/unread-agents.md) | Track tasks, pin agents and mark idle agents unread | `mark-agents-unread` |
| [Database Explorer](docs/database-explorer.md) | Open a SQLite file or add a database server; browse tables and review SQL writes | `database-explorer` |
| [Git Panel](docs/git-panel.md) | Commit history, refs, branch review and everyday Git actions | `git-panel` |
| [Git Diff](docs/git-diff.md) | A diff pane, side by side, with the changed words marked | `git-diff` |
| [File Editor](docs/file-editor.md) | Edit and preview files in a pane, also from a path Cmd-clicked in a terminal | `file-editor`, `editor-links` |
| [Project Search](docs/project-search.md) | Search and replace in every file of the project | `project-search` |
| [Back and Forward](docs/back-forward.md) | Return to the tab and pane you left | `back-and-forward` |
| [Herdgate Settings](docs/herdgate-settings.md) | Enable features, configure external apps, Quick Actions and Agent Usage, and show the tab bar's toolbar | `herdgate-settings`, `herdgate-tabs` |
| [Quick Actions](docs/quick-actions.md) | Run saved commands for the current project | `quick-actions` |
| [Go To](docs/go-to.md) | Preview waiting agents and jump to a specific pane | `go-to` |
| [Go to File](docs/go-to-file.md) | Any file of the project, by some of its name | `go-to-file` |
| [File Explorer](docs/file-actions.md) | The Files panel with icons, change marks, drag and drop and search shortcuts | `file-explorer` |
| [Equalize panes](docs/pane-menu.md) | Evenly share a tab’s space among its panes from the terminal right-click menu | `pane-menu` |
| [Herdgate Status](docs/herdgate-status.md) | The workers `herdgate agents` started: a Workers panel beside Files, Git and Search, and a count in the status bar | `herdgate-status` |
| [Jira](docs/jira.md) | Your Jira issues in a panel beside Files, Git, Search and Workers: the sprint, what is assigned to you, what you watch, a search, an issue's detail, and an agent started on an issue (Jira Cloud and Server / Data Center) | `jira` |

Every feature page lives in `docs/`. Notes for people changing the mods live in `docs/agents/`,
indexed by [AGENTS.md](AGENTS.md).

## The same everywhere

- **Other machines.** Files, search, Git and the editor run on the space’s machine through Herdr,
  with nothing extra to install. Desktop apps, Finder, the file clipboard and the Trash work on
  local files.
- **Nothing is overwritten or lost quietly.** A file operation onto a name that exists is refused, a
  save over a change made elsewhere asks first, discarded git changes become a stash, and the Git
  panel checks that what it showed is still true before it changes anything.
- **Quiet in the background.** The panels read while they are on screen and Herdr is the active app,
  and catch up when you come back.

## Keys

All in `keys.json` (Windows: `keys.windows.json`). A feature's page says what each key does. Copy
only what you want into your own `keys.json`; `herdgate mods install` and `update` merge the bundled
bindings without overriding the ones you set (the first merge keeps `keys.json.bak-herdgate`).

| For | Copy |
|---|---|
| Undo in the Files panel | `"cmd-z": "file-explorer.undo"` in `global` |
| Copy Path, Copy Relative Path and Move to Trash in the Files panel | the section `mod:file-explorer` |
| The editor | the sections `mod:file-editor` and `mod:file-editor > Input`, plus `cmd-shift-e` from `global` to toggle its pane with the Herdgate tab bar |
| Git Panel | `ctrl-cmd-g` from `global` to toggle Git with the Herdgate tab bar |
| Database Explorer | `ctrl-cmd-d` from `global` to toggle Databases with the Herdgate tab bar, and the section `mod:database-explorer > Input` |
| Project Search | the sections `mod:project-search` and `mod:project-search > Input`, and `cmd-shift-f`, `f4`, `shift-f4` from `global` |
| Jira | `cmd-shift-j` from `global` (`ctrl-shift-j` on Windows) to toggle the panel; inside it every action is a button, and no other key is bound |
| Go To | the section `mod:go-to > Input` and `cmd-p` from `global`, replacing `mod.open:picker` |
| Go to File | the section `mod:go-to-file > Input`, and `cmd-o` from `global` |
| Back and Forward | `cmd-shift-left` and `cmd-shift-right` from `global` |
| Quick Actions | `alt-q` from `global` |
| Usage | `cmd-shift-u` from `global` |
| Jumping to an agent | `cmd-alt-p` for the next one needing attention and `cmd-alt-1` to `cmd-alt-9` from `global` |

Commands without a key (folders, the Git panel's, the diff's, more of the editor's) are in the
command palette, Cmd+Shift+P, and listed on each page.

## Dependencies and layout placement

- The collection is built against Herdr 0.1.21. The `herdgate-mods` layout needs 0.1.19 or later
  (its options and the program-colored tabs and pane headers).
- `file-explorer`, `project-search`, `go-to-file`, `editor-links` and `git-panel` open files in
  `file-editor`. `git-panel` needs `git-diff`, which is what a click on a file opens.
- `project-search` and `go-to-file` need [ripgrep](https://github.com/BurntSushi/ripgrep), also on
  another machine whose project is searched. The Git panel's GitHub marks need
  [`gh`](https://cli.github.com), and its message writer a logged-in `claude`, `codex` or `copilot`
  CLI.
- The layout can load without `agent-usage`. When installed, it needs Node.js 18 or later on each
  machine it reads. `database-explorer` includes its query engine in published packages.
- `editor-links` is turned on by the layout's `"link_handlers": ["editor-links"]`.
- `go-to`, `go-to-file` and the `agent-usage` dialog are in no layout: their keys open them.
- `machine-stats` draws nothing itself in the layout: `spaces-sidebar` draws its rows. On a Mac,
  temperature and power need [macmon](https://github.com/vladkens/macmon); GPU figures on Linux and
  Windows need `nvidia-smi`.
- The layout and the adapted mods are copies of Herdr's `main`, `spaces`, `agents`, `files`, `tabs`
  and `menu`, so they do not pick up changes Herdr makes to those later.
  Clone a shipped layout before editing it: `herdr-app do layout.clone '{"name":"main","as":"my-layout"}'`.

## How the repository works

The mod sources live under `packages/<feature>/mods/` and the layout in `layouts/herdgate-mods.json`.
`herdgate mods install <name>` copies that package into the Herdr home (`~/.config/herdr-app`, or
`HERDR_APP_HOME`) and `update` replaces installed copies whose version or files differ. The layout
`herdgate-mods.json` is the frame the panel mods sit in; `herdgate mods` keeps the copy in the home
in line with what is installed, so one package can be installed or removed on its own. Herdr
reloads a mod when a file under the home's `mods/<name>/` changes, and the layout file when it
changes, so changes show up at once.

Run the mod tests with `node --test packages/*/mods/*/*.test.mjs` from `herdapp/`, check shared helper
copies with `python3 docs/check-shared.py`, and load a mod once with `herdr-app check <mod folder>`.
Read [AGENTS.md](AGENTS.md) before changing a mod.

## License

Herdgate Mods and the parts derived from Herdr are Apache-2.0. The bundled Material Icon Theme
icons, Back and Forward and Quick Actions are MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
