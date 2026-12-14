# 03 — "Jump to latest" pill with the count of new lines; the composer's surroundings as a fixture

**Status:** needs-triage. **Wave:** 1. **Blocked by:** 01. **Blocks:** 04, 05.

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

- [ ] `test/follow-bottom.test.ts`: detached + 3 versions → count 3; jump → 0 and stuck; reaching the end by
      scrolling → count 0; a version change while stuck → count stays 0.
- [ ] `shell` suite (`workbench-chat`), new step: scroll up 600 px in a 200-entry transcript → the pill reads
      "N new lines" after two polls; click → the last entry is in view and the pill is gone.
- [ ] The `composer-fixture` suite passes and its 6 shots (3 widths × 2 themes) are in `03-shots/`, looked at.
- [ ] `npm test` green; kit-usage PASSED (the pill is a view file under workbench; the fixture under `/base`).
- [ ] INP unchanged on `/w` (the pill is one node; no layout work while stuck).

## Open

- Whether the pill should also show a thumbnail of the last line on hover — not now.
