# 04 — Machines on the shell's list tools, `stepper-form` and `agent-overview`

**Status:** needs-info: re-cut to sketch A (K10–K12) after the owner approves the remaining sketches. **Wave:** 3. **Blocked by:** 01, 09. **Blocks:** 07, 08.

The references are `kit-reference/02-screens-other.md` (`files`, `crm`, `folder`, `settings-security`)
and `kit-reference/05-blocks-art-motion.md` §agent-overview.

## Acceptance

- [ ] List:
  - a toolbar of `SectionHead`, `Tabs` (All, Online, Offline), `SortButton`, `ViewToggle`,
    `SearchField` and "Add machine";
  - rows in `data-table`;
  - removal asks twice;
  - the stale mark.
- [ ] Pairings: `integration-picker`, every prop passed.
- [ ] Pairing flow: a controlled `stepper-form` with the verify rows of `settings-security`. It replaces
      `PairStepper` and the `GatePane` stage switch.
- [ ] One machine:
  - `folder`'s page header (`breadcrumb`, ⋯ `dropdown-menu`);
  - health on `AgentOverview` (named export) with `latency-range`;
  - its agents on `agent-fleet`.
- [ ] Machines suites pass; shots.

## Comments
