# herdview v2: the state of a pane, the sync of a chat, the motion of a mark, the layers of a phone

**Owner's request, 2026-12-16:** *"đào sâu hơn nữa"* — a fourth pass over the two references, deeper than
[pass 3](../2026-12-16-herdview-v2-learn-orca-paseo-3/README.md). Pass 3 took the surfaces herdview did not
have (push, ports, search). This pass reads the **laws under the surfaces herdview already has** — how Paseo
knows a pane is working and shows it, how its chat stays in step, how a phone's panels are one interaction —
and measures herdview's own answers beside them. One detour was forced by a measurement: Paseo's hook-reported
status led to herdgate's own Herdr, which **tried the same hooks and removed them** (01-learn §2).

Commits read: `paseo` `24ca04fa4`, `orca` `f97c5b1dac3` (both pulled 2026-12-16), `my-herdr/source-refs/herdr`
`9450b16` (0.7.4 source) beside the **live** `herdr 0.9.5` on this machine, measured through its own commands.

## How to read this spec

| File | What it holds |
|---|---|
| [01-learn.md](01-learn.md) | Terminal activity by hooks and by transitions; the agent lifecycle; running indicators and the waiting mark; the timeline's invariants (bounds, presence, gaps, retries); mobile panels as one interaction; Orca's update offer, command-failure dialog, quick commands, crash-report copy — cited at `paseo/<path>:<line>`, `orca/<path>:<line>`, `my-herdr/.../herdr/<path>:<line>` |
| [02-gap-analysis.md](02-gap-analysis.md) | herdview v2 and this machine today, measured at `975a9ce9` and by `herdr integration status`, beside each learning |
| [03-spec.md](03-spec.md) | The contracts the tickets share: the sync law, the motion hook, the layer stack, the hook mapping and its install, quick commands' model, the update offer's cadence, i18n/testids, tests |
| `tickets/` | One file per ticket, numbered from `01` |
| [04-plan.md](04-plan.md) | **The implementation plan for both specs** (pass 3 + pass 4): ten tickets in four waves over six rounds, two deploy checkpoints, the owner's live checks, risks — written 2026-12-16 after the owner set O15 aside |

Decisions here are **S**-numbered. The K-, L-, Q- and N-series stay in force.

## Decisions

| # | Decision |
|---|---|
| **S1** | **A chat read that fails backs off.** Today a failed poll keeps the 4-second cadence for as long as the last entry says a tool runs (`herdview_v2/src/components/workbench/use-transcript.ts:119-138`). Adopted: retries double from 1 s to a 30 s ceiling and reset on success, reconnect and visibility; the user's own retry owns its pending state (`paseo/docs/timeline-sync.md:101-118`). |
| **S2** | **Bounds keep small strings whole.** An entry is cut so that strings up to 1 KiB survive (ids, paths), the cut falls on a line boundary when it can, and cutting twice gives the same entry (`paseo/docs/timeline-sync.md:9-17`). Today `clip` cuts at the 4 000th character (`herdview_v2/src/lib/protocol/transcript-parse.ts:16, 41-46`). |
| **S3** | **Presence is not delivery.** The heartbeat of pass 3 routes notifications; it never gates a transcript read or an event (`paseo/docs/timeline-sync.md:73-83`). |
| **S4** | **One motion hook; a mark never changes a row.** `useIndicatorMotion()` answers `moving | held | resting` for every animated mark; only `transform` and `opacity` animate; a hidden document or a closed panel **holds** (`paseo/docs/running-indicators.md:9-25, 55-73`). The waiting mark is a static dashed ring drawn in the running ring's frame, so a tree row never changes height when the state changes (`:33-37`). |
| **S5** | **Waiting is counted in one place, and heartbeats are not waiting.** The count the tree and Needs you show comes from the attention store, never from a list the row recomputes; a loop's recurring run is never "waiting" — its cycles stay on its LoopStatusCard (`paseo/docs/running-indicators.md:30-48`). |
| **S6** | **A phone's layers are one interaction.** One durable selection `{ target, revision }` names which layer is open — drawer, right panel, chat sheet, pane menu, palette, New — so two layers open at once becomes unrepresentable; the back key pops the top; a resize snaps to the settled target with no animation (`paseo/docs/mobile-panels.md:1-15, 71-88`). Measure first whether the invalid state is reachable today. |
| **S7** | **Status from the agent is opt-in, cheap, and measured against the screen before it ships.** Paseo reports `working / needs-input / idle` from hooks installed into the agent's own config (`paseo/docs/terminal-activity.md:39-66, 87-105`); Herdr **had** those hooks and lists them as removed (`my-herdr/.../src/integration/mod.rs:88-165`). What is taken: the mapping for the **per-turn** events only (`UserPromptSubmit → working`, `Stop → idle`, `Notification`/`PermissionRequest → blocked` **with the message**), never the per-tool-call events; installed only on the owner's word (O15); judged against `detect` on a real week before the screen yields. |
| **S8** | **A quick command is typed, never silent.** A saved command is sent to the pane as typed with `appendEnter` on by default, or as a prompt to a named agent in a new pane (`orca/src/renderer/src/components/terminal-quick-commands/terminal-quick-command-dialog-draft.ts:12-24`). |
| **S9** | **An update is offered at most once a day per agent and remembered per version.** "Claude Code and Codex ship several times a week; a card per release would be a daily nag" (`orca/src/renderer/src/components/agent-cli-update/agent-cli-update-card-offer.ts:3-10`). |

