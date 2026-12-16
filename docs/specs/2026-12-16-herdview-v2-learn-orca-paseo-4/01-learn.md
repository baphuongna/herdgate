# 01 — Learn: activity, lifecycle, indicators, sync, layers; Orca's small resilience kit

Cited at `paseo/<path>:<line>` @ `24ca04fa4`, `orca/<path>:<line>` @ `f97c5b1dac3`, and — for the detour of §2 —
`my-herdr/source-refs/herdr/<path>:<line>` @ `9450b16` (herdr 0.7.4 source) beside the live `herdr 0.9.5`.
herdview's own files are cited in [02-gap](02-gap-analysis.md).

## 1. Terminal activity — Paseo

**Not parsing.** "Activity production lives outside terminal stream parsing: agent hook commands report
coarse activity to the daemon's local `/api/terminal-activity` endpoint" (`paseo/docs/terminal-activity.md:9`).
The tracker holds `{ state, changedAt }`, starts at **unknown**, and "fires `onChange` only when the state
actually changes" (`:25`).

**Transitions, not snapshots.** Each change carries the new snapshot **and the previous one** (`:29-33`); the
daemon consumes transitions: "When a transition moves from `working` to `idle`, the tracker records finished
attention, so the terminal shows the same green finished dot as an idle agent" (`:33`). List snapshots and
workspace roll-ups are separate concerns — "A title-only change produces a terminal list snapshot but never
touches workspace descriptors" (`:27`).

**The hook mapping** (`:50-66`):

| Agent | Event | Activity |
|---|---|---|
| Claude | `UserPromptSubmit` | running |
| Claude | `Stop`, `StopFailure`, `SessionEnd` | idle |
| Claude | `Notification` with `notification_type == idle_prompt` | needs-input |
| Codex | `UserPromptSubmit`, `PreToolUse`, `PostToolUse` | running |
| Codex | `PermissionRequest` | needs-input |
| Codex | `Stop` | idle |

The interrupt rule: "Claude does not run `Stop` when the user interrupts a turn. A standalone Ctrl-C or Escape
input while terminal activity is working clears the activity **without finished attention**" (`:56-59`). Hook
states map "like an agent lifecycle plus unread attention: `running` → `state: working`, `idle` → `state: idle`,
and `needs-input` → `state: idle` with attention" (`:81`). A visible client's focus clears the attention and
leaves the terminal idle (`:83-85`).

**Installation is opt-in and polite.** "Installing hooks edits the user's real agent config files, so it is
opt-in" (`:87-90`); the setting reads "Get notifications and status from terminal agents. This installs hooks
in your agent config files." (`:91-93`); toggling "installs on enable and removes Paseo's marker-matched hooks
on disable" (`:93-95`). Claude hooks go to `~/.claude/settings.json`, Codex's to `~/.codex/hooks.json`, OpenCode
to a plugin file (`:99-103`). "Installation is marker-based/idempotent … Paseo preserves user hooks, removes
only its own marker-matched command hooks" (`:105`). The shell gets `PASEO_TERMINAL_ID`, `PASEO_ACTIVITY_TOKEN`,
`PASEO_TERMINAL_ACTIVITY_URL`, `PASEO_HOOK_CLI` (`:41-46`) and the installed command stays portable:
`[ -n "$PASEO_TERMINAL_ID" ] && "${PASEO_HOOK_CLI:-paseo}" hooks claude <event>` (`:109-113`). "If config
installation fails, daemon startup and terminal spawn continue without terminal activity hooks" (`:123`).

## 2. The detour — Herdr already did this, and took it out

The owner's Herdr has the same architecture, older: an **integrations registry** of 18 agents
(`herdr integration install pi|claude|codex|opencode|…`, measured on 0.9.5), each installing a managed file
("installed by herdr; managed by herdr; reinstalling or updating the integration overwrites this file") that
calls the core over its socket with `HERDR_ENV`, `HERDR_SOCKET_PATH`, `HERDR_PANE_ID`
(`~/.pi/agent/extensions/herdr-agent-state.ts:1-17`).

- The sink is a first-class API: `pane.report_agent { pane_id, source, agent, state: idle | working | blocked |
  unknown, message?, seq?, agent_session_id?, agent_session_path? }`
  (`my-herdr/source-refs/herdr/src/api/schema/panes.rs:315-330`, `PaneAgentState` `src/api/schema/common.rs:135-140`).
  A report becomes the pane's **hook authority** (`src/terminal/state.rs`, `set_hook_authority_at`: suppression,
  stale-session matching, a conflict with the detected agent label → ignored), and the public status is
  `idle` → **`done` when unseen**, `idle` once seen (`src/app/api_helpers.rs:91-101`).
