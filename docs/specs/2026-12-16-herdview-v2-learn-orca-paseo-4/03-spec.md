# 03 — Spec: the contracts the tickets share

Measured at `975a9ce9`. Paths relative to `herdview_v2/` unless they start with `plugin/`, `~/` or `my-herdr/`.

## 1. The sync law (ticket 01)

- **Backoff**, `src/lib/client/read-backoff.ts` (pure): `next(prev: number | null): number` — `1 000, 2 000, 4 000,
  … 30 000` ms, capped; `reset()` on success, on `online` becoming true, on `document.visibilityState`
  turning `visible`. Applied in `use-transcript.ts` to the poll after a failure: the interval that today runs
  while the last entry is a running tool (`:133-139`) becomes a timeout chain; a failure schedules the next
  try at `next()`, a success at `RUNNING_POLL_MS`. Words: "Retrying in 4 s" / "Thử lại sau 4 giây"; the count is
  shown in the status line only after the first failure.
- **The user's retry**: `phase` gains `retrying` (`"ready" | "loading" | "failed" | "unavailable" | "retrying"`);
  the Try again button owns it; a failed user retry returns to `failed` with the backoff continuing where it
  was (`paseo/docs/timeline-sync.md:131-134`).
- **Bounds**, `src/lib/protocol/transcript-parse.ts` `clip(text)`: keep the 4 000-character budget; end at the
  last `\n` within the final 10 % when there is one; never cut inside a token of ≤ 1 024 characters that starts
  before the cut (a token = a run without whitespace) — the cut moves before that token; `clip(clip(x)) ===
  clip(x)`. The marker stays `truncated: true`.
- **Underfilled first page**: after the first ready page, if the column's scroll height is below its client
  height × 1.2 and `truncated`, call `loadEarlier()` once; further pages stay user-driven (learn-06's 96 px
  rule). Measured in the suite with a fixture whose tail is one entry.
- **Presence** (S3): written into pass 3's ticket 03 — the heartbeat is never a condition of a read.

## 2. The motion hook and the waiting mark (ticket 02)

- `src/ui/motion/use-indicator-motion.ts`: `useIndicatorMotion(showing = true): "moving" | "held" | "resting"`.
  `resting` when `matchMedia("(prefers-reduced-motion: reduce)")`; `held` when `document.visibilityState !==
  "visible"` or `!showing`; else `moving`. One listener per document (a module store), `useSyncExternalStore`.
- Consumers set `data-motion` on the mark; CSS animates only `[data-motion="moving"]`, and only `transform` and
  `opacity`. The five `animate-pulse` uses (`grep -rn 'animate-pulse' src`) move to the hook or become static.
  Reduced-motion handling in the four files that read it today collapses into the hook.
- **The waiting mark**: `AgentMark` gains `tone === "waiting"` → an 8-dash ring (`<svg>` 10 px, `stroke-dasharray`
  computed from the radius, no centre dot, no animation) inside the same box as the running mark, so the row's
  height never changes. **The counts**: the tree row reads `waitingCount`/`finishedCount` from the attention
  store (`src/lib/client/attention-store.ts:76-85`); `ShellSidebar.tsx:283`'s own tally is removed.
- `showing` for a layer = the suite's `isOpen` law (the aside is mounted but `inert` and off-screen → not
  showing); the app-shell drawer passes it to the tree.

## 3. The layer stack (ticket 03)

- Round 1 is a measurement: a Firefox harness probe at 390 × 844 opens the drawer, then the palette, then the
  chat sheet, then the pane menu; after each step it lists every layer that is open (`inert` false + rect inside
  the frame). The ticket continues only if two can be open at once or a resize leaves one half-way.
