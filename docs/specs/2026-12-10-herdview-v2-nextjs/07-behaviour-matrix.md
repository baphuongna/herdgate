# 07 — Behaviour matrix: the only definition of "nothing was lost"

The old UI is gone. There is no old suite that can stay green to prove the rebuild worked. So "the
rebuild is complete" has exactly one meaning:

> **Every row in this table is `ok`, with a screenshot and a rerunnable command in the commit — or it
> is `dropped` with a reason specific enough to argue with.**

45 rebuilt. 1 dropped. Nothing else is allowed to disappear quietly.

## How a row turns `ok`

Four things, all in the commit that lands the screen:

1. the suite file exists and runs against the v2 build
2. the commit message carries the command and its output line
3. a shot at 1440×900 and one at 390×844 sit under `docs/specs/…/shots/`
4. this file's last column is edited `todo` → `ok`

A row that cannot meet that becomes `dropped: <reason>`. `dropped: not needed` is not a reason.
`dropped: measured nothing but a one-time refactor` is.

## Shell / chrome (16)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `fit` | nothing clipped or unreachable at every preset size, fine and coarse | same presets, assert `scrollWidth ≤ clientWidth` on the shell and each pane, and every interactive element inside the viewport | todo |
| `ux-frame` | shell grid 28/40/36 fine, 44 coarse | same measurements against the new chrome | todo |
| `ux-overlay` | overlays and dialogs: layering, focus trap, Esc | open each layer type, assert stack order and focus return | todo |
| `ux-views` | the Explorer's views | same path through the new Explorer | todo |
| `s8-shell` | tabs, pane band, status bar, phone chrome | same jobs, new hooks | todo |
| `palette` | command palette | base `command-menu` fed herdview actions; same keys, same result | todo |
| `keybindings` | the shortcut sheet | same bindings table, rendered from `client/key-bindings.ts` | todo |
| `new-dialog` | New…: kinds, stepper, phone sheet | rebuilt on base `dialog` + `segmented-control` | todo |
| `guide` | first-run setup guide and tips | base `setup-guide` + `tips-panel` | todo |
| `feedback` | toasts, away/error/expiry notices | base `toaster` + `notification-stack`; same three triggers | todo |
| `deeplink` | a pane link carries its host: `#host=<fp>&pane=` opens it | logic is in `src/lib`, unchanged; the new shell honours the same link | todo |
| `cloud` | pairing and cloud terminals on an isolated loopback Gate + host | same fixture, same flow | todo |
| `credentials` | the pairings a machine remembers, synced through the server | `client/credential-sync.ts` unchanged; new presentation | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/credentials-firefox.mjs` (remembered pairings from the machine file, Forget asks first); shots `machines-pairings-*`; connection dialog: `s6d-connection-firefox.mjs`, shots `machines-connection-*` |
| `explorer-activity` | 10 spaces per host, keyboard and touch, activity reorder | same model, new tree | todo |
| `s2-reading` | reading tools on a phone viewport | same tools, new chrome | todo. reading tools beyond the per-screen font size (pinch, applyReading) not rebuilt |
| `s0-quick-wins` | before/after measurements of a finished refactor | **dropped — it measured a refactor, not a user job** | dropped |

## Workbench / terminal (9) — the group that is not allowed to be red

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `terminal-real` | real Herdr + hc: grid, readline history, bracketed paste, Shift+PageDown | same real fixture, same keys | todo. needs a real Herdr fixture; verify --real needs Linux /proc, unavailable on this Windows host. Never marked ok from the fake bridge |
| `terminal-native` | browser input against a PTY with a real Herdr TUI | same fixture | todo. needs a real Herdr fixture; verify --real needs Linux /proc, unavailable on this Windows host. Never marked ok from the fake bridge |
| `terminal-pi` | Pi's real fullscreen renderer in a disposable Herdr session | same fixture | todo. needs a real Herdr fixture; verify --real needs Linux /proc, unavailable on this Windows host. Never marked ok from the fake bridge |
| `terminal-input` | ordered input, no retry, paste without Enter | `client/input-queue.ts` unchanged | todo (partial). typed bytes arrive once and in order and paste adds no Enter (workbench suite, fake backend); "no retry" and the reconnect-mid-typing case not run |
| `terminal-find` | find over scrollback without an overlay | `client/find.ts` unchanged | todo (partial). Mod+F opens the find bar over the live pane (workbench suite); scrollback match counts and next/previous not asserted |
| `ime` | soft keyboard via Chrome's own IME: a composing key reaches the pane once | `client/ime-*` unchanged | todo |
| `s5-workbench` | tabs, splits, IME, read scope | rebuilt; **run alone** | todo (partial). Herdr tabs, split drawn from rectangles, divider drag and arrow keys clamped to the 0.8 floor, read scope disables input: workbench suite (fake TUI). IME, tab create/close and reconnect not run. (The earlier ok pointed at fleet-health, which is not this row.) |
| `s3-input` | composer input modes, read scope, touch drag release | `client/input-mode.ts` unchanged | todo (partial). composer shell/agent/key modes and read-scope block built; send once and paste-no-Enter proven (workbench suite). Touch drag release not run |
| `workbench` | isolated bridge + fake TUI: basics | same fixture | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-firefox.mjs` (fake backends over real /ws), shots `tickets/07-shots/workbench-{1440,390}-{dark,light}.png`, `workbench-split-1440-dark.png` |