- **Pi** reports state in-process: `agent_start → working`, `agent_settled → idle`, a `herdr:blocked` event →
  `blocked` **with the message**, and the session path (`~/.pi/agent/extensions/herdr-agent-state.ts:57, 122,
  134-137, 193-198, 211, 229-253`).
- **Claude and Codex did, and do not now.** `src/integration/mod.rs:88-165` lists
  `COPILOT|DEVIN|DROID|QODERCLI_REMOVED_LIFECYCLE_HOOK_EVENTS` — `UserPromptSubmit → working`, `PreToolUse →
  working`, `PostToolUse → working`, `PermissionRequest → blocked`, `Stop → idle`, `SessionEnd → release` — the
  events an uninstaller must strip from configs written by older versions. The Claude asset explains one reason
  it had to go: "`SubagentStop` … Claude recap/away-summary can emit it after the main turn has already stopped.
  Never let it revive an idle pane" (`src/integration/assets/claude/herdr-agent-state.sh:55-59`).
- Measured on this machine (2026-12-16): `herdr integration status` — **pi v9, claude v11, opencode v13,
  antigravity-cli v4 installed; codex not installed**. `~/.claude/settings.json` carries **one** hook:
  `SessionStart` → `herdr-agent-state.sh session` (a session report, no state). `~/.codex/hooks.json` exists and
  is empty of herdr hooks.

So Paseo's mapping is not new to Herdr; what differs is **cost**: Pi's events are in-process, Claude's and
Codex's spawn a shell per event, and the per-tool-call events (`PreToolUse`, `PostToolUse`) pay that on every
tool. What remains worth taking is the **per-turn** subset and the **message** (S7), measured first.

## 3. The agent lifecycle — Paseo

States `initializing → idle → running → idle (or error → closed)`; "`closed` is the persisted, resumable state
for an agent record that has no live provider runtime" (`paseo/docs/agent-lifecycle.md:5-12`). Restart recovery
is **off by default**: "Only agents recorded as running qualify"; "This is best-effort continuation … there is
no recovery retry loop or exactly-once turn guarantee" (`:23-33`). An agent may be closed without being deleted:
"Closing releases its provider processes … while retaining its Paseo identity, persistence handle, timeline,
workspace, labels, title, usage, attention, timestamps, and parent relationship" (`:38-41`); idle runtimes are
collected "after one hour without activity, checked once a minute" (`:49-51`). herdgate's panes belong to Herdr
and survive the bridge by construction (the server restart at 19:54 moved no pane), so recovery is not a
herdview subject; the words **closed ≠ deleted** and the **one-hour idle collection** are the take-aways for
the Agents plugin's closed workers.

## 4. Running indicators — Paseo

