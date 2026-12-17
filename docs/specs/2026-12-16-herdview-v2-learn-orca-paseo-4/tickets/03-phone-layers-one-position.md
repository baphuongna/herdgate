# 03 — Phone layers: one position — measure, then make two-open unrepresentable

**Status:** ready-for-human — built on `herdview-v2-learn-3` (`eb949581`, round 3 of the plan); not deployed.
**Wave:** 2. **Blocked by:** –. **Blocks:** –.

Spec: [03-spec §3, §7–§8](../03-spec.md). Decision: S6.

## Today, measured at `975a9ce9`

- Five layers, five booleans: the shell drawer, the palette, New (`herdview_v2/src/components/shell/ShellFrame.tsx:90,
  94, 95`), the reading sheet and the two-host picker (`src/components/workbench/WorkbenchScreen.tsx:135, 234`);
  the chat sheet and the pane menu hold their own.
- The back key is a stack: `useBackLayer(open, close)` pushes while open (`src/lib/client/back-layers.ts:336-344`;
  registrations `ShellFrame.tsx:174-175`). Nothing makes two layers open at once impossible; a resize does not
  snap a layer.

## Target

1. **Round 1 — measure.** A harness probe at 390 × 844: open the drawer, then the palette (its shortcut or a
   button inside the drawer), then the chat sheet, then the pane menu; after each step list the open layers
   (`inert` false and the rect inside the frame). Then rotate to 844 × 390 with a layer open and list again.
2. **Round 2 — only if round 1 finds two open at once or a half-way layer after resize.** `src/lib/client/
   layer-stack.ts`: `{ target, revision }`, `open`, `close`, `back`; every registration of `useBackLayer`
   becomes a member; a breakpoint change snaps the open layer to its settled position.

## Tests

See [03-spec §8](../03-spec.md#8-test-plan). Round 1's probe is kept as the suite's assertion: "exactly one
layer open after every sequence".

## Acceptance

The owner's phone: Back always closes exactly one layer; after a rotation no layer is half-way [Đ].

## Built, measured (2026-12-17, round 3 — the parent)

**Round 1 — measured** (`test/ui/layers-firefox.mjs`, 390 × 844, build `ANiNh8rwVAb5XI1QPImRA`, fake Herdr over
the real bridge; layers listed as not-inert elements with a box inside the frame: the `aside`, `dialog[open]` /
`[role=dialog]`, `[role=menu]`; triggers excluded):

| step | open |
|---|---|
| rest | none |
| drawer | drawer |
| **palette from the drawer** | **drawer + palette** |
| Escape | none |
| drawer again | drawer |
| **New from the drawer** | **drawer + New** |
| Escape | drawer |
| composer ⋯ | menu |
| "Session tools" | chat sheet |
| **pane menu over the sheet** | **sheet + menu** (the header's button is inert for a finger — a script click only) |
| turn to 844 × 390 | the open layer, inside the frame |
| turn back | inside |

Two open at once is real (the palette and New over the still-open drawer: two Back presses) → round 2. No
layer was half-way after the turn → the breakpoint snap is not built.

**Round 2** — `eb949581`: `src/lib/client/layer-stack.ts` (pure: one target; `open(target, close)` closes a
different open layer through its owner's callback, the same target again only refreshes the callback, `back()`,
`revision`, a replaced member's late release is a no-op); `useBackLayer(open, onClose, target)` makes every
layer a member — drawer, palette, New (`ShellFrame`), reading sheet, two-host picker (`WorkbenchScreen`), the
chat sheet (`WorkbenchComposer`), the pane menu (`WorkbenchHeader`, now a controlled `DropdownMenu`); the new
`useLayerHistory()` holds **one** history entry while any layer is open (Back closes exactly one layer; a layer
replaced under another leaves no stale entry).

After [Đ]: exactly one layer open after every step (New and the palette close the drawer they were opened
from; Escape from New leaves nothing); one Back closes the drawer; with the palette over where the drawer was,
one Back leaves nothing. Tests: `test/layer-stack.test.ts` 3; the suite + manifest row `layers` (phone).
Gates at `ab78027d` (the merged tree): typecheck 0; typecheck:test 75; `npm test` 1750 / 1749 pass / 0 fail /
1 skip; kit-usage PASSED (the workbench ceiling kept — comment lines folded); shingles = `main` on every
changed file; `verify --only layers,attention-notify,chat-prose,chat-sync,push,workbench-chat,explorer,
indicators` → 8 pass (build `nMTtLXTHi9METO0l18dWu`). Shots `/tmp/hv-learn4-03/shots/` (the palette over the
drawer before; after: the palette alone).

**Not verified:** the owner's phone (the acceptance: Back closes exactly one layer; no layer half-way after a
rotation); the right-panel and settings targets of `LayerTarget` (not registered — they are not layers the
phone opens as overlays today).
