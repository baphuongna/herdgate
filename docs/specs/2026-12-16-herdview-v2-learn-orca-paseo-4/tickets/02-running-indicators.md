# 02 — Running indicators: one motion hook, held when hidden, the waiting mark in the running ring's frame

**Status:** needs-triage. **Wave:** 1. **Blocked by:** –. **Blocks:** –.

Spec: [03-spec §2, §7–§8](../03-spec.md). Decisions: S4, S5.

## Today, measured at `975a9ce9`

- `herdview_v2/src/components/shell/AgentMark.tsx:39-50` — the twinkle, opacity only, reduced motion respected
  (`src/app/globals.css:107-112`); `StatusDot` static (`:54-55`).
- `animate-pulse` in five places; reduced motion read in four files (`src/screens/app-shell/index.css`,
  `AgentMark.tsx`, `src/ui/chat/follow-bottom.ts`, `globals.css`). Nothing holds an animation when the document
  is hidden or a panel is closed.
- The tree row's "1 working · 2 waiting" is its own tally (`src/components/shell/ShellSidebar.tsx:283`) beside
  the attention store's `finishedCount` / `waitingCount` (`src/lib/client/attention-store.ts:76-85`).

## Target

1. `src/ui/motion/use-indicator-motion.ts` → `moving | held | resting`; one document store; `data-motion` on
   the mark; CSS animates `[data-motion="moving"]` only, `transform`/`opacity` only.
2. The five `animate-pulse` consumers go through the hook or become static marks; the four reduced-motion reads
   collapse into it.
3. The waiting mark: an 8-dash static ring in the running mark's box (`tone === "waiting"`); same box, same
   height. The row reads the store's counts; `ShellSidebar.tsx:283`'s tally is removed.
4. `showing` comes from the layer (the suite's `isOpen` law) so a closed drawer's marks hold.

## Tests

See [03-spec §8](../03-spec.md#8-test-plan): `held` on a hidden document, `resting` under the reduced-motion
preset, the waiting mark's box equals the running mark's.

## Acceptance

Suites pass; the `needs-you` and `workbench-frame` screenshots differ only where the mark is; no row changes
height between `working`, `waiting` and `idle` [Đ] (measured at 1440 and 390).
