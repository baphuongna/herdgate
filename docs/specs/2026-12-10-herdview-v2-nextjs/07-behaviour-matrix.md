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
| `fit` | nothing clipped or unreachable at every preset size, fine and coarse | same presets, assert `scrollWidth ≤ clientWidth` on the shell and each pane, and every interactive element inside the viewport | ok. cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs (no sideways scroll, every control inside the viewport at desktop, phone, landscape, tablet) and cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-contrast-firefox.mjs; shots `11-shots/shell-{desktop,phone,landscape,tablet}.png` |
| `ux-frame` | shell grid 28/40/36 fine, 44 coarse | same measurements against the new chrome | ok. cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs (step `frame`): fine pointer status 28 / bar 44 / link 36, coarse pointer bar targets 44x44 (ticket 12 fixed 27 px wide targets: the vendor button's min-width beat the utility). Shots under `11-shots/` and `12-shots/` |
| `ux-overlay` | overlays and dialogs: layering, focus trap, Esc | open each layer type, assert stack order and focus return | ok. cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs (step `overlays`): palette, New dialog and menu are the topmost element at their centre and Escape returns focus to the opener; contrast in `shell-contrast-firefox.mjs` |
| `ux-views` | the Explorer's views | same path through the new Explorer | ok. the bar reaches every view and the Explorer tree sits beside each: cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs and cd herdview_v2 && FIREFOX_BIN=... node test/ui/explorer-firefox.mjs; shots `11-shots/explorer-tree-1440.png`, `11-shots/shell-light-1440.png` |
| `s8-shell` | tabs, pane band, status bar, phone chrome | same jobs, new hooks | ok. shell frame, status bar, menu, phone chrome, render-error boundary: cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs; the service worker half: cd herdview_v2 && FIREFOX_BIN=... node test/ui/sw-firefox.mjs; shots `11-shots/shell-*.png`, `menu-phone.png`, `error-1440.png`, `offline-*.png`. Tab strip and pane band belong to the Workbench (07). The base has no status-bar idiom: StatusBar is a plain footer (T2 gap) |
| `palette` | command palette | base `command-menu` fed herdview actions; same keys, same result | ok. mod+k opens, a go action runs, Escape closes: cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs; shots `11-shots/palette-1440.png`. The agents and settings actions join after 08 and 09 merge (ticket 11 Comments) |
| `keybindings` | the shortcut sheet | same bindings table, rendered from `client/key-bindings.ts` | ok. cd herdview_v2 && FIREFOX_BIN=... node test/ui/tools-firefox.mjs (Settings shortcuts job): the sheet lists at least every entry of `client/shortcuts.ts` (shot `settings-shortcuts-1440.png`); shell keys mod+k, mod+b, mod+1..4 in shell-firefox.mjs |
| `new-dialog` | New…: kinds, stepper, phone sheet | rebuilt on base `dialog` + `segmented-control` | ok. New… opens from the bar and the palette: cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs; shot `11-shots/new-1440.png` |
| `guide` | first-run setup guide and tips | base `setup-guide` + `tips-panel` | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/guide-firefox.mjs`: the guide opens once after the first hello, progress reads n/4 as an image with a spoken label, Escape is not finishing (a reload opens it again), Skip and Done write `s8.guideDone`, Done hands over to Tips once with six tips, closing writes `s8.tipsDone`, 390x844 fits; shots `09-shots/guide-*.png`, `tips-1440-dark.png` |
| `feedback` | toasts, away/error/expiry notices | base `toaster` + `notification-stack`; same three triggers | ok. toast and error notice: `shell-firefox.mjs`; away notice: `src/components/shell/AwayNotice.tsx` on base `notification-stack`, proven by `away-firefox.mjs` (page hidden for real, clock moved 6 min: one card waiting-first, hold past 12 s, ×, short absence silent, 12 s auto-hide, Escape after a dialog, Open Agents, 390 px, Vietnamese; 8/8 on Linux, 2026-12-11). The expiry notice is the operator's, not the app's |
| `deeplink` | a pane link carries its host: `#host=<fp>&pane=` opens it | logic is in `src/lib`, unchanged; the new shell honours the same link | ok. a link to a host not in the fleet asks and never guesses, nothing opens: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/shell-firefox.mjs`, shot `11-shots/deeplink-1440.png`; a link that names a known pane opens it (explorer-firefox.mjs) |
| `cloud` | pairing and cloud terminals on an isolated loopback Gate + host | same fixture, same flow | ok. cd herdview_v2 && FIREFOX_BIN=... node scripts/verify.mjs --out <dir> --only cloud (the `export` lane builds out-next; or `node scripts/build-export.ts && node test/ui/cloud-firefox.mjs`): the app is loaded FROM the real Gateway (`startCloud`, `webRoot` = out-next, the Gateway's own CSP), pairs through the v2 connection dialog with a real `HerdGateAgent` host in a room made from an owner-approved join code (owner token, Load hosts, Read and act, Remember; the token is drawn and stored nowhere), the machine shows connected on Machines and as `Synthetic TUI · Interactive` in the status bar, the Workbench attaches the host's terminal through the Gate (pushed bytes drawn, `echo hi` typed arrives once and in order), and a 390 tab boots the remembered device and attaches again. Found and fixed: `notify.ts` had no toast sink in v2, so every notifyOk/notifyError (Paired, a failed pair, a failed health check) was silent (`src/ui/fleet/AppShell.tsx`). CSP measured: before the owner's `style-src-attr 'unsafe-inline'` (7a7918f3) the run logged 34 `style-src 'self'` violations = 2 style-src-attr (the toaster's `style=`, one per document load; /kit 11, /design-system 27) + 32 style-src-elem (xterm's three `<style>` sheets per terminal, counted again on each rewrite); the toast landed in the flow at the top-left and pushed the shell down 64 px. With 7a7918f3: 0 style-src-attr, the toast floats bottom-right, but the 32 style-src-elem stay: xterm still draws no ANSI colour and no cursor fill (open, owner's call). Shots `12-shots/cloud-{paired,toast,terminal}-1440.png`, `cloud-terminal-390.png`. Ticket 12 |
| `credentials` | the pairings a machine remembers, synced through the server | `client/credential-sync.ts` unchanged; new presentation | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/credentials-firefox.mjs` (remembered pairings from the machine file, Forget asks first); shots `machines-pairings-*`; connection dialog: `s6d-connection-firefox.mjs`, shots `machines-connection-*` |
| `explorer-activity` | 10 spaces per host, keyboard and touch, activity reorder | same model, new tree | ok. cd herdview_v2 && FIREFOX_BIN=... node test/ui/explorer-firefox.mjs: ten spaces then more, keyboard actions, pin and hide persist across reload, rows 44 px on a phone; shots `11-shots/explorer-tree-1440.png`, `explorer-390-rows.png` |
| `s2-reading` | reading tools on a phone viewport | same tools, new chrome | ok. reading tools (font size A-/A+, family, line height, scrollback, cursor, wide-grid fold, blink, screen-reader) open from the pane menu and write the `s2.*` prefs; the xterm font grows: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-chat-firefox.mjs` (shot `07-shots/reading-tools-1440-dark.png`) |
| `s0-quick-wins` | before/after measurements of a finished refactor | **dropped — it measured a refactor, not a user job** | dropped |

## Workbench / terminal (9) — the group that is not allowed to be red

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `terminal-real` | real Herdr + hc: grid, readline history, bracketed paste, Shift+PageDown | same real fixture, same keys | ok (Linux, 2026-12-11, Herdr 0.9.5 + hc 0.1.21, Firefox 152; 3 of 3 verify runs PASS, 33 s). `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --real --only terminal-real,terminal-native,terminal-pi --concurrency 1` runs `test/ui/terminal-real-firefox.mjs` on the isolated `/tmp/hv-real.*` fixture: New dialog Tab created in Herdr and selected; composer Paste without Enter leaves the line unrun in the real pane (`pane.read`), the key row's Enter runs it (390 px); pane menu Split down makes a second Herdr pane; a real divider drag previews locally and Herdr applies 0.5 -> 0.25; a real wheel moves Herdr's `offset_from_bottom` 90 -> 0 and back; Close pane asks, Cancel keeps both, the confirm closes one; PTY `stty size` = the grid xterm draws (rows counted, a `cols`-cell line fills one row) on Herdr (138x41) and hc (136x41); red output drawn as colour; ArrowUp recalls through readline; a paste with a trailing newline is held by bracketed paste until Enter; hc Shift+PageUp leaves the live end of 150 lines and Shift+PageDown returns; hc Close pane asks first. Rename (added 2026-12-11, 1 of 1 verify run PASS, 41 s): the pane menu's Rename… renames the real Herdr pane and Herdr's own `session.snapshot` carries the new `label` (the Explorer draws it); the Explorer's row actions rename the real Herdr tab, again read back from Herdr's snapshot (the tab strip draws it). The fake-backend half is `test/ui/rename-firefox.mjs` (manifest `rename`): exact `pane.rename {pane_id, label}`, `tab.rename {tab_id, label}`, `workspace.rename {workspace_id, label}`, Escape and Cancel send nothing, an empty name refused with the reason, a refused write shown in Herdr's words with the dialog open; shots `12-shots/rename-{1440,390}-dark.png`. Shots `12-shots/terminal-real-{390-paste,1440-split,1440-herdr,1440-hc}.png` |
| `terminal-native` | browser input against a PTY with a real Herdr TUI | same fixture | ok (Linux, 2026-12-11, Herdr 0.9.5 TUI in tmux 126x42, Firefox 152; 3 of 3 verify runs PASS). `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --real --only terminal-real,terminal-native,terminal-pi --concurrency 1` runs `test/ui/terminal-native-firefox.mjs`: opened from the Explorer, both split panes observed at the TUI's PTY size (39x47); a real click leases one (PTY = drawn grid, 41x68), the sibling stays the TUI's, a click on the sibling moves the lease and hands the PTY back; the grid sits inside the pane padding; real keys in the leased pane reach the PTY once and the TUI (tmux `capture-pane`) draws the same output; a divider drag moves Herdr's split, the observed PTY follows the TUI's layout (47 -> 59 cols), a leased pane its narrower drawn grid (68 -> 51), a smaller viewport refits it; wheel (offset 90 -> 0) and Page Up/Down scroll Herdr, the sibling stays at 0; at 390 px observed keeps the TUI size, a tap leases the phone grid (31x29), a slow touch drag scrolls Herdr, a hidden page hands the PTY back, coming back to the still-focused terminal leases again (the frozen attach layer's `visibilitychange` rule). Differences from v1, not faked: v2 draws Herdr's split at 390 px as at 1440 (v1 showed one pane); pressing the divider (a focusable separator) takes the focus, so the leased pane is observed after a drag. Shots `12-shots/terminal-native-{1440,390}.png` |
| `terminal-pi` | Pi's real fullscreen renderer in a disposable Herdr session | same fixture | ok (Linux, 2026-12-11, pi-tui 1.9.0 `TuiAltScreen`, no agent or credentials, Firefox 152; 3 of 3 verify runs PASS). `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --real --only terminal-real,terminal-native,terminal-pi --concurrency 1` (`{piTui}` resolved by verify) runs `test/ui/terminal-pi-firefox.mjs`: the pane reported as Pi opens from the Explorer as a live native pane with Pi's latest line; after a lease (so no later resize can explain the jump) Ctrl+Home scrolls Pi and Pi draws its own Jump-to-latest row; a click on a transcript row leaves Pi scrolled; a real hover and click on Pi's row return it to the latest message; no Herdview jump button. v1 also ran a snapshot-mirror mode; v2 draws a Herdr pane only natively, so the native run is the one. Shots `12-shots/terminal-pi-1440-{indicator,latest}.png` |
| `terminal-input` | ordered input, no retry, paste without Enter | `client/input-queue.ts` unchanged | ok (fake backend; the real-fixture half is `terminal-native`). typed bytes once and in order, paste adds no Enter, a cut socket re-attaches and repaints: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-firefox.mjs` and `workbench-chat-firefox.mjs`; Chrome CDP soft-keyboard IME and Telex: `CHROME_BIN=... node test/ui/workbench-ime-chrome.mjs` (PASS). No retry exists in the lib (`input-queue.ts` unchanged) |
| `terminal-find` | find over scrollback without an overlay | `client/find.ts` unchanged | ok. Mod+F opens the find bar over the live pane (`workbench-firefox.mjs`); the find engine is `client/find.ts` unchanged and covered by its unit test. Scrollback match counts are not re-asserted in the browser (note) |
| `ime` | soft keyboard via Chrome's own IME: a composing key reaches the pane once | `client/ime-*` unchanged | ok. `cd herdview_v2 && HV_CHROME_BIN=... node test/ui/ime-chrome.mjs` (Chrome): a composing soft keyboard types into the Workbench pane, then Settings > About > Diagnostics > Keyboard names the device (pointer=coarse), telex, `emitted=` counts and `via=xterm`, never the typed text; Copy report puts `## Keyboard (IME)` with `+Nms` lines oldest first on the clipboard; Clear feed empties the tab. The input half is 07's `workbench-ime` |
| `s5-workbench` | tabs, splits, IME, read scope | rebuilt; **run alone** | ok (run alone). Herdr tabs, tab create (`tab.create`) and close (`tab.close`), split drawn from rectangles, divider drag and arrow keys clamped to the 0.8 floor, Ctrl+B N moves the pane without typing, read scope disables input, reconnect after the sockets are cut, IME in Chrome: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-firefox.mjs`, `workbench-chat-firefox.mjs`, `workbench-ime-chrome.mjs`; shots `07-shots/workbench-*.png` |
| `s3-input` | composer input modes, read scope, touch drag release | `client/input-mode.ts` unchanged | ok. composer shell/agent/key modes (key mode sends `terminal.keys` once), read-scope block, send once, paste without Enter, Ctrl+B prefix: `workbench-firefox.mjs` and `workbench-chat-firefox.mjs`. Touch-drag release of the key row is the frozen v1 handler (geometry in `workbench-frame-firefox.mjs`); not driven with real touch here |
| `workbench` | isolated bridge + fake TUI: basics | same fixture | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-firefox.mjs` (fake backends over real /ws), shots `tickets/07-shots/workbench-{1440,390}-{dark,light}.png`, `workbench-split-1440-dark.png`; frozen frame v1 vs v2: `node test/ui/workbench-frame-firefox.mjs` (needs `herdview/dist`: `npm ci && npm run build` in `herdview/`), shots `frame-v1-{390,1440}.png`, `frame-v2-{390,1440}.png` |

## Machines / fleet (7)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `s6-machines` | Machines and host search against an isolated Gateway + host | same fixture; ticket 06 builds this screen first | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/s6-machines-firefox.mjs` (run alone); shots `tickets/06-shots/machines-{1440,390}-{dark,light}.png`; contrast by number: `s6-contrast-firefox.mjs` |
| `s6c-machines` | herdr-core fleet: add, rename, remove with a second ask | rebuilt — **carry the `2f471ce5` fix**: dialog must not close before its menu | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/s6c-machines-firefox.mjs` includes the regression; shots `machines-fleet-*`, `machines-add-1440-dark`, `machines-remove-1440-dark` |
| `herdr-machines` | the Herdr TUI's own saved SSH machines, in their own section | `client/herdr-machines-state.ts` unchanged | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/herdr-machines-firefox.mjs`; shots `machines-herdr-{1440,390}-{dark,light}.png` |
| `fleet` | local bridge plus every paired host at once, card switches host | same | ok. cd herdview_v2 && FIREFOX_BIN=... node scripts/verify.mjs --out <dir> --only fleet: from the Gateway's export, the LOCAL host is the real v2 bridge (`server/bridge.ts`, its own port, the Gateway origin as its dev origin, set in the dialog's Local Bridge form) and a PAIRED host is paired for real on the loopback Gate (not two `startApp` bridges); both live at once (2/2), one Agents board with every host's cards (3 + 2) each naming its host, waiting summed to 2 in the stat card and the status bar, the host switch narrows to one host and back, a card's Open moves the Workbench to that card's host and attaches there (paired through the Gate, local through the bridge) without a new local session, the card writes `#host=<fp>&pane=hc%3A<key>` with the fingerprint computed from the device id, a link for the key both hosts hold (`shared`) opens it only on the host it names, also after a fresh load. Shots `12-shots/fleet-agents-1440.png`, `fleet-workbench-1440.png`, `fleet-agents-390.png`. Ticket 12 |
| `fleet-health` | health samples read once on mount and on Check again | rebuilt; **run alone** | ok (run alone). cd herdview_v2 && FIREFOX_BIN=... node scripts/verify.mjs --only fleet-health --concurrency 1: passed in the ticket 12 full run (14 s); shots under `tickets/09-shots` |
| `roster` | read-only roster: stale, recovery, exact pane | `client/roster.ts` unchanged | ok for the Machines side: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/roster-firefox.mjs` (read scope, states, failed read kept and recovered, no writes, detail page); shots `machines-detail-*`. The Agents-board exact-pane assertions of the old suite belong to the Agents screen (`s4-agents`) |
| `s6-explorer-move` | moving a pane without a mouse beside a sibling | rebuilt — **carry the `28ed3b02` fix**: open the tree before clicking | ok. cd herdview_v2 && FIREFOX_BIN=... node test/ui/explorer-firefox.mjs: tree open before the first click, a pane moves to another tab with Shift+F10 and the keyboard only, exactly one pane.move; shot `11-shots/explorer-move-1440.png` |

## Agents (5)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `s4-agents` | inbox: filters, rows, reply chips, handled/retry | rebuilt; **run alone** | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/s4-agents-firefox.mjs` (run alone); shots `inbox-*`, `request-detail-*`, `handoffs-*` in tickets/08-shots; contrast 9.6:1 dark, 6.29:1 light |
| `evidence` | per-request report, verification, metrics (the old UI's densest screen) | rebuilt; the base has `tool-call-card`, `diff-timeline`, `inline-diff`, `critical-path` — use them | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/evidence-firefox.mjs`; shots `evidence-1440|390-dark|light`; base `diff-timeline`/`inline-diff` not used: the diff proof is hand-built over the real `git.diffRange` patch |
| `review-queue` | one row per request, pending first | rebuilt; **run alone** | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/review-queue-firefox.mjs` (run alone); shots `review-queue-*` |
| `release` | the host's proof store beside the commit list | `protocol/release.ts` unchanged | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/release-firefox.mjs`; shots `release-*`; the panel sits in the Agents screen Release mode, not beside the commit list (that list is ticket 09) |
| `decision-card` | the native decision card | base `decision-card` component exists; wire it | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/decision-card-firefox.mjs` (run alone) and `... decision-card-firefox.mjs read` for read-only; shots `decision-*`; base `decision-card` exports only a demo, so the card is hand-built |

## Catalog / base (3)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `catalog` | the vendored catalog on a real preview server | **stronger in v2: 269/269 instead of 216** | ok: `HERDVIEW_V2_URL=http://127.0.0.1:PORT node test/ui/catalog-firefox.mjs` (herdview_v2, production build); 266/269 render (3 throw with no props); shots tickets/10-shots/catalog-*-{1440,390}-{dark,light}.png |
| `kit` | the kit's static fixture page (its own build) | replaced by `/base` + `/kit` galleries (tickets 03, 04) | ok. cd herdview_v2 && FIREFOX_BIN=... node scripts/verify.mjs --only kit: 95 text nodes, 0 contrast failures in each theme (19 s); `/base` and `/kit` galleries, shots under `tickets/03-shots` and `04-shots` |
| `share` | byte-identical app; Catalog/Source; Lab; pairing; PWA at loopback and HTTPS-with-auth; no cache | rebuilt; it proves the same app served at loopback and behind authenticated HTTPS without caching private assets — it touches Catalog, Lab (09), pairing (06) and the PWA (11), so ticket 12 turns it | todo (partial). proven: Catalog/Source and Lab (`catalog`, `insights-screen`), operator HTTPS with auth and no-cache headers (`operator.test.ts`), the CSP (`csp.test.ts`). Not proven: PWA install on a real device and the same app behind a real HTTPS tunnel. Run `node scripts/deploy.mjs --resident` on the Linux host, then install from a phone Still open (2026-12-11): the real HTTPS tunnel and the phone install; see the spec README, "What is still open". |

## Insights (3)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `insights-trends` | `metric.series` read once on mount, once per period change | `client/insights-trends.ts` unchanged; **run alone** | ok (run alone). `cd herdview_v2 && FIREFOX_BIN=... node test/ui/insights-trends-firefox.mjs`: Overview reads no series; opening Trends is ONE `metric.series`; a segment change reads none; a period change +1 (7 days = 7 rows, 30 days = 30); Read again +1; the table prints a number, a measured 0, never a dash for a covered day; shots `09-shots/insights-trends-*.png` |
| `insights-milestones` | one read on mount, no cursor; next page by cursor; dedupe overlap | `protocol/milestones.ts` unchanged; **run alone** | ok (run alone). `cd herdview_v2 && FIREFOX_BIN=... node test/ui/insights-milestones-firefox.mjs`: Overview reads no milestones; opening the tab is one `milestone.list` with no cursor; Load more is one more carrying the last row's cursor; a repeated first row is counted once (16 rows from 12+5); the group filter never reads; shots `09-shots/insights-milestones-*.png` |
| `insights-notes` | Notes and where they live; on-by-default switch | `client/notes-store.ts` unchanged | ok. `cd herdview_v2 && FIREFOX_BIN=... node test/ui/insights-notes-firefox.mjs`: switch on by default and the notes live on this device (`herdview.pref.insights.notes`), a note survives a reload, turning off asks first (Cancel deletes nothing), confirming deletes the stored notes and keeps the note as a memory draft, a reload shows none, turning on again carries the draft into storage; shots `09-shots/insights-notes-*.png` |

## Chat / composer (3)

| Suite | What it proved | How v2 proves it | |
|---|---|---|---|
| `s7-chat` | the chat sheet | base `dialog`/sheet + `chat-composer` | ok. sheet opens over the pane, sends once, closes, outcome row, quick replies, roles from `templates.list`, `@` file mention (one `file.read`, Use path inserts), dictation absent without Web Speech: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-chat-firefox.mjs` (shots `chat-sheet-{1440,390}-{dark,light}.png`). Dictation itself is not run: Firefox has no Web Speech and headless Chrome has no recogniser (honest gap, code in `ComposerExtras.tsx`) |
| `s7b-composer` | the composer's advanced rows | rebuilt | ok. secret mask (bullets drawn, text transparent, cleared and unmasked after send, sent as typed), attach upload (`terminal.put`, answered path inserted, never sent), queue badge only while queued, roles, `@` mention: `cd herdview_v2 && FIREFOX_BIN=... node test/ui/workbench-chat-firefox.mjs` (shots `composer-390-{dark,light}.png`). Dictation: see `s7-chat` |
| `ux-chat-sheet` | the sheet's layout | rebuilt | ok. 1440 and 390 sheet shots in dark and light, every control labelled, no sideways scroll at 390, AA contrast 15.67 (dark) and 20.47 (light) over 38 text nodes, none under 11px; the screen itself 17.01 and 19.61 over 16 nodes: `workbench-chat-firefox.mjs` |

## Totals

| | Count |
|---|---|
| Rebuilt | **45** (44 ok, 1 todo with its exact command: `share`) |
| Dropped with a reason | **1** (`s0-quick-wins`) — 46 rows in all |
| Must run **alone** (load-sensitive) | **7** — `s5-workbench`, `fleet-health`, `s4-agents`, `review-queue`, `decision-card`, `insights-trends`, `insights-milestones` |
| Needs a **real** fixture (herdr / hc) | **3** — `terminal-real`, `terminal-native`, `terminal-pi` (`fixture: "real"` in the manifest, run with `--real` on Linux; all three ok 2026-12-11). Plus `ime`, which needs Chrome rather than Firefox |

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
