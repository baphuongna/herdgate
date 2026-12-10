# 05 — The screens, and what each one has to do

The old UI is gone (D3). So "the screen is done" cannot mean "it looks like the old one". It means:
the jobs are covered, the data is real, and the base was used.

This file is the inventory of jobs per screen. It is not a layout brief — layout comes from the T3
screens and the design-system ratchet. It is the list of things a user can *do*, which is what the
behaviour matrix measures.

## How to read a row

- **Job** — something a user can accomplish. If it cannot be phrased as a job, it is not a row.
- **Source** — the logic module that already does it. `src/lib` survives, so the source is normally
  already written; only the presentation is new.
- **Testid** — whether the job needs a stable hook for its suite (D24). Names are invented in v2,
  not inherited.

## 1. Workbench — the terminal (jobs: 13)

The screen herdview exists for. The old UI was 8 files / 2 262 lines plus `s5.css` 1 258.

| Job | Source | Testid |
|---|---|---|
| Attach a pane and see live output | `client/attach.ts` (970), `protocol/hv.ts` | yes |
| Type into the pane; keystrokes arrive in order, exactly once | `client/input-queue.ts`, `client/keys.ts` | yes |
| Local echo shows the typed line before the host confirms it | `client/local-echo.ts` (362) | yes |
| Vietnamese input through Telex | `client/telex.ts` | yes |
| Vietnamese input through the OS IME (Chrome/mobile) | `client/ime-watch.ts`, `ime-log.ts` | yes |
| Find in scrollback | `client/find.ts`, `find-keys.ts` | yes |
| Split the workbench horizontally and vertically; drag dividers | `components/workbench/s5.ts` (today) → new model in kit | yes |
| Create, switch, close tabs; see per-tab status | `client/s7-prefs.ts`, `s7-attach.ts` | yes |
| Open the pane menu; copy; paste | — | yes |
| Phone: the key bar (Esc, Tab, Ctrl, arrows, Enter) | `client/keys.ts` | yes |
| Phone: reading tools, unsent text held | `client/read-options.ts` (314) | yes |
| Read-only scope: a pane attached without send rights | `protocol/hv.ts` scope | yes |
| Reconnect after the socket drops; lease recovery | `client/session.ts` (1 360) | yes |

Non-negotiables, carried as numbers not adjectives: first byte latency measured and recorded,
input counted once, paste does not append Enter, `test/ui/terminal-input`, `terminal-find`, `ime`,
`terminal-real`, `terminal-native`, `terminal-pi` green.

## 2. Explorer — hosts, spaces, panes (jobs: 9)

| Job | Source | Testid |
|---|---|---|
| See every host and its spaces | `client/hosts.ts` (670) | yes |
| Expand a host to 10 spaces, then "more" | `client/explorer-model.ts` (509) | yes |
| Keyboard through the tree; touch-sized rows on phone | `explorer-model.ts` | yes |
| Move a pane between spaces without a mouse | `explorer-model.ts`, `client/s6-*` | yes |
| Add a machine; connect over SSH | `client/hosts.ts`, `cloudPairing.ts` | yes |
| Herdr's own saved SSH machines, in their own section | `adapter/herdr-machines.ts`, `client/herdr-machines-state.ts` | yes |
| Activity: what changed recently, reorderable | `model.ts` (`spaceActivityOf`), `ui/workbench/s5.ts`, `ui/workbench/treeMarks.ts` | yes |
| Pin/hide a space; remember the state | `client/prefs.ts` | yes |
| Open a pane from the tree into the workbench | `client/attach.ts` | yes |

Regression to carry: `28ed3b02` — the move flow needs the tree open before the first click. That
was a real bug in the old UI; the new one must not reintroduce it.

## 3. Machines and fleet (jobs: 13)

| Job | Source | Testid |
|---|---|---|
| List machines with health | `client/machines.ts` (573), `client/machines-table.ts` | yes |
| Machine detail: panes, health samples by source, check again | `ui/machines/useHostHealth.ts`, `ui/machines/health-model.ts`, `protocol/health.ts` | yes |
| Add / rename / remove a machine; removal asks twice | `client/machines.ts`, `adapter/herdr-machines.ts` | yes |
| The fleet board: every host's agents at once | `client/agents-board.ts` (304) | yes |
| Pick a host on the board; a card opens its pane | `agents-board.ts` | yes |
| Pair a device: show code, confirm, verify | `client/cloudPairing.ts` | yes |
| Pairing remembered on the machine and synced | `client/credential-sync.ts` (317) | yes |
| Roster: read-only view, stale marking, recovery | `client/roster.ts`, `gateRoster.ts` | yes |
| Host health over the Gate | `protocol/health.ts`, `adapter/health.ts` | yes |
| Search hosts | `client/hosts.ts` | yes |
| Connection dialog: bridge URL, cloud sign-in, pair, retry | `client/{bridge-url,cloudCredentials,cloudHosts,cloudPairing,cloudTransport,fleet-boot}.ts` | yes |
| Offline: what is known stays readable, marked stale | `client/hosts.ts`, `machines.ts` | yes |
| A failed backend says so, and says which | `adapter/hc-backend.ts` error paths | yes |

