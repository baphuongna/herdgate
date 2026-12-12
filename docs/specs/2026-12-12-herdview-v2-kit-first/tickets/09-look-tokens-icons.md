# 09 — Look: tokens, type, icons and motion as the kit's (K8)

**Status:** merged into 01 (2026-12-12: O1–O3 settled with the sketches). **Wave:** 1. **Blocked by:** O1. **Blocks:** 02–06.

The reference is `kit-reference/06-design-system.md` §1, §3.4 and §4.

## Acceptance

- [ ] O1 applied to `src/app/tokens.css`:
  - `--aui-muted` and `--aui-placeholder` follow the decision;
  - borders and dark `--aui-subtle` match the kit, so the shell's page is not lighter than its cards
    in dark.
  - Contrast is checked on the shots.
- [ ] Type follows the kit: 13 px body, 12 px meta, 11 px labels. `text-sm` (14 px) in hand-written
      UI is replaced.
- [ ] Icons use Hugeicons through the shell's `Icon`, replacing the text glyphs (`×`, `✓`). Every
      icon-only button has an `aria-label`. Agents show their pixel mark.
- [ ] Tokens are added for the 2 px spacing grid, control heights, durations, and a terminal palette
      in both themes. `lib/client/attach.ts` and `find.ts` read the terminal palette; that change to
      the frozen file needs the owner's approval (Q6).
- [ ] `motion-reduce` is honoured. The page z-index in `AwayNotice.tsx` and `PaneToolHost.tsx` is gone.
- [ ] `npm test` clean (token lints updated).

## Comments