- Round 2 (if needed): `src/lib/client/layer-stack.ts` (pure) — `{ target: LayerTarget | null, revision: number }`
  with `open(target)`, `close()`, `back()`; every semantic change bumps `revision`; repeating the current target
  is a no-op; `back()` closes the top (the existing `useBackLayer` registrations become the stack's members).
  Not persisted (a cold start has no layer, as today). On a breakpoint change the open layer snaps to its
  settled position (no transition), as the shell already does for the right panel at 900 px.
- `LayerTarget` = `"drawer" | "right-panel" | "chat-sheet" | "pane-menu" | "palette" | "new" | "reading" |
  "two-hosts" | "settings"`.

## 4. Status from the agent (ticket 04)

- **The mapping** (per-turn only, S7):

| Agent | Event | Report |
|---|---|---|
| Claude | `UserPromptSubmit` | `pane.report_agent { state: working }` |
| Claude | `Stop`, `StopFailure` | `state: idle` |
| Claude | `SessionEnd` | `state: idle` (never `release` — the pane may start again) |
| Claude | `Notification` whose `notification_type` is `permission_prompt` or `idle_prompt` (or whose message asks a question) | `state: blocked, message: <the hook's message>` |
| Codex | `UserPromptSubmit` | `state: working` |
| Codex | `Stop` | `state: idle` |
| Codex | `PermissionRequest` | `state: blocked, message: <the request's title/description>` |

  A `SubagentStop` report is dropped ("Never let it revive an idle pane", `assets/claude/herdr-agent-state.sh:55-59`).
  A Ctrl-C/Escape while working keeps the core's own clearing (no `finished` attention) — measured in round 1.
- **Where it installs** — the owner decides (O15): (a) Herdr's integrations (`my-herdr/src/integration/assets/
  {claude,codex}/herdr-agent-state.sh` + `mod.rs` event lists), which already own `~/.claude/settings.json`'s
  herdr hooks and `~/.codex/herdr-agent-state.sh`; or (b) a `herdgate hooks install claude|codex` command that
  writes **marker-matched** hooks beside Herdr's (Paseo's rule: preserve the user's, remove only its own) and
  calls the core's socket with the pane's `HERDR_*` env. Either way: opt-in, idempotent, removable, and the
  Settings row says what it touches in words ("Installs hooks in Claude's and Codex's config files on this
  machine").
- **Round 1 measures** before any install: on this machine, for one week, a `herdgate hooks` dry run (or
  Herdr's integration with the events enabled) logs every hook edge with a timestamp beside the screen's
  `terminal.status.state` edges from the events stream (`adapter/tui-backend.ts:53-60`); the comparison is a
  table: edges the screen missed, edges the hook got wrong, per agent. Ship per agent only where the screen is
  wrong more often than the hook.
- **The message** flows where Pi's already does: the waiting card's choices (`src/lib/client/prompt-choices.ts`)
  read `status.msg` when the agent gave one; the Needs you card shows the question in the agent's words.
- **Types first**: `adapter/hc/hc-api.generated.ts` regenerated from the live core (0.9.5) in its own commit;
  `pane.report_agent` typed, `PaneAgentState` in `src/lib/protocol/hv.ts`.

## 5. Quick commands (ticket 05)

- Model, `src/lib/protocol/quick-commands.ts`: `{ id, label, kind: "terminal-command" | "agent-prompt", text,
  appendEnter: boolean (default true), agent?: string, hostId }`; stored in prefs under `s9.quick.<hostId>`
  (≤ 24 per machine, text ≤ 2 000 chars); EN + VI labels are the owner's own text (no i18n).
- The key bar's "Quick" row (`src/components/workbench/QuickRow.tsx` beside the key bar, its rules under
  `src/ui/quick/`): on the phone its toggle is in the key row, the chips collapsed by default and, only while
  open, on a line under the keys — the bottom chrome stays one row at rest, as tall as v1's; a chip per
  command, "Edit…" opens a sheet with add / rename / delete / reorder; a tap sends `text` through the pane's
  input path — `appendEnter` adds `\r` — exactly as the terminal composer sends (the same `input-mode`
  guards, IME untouched); an `agent-prompt` command opens a pane with that agent (`NewDialog`'s agent target)
  and sends the prompt when the pane's agent is ready (the agent is Claude, Codex or Pi; queueing a prompt for a
  worker in the Agents queue is not built — ticket 07, amended 2026-12-18). Nothing runs without the tap; the row
  never sends on mount.
- Testids: `keybar.quick`, `keybar.quickRow`, `keybar.quickChip`, `keybar.quickEdit`.

## 6. The update offer and the diagnostics copy (ticket 06)

- Per machine, per agent of `claude | codex | pi`: `<cli> --version` (≤ 2 s) on the machine page's facts, beside
  the backends' versions; the latest version from `npm view <pkg> version` under `timeout 15` (≤ 1 call per
  agent per day, persisted `s9.update.<host>.<agent>` = `{ at, latest, dismissed[] }`); the offer shows when
  `latest !== installed` and `latest ∉ dismissed`, at most once per 24 h (`orca/.../agent-cli-update-card-offer.ts:3-10`).
- "Update" opens a pane on that machine running the agent's own updater, **typed** (`claude update`; `npm i -g
  @openai/codex@latest`; `pi sync` — the exact line per agent is a table in `src/lib/client/agent-cli.ts`,
  measured on this machine first), never silent.
- **Copy diagnostics**: `DiagnosticsDialog` gains a Copy button (the kit `Button`, ghost); the text is the same
  report the dialog shows; "Copied" / "Could not copy — select the text instead" in words.

## 7. i18n, testids

- i18n: `chat.retry.*` ("Retrying in {s}s", "Try again"), `chat.retry.failed` reasons unchanged; `motion.*`
  none (no words); `layers.*` none; `status.hooks.*` ("Get status from Claude and Codex", "Installs hooks in
  their config files on this machine", "Installed", "Not installed", "Remove"); `quick.*` ("Quick", "Edit quick
  commands", "Add a command", "Sends as typed"); `machines.cli.*` ("{agent} {version}", "Update available: {v}",
  "Update", "Not now", "Checking…"); `diagnostics.copy`, `diagnostics.copied`, `diagnostics.copyFailed`.
  EN + VI in the same commit (K7).
- Testids: `chat.retry`, `chat.retryButton`, `tree.waitingMark`, `settings.hooksRow`, `settings.hooksToggle`,
  `keybar.quick*` (§5), `machine.cliVersion`, `machine.cliUpdate`, `diagnostics.copy`.

## 8. Test plan

| Ticket | node:test | Firefox suite | Live at accept |
|---|---|---|---|
| 01 | `read-backoff.test.ts` (the ladder, the cap, the three resets), `transcript-clip.test.ts` (line boundary, the ≤ 1 KiB token, idempotent), `use-transcript` phase machine (`retrying`) | `chat-sync-firefox.mjs` — a fake session whose reads fail N times: the RPC count per 30 s is 1+2+4+8 (not 7); Try again posts `retrying`; an underfilled first page calls `loadEarlier` once | one real `transcript_unavailable` pane: the count of reads over a minute [Đ] |
| 02 | `use-indicator-motion.test.ts` (the three states from the media query, the document, `showing`); the store's counts are the row's | `indicators-firefox.mjs` — `data-motion` is `held` on a hidden document (the harness's `page.hidden`), `resting` under the reduced-motion preset; the waiting mark's box equals the running mark's box (same height) | — |
| 03 | `layer-stack.test.ts` (revision, idempotent repeat, back pops, snap) — round 2 only | `phone-layers-firefox.mjs` — the probe of §3 at 390 and 844 × 390; after round 2, "exactly one layer open" after every sequence | the owner's phone: Back always closes one layer |
| 04 | `hooks-mapping.test.ts` (the table, SubagentStop dropped, SessionEnd → idle), `hooks-install.test.ts` (marker-based, idempotent, preserves a foreign hook, removes only its own) — for (b) | — (the week of measurement is the evidence) | the comparison table of §4 over one week [Đ] |
| 05 | `quick-commands.test.ts` (the model, caps, prefs round trip) | `quick-commands-firefox.mjs` — a tap sends the text and `\r` when `appendEnter`; an `agent-prompt` command opens the agent pane | on the owner's phone: one tap runs `npm test` in a pane |
| 06 | `agent-cli.test.ts` (the version line per agent, the 24 h cadence, dismissed per version), `update-offer.test.ts` | `machine-cli-firefox.mjs` — a fixture with an update shows the offer once; "Not now" hides it for that version; Copy writes the report | — |

## 9. Not built here

Per-tool-call hooks (S7); daemon-side restart recovery; a live delta path; native panel worklets; a kill from
any list; a changelog surface (no source of truth yet).