Regression to carry: `2f471ce5` — the removal dialog must not close before its menu does.

## 4. Agents (jobs: 11)

| Job | Source | Testid |
|---|---|---|
| Inbox of requests needing a human | `client/subagents.ts` (231), `protocol/subagents.ts` (986) | yes |
| Filter by lane and by host | `client/agents-nav.ts`, `request-words.ts` | yes |
| Reply from the row: shell, text, or a key | `client/s7-agents.ts` (255) | yes |
| Request detail: phase, outcome, verdict | `request-outcome.ts`, `agents-board.ts` | yes |
| Evidence per request: report, verification, metrics | `protocol/subagents.ts`, `ui/agents/evidence/{evidence-model,timeline-model}.ts` | yes |
| Diff proof: head / full / dirty / changed | `protocol/git.ts` (488) | yes |
| Review queue: one row per request, pending first | `protocol/release.ts` (517), `ui/agents/review/*` | yes |
| Release evidence: the host's proof store on the commit list | `protocol/release.ts`, `adapter/release-records.ts` | yes |
| Handoffs: lanes, edges, unlinked | `ui/agents/handoffs/handoffs-model.ts` (110) | yes |
| Subagent tree: parent → children → phases | `agents5.*` keys, `protocol/subagents.ts` | yes |
| Decision card: a native prompt with choices | `client/s7-prefs.ts` (`knownState`, `outcomeWordKeyOf`), `request-outcome.ts` | yes |

Note: this is the densest area of the base. `agent-inbox`, `decision-card`, `decision-inbox`,
`tool-call-card`, `agent-tree`, `agent-sequence`, `agent-fleet`, `running-now`, `run-controls`,
`critical-path`, `diff-timeline`, `inline-diff`, `commit-trail` are all on the shelf. **Much of the
old hand-built UI here should simply not be hand-built again.**

## 5. Insights (jobs: 7)

| Job | Source | Testid |
|---|---|---|
| Overview: what the fleet is doing now | `client/insights-map.ts` (479) | yes |
| Trends: a metric series, read once on mount, re-read on period change | `client/insights-trends.ts` (184), `protocol/series.ts` (405) | yes |
| Milestones: one read on mount, cursor for the next page, dedupe overlap | `client/insights-milestones.ts` (178), `protocol/milestones.ts` (572) | yes |
| Activity: what changed, by pane | `client/insights-map.ts`, `insights-worth.ts`, `loop-status.ts` | yes |
| Lab: the experiment surface | `client/insights-map.ts`, `insights-milestones.ts` (today drawn by `LabTab.tsx`; no module of its own) | yes |
| Notes: stored on the device, a default-on switch | `client/notes-store.ts` | yes |
| Loop status: what is still running | `client/loop-status.ts` (117), `protocol/loop.ts` | yes |

## 6. Git, Files — tools inside a pane, not routes (jobs: 12)

| Job | Source | Testid |
|---|---|---|
| Changed files, per-file stat, staged/unstaged | `client/git.ts` (195), `ui/git/useGit.ts`, `protocol/git.ts` | yes |
| Commit list with the release proof beside it | `protocol/release.ts` | yes |
| Branches and worktrees, switch branch | `client/git.ts`, `adapter/git.ts` (265) | yes |
| History: commits, ages, authors | `adapter/git-parse.ts` (179) | yes |
| Diff view: inline, per file | `protocol/git.ts` | yes |
| Remote: fetch, pull, push; force-with-lease asks twice; open a pull request | `protocol/git.ts` (`git.fetch`/`pull`/`push`), `adapter/git.ts` | yes |
| Browse the tree; filter; sort | `client/s7-files.ts` (285), `ui/files/{useFiles,tree-model}.ts`, `protocol/fs.ts` | yes |
| Open a file, read source | `adapter/fs.ts` (173) | yes |
| Edit and save a file (Ctrl+S); unsaved marker; a write that lost a race says so | `client/files.ts` (`fs.write`), `adapter/fs.ts` | yes |
| New file: the name is checked before create | `client/files.ts` `newFileProblem` (:74) | yes |
| Breadcrumb + back | `client/files.ts` | yes |
| Copy a path | `client/files.ts` | yes |

## 7. Chat and composer (jobs: 11)

