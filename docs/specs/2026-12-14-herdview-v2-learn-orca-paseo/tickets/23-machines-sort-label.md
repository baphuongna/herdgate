# 23 — Machines' sort control is a chevron-only button with no visible order

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R8 (a control says what it does) and R13 (32 px with a pointer): F24 in [05-ux-rubric.md](../05-ux-rubric.md)
§ Round 3. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `5266ed93` at 1440 × 900, `herdview_v2/src/components/machines/MachinesScreen.tsx`)

- The toolbar ends "Refresh machines" then a 24 px chevron button (`:269-279`, the kit sort menu compact): the current
  order — "Source order", "Name" or "State" — is invisible until the menu opens, and the target is under the 32 px
  pointer minimum (`08-shots/machines-frame-1440-dark.png`, x 1105–1177).
- The Needs you page has no sort; the Settings page neither — this is the one sort menu in the three framed pages.

## Target

1. The sort control shows its current order as its label ("Source order ⌄") at 1440 and becomes a 32 px icon button
   with an `aria-label` on the phone, where the label would not fit the wrapped band.
2. Keep the kit sort menu; no new component.

## Acceptance

- [ ] At 1440 the toolbar's last control reads "Source order ⌄" (and the chosen order after a pick); at 390 it is a
  ≥ 32 px icon button whose name is "Sort machines" in EN and "Sắp xếp máy" in VI.
- [ ] `fleet` suite green with a step for the label; shots at 1440 and 390 attached.

## Comments

- 2026-12-15 — created from the parent's eye-check of ticket 08's shots (F24). Owner's call whether wave 4 runs it.
