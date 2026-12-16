# 04 — Status from the agent: per-turn hooks for Claude and Codex into Herdr's `pane.report_agent`, measured against the screen

**Status:** needs-info — **deferred by the owner, 2026-12-16** (O15: *"để tạm bỏ qua trước"*); not scheduled in [04-plan.md](../04-plan.md). Reopen on the owner's word; round 1 (the week of measurement) is the first step when it reopens. **Wave:** –. **Blocked by:** O15. **Blocks:** –.

Spec: [03-spec §4, §7–§8](../03-spec.md). Decision: S7.

## Today, measured on this machine (2026-12-16) and at `975a9ce9`

- Pi reports its state to Herdr in-process (`~/.pi/agent/extensions/herdr-agent-state.ts:57, 134-137, 193-198,
  211, 243-253`); Claude's integration (v11) reports only the session (`~/.claude/settings.json`: one hook,
  `SessionStart`); Codex's is not installed (`herdr integration status`).
- The sink exists and is first-class: `pane.report_agent { …, state, message?, seq?, agent_session_path? }`
  (`my-herdr/source-refs/herdr/src/api/schema/panes.rs:315-330`), hook authority in `src/terminal/state.rs`,
  `done` = idle and unseen (`src/app/api_helpers.rs:91-101`).
- Herdr removed its per-tool-call lifecycle hooks (`src/integration/mod.rs:88-165`); the vendored hc types are
  0.1.18 (`herdview_v2/adapter/hc/hc-api.generated.ts:4`), the live core 0.9.5.
- herdview reads the state from the screen for Claude and Codex (`src/lib/client/roster.ts:75, 79`).

## Target

1. **Types first** (own commit): regenerate `hc-api.generated.ts` from the live core.
2. **Round 1 — measure, install nothing permanent.** Log every per-turn hook edge (UserPromptSubmit, Stop /
   SessionEnd, Notification / PermissionRequest) for one week beside the screen's `terminal.status.state` edges
   from the events stream (`adapter/tui-backend.ts:53-60`); the table per agent: edges the screen missed, edges
   the hook got wrong.
3. **Round 2 — per agent, only where the screen is wrong more often.** The mapping of [03-spec §4](../03-spec.md#4-status-from-the-agent-ticket-04):
   `UserPromptSubmit → working`, `Stop → idle`, `SessionEnd → idle` (never release), `Notification` /
   `PermissionRequest → blocked` **with the message**; `SubagentStop` dropped; Ctrl-C keeps the core's clearing.
   Installed by Herdr's integrations (a) or by `herdgate hooks install <agent>` (b) — O15; opt-in, marker-based,
   idempotent, removable; the Settings row says what it touches.
4. The message reaches the waiting card and Needs you (where Pi's already does).

## Tests

See [03-spec §8](../03-spec.md#8-test-plan); the week of measurement is the evidence for round 2.

## Acceptance

The comparison table [Đ]; the owner's word per agent; after install, a Claude permission prompt shows the agent's
own question on the card, and a Ctrl-C'd turn never shows "Finished".
