# 07 — Attention: waiting / finished / bell, cleared by viewing, mute per machine or space

**Status:** ready-for-human: built on branch (`386d35df` on `herdview-v2-learn`), not merged, not deployed; the owner
leaves a pane that is working for another pane, waits for it to end, and sees "Finished · N" under "Needs you" with
a green dot on its row; opens the pane and the dot goes; opens "⋯" on a row for "Mute {machine}" / "Mute {space}".
**Wave:** 3. **Blocked by:** –. **Blocks:** 08, 10.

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

- [x] `test/attention.test.ts` (11): the transitions (working → done / idle off screen → `finished`; on screen →
      nothing; blocked → `waiting`, kept, on screen or not; any → working → cleared; `unknown` / null keeps the
      mark and the store keeps the last informative status, so working → unknown → done is still the edge; a wait
      that ends marks nothing); a mute hides `finished` not `waiting`; presence hides everything but a wait; the
      store: the same statuses again → the same snapshot object, nobody told; the 2 s stay (the timer resets on a
      change, cancelled on leaving), the chat view at once; `acknowledge`; `seen` covers a finish another tab
      showed and never creates one (a reload re-marks nothing); the worker sequence (parent blocked, worker
      working → done, the parent's own turn later) — the return marks nothing on the parent.
- [x] `shell` suite, learn-07 steps: the fixture's codex (`w1:p2`) goes working → done on a reconnect while p1 is
      selected → "Finished · 1" under the Needs you block, the green dot on its row, the Needs-you count unchanged;
      the header opens Needs you by a client navigation → "FINISHED · 1 While you were away", one card "codex · tests
      · Finished 1s ago · Unit tests passed", p2 gone from the quiet Done lane, no Running row; opening the card
      clears the finish (header and dot gone, the pane open); a second finish, "Mute Local host" from p1's row menu →
      the header gone, the Needs-you count unchanged, the bell on both rows; "Unmute Local host" → back; "Mute
      herdgate" is offered too; the fixture restored (codex working). Phone: the drawer badge 2 → 3, the drawer's
      "Finished · 1", back to 2.
- [x] `s4-agents`, `explorer` (8 ok), `shell-contrast` green on the same build (the worker path and the row menu).
- [x] Shots in `07-shots/`: the sidebar with both headers at 1440 dark and light, Needs you with the finished card,
      the row menu with the two Mute items, the phone drawer with "Finished · 1" — eye-checked.
- [x] `npm test` 1528 / 0 fail / 1 skipped; kit-usage exit 0 (Workbench 8 143 / 8 250).

## Open

- Whether "finished" should also trigger the notification sound / toast the Alerts section controls — not in
  this ticket; it is one `useNotifier` call once the owner wants it.
- "Its Needs you view is open" is read as presence on the cards: leaving the Needs you page after a 2 s stay
  acknowledges the finished cards it showed (the marks go; the waits stay). Opening the pane does the same after the
  2 s stay, its Chat view at once. A visit shorter than 2 s acknowledges nothing.
- Marks live in memory: a reload drops them, by design — a finish is only ever an edge this page observed, and
  the `seen` records only cover a mark, never make one. So "a reload does not re-mark" holds because nothing is
  re-marked; the records matter across tabs (another tab that saw the pane clears this tab's mark).
- The header's count popover that lists who waits and who finished is ticket 08's `PageFrame` action; the waiting
  pill is unchanged.
- Testids: no `needs` group exists, so the header is `shell.needsFinished` and the lane `agents.finishedSection` /
  `finishedHeader` / `finishedCard` / `finishedLine`; the rail is `attention.finishedDot` and the items
  `attention.muteMachine` / `attention.muteSpace`, each with `data-muted` — a separate `attention.muteUnmute` would
  be the same item twice.
- Mute scope: a machine is the tree's node id (a host, or an hc machine, already scoped by host) and a space is
  `${hostId}|${workspaceId}`; the store places each pane through `buildMachineNodes`, the same map the sidebar draws,
  so the row menu and the store cannot disagree. A saved host's rows (not connected) offer no mute.
- Needs you draws the Finished cards under the All and Done filters; a marked pane leaves the quiet Done lane while
  marked (it is news, not state) and returns to it when seen. The Done lane's word is "Finished" too
  (`pane.lane.done`, kit-first ticket 21): two "Finished" headers one above the other — the hint tells them apart
  now; renaming the lane word is a follow-up.
- The card's line: the last assistant text (one `transcript.read` of the last 24 entries, once per card and state,
  nothing polled, nothing on a read-only scope); without a session file the status's own message, else "Idle"; a
  done pane says nothing more.
- The bell-off icon is a local `HugeIcon` (`src/ui/attention/icons.ts`): the forked set has no bell.
- Harness laws added: a status changes only on a reconnect (`app.dropConnections()`), and the next flip waits for
  a positive sign that the previous one landed (the row says "working") — the dot's absence proves nothing; Firefox
  logs "The connection to ws://… was interrupted while the page was loading" for a socket the suite cut, filtered in
  the suite's page-error check; each reconnect re-attaches the pane, so the terminal is waited for again.
- Not measured: the cost of one `buildMachineNodes` per host state change besides the sidebar's own, on a large
  fleet; the `seen` prune (200 records) under load.

## Comments

- 2026-12-14 — **closed by the parent Pi**. Commit `386d35df` on `herdview-v2-learn`. Measured: the header
  "Finished · 1" 36 px tall with a 6 px dot; the row's dot beside the agent mark; Needs you's lane header
  "FINISHED · 1 While you were away" and the card "codex · tests / Finished 1s ago / Unit tests passed" (no
  session file for the pane: the status's message); after the card's click the header and dot are gone within the
  2 s stay; "Mute Local host" hides the finish while "Needs you · 2" stays; the bell on both rows of the machine;
  "Unmute Local host" restores; the phone badge 2 → 3 → 2. Commands and results: `npm run typecheck` clean;
  `npm run typecheck:test` 75 = base; `npm test` 1528 / 0 fail / 1 skipped; `node scripts/kit-usage.mjs` exit 0;
  suites `shell` (17 ok), `s4-agents`, `explorer` (8 ok), `shell-contrast` green on build
  `2X36dJq4gTq8KSMGXs9Nw`; 0 shared 8-word runs against the orca/paseo docs.
- 2026-12-14 — **full verify at `c5bbce98` with `--real`** (`node scripts/verify.mjs --out /tmp/hv-learn-01-07-full
  --real`, 438 s, report sha256:7b9e448ed5522f394a3d887a1ed66dca40b162328fd4c3d1f6eea0d5a84eb0bd): **PASS — 43 pass, 0 fail,
  0 timeout, 0 refused, 0 skipped**; every suite, the four real-fixture ones included (terminal-real 34 s,
  terminal-native 17 s, insights-real 6 s, terminal-pi 8 s); `s6c-machines` 11 s (the learn-05 run's launch hiccup
  did not recur). This is the merge candidate for tickets 01–07; merge, push and deploy await the owner's word.
