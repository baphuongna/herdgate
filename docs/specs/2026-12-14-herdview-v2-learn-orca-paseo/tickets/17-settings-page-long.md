# 17 — The Settings page is 5 548 px tall with most rare rows still open

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R1 (progressive disclosure, [05-ux-rubric.md](../05-ux-rubric.md)): rare actions sit behind a
disclosure; no section grows long enough to scan. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- At 1440 the page's `frameInner` is **5 548 px** tall (`budgets.json` → `settings["1440"].frameInner.h`), 6.5
  screens, with **47 visible controls**; the index nav on the left is the only way back
  (`components/settings/SettingsContent.tsx:151-210`, every section maps its body at `:203-209`).
- Ticket 09's `AdvancedRows` (`settings-ui.tsx:123`) folds rare rows in only two places — Data
  (`DataAboutSections.tsx:99`) and About (`DataAboutSections.tsx:214`) — so Machines & pairing (y 3 773–4 287),
  Quick replies (y 4 287–4 830), Terminal, Keys and Alerts still draw every row open.

## Target

1. Put the rare rows of Machines & pairing and Quick replies behind the same `AdvancedRows` fold (or a kit `card`
   disclosure), collapsed by default on the page and open in the layer as today.
2. Re-measure: the page's 1440 height and visible controls drop, and the index nav still reaches every section.

## Acceptance

- [ ] `settings["1440"].frameInner.h` is recorded before → after in the ticket Comments; no row becomes unreachable
  without opening its fold; the `tools` suite's Settings jobs stay green.
- [ ] A shot at 1440 dark shows the collapsed state and every section heading still visible from the index.
