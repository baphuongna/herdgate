# 03 — Phone layers: one position — measure, then make two-open unrepresentable

**Status:** needs-triage. **Wave:** 2. **Blocked by:** –. **Blocks:** –.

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