## Machines / fleet (7)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `s6-machines` | Machines and host search against an isolated Gateway + host | same fixture; ticket 06 builds this screen first | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/s6-machines-firefox.mjs` (run alone); shots `tickets/06-shots/machines-{1440,390}-{dark,light}.png`; contrast by number: `s6-contrast-firefox.mjs` |
| `s6c-machines` | herdr-core fleet: add, rename, remove with a second ask | rebuilt — **carry the `2f471ce5` fix**: dialog must not close before its menu | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/s6c-machines-firefox.mjs` includes the regression; shots `machines-fleet-*`, `machines-add-1440-dark`, `machines-remove-1440-dark` |
| `herdr-machines` | the Herdr TUI's own saved SSH machines, in their own section | `client/herdr-machines-state.ts` unchanged | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/herdr-machines-firefox.mjs`; shots `machines-herdr-{1440,390}-{dark,light}.png` |
| `fleet` | local bridge plus every paired host at once, card switches host | same | todo |
| `fleet-health` | health samples read once on mount and on Check again | rebuilt; **run alone** | todo |
| `roster` | read-only roster: stale, recovery, exact pane | `client/roster.ts` unchanged | ok for the Machines side: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/roster-firefox.mjs` (read scope, states, failed read kept and recovered, no writes, detail page); shots `machines-detail-*`. The Agents-board exact-pane assertions of the old suite belong to the Agents screen (`s4-agents`) |
| `s6-explorer-move` | moving a pane without a mouse beside a sibling | rebuilt — **carry the `28ed3b02` fix**: open the tree before clicking | todo |

## Agents (5)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `s4-agents` | inbox: filters, rows, reply chips, handled/retry | rebuilt; **run alone** | todo |
| `evidence` | per-request report, verification, metrics (the old UI's densest screen) | rebuilt; the base has `tool-call-card`, `diff-timeline`, `inline-diff`, `critical-path` — use them | todo |
| `review-queue` | one row per request, pending first | rebuilt; **run alone** | todo |
| `release` | the host's proof store beside the commit list | `protocol/release.ts` unchanged | todo |
| `decision-card` | the native decision card | base `decision-card` component exists; wire it | todo |

## Catalog / base (3)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `catalog` | the vendored catalog on a real preview server | **stronger in v2: 269/269 instead of 216** | todo |
| `kit` | the kit's static fixture page (its own build) | replaced by `/base` + `/kit` galleries (tickets 03, 04) | todo |
| `share` | byte-identical app; Catalog/Source; Lab; pairing; PWA at loopback and HTTPS-with-auth; no cache | rebuilt; it proves the same app served at loopback and behind authenticated HTTPS without caching private assets — it touches Catalog, Lab (09), pairing (06) and the PWA (11), so ticket 12 turns it | todo |

## Insights (3)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `insights-trends` | `metric.series` read once on mount, once per period change | `client/insights-trends.ts` unchanged; **run alone** | todo |
| `insights-milestones` | one read on mount, no cursor; next page by cursor; dedupe overlap | `protocol/milestones.ts` unchanged; **run alone** | todo |
| `insights-notes` | Notes and where they live; on-by-default switch | `client/notes-store.ts` unchanged | todo |

## Chat / composer (3)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `s7-chat` | the chat sheet | base `dialog`/sheet + `chat-composer` | todo (partial). sheet opens over the pane, sends once, closes, 390 shots dark and light (`chat-sheet-390-{dark,light}.png`). Not built: dictation, attach upload, command menu and outcome cards |
| `s7b-composer` | the composer's advanced rows | rebuilt | todo. advanced rows (dictation, attach upload, input queue badge, secret mask) not built in ticket 07 |
| `ux-chat-sheet` | the sheet's layout | rebuilt | todo (partial). 390 layout shot exists and shows every control labelled; the 1440 sheet layout and keyboard reach not shot |

## Totals

| | Count |
|---|---|
| Rebuilt | **45** |
| Dropped with a reason | **1** (`s0-quick-wins`) |
| Must run **alone** (load-sensitive) | **7** — `s5-workbench`, `fleet-health`, `s4-agents`, `review-queue`, `decision-card`, `insights-trends`, `insights-milestones` |
| Needs a **real** fixture (herdr / hc) | **3** — `terminal-real`, `terminal-native`, `terminal-pi`. Plus `ime`, which needs Chrome rather than Firefox |

**[M]** Load-sensitivity is not superstition: the manifest sets `concurrency 3` and
`timeoutSec 900`, and those seven suites are the ones that have failed under load and passed alone.
v2's runner keeps the same rule.

## Which ticket turns which row

Every row has exactly one owner. The counts add to 45 + 1 dropped = 46, the suites in
`test/ui/manifest.json`.

| Ticket | Rows | Count |
|---|---|---|
| 04 Kit | `kit` | 1 |
| 06 Machines | `s6-machines`, `s6c-machines`, `herdr-machines`, `fleet-health`, `roster`, `credentials` | 6 |
| 07 Workbench + composer | `terminal-real`, `terminal-native`, `terminal-pi`, `terminal-input`, `terminal-find`, `s5-workbench`, `s3-input`, `workbench`, `s7-chat`, `s7b-composer`, `ux-chat-sheet`, `s2-reading` | 12 |
| 08 Agents | `s4-agents`, `evidence`, `review-queue`, `release`, `decision-card`, `fleet` | 6 |
| 09 Insights, Git, Files, Settings | `insights-trends`, `insights-milestones`, `insights-notes`, `guide`, `ime` | 5 |
| 10 Catalog | `catalog` | 1 |
| 11 Shell + Explorer | `fit`, `ux-frame`, `ux-overlay`, `ux-views`, `s8-shell`, `palette`, `keybindings`, `new-dialog`, `feedback`, `deeplink`, `cloud`, `explorer-activity`, `s6-explorer-move` | 13 |
| 12 Parity | `share` | 1 |
| — | `s0-quick-wins` | dropped |
| **Total** | | **45 + 1** |

`s6-explorer-move` sits in the Machines group above because the old suite ran against the Machines
fixture, but it proves an Explorer job, so the Explorer's owner (11) turns it.

*Re-assigned on review, 10/12,* so that a row's owner can run it when it is turned: a row goes to the
ticket that owns its **last** dependency. `fleet` opens another host's pane and follows on the Agents
board (07, 08) → 08. `ime` ends on Diagnostics › Keyboard (09) → 09; 07 must already pass its input
half. `share` needs pairing, Lab and the PWA → 12. `kit` is the kit gallery → 04. `credentials` is
the Machines screen's own job → 06. `guide` is the setup-guide job → 09. `s2-reading` is the reading
tools job → 07.

## The rules

1. **A row is not done because the screen looks right.** It is done when a command produces an
   assertion that fails if the job is broken.
2. **Screenshots are evidence, not decoration.** Two sizes, in the commit, named after the row.
3. **`dropped` needs a reason with a number or a fact in it.** The one we have cites what the suite
   actually measured.
4. **A suite may be restructured but not weakened.** If v2's UI needs two assertions where v1 needed
   one, fine. If v2 asserts less of the same job, the row stays `todo`.
5. **45 rows is 45 real browser runs.** That is the cost of Q4, and it is paid by opening a browser,
   not by writing "verified".