| Job | Source | Testid |
|---|---|---|
| Chat sheet over the pane | `client/s7-prefs.ts`, `hosts.ts`, `roster.ts` | yes |
| Composer: send text to the pane | `client/input-queue.ts`, `s7-attach.ts` (224) | yes |
| Input modes: shell vs text vs key | `client/input-mode.ts` | yes |
| Read scope: attach without send | `client/read-options.ts` | yes |
| Drag a file in to attach; the note row | `client/attach.ts` | yes |
| Dictation where the platform has it | `client/ime-*` | yes |
| New session: start an agent in a space | `client/s7-agents.ts`, `hosts.ts` | yes |
| Agent manifests: what each agent is and runs | `model.ts`, `protocol/hv.ts` | yes |
| Terminal peek: the pane's last lines inside the sheet | `client/workbench-reads.ts`, `s7-prefs.ts` | yes |
| Quick replies: one tap sends a stored answer | `client/s7-prefs.ts` | yes |
| Command menu and its outcome row | `client/s7-files.ts`, `hosts.ts` | yes |

## 8. Settings (jobs: 10)

| Job | Source | Testid |
|---|---|---|
| Search settings | `client/back-layers.ts` (743) sections | yes |
| Theme: dark / light / follow system | `client/prefs.ts` | yes |
| Language: English default, Vietnamese | `lib/i18n.ts` | yes |
| Terminal font size per screen, line height, scrollback, cursor | `client/prefs.ts`, `read-options.ts` | yes |
| Notifications: on/off, sound, quiet hours | `client/notify.ts` (115), `alerts.ts` (195) | yes |
| Machines: saved hosts, default machine, reconnect | `client/hosts.ts` | yes |
| Keyboard: touch key row, every shortcut | `client/shortcuts.ts`, `key-bindings.ts` (184) | yes |
| Quick replies: templates | `client/s7-prefs.ts` | yes |
| Data: export, import, reset, clear caches | `client/settings-data.ts` (175) | yes |
| About: version, build, diagnostics, setup guide | `client/diagnostics-report.ts` | yes |

## 9. Catalog (jobs: 5) — and it is a tool, not a shop window

| Job | Source | Testid |
|---|---|---|
| Browse 269 items by section | `lib/catalog.ts` (304) | yes |
| Preview an item live | codegen (D15) | yes |
| Read its source | `vendorSourcePlugin` → route handler | yes |
| Read its docs | `docs.json` split (1 489 901 B) | yes |
| Companion libraries beside TavrixUI (aceternity, magicui, shadcn, …) | `catalog.ts:64`, `vendor/catalogs.json` | yes |

This is the screen that proves the base is the base, and it is the team's own reference. It must
reach **269/269**, up from 216 — the 51 screens are the reason the batch exists.

## 10. Shell and chrome (jobs: 13)

| Job | Source | Testid |
|---|---|---|
| Switch views | `client/route.ts` | yes |
| Command palette | `client/shortcuts.ts`, `key-bindings.ts` | yes |
| Tab strip with live badges | `client/s7-prefs.ts` | yes |
| Status bar: connection, scope, panes | `client/session.ts` | yes |
| Toasts and notices (away, error, expiry) | `client/notify.ts`, `alerts.ts` | yes |
| Dialog host: one stack, Esc closes the top | `client/back-layers.ts` | yes |
| Phone chrome: the ⋯ menu, the sheet | `back-layers.ts` | yes |
| Update available: new shell lands without a button press | `public/sw.js` contract | yes |
| New… dialog: terminal, space, agent | `client/hosts.ts`, `back-layers.ts` | yes |
| Deep link chooser: a link names a pane on more than one host | `client/back-layers.ts`, `hosts.ts` | yes |
| Tips panel | `client/prefs.ts`, `back-layers.ts` | yes |
| Install as an app (PWA prompt row) | `client/back-layers.ts` | yes |
| A render error is caught, the rest of the app keeps working, a report is offered | new — React error boundary; v1 `ErrorBoundary.tsx` read for the job only | yes |

## 11. Operator login (jobs: 1)

| Job | Source | Testid |
|---|---|---|
| Sign in to an operator build: English by default (Q5), Vietnamese when stored, token colours (D17) | `server/operator.ts:31` (`HTML`, today Vietnamese, `lang="vi"`, hex colours) | yes |

## Job count

| Screen | Jobs | Ticket |
|---|---|---|
| Workbench | 13 | 07 |
| Explorer | 9 | 11 |
| Machines / fleet | 13 | 06 |
| Agents | 11 | 08 |
| Insights | 7 | 09 |
| Git / Files | 12 | 09 |
| Chat / composer | 11 | 07 |
| Settings | 10 | 09 |
| Catalog | 5 | 10 |
| Shell | 13 | 11 |
| Operator login | 1 | 02 |
| **Total** | **105** | |

One hundred and five jobs — 89 in the first draft, 16 added on review (10/12) from components the draft
had missed — each with a named logic source that already exists, except the error boundary. That is the asset the batch is
protecting: **not one line of the 24 468 is a guess.** The new part is 105 presentations of them.

A row is one job, and the count is the rows. An earlier draft gave the Workbench 24 by counting
sub-steps inside its rows (split H / split V / drag, create / switch / close a tab); the matrix
tests rows, so rows are the unit. Every screen has exactly one owning ticket — the column above.
