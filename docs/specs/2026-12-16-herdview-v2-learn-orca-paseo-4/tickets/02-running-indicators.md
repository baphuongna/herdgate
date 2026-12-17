# 02 — Running indicators: one motion hook, held when hidden, the waiting mark in the running ring's frame

**Status:** ready-for-human — built by worker `741da2fb` (CANDIDATE verified at source, accepted), merged
into `herdview-v2-learn-3` as `ab78027d` (round 2 of the plan); not deployed. **Wave:** 1. **Blocked by:** –.
**Blocks:** –.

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

## Built, measured (2026-12-17, round 2 — worker `741da2fb`, verified and merged by the parent)

Branch `hv-s2-indicators`, 9 commits `ef00daaf`…`4ffcd846` off `e6e24c37`, clean; merged as **`ab78027d`**.

- **Target 1** `src/ui/motion/use-indicator-motion.ts`: `useIndicatorMotion(showing = true)` → `moving | held |
  resting` from the pure `motionState({ reduced, visible, showing })` — reduced motion rests (and outranks held),
  a hidden tab or an unshown mark holds, otherwise it moves; one `matchMedia` listener and one
  `visibilitychange` listener per document, attached on first read and kept for the page's life; the server
  snapshot is `held`. `reducedMotion()` exported for scroll behaviour (the ticket's "four reads" are three:
  `follow-bottom.ts:49` stays — it is a scroll read, not an animation; the parent's answer).
- **Target 2** `AgentMark` carries `data-motion`; `globals.css` animates only
  `.hv-agent-mark[data-busy][data-motion="moving"] i[data-on]` (opacity; the twinkle keyframes unchanged).
- **Target 3** the waiting mark: a static 8-dash ring (`dashArray(radius, dashes)` — `src/ui/motion/waiting-ring.ts`,
  pure) in the running mark's 14 px box (`data-ring`, testid `tree.waitingMark` in a new `tree` group).
- **Target 4** the five `animate-pulse` uses → `.hv-pulse[data-motion="moving"]` (`insights/parts.tsx`,
  `ChatTranscript.tsx`, `WorkbenchChatView.tsx`, `ui/route/ViewMount.tsx` ×2); keyframes `hv-pulse` (opacity,
  the same 2 s cadence) in `globals.css`.
- **Target 5** `useStateCounts` removed: `src/ui/attention/tree-counts.ts` `treeCounts(snapshot, hostId, leaves)`
  — `waiting` = `reasonFor(...) === "waiting"` (the store's decision, the same one the mark and the Needs-you
  lane draw), `running` = `paneToneOf(state, waiting) === "running"`; `MachineBranch` and `SpaceHeader` use it.
- **Target 6** `showing={!phone || drawerOpen}` from `ShellFrame` to the sidebar content and footer, drilled to
  `NeedsYouSection`, `PaneTreeRow` and the footer mark (on the phone a closed drawer holds; on desktop always
  shown — `shell.tsx`'s aside is `inert` only on the phone, so bare `drawerOpen` would have held the desktop).
- Tests [Đ]: `use-indicator-motion` 3, `waiting-ring`, `tree-counts`; `test/ui/indicators-firefox.mjs` + manifest
  row `indicators` (desktop + phone; a `reducedMotion` option in `test/ui/firefox.mjs` writes
  `ui.prefersReducedMotion` + the layout override); kit-usage PASSED. The `shell` suite's learn-08 phone band
  (`sw 558 > cw 390` on `/needs-you`) reproduces at the base — not this branch's (a Teams bug on `main`).
- Parent's verification [Đ] in the worker's worktree: typecheck 0; typecheck:test 75; `npm test` 1708 / 1707
  pass / 0 fail / 1 skip; kit-usage PASSED; shingles TOTAL 0 on the 7 new files. Merged-tree gates: see the plan's
  round-2 log. Shot `~/.cache/hv-learn/shots/learn4-02/indicators-waiting-1440-dark.png` (read by the parent:
  the ring sits in the 14 px box, the rows keep one height).

**Not verified:** `workbench-frame` (needs `herdview/node_modules`; round 6); the 390 shot's ring; a live
tab's `held` on visibility change (the suite simulates it).
