# 09 — Insights, Git, Files, Settings

**Status:** ready-for-agent. **Wave:** 4b — parallel with 08, 10, 11. **Blocked by:** 06, 07 (Git and Files fill 07's tool-tab slot). **Blocks:** 12.

One screen, two pane tools and a layer, one ticket, because they share shape (a list and a detail)
and none of them is alone worth a wave. **Only Insights is a route.** Git and Files are tools inside
a pane, filling the tab slot ticket 07 leaves (today's `pane-tools/`); Settings is a layer over any
route (`#settings/<section>`). None of them gets an `app/` directory of its own.

## 1. Insights (7 jobs)

Overview, Trends, Activity, Lab, Milestones, Notes, Loop status.

- [ ] Trends: `metric.series` read **once** on mount, once per period change
- [ ] Milestones: one read on mount with no cursor, next page by cursor, overlapping pages deduped
- [ ] Notes: switch default-on, stored on the device
- [ ] Overview and Activity read a real fleet, not a fixture
- [ ] client-rendered (D14): a skeleton at once, the cached fleet marked stale, then live data; the
      hooks are `src/ui/insights/*` unchanged

## 2. Git (6 jobs) — a pane tool

Changes, commits with release proof, branches and worktrees, history, inline diff, remote.

- [ ] per-file stat; staged vs unstaged distinguished
- [ ] branches and worktrees listed; switching a branch is reflected
- [ ] inline diff renders for a changed file, from `protocol/git.ts`
- [ ] history shows commits with ages and authors
- [ ] remote: fetch, pull, push; force-with-lease asks twice; a pull request opens through `gh`;
      each failure names its cause

## 3. Files (6 jobs) — a pane tool

- [ ] browse the tree, filter, sort
- [ ] open a file and read source
- [ ] breadcrumb and back
- [ ] copy a path
- [ ] edit and save (Ctrl+S): unsaved marker, a save that lost a race says so, nothing written on
      cancel
- [ ] new file: an empty, invalid or taken name is refused before create (`newFileProblem`)

## 4. Settings (10 jobs) — a layer

Search, theme, language, terminal font/line-height/scrollback/cursor, notifications and quiet hours,
machines, keyboard, quick replies, data export/import/reset, About with version and diagnostics.

- [ ] search filters sections by keyword, from `back-layers.ts`'s section list
- [ ] theme: dark / light / follow system, applied without a flash on load — through ticket 05's
      `lang-boot.js`, no inline script; shot of the first frame with light stored
- [ ] legacy `#settings/<section>` (handed on by ticket 05) opens that section
- [ ] language: English default, Vietnamese loads its chunk in parallel (via 05's generated `lang-boot.js`)
- [ ] every control persists and survives reload
- [ ] About shows the real build version (the `__HV_VERSION__` replacement)

## Matrix rows

`insights-trends` (run alone), `insights-milestones` (run alone), `insights-notes`, `guide` (the
setup guide and tips), `ime` (from 07: it ends on Diagnostics › Keyboard; run in Chrome) — five rows.

Git, Files and Settings have no old suite of their own, so no matrix row. Shots alone are weaker
than D23 asks, so this ticket adds **one new suite**, `tools-firefox.mjs`, that drives the 22 Git,
Files and Settings jobs against the fake fixture and is listed in v2's manifest like any other. `s8-shell` and `explorer-activity` belong
to ticket 11.

## Acceptance for all four

- [ ] shots per screen, tool and layer, 1440×900 and 390×844
- [ ] base components credited per screen, as 06's pattern note describes
- [ ] no inline English string; every visible label through `t()`

## Notes

- Settings is the natural home of the tokens demo: it is the screen that shows theme and colour, so if
  the token block is insufficient anywhere, it shows here first.