## Tickets

| # | Ticket | Wave | Blocked by |
|---|---|---|---|
| 01 | [Chat sync law: backoff on failure, bounds that keep small strings whole, a first page that fills](tickets/01-chat-sync-law.md) | 1 | – |
| 02 | [Running indicators: one motion hook, held when hidden, the waiting mark in the running ring's frame](tickets/02-running-indicators.md) | 1 | – |
| 03 | [Phone layers: one position — measure, then make two-open unrepresentable](tickets/03-phone-layers-one-position.md) | 2 | – |
| 04 | [Status from the agent: per-turn hooks for Claude and Codex into Herdr's `pane.report_agent`, measured against the screen](tickets/04-status-from-the-agent.md) | — | **Deferred by the owner, 2026-12-16 (O15: "để tạm bỏ qua trước")** — not in [the plan](04-plan.md) |
| 05 | [Quick commands: saved commands per machine, typed on tap](tickets/05-quick-commands.md) | 3 | 01 (a command's Enter) |
| 06 | [Agent CLI update offer once a day; "Copy diagnostics" in the dialog](tickets/06-cli-update-offer-diagnostics-copy.md) | 3 | O16 |

A maintenance item outside the tickets: the vendored hc types are from **0.1.18** (`herdview_v2/adapter/hc/hc-api.generated.ts:4`)
while the live core is **0.9.5** — `pane.report_agent` is in the binary and not in the types. Regenerate
(`bun run generate:types`) as its own commit before ticket 04.

## Open decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| **O15** | Should Claude and Codex report their state to Herdr again — per-turn hooks only, with the blocked message — or stay on screen detection? Herdr removed its lifecycle hooks (`mod.rs:88-165`); the installed Claude integration (v11) keeps only `SessionStart`. | **Measure first (ticket 04 round 1):** run the per-turn hooks on this machine for a week beside `detect` and compare. Ship only where the screen is wrong. |
| **O16** | An "update available" offer for the agents' CLIs (claude, codex, pi) on the machine page, once a day, remembered per version? | **Yes, small.** The owner updates CLIs by hand today; one line on the machine page with "Update" that opens a pane running the agent's own updater is enough. |
| **O17** | Quick commands on the phone's key bar: a "Quick" row with the machine's saved commands, or keep the key chips only? | **Add the row, collapsed by default.** On a phone there is no keyboard for `npm test`; one tap should do it. |
| — | `herdr integration install codex` on this machine — Codex has no session hook installed today (`herdr integration status`: "codex: not installed"), so the chat view cannot know a Codex pane's session file from a hook. | The owner's call; it is Herdr's own installer, one command. |
