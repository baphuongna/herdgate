# 09 — Settings search finds a row; a deep link highlights it

**Status:** ready-for-human (built on `herdview-v2-learn`; owner test script below). **Wave:** 3. **Blocked by:** – ✓. **Blocks:** 10, 11 (both unblocked).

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

- [x] `test/settings-search.test.ts`: "font" → the row `terminal.fontSize` (and not only the section);
      "chữ" → the same row; "giao diện" → the appearance rows; an unknown query → "0 settings" and the
      sections hidden; every `SETTING_META.labelKey` exists in EN and VI; every pref key in the registry is
      one the sections write.
- [x] `test/settings-deep-link.test.ts`: `#settings/terminal?setting=terminal.fontSize` → section + id;
      an unknown id → the section only; `?setting=` alone → the row's section.
- [x] `tools` suite, new steps: type in the search → results → click → the row is in view with the highlight
      and the control focused; a deep link from the command palette lands the same way.
- [x] Shots at 1440 and 390, dark / light: the results list, the highlighted row, the Advanced row closed and
      open; eye-checked.
- [x] `npm test` green (1573 / 0 / 1 at `410bbec2`); kit-usage PASSED (settings 1880 / 1900).

## Open

- (parent, 2026-12-15) `s9.machines.autoReconnect` is a pref written by its switch and read by nothing — remove or wire it (one line; a finding, not this ticket's).
- Whether to hide the Shortcuts section on a phone without a hardware keyboard (Paseo does,
  `settings-screen.tsx:198-203`) — a one-line filter; the owner decides when the shots are seen.

## Comments

- 2026-12-15 — owner: "làm liên tiếp toàn bộ ticket luôn, dùng subagent chiase/deepseek-4.1-flash max để thực hiện đồng thời nếu cần". Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-09-settings-search` from `herdview-v2-learn` @ `33b50d1e`; brief `/tmp/hv-learn/brief-09.md` (all six steps; the highlight constants move from `ChatFind.tsx` to a shared `src/ui/hit-flash.ts`); policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback. Tickets 10 and 11 round 2 are dispatched after this one is accepted and merged.
- 2026-12-15 — `dd8a99d6` answered **BLOCKED** mid-turn (its tool calls came back as echoed text — a Pi session failure, not a code one): committed `1a48c75f` (registry `settings-meta.ts`, `matchSettings`, `settingValue`, `readPref`, i18n, `test/settings-search.test.ts`) and `e80bb325` (`#settings/<section>?setting=<id>`, `settingsLink`, `test/settings-deep-link.test.ts` 5 tests) — both green at their commits (kit-usage PASSED with settings 1899 / 1900; typecheck 0; 14 / 14 on the two tests). Its uncommitted tree (search mode on the page, `src/ui/settings/search.ts` + `reveal.ts`, `src/ui/hit-flash.ts` shared with ChatFind, `AdvancedRows`, section `info`) was typecheck-clean [Đ] and the parent committed it as `8eb75f68` (`wip`) before the checkout was removed. Finding kept for step 4: no surface whose remedy is a row was found (`frame_too_large` → update the host; `useNotifier` has no `denied` branch; `s9.machines.autoReconnect` read by nothing) — the takeover worker measures Machines › host before adding any link. Takeover worker `dc61aed9` dispatched on the same branch (brief `/tmp/hv-learn/brief-09-continue.md`) to finish steps 4–5, the `tools` Firefox steps, the gates and the shots. Verdict on `dd8a99d6`: **defer** — the two commits and the wip are kept, the ticket is not yet a CANDIDATE.
- 2026-12-15 — takeover `dc61aed9` also left its pane (`different_agent`, during the `/tmp` purge window) after committing `6ae040a4` (a Settings query shows the rows it names) and `2e7c3450` (a section explains itself on its header; rare rows fold under Advanced) and leaving the layer/screen reveal wiring + two `learn-09` steps in `tools-firefox.mjs` uncommitted → committed by the parent as `23499349` (`wip`, typecheck 0 [Đ]). Its provenance reading: the repo's **pre-existing** files carry 191 generic shared 8-word runs (SVG attribute runs, font stacks), so "0 shared runs" is a check on **new files / added lines**, not whole pre-existing files — recorded as the rule from here. Third worker `da12b1d2` (brief `~/.cache/hv-learn/brief-09-finish.md`) re-measures, runs the three suites, takes the shots, decides step 4 with `file:line`, and answers CANDIDATE. Verdict on `dc61aed9`: **defer**.

## Owner test script (5 minutes)

1. Desktop 1440: Settings → type "font" in **Search settings** → the list shows "Terminal font size · Terminal · 13 px" first; press Enter → the Terminal section opens on that row, its card flashes for 2 s and the stepper has focus. Type "chữ" (VI) → the same row first. Type "zzzz" → "0 settings", no sections.
2. Clear the search → the page is as before (index on the left, eight sections).
3. Phone 390: Settings → "Search settings" → tap a result → the section layer opens on the row, highlighted; ⋯ → back returns to the results.
4. Deep link: open `#settings/terminal?setting=terminal.fontSize` → same landing; `#settings/terminal?setting=nope` → the Terminal section, no error; `#settings?setting=terminal.fontSize` → Terminal.
5. Guide tips: a tip that names one control ("key bar", "send shortcut") now opens that row, not the whole section.
6. Data / About: an "Advanced" row with a chevron; open it → the rare rows at one indent; section headings carry an ⓘ tooltip.

## Comments

- 2026-12-15 — built by three workers in sequence on `learn-09-settings-search` (model `chiase/deepseek-v4.1-flash`, thinking max): `dd8a99d6` (registry `settings-meta.ts` — 32 rows: 28 literal + 4 generated shortcut groups; `matchSettings` with the chat-find folder; deep link `?setting=<id>`; left when its tool routing broke), `dc61aed9` (search mode on the page; section `info` through the kit tooltip; `AdvancedRows` in Data and About; left when its agent left the pane), `da12b1d2` (GuideTips tips deep-link to the row they name — `GuideTips.tsx:74-75`; one reduced-motion predicate shared by `settings-ui`, `ChatFind`, `ChatOutline`, `follow-bottom`, `reveal`; gates, shots, provenance). The parent committed each worker's uncommitted tree as a `wip` (`8eb75f68`, `23499349`). Cherry-picked as `164247e3` … `410bbec2` (8 commits + the `alive-keys` merge: `src/lib` now reaches 196 keys, 192 dotted — measured at the merge).
- **Step 4 decided with evidence**: no *error* surface's fix is a row — `frame_too_large` (`i18n.ts:700`) asks for a host update and Machines has no update row (`MachinesKeysRepliesSections.tsx:63-81`); `useNotifier.ts:36-39` has no `denied` branch; `s9.machines.autoReconnect` is written by its switch and read by nothing (`settings-data.ts:61,76`). A link there would be a lie (L10). The *guidance* surface (guide tips) got the deep link instead. The unused `autoReconnect` pref is a finding for ticket 12's audit or a one-line removal later.
- Gates at `410bbec2` [Đ]: `typecheck` 0; `typecheck:test` 75 = base; `npm test` **1573 / 0 fail / 1 skipped** (+15); kit-usage PASSED (settings **1880 / 1900**, total 20 183 / 20 650); `verify --only tools,shell,workbench-frame` → `~/.cache/hv-learn/verify-09/` (result appended below). Provenance: new files 0 prose runs (code idioms only: Tailwind class runs, Node import lines); one prose copy of paseo's `settings-section.tsx:16` found in a comment and rewritten.
- Shots eye-checked by the parent [Đ] (`tickets/09-shots/`, 8 of 16): results-1440-dark — "11 settings", label + section chip + value summary per row, search field top-right; highlighted-1440-dark — the "Terminal font size" card ringed in `--aui-focus`, the stepper focused, ⓘ on the section heading; advanced-open-390-dark — Advanced row open, chevron rotated, rare rows at one indent; "Reset all settings" red as before (pre-existing; ticket 10's "red only inside the gate" rule will meet it). **Finding for ticket 11**: at 390 the Advanced row's chevron wraps under its label instead of staying on the row's trailing edge.
- Not verified: the Tips landing in a browser (S1b covers the same path); `ChatTranscript.tsx:276` keeps its own reduced-motion copy (outside this ticket); the "0 settings" copy in VI by eye.
- 2026-12-15 — `verify --only tools,shell,workbench-frame` on `410bbec2` [Đ]: **3 / 3 pass** (tools 26 jobs incl. S1b + every Settings job, 56 s; shell 85 s; workbench-frame 38 s) — `~/.cache/hv-learn/verify-09/`. Ticket 12's `rename` re-run in the same window: pass (`verify-12b`: rename, s6d-connection, first-run, s4-agents, fleet 5 / 5). Wave 2 dispatched on this base: ticket 10 → `ecd84a2e` (`learn-10-machine-page`), ticket 11 round 2 → `b46fc7e1` (`learn-11-r2-rubric`).
- 2026-12-15 — the parent's eye-check of the 8 shots [Đ] (`~/.cache/hv-learn/sheets/09-*.png`): Advanced closed (light) and open (dark) with the disclosure and the danger-tinted "Reset all settings"; the highlighted "Terminal font size" row with its focus band at 1440 and in the phone layer; the results page for "font" (11 settings, Terminal chips) in both themes and at 390; section ⓘ icons on every section. Nothing misfits; the phone layer's chip row ends in "Machines &" (the known F9/F18 fade, ticket 18).
