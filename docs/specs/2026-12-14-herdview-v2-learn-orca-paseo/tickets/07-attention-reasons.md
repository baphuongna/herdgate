# 07 — Attention: waiting / finished / bell, cleared by viewing, mute per machine or space

**Status:** needs-triage. **Wave:** 3. **Blocked by:** –. **Blocks:** 08, 10.

From Orca's attention model: reasons (`orca/src/renderer/src/attention/agent-attention-contract.ts:4-6`:
`agent-completion`, `terminal-bell`, `manual-mark-unread`), a surface adapter that knows **whether this
exact pane is the one the user is looking at** (`isSurfaceViewed`, `:59`) and whether a workspace is **muted**
(`:65`); a policy where a dispatched worker's news never reaches the person (`agent-attention-policy.ts:15`,
refused at `:74`); auto-ack by presence; a count with a lineage (`attention/unread/`). Spec:
[04-spec.md §1, §3.2, §5, §6](../04-spec.md). Decision L5.

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- A pane "waits" when `terminal.status.state === "blocked"` (`lib/client/roster.ts:79`); the states are
  `working | idle | blocked | done | unknown` (`lib/model.ts:13`). `useBoardRows` builds `waiting` from
  `waitingKeys` (`components/agents/useBoardRows.ts:123`).
- The sidebar's "Needs you · N" is hidden when nothing waits (`components/shell/ShellSidebar.tsx:98-101`);
  the tree's rows have a status dot and a waiting age pill; Needs you lists the waiting cards, then
  "Running · N" (`components/agents/NeedsYouScreen.tsx:1-17`); the header shows "Waiting for you · age" for the
  selected pane (`components/workbench/WorkbenchHeader.tsx:50-62`); the phone drawer button carries the count.
- **An agent that finished while the user was elsewhere leaves no trace anywhere** (`grep -rn 'finished\|bell'
  src/lib/model.ts src/lib/client/roster.ts src/components/agents/useBoardRows.ts` → nothing). The user has to
  remember which panes were working.
- Explorer prefs show the pattern for per-row durable choices (`components/explorer/useExplorerPrefs.ts:10-41`).

## Target

1. `lib/client/attention.ts` (pure, [04-spec §3.2](../04-spec.md)): `AttentionReason`, `AttentionMark`,
   `nextMark(prev, prevStatus, status, viewed, now)`, `reasonOf(mark, muted, viewed)`.
   - `waiting` ← `blocked` (unchanged meaning).
   - `finished` ← `working` → `done` or `idle` while the pane is not on screen. On screen = the pane is the
     selected pane of the visible workbench for ≥ 2 s (a timer reset on each selection change), or its Needs
     you / Chat view is open.
   - `bell` ← reserved: Herdr 0.9.5 sends no bell event on `agent.list`; the reason exists so a later Herdr
     can fill it without a model change. Shown nowhere until then.
   - A worker's `return` to its parent marks nothing on the parent (the Agents plugin's `return.mjs` path): the
     parent's transcript shows the result. The worker pane itself gets `finished` like any pane.
2. **Store**: marks live beside `useBoardRows` (`attention: ReadonlyMap<paneKey, AttentionMark>`), derived from
   the status stream; `attention.seen.<paneKey>` persists the last viewed state so a reload does not re-mark.
3. **Mute**: `attention.mutedMachines`, `attention.mutedSpaces` ([04-spec §1](../04-spec.md)); the tree's row
   menu gets "Mute {machine}" / "Mute {space}" (and Unmute); muted suppresses `finished` (and `bell` later),
   **never** `waiting`. A muted row shows a small `bell-off` icon at the same rail as the status dot.
4. **Surfaces**:
   - Sidebar: "Needs you · N" counts `waiting`; a second header "Finished · N" (same style, quieter tone) lists
     nothing itself — it opens Needs you. The tree row gets a dot in the `finished` tone; the dot clears when the
     pane is opened.
   - Needs you: "Finished" cards under "Running": agent mark, pane title, host › space, *finished 3m ago*, the
     last assistant line (from `transcript.read` when the pane has a session; otherwise just the state).
   - Header: the waiting pill stays; the count popover (ticket 08's `PageFrame` header action) lists who waits
     **and** who finished.
   - Phone: the drawer badge = waiting + finished (muted excluded).
5. `data-testid`: `needs.finished`, `needs.finishedCard`, `attention.muteMachine`, `attention.muteSpace`,
   `attention.muteUnmute` (the row-menu item), `attention.finishedDot` on the tree row.

## Rules it must keep

- Nothing is invented (L5): `finished` is derived from statuses Herdr sent; the card's "last line" comes from
  the transcript adapter, or is omitted.
- L10 copy: "Finished 3m ago" (a fact), never "Done!" (a claim about the work).
- Polling cost: no new RPC; the marks come from the status stream the sidebar already reads.
- The 46 suites: the sidebar's "Needs you" step must still find `waiting`; the new section is additive.

## Acceptance

- [ ] `test/attention.test.ts`: the transitions (working → done while not viewed → `finished`; while viewed →
      no mark; blocked → `waiting`; any → working → mark cleared); mute suppresses `finished` not `waiting`;
      `seen` persisted → no re-mark after a reload; a `return` event marks nothing on the parent (Agents
      fixture).
- [ ] `shell` suite, new steps: a fixture pane goes working → done while another pane is selected → the
      sidebar shows "Finished · 1", the row has the dot; open the pane → the dot is gone and the count is 0;
      mute the machine → the count drops and `waiting` on another pane of that machine still shows.
- [ ] `agents` suite stays green (the worker path).
- [ ] Shots at 1440 and 390, dark / light: sidebar with both headers, Needs you with a finished card, the row
      menu with Mute; eye-checked.
- [ ] `npm test` green; kit-usage PASSED.

## Open

- Whether "finished" should also trigger the notification sound / toast the Alerts section controls — not in
  this ticket; it is one `useNotifier` call once the owner wants it.
