# 03 — "Jump to latest" pill with the count of new lines; the composer's surroundings as a fixture

**Status:** ready-for-human: built on branch (`c6edddc3` on `herdview-v2-learn`), not merged, not deployed; the owner opens Chat on a long pane, scrolls up and sees the pill, waits for a line to arrive and sees it count, clicks and lands on the last line. **Wave:** 1. **Blocked by:** 01 (done). **Blocks:** 04, 05.

From Orca's composer rule — *the composer never renders alone*; check the find bar, *Jump to latest*, the
question card that replaces the composer, queued messages, stacking order, shared edges, the narrowest width
(320 px) as well as 390 and 720, both themes, with a fixture shot before and after
(`orca/src/renderer/src/components/native-chat/composer/AGENTS.md:1-20`) — and Paseo's bottom anchor that
knows why it jumps (`paseo/packages/app/src/agent-stream/bottom-anchor-controller.ts:3-22`). Spec:
[04-spec.md §5, §6, §7](../04-spec.md).

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- `useFollowBottom` (`components/workbench/ChatTranscript.tsx:270-283`): sticks when the reader is < 48 px
  from the end; `jump()` scrolls to the end; `stuck()` reads the flag. **Nothing on screen says the view is
  detached or how much arrived** (`grep -rn 'jump-to-latest\|jumpToLatest\|scrollToBottom' src` → 0 files).
- The view re-runs `useEffect(() => scrollTop = scrollHeight, [dep])` only while stuck (`:273-276`), so a
  detached reader is not yanked — good; but a new entry while detached is invisible.
- The composer's neighbours today: the waiting-question card (`WorkbenchChatView.tsx:239-254`), the
  sent-from-here log, the peek panel (`:308-310`), the tools bar (`:328`), the input (`:384`), the send button
  (`:405`). No fixture draws them together.

## Target

1. **Pill**: above the composer, centred, when `!stuck()`: "↓ Jump to latest" when nothing new arrived, "↓ N
   new lines" otherwise (N = entries that arrived since the reader detached; reset on jump). Click → `jump()`
   (and the count resets). Keyboard: the pill is a `button` with `aria-live="polite"` on the count. It is a
   kit `badge` on a `button` surface, 28 px, with `shadow-floating` (Orca's third elevation — only here).
2. **Count model** (pure, `components/workbench/use-follow-bottom.ts` split out of `ChatTranscript.tsx`):
   `newSinceDetach` increments on each `version` change while detached; the pill appears only when ≥ 1.
3. **Fixture**: `src/app/base/_ui/sample-props.ts` gets a `composerSurroundings` sample; a
   `ComposerSurroundings` preview on `/base/_ui` draws, from top: the waiting card, the sent log (3 lines),
   the peek panel, the pill (state: "3 new lines"), the tools bar, the input (2 lines of text in agent mode),
   the send button — at 320, 390 and 720 px wide, both themes. `scripts/verify.mjs` gets a `composer-fixture`
   suite that shots it; the shots go to this ticket's `-shots/` and are eye-checked.
4. The phone (ticket 10/12 shapes) is covered by the 320 and 390 columns.

## Rules it must keep

- L9: the pill never moves the composer; it floats over the transcript's last lines with a bottom inset equal
  to its height + 8 px (Paseo's `footer-spacing.ts` / `bottom-overlay-inset.ts` idea).
- K8: tokens only; the pill's shadow is the kit's floating tier.
- Reduced motion: the jump is `scrollTo({ behavior: motionSafe })`.

## Acceptance

- [x] `test/follow-bottom.test.ts`: detached + 3 versions → count 3; jump → 0 and stuck; reaching the end by
      scrolling → count 0; a version change while stuck → count stays 0.
- [x] `composer-fixture` suite (the `shell` and `workbench-chat` fixtures have no long transcript), new step: scroll up 600 px in a 200-entry transcript → the pill reads
      "N new lines" after two polls; click → the last entry is in view and the pill is gone.
- [x] The `composer-fixture` suite passes and its 6 shots (3 widths × 2 themes) are in `03-shots/`, looked at.
- [x] `npm test` green; kit-usage PASSED (the pill is a view file under workbench; the fixture under `/base`).
- [ ] INP unchanged on `/w` (the pill is one node; no layout work while stuck).

## Open

- INP on `/w` was not measured (the pill is one node, rendered only while detached; no layout work while stuck —
  the effect only writes `scrollTop` as before). The `perf` suites in `verify.mjs` did not run against this
  build; left for the next full `--real` run.
- The count is by id, not by version: a poll that brings three lines says "3 new lines" (the target's "increments
  on each version change" would have said 1). Without ids the hook still counts versions.
- The pill reads "Jump to latest" when detached with nothing new (target 1) — target 2's "appears only when ≥ 1"
  contradicts it; a detached reader with nothing new still needs the way back, so target 1 won.
- At 720 px the right Agent drawer overlays the centre's right half: the transcript column and the centred pill
  are cut under it (shot `composer-720-dark.png`). Pre-existing (the drawer is an overlay ≤ 768 by design); a
  finding for ticket 11 round 2 — whether the drawer should push the centre at 720, or the pill should centre in
  the visible part.
- At 320 px the tools bar's mention row runs off the right edge (`composer-320-dark.png`, "Check path | Us…"):
  pre-existing; a finding for ticket 11 round 2.
- No `/base/_ui` fixture was added: that gallery previews vendor items from a catalog (`@tavrix/previews`), and
  the real view at three widths is the better fixture — the suite renders the real `WorkbenchChatView`.
- `shadow-floating` does not exist in the tokens; the kit's floating tier is `shadow-popover` (the third of two:
  card, popover).
- Whether the pill should also show a thumbnail of the last line on hover — not now.
- 2026-12-14 — **closed by the parent Pi**. Commit `c6edddc3` on `herdview-v2-learn`. Measured: the pill is 28 px
  high (tops 449 / 455 / 517 at 320 / 390 / 720); the composer's top is the same before and after it appears
  (798 / 804 / 752); "3 new lines" arrives on the first poll after the append (≤ 4 s). Commands and results:
  `npm run typecheck` clean; `npm run typecheck:test` 75 = base; `npm test` 1504 / 0 fail; `npm run kit-usage`
  PASSED; suites `composer-fixture` (new), `shell`, `workbench-chat`, `chat-earlier` green on build `c6edddc3`;
  full `verify.mjs` at the 01+02 state (`4b49ca4d`): 38 pass / 0 fail / 4 skipped, 316 s.