**The rule.** "A perpetual animation is handed to the platform's animation engine once and then left alone. It
does not go through React state, `requestAnimationFrame`, a timer per frame" (`paseo/docs/running-indicators.md:9-13`).
One hook, `useIndicatorMotion()`, answers for every indicator — `moving`, `held` ("nobody can see it, in a
retained panel that is not showing or in an app in the background. It runs nothing and keeps its place"),
`resting` (reduced motion) — and "Ask this hook; do not read reduced motion or visibility yourself" (`:17-24`).
"Animate only `transform` and `opacity`" (`:25`).

**The waiting mark.** An agent with no turn running and `waitingOn > 0` shows the mark instead of the ring;
`waitingOn` "is one number per agent … the workspace descriptor carries the sum and the sidebar reads it from
there, never from agent lists" (`:30-33`). The mark: "one 10 px circle stroked with eight equal dashes and gaps
… no centre dot and does not move, so it needs none of the machinery above" — "The frame and its knockout stay
the running ring's size so a row never changes height when the state changes" (`:33-37`). "Heartbeats are not
waiting: they recur until someone stops them, so they never add to `waitingOn`" — their own muted count
(`:47-48`).

**Hidden panels.** "A phone's sidebar slides into view before its panel counts as showing: the panel's active
signal changes when the slide settles, never during it" (`:55-57`); a held indicator "stays bound to its clock
and stops running it" (`:60-70`); "Web does not do this: a held indicator on web cancels its loop and draws its
resting frame" (`:72-73`).

## 5. Timeline sync — Paseo

Two paths — a live stream for immediacy and "authoritative history … for correctness. This always returns full
projected timeline items, never lifecycle deltas" (`paseo/docs/timeline-sync.md:3-6`). The invariant: "A
continuously subscribed client applies every committed row in order. Opening or resuming an agent establishes
the daemon's current tail in one complete-turn request, with older history reachable through backward
pagination" (`:12-15`).

**Bounds.** "Every item is bounded before it enters either delivery path" — tool calls 64 KiB, other items
256 KiB; over budget "the largest strings are cut to a shared length with a `…[truncated 12.3 MB]` marker …
Strings up to 1 KiB stay whole, so ids and paths survive … Limiting an item twice gives the same item" (`:18-23`).

**Presence is not delivery.** "Heartbeat is used for notification routing. It must not be used as a correctness
gate for `agent_stream` delivery" (`:73-83`).

**Gaps.** Catch-up is paged and "Bounded does not mean partial": the app pages `after` its cursor until
`hasNewer: false` (`:84-92`). A row that arrives into an empty chat without being seq 1 "means the chat missed
the rows before it" — dropped, recovered from seq 0 (`:94-97`).

**Retries.** "A failed catch-up or subscription reconcile retries on its own, doubling from 1s to a 30s ceiling.
A fixed 1s retry turned a persistent daemon-side refusal … into a request and a log line every second on an
idle app. The delay resets on success, reconnect, delivery-mode change, and visibility change" (`:126-130`).
The user's retry "is a fallible user action and owns its pending state: `retrying` is a status the sync model
publishes, not a React boolean" (`:131-134`).

**Pages.** Opening fetches "the latest available turns with a soft target of 40 projected items" (`:109-110`);
"An underfilled viewport loads older history until it fills or history is exhausted. Further history is
user-driven" (`:123-125`); reaching the history-start threshold "loads one older page and preserves the visible
content anchor. Cursor progress does not trigger another page" (`:136-138`).

## 6. Mobile panels — Paseo

"Compact layouts have three mutually exclusive destinations … They are one interaction, not two independent
drawers" (`paseo/docs/mobile-panels.md:3-9`). The durable intent is `{ target, revision }`; "Every semantic
target change increments `revision`. Repeating the current target is idempotent"; "Compact panel selection is
not persisted; a cold start begins at `agent`" (`:21-28`). When the viewport changes the provider "synchronously
cancels any in-flight animation or swipe and snaps straight to `effectiveOverlay` with zero bounce" (`:43-45`).
One normalized position (`-1` left, `0` center, `1` right) drives both transforms and both backdrop opacities:
"This makes these invalid states unrepresentable: a panel and its backdrop disagreeing; left and right drawers
both claiming to be open; … Do not add another panel translate shared value, backdrop shared value, or width
synchronization effect" (`:71-88`). The panel's active signal "changes after the slide settles", and "use the
retained-panel active signal to stop timers, polling, and other genuine background work" (`:164-180`).

## 7. Orca's small resilience kit

- **Update offer.** `AGENT_CLI_UPDATE_CARD_INTERVAL_MS = 24 h`; "a card per release would be a daily nag"; the
  offer key is `hostKey ⏎ agent ⏎ latestVersion` and "only a version outside these brings the card back"
  (`orca/src/renderer/src/components/agent-cli-update/agent-cli-update-card-offer.ts:3-10, 37-40`); dismissal
  memory syncs across windows (`:75-82`).
- **Command failed.** A retry's reason "replaces the body line and hides the error details" and is stamped "so
  identical errors still read as new" (`components/agent-command-failure/AgentCommandFailedDialog.tsx:27-31`);
  "Announce the reason, or the label and first error line; never the full output" (`:107`); copy goes through
  the clipboard API that works inside dialogs (`:115`).
- **Quick commands.** A draft is `{ label: "", appendEnter: true }` with an action of `terminal-command` or
  `agent-prompt` (`components/terminal-quick-commands/terminal-quick-command-dialog-draft.ts:12-24`); memory
  keeps the last agent and prompt (`:26-48`).
- **Crash report.** "Copy diagnostics" calls the latest-diagnostics copy and, on failure, replaces the toast
  with "a sticky recovery action without raw IPC details" (`components/crash-report/use-crash-report-copy.ts:43-61`).
