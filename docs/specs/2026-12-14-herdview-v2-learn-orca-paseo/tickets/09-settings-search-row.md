# 09 — Settings search finds a row; a deep link highlights it

**Status:** needs-triage. **Wave:** 3. **Blocked by:** –. **Blocks:** 10, 11.

From Orca's settings search: fuzzy over **row labels** plus a **keyword list per setting**
(`orca/src/renderer/src/components/settings/search/settings-search-fuzzy.ts`, `settings-search-keywords.ts`),
results that scroll to and **highlight** the row (`section-layout/settings-target-highlight.ts:3-32`: an anchor
id or the rendered row found by title; the highlight measures the gap to the card's inner edge), and deep-link
targets watched from any surface (`navigation/settings-deep-link-target-watcher.ts`,
`settings-target-focus.ts`). Spec: [04-spec.md §5, §6](../04-spec.md). Decision L6.

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- Eight sections (`lib/client/back-layers.ts:353`: appearance, terminal, alerts, machines, shortcuts, replies,
  data, about); `SECTION_META` carries per-section keywords in both languages (`:361-380`).
- `matchSections(query)` (`back-layers.ts:384-389`) tests the **section's** id, label, description and keywords
  — a search for "font size" finds the section "Terminal" and hides the others; it cannot name the row.
- The page: a long scroll with an index (desktop) or chip row (phone) that follows the scroll via
  `IntersectionObserver` and scrolls to `[data-section-heading]` (`components/settings/SettingsContent.tsx:86-114`);
  the layer `#settings/<section>` shows one section (`:9-10`).
- Rows: `SettingRow` (two-column grid, ticket 17) in `components/settings/settings-ui.tsx`; sections in
  `AppearanceSection.tsx`, `TerminalAlertsSections.tsx`, `MachinesKeysRepliesSections.tsx`,
  `DataAboutSections.tsx`.
- Errors that would send the reader to a setting today just name it in prose.

## Target

1. **Registry** (`lib/client/settings-meta.ts`, pure): one entry per row — `id` (stable, e.g.
   `terminal.fontSize`), `section`, `labelKey`, keywords EN + VI (the `SECTION_META` style), the pref key it
   writes. `SETTING_META` is the one list; `i18n-leak.test.ts` gets a check that every `labelKey` exists in
   both languages.
2. **Search**: with a query, the page shows a **results list** instead of the sections: each row = label,
   section chip, the current value summary when cheap (e.g. "On", "Enter", "13 px"); Enter opens the first.
   A click (desktop) scrolls to the row, **highlights** it (a 2 s flash, `--aui-focus` ring; the same class
   ticket 05 uses), and focuses its control. On the phone a result opens the layer `#settings/<section>?setting=<id>`
   for that section, which scrolls and highlights the same way. With no query the page is as today.
3. **Deep link**: `#settings/<section>?setting=<id>` (and `?setting=` alone → the row's section): the layer
   opens on that section, scrolls, highlights, focuses the control. The parser extends `parseDeepLink`
   (`back-layers.ts:464`); an unknown id falls back to the section with no error.
4. **First users**: the `frame_too_large`-style errors and the bridge errors gain a link "Open Settings ›
   {section}" that uses the deep link with the row id (e.g. Terminal › font size; Machines › pairing) — only
   where the row actually fixes the problem (L10).
5. **Info icon and "Advanced"**: `SectionHeading` takes an `info` string shown through the kit `tooltip`
   (`.tavrix/components/tooltip.tsx`) on an icon (Paseo's rule: a section explains itself on its header, never
   as a paragraph between header and card); rare rows (diagnostics, data reset, the dev switches) sit under a
   **composed** (K2c) "Advanced" row at the end of their section — a `SettingRow` whose trailing control is a
   chevron `icon-button` that rotates, the rows beneath at one indent (the kit has no accordion: 163 components
   checked, `herdview/vendor/tavrix/code/components/`), and the K4 comment says so.
6. `data-testid`: `settings.result` (one result; `data-setting-id`), `settings.row` on every `SettingRow`
   (`data-setting-id`), `settings.highlight` while flashing.

## Rules it must keep

- K6: every control still reachable without search; the `tools` suite's ten Settings jobs unchanged.
- L6: still one long page; the results list is a mode of the same page.
- K4: the result row is the fork's row / `MenuSelect`-like item, not a new primitive.

## Acceptance

- [ ] `test/settings-search.test.ts`: "font" → the row `terminal.fontSize` (and not only the section);
      "chữ" → the same row; "giao diện" → the appearance rows; an unknown query → "0 settings" and the
      sections hidden; every `SETTING_META.labelKey` exists in EN and VI; every pref key in the registry is
      one the sections write.
- [ ] `test/settings-deep-link.test.ts`: `#settings/terminal?setting=terminal.fontSize` → section + id;
      an unknown id → the section only; `?setting=` alone → the row's section.
- [ ] `tools` suite, new steps: type in the search → results → click → the row is in view with the highlight
      and the control focused; a deep link from the command palette lands the same way.
- [ ] Shots at 1440 and 390, dark / light: the results list, the highlighted row, the Advanced row closed and
      open; eye-checked.
- [ ] `npm test` green; kit-usage PASSED.

## Open

- Whether to hide the Shortcuts section on a phone without a hardware keyboard (Paseo does,
  `settings-screen.tsx:198-203`) — a one-line filter; the owner decides when the shots are seen.

## Comments

- 2026-12-15 — owner: "làm liên tiếp toàn bộ ticket luôn, dùng subagent chiase/deepseek-4.1-flash max để thực hiện đồng thời nếu cần". Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-09-settings-search` from `herdview-v2-learn` @ `33b50d1e`; brief `/tmp/hv-learn/brief-09.md` (all six steps; the highlight constants move from `ChatFind.tsx` to a shared `src/ui/hit-flash.ts`); policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback. Tickets 10 and 11 round 2 are dispatched after this one is accepted and merged.
- 2026-12-15 — `dd8a99d6` answered **BLOCKED** mid-turn (its tool calls came back as echoed text — a Pi session failure, not a code one): committed `1a48c75f` (registry `settings-meta.ts`, `matchSettings`, `settingValue`, `readPref`, i18n, `test/settings-search.test.ts`) and `e80bb325` (`#settings/<section>?setting=<id>`, `settingsLink`, `test/settings-deep-link.test.ts` 5 tests) — both green at their commits (kit-usage PASSED with settings 1899 / 1900; typecheck 0; 14 / 14 on the two tests). Its uncommitted tree (search mode on the page, `src/ui/settings/search.ts` + `reveal.ts`, `src/ui/hit-flash.ts` shared with ChatFind, `AdvancedRows`, section `info`) was typecheck-clean [Đ] and the parent committed it as `8eb75f68` (`wip`) before the checkout was removed. Finding kept for step 4: no surface whose remedy is a row was found (`frame_too_large` → update the host; `useNotifier` has no `denied` branch; `s9.machines.autoReconnect` read by nothing) — the takeover worker measures Machines › host before adding any link. Takeover worker `dc61aed9` dispatched on the same branch (brief `/tmp/hv-learn/brief-09-continue.md`) to finish steps 4–5, the `tools` Firefox steps, the gates and the shots. Verdict on `dd8a99d6`: **defer** — the two commits and the wip are kept, the ticket is not yet a CANDIDATE.
- 2026-12-15 — takeover `dc61aed9` also left its pane (`different_agent`, during the `/tmp` purge window) after committing `6ae040a4` (a Settings query shows the rows it names) and `2e7c3450` (a section explains itself on its header; rare rows fold under Advanced) and leaving the layer/screen reveal wiring + two `learn-09` steps in `tools-firefox.mjs` uncommitted → committed by the parent as `23499349` (`wip`, typecheck 0 [Đ]). Its provenance reading: the repo's **pre-existing** files carry 191 generic shared 8-word runs (SVG attribute runs, font stacks), so "0 shared runs" is a check on **new files / added lines**, not whole pre-existing files — recorded as the rule from here. Third worker `da12b1d2` (brief `~/.cache/hv-learn/brief-09-finish.md`) re-measures, runs the three suites, takes the shots, decides step 4 with `file:line`, and answers CANDIDATE. Verdict on `dc61aed9`: **defer**.
