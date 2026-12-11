# 09 — Insights, Git, Files, Settings

**Status:** done. **Wave:** 4b — parallel with 08, 10, 11. **Blocked by:** 06, 07 (Git and Files fill 07's tool-tab slot). **Blocks:** 12.

One screen, two pane tools and a layer, one ticket, because they share shape (a list and a detail)
and none of them is alone worth a wave. **Only Insights is a route.** Git and Files are tools inside
a pane, filling the tab slot ticket 07 leaves (today's `pane-tools/`); Settings is a layer over any
route (`#settings/<section>`). None of them gets an `app/` directory of its own.

## 1. Insights (7 jobs)

Overview, Trends, Activity, Lab, Milestones, Notes, Loop status.

- [x] Trends: `metric.series` read **once** on mount, once per period change
- [x] Milestones: one read on mount with no cursor, next page by cursor, overlapping pages deduped
- [x] Notes: switch default-on, stored on the device
- [x] Overview and Activity read a real fleet, not a fixture (ticked 2026-12-11, ticket 12 open item: `insights-real` runs Insights over a real isolated Herdr 0.9.5 + hc 0.1.21; Overview's panes, needs-you and running equal what the backends' own sockets hold and the states Herdr reports, Activity lists one row per real pane with its lane, and both follow a pane Herdr closes without a reload. `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --real --only insights-real --concurrency 1`: pass. The live step found that Herdr pushes `pane_closed`, not `pane.closed`, and nothing re-listed; fixed in `adapter/tui-backend.ts`)
- [x] client-rendered (D14): a skeleton at once, the cached fleet marked stale, then live data (ticked 2026-12-11. `insights-screen` catches each frame: with nothing cached the skeleton holds while the snapshot is held back and no counter is drawn, live data replaces it, a lost connection keeps the confirmed fleet readable under the `insights-stale` banner, and live data comes back with the connection. The cached fleet on a fresh load: the last fleet a host confirmed is kept in the `insights.fleetCache` pref (counters, and per pane only its name, lane and agent/host chip; at most 50 rows, 16 000 characters; written only where notes are saved, so "Save notes on this device" off persists nothing and removes it); a reload while the snapshot is held draws it in the screen's first frame, marked `Cached` with its age ("5 min ago"), and a MutationObserver started before the screen mounts sees no bare skeleton; live data replaces it; `?offline` stays on it under the banner. `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox node scripts/verify.mjs --out <dir> --only insights-screen,insights-notes,insights-trends --concurrency 1`: pass, all three); the
      hooks are `src/ui/insights/*` unchanged

## 2. Git (6 jobs) — a pane tool

Changes, commits with release proof, branches and worktrees, history, inline diff, remote.

- [x] per-file stat; staged vs unstaged distinguished
- [x] branches and worktrees listed; switching a branch is reflected
- [x] inline diff renders for a changed file, from `protocol/git.ts`
- [x] history shows commits with ages and authors
- [x] remote: fetch, pull, push; force-with-lease asks twice; a pull request opens through `gh`;
      each failure names its cause

## 3. Files (6 jobs) — a pane tool

- [x] browse the tree, filter, sort
- [x] open a file and read source
- [x] breadcrumb and back
- [x] copy a path
- [x] edit and save (Ctrl+S): unsaved marker, a save that lost a race says so, nothing written on
      cancel
- [x] new file: an empty, invalid or taken name is refused before create (`newFileProblem`)

## 4. Settings (10 jobs) — a layer

Search, theme, language, terminal font/line-height/scrollback/cursor, notifications and quiet hours,
machines, keyboard, quick replies, data export/import/reset, About with version and diagnostics.

- [x] search filters sections by keyword, from `back-layers.ts`'s section list
- [x] theme: dark / light / follow system, applied without a flash on load — through ticket 05's
      `lang-boot.js`, no inline script; shot of the first frame with light stored
- [x] legacy `#settings/<section>` (handed on by ticket 05) opens that section
- [x] language: English default, Vietnamese loads its chunk in parallel (via 05's generated `lang-boot.js`)
- [x] every control persists and survives reload
- [x] About shows the real build version (the `__HV_VERSION__` replacement)

## Matrix rows

`insights-trends` (run alone), `insights-milestones` (run alone), `insights-notes`, `guide` (the
setup guide and tips), `ime` (from 07: it ends on Diagnostics › Keyboard; run in Chrome) — five rows.

Git, Files and Settings have no old suite of their own, so no matrix row. Shots alone are weaker
than D23 asks, so this ticket adds **one new suite**, `tools-firefox.mjs`, that drives the 22 Git,
Files and Settings jobs against the fake fixture and is listed in v2's manifest like any other. `s8-shell` and `explorer-activity` belong
to ticket 11.

## Acceptance for all four

- [x] shots per screen, tool and layer, 1440×900 and 390×844
- [x] base components credited per screen, as 06's pattern note describes
- [x] no inline English string; every visible label through `t()`

## Notes

- Settings is the natural home of the tokens demo: it is the screen that shows theme and colour, so if
  the token block is insufficient anywhere, it shows here first.

## Comments

Closing commit: see the last commit on `ticket/09-insights-git-files-settings` (integration tip `herdview-v2-nextjs` merged in; append-only conflicts in testids.ts, i18n.ts, i18n.vi.ts, manifest.json kept both sides).

Commands (all in `herdview_v2`, Windows, Firefox via FIREFOX_BIN, Chrome via HV_CHROME_BIN):
- `npm run typecheck` clean; `npm run build` passes; `npm test`: 1297 tests, 37 failing, all environmental (same family as the 38-40 baseline); `typecheck:test` has only pre-existing environmental errors (NODE_ENV typing, missing vite).
- `node test/ui/tools-firefox.mjs`: 22 jobs ok (Git 6, Files 6, Settings 10) plus shots and contrast gates.
- `insights-trends-firefox.mjs` and `insights-milestones-firefox.mjs` (each run alone), `insights-notes-firefox.mjs`, `guide-firefox.mjs`, `insights-screen-firefox.mjs`: ok. `ime-chrome.mjs` (Chrome): PASS.
- Regression with the guide present: workbench, workbench-chat, workbench-ime, s4-agents, roster pass. `workbench-frame` cannot run here (needs the v1 build; spawn error) and is untouched by this ticket.

Light-mode contrast (lowest text ratio, WCAG, measured in the page; AA is 4.5): Insights tabs 5.72 (Overview/Activity/Lab) to 5.88 light, 7.07 to 8.95 dark; Git 5.72 light / 7.07 dark; Files 5.88 light / 8.95 dark; Settings 6.86 light / 6.01 dark (1440). Shots in `tickets/09-shots/` at 1440x900 and 390x844, dark and light, per Insights tab, Git, Files and Settings; guide and tips shots too.

Palette actions: `settingsPaletteActions` is exported from `src/components/settings/SettingsLayer.tsx`: an array of `{ id: "settings.<section>", label: MessageKey, run }` (one per section; `run` opens that section). `openSettings(section?)` is exported too. Ticket 11 owns the palette registry and imports the array; I did not edit it.

About reads `process.env.NEXT_PUBLIC_HV_VERSION` (inlined by next.config.ts from `HV_BUILD_VERSION`, default 0.0.1); there is no `__HV_VERSION__` in v2.

Shared-file edits: WorkbenchScreen.tsx (tool tabs and menu items for Git and Files in `workbench-tool-slot`), AppShell.tsx (renders Toaster, SettingsLayer, GuideHost), i18n.ts / i18n.vi.ts (appended, EN and VI), testids.ts (appended groups insights, git, files, settings), manifest.json (rows tools, insights-trends, insights-milestones, insights-notes, guide, ime, insights-screen), ime-chrome.mjs (rewritten for v2: the v1 holdover could not run), firefox.mjs and chrome.mjs (the two guide prefs are preset so other tickets' suites are not interrupted by the guide; `guide: true` opts out), 07-behaviour-matrix.md (my five rows only).

Not done: Overview/Activity against a real Herdr fleet and the D14 skeleton/stale frames (the two unticked boxes above): todo (needs Linux/real Herdr; skeleton frame needs a slowed hello in a suite). *(Both since ticked: the real fleet by `insights-real`, D14 by `insights-screen`, see ticket 12.)*
