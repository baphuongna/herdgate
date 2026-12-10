# 09 — Insights, Git, Files, Settings

**Wave:** 4b — parallel with 08, 10, 11. **Blocked by:** 06. **Blocks:** 12.

Four screens, one ticket, because they share shape (a frame, a list, a detail) and none of them is
alone worth a wave. Insights is also where D14 (RSC) gets its number.

## 1. Insights (7 jobs)

Overview, Trends, Activity, Lab, Milestones, Notes, Loop status.

- [ ] Trends: `metric.series` read **once** on mount, once per period change
- [ ] Milestones: one read on mount with no cursor, next page by cursor, overlapping pages deduped
- [ ] Notes: switch default-on, stored on the device
- [ ] Overview and Activity read a real fleet, not a fixture
- [ ] **D14 measured [O2]:** time-to-first-text for Insights with a server-rendered frame versus
      without. Record both numbers. **If the frame does not arrive measurably sooner, remove the RSC
      path** and say so in the commit — Q2 was a proposal, not a doctrine.

## 2. Git (5 jobs)

Changes, commits with release proof, branches and worktrees, history, inline diff.

- [ ] per-file stat; staged vs unstaged distinguished
- [ ] branches and worktrees listed; switching a branch is reflected
- [ ] inline diff renders for a changed file, from `protocol/git.ts`
- [ ] history shows commits with ages and authors

## 3. Files (4 jobs)

- [ ] browse the tree, filter, sort
- [ ] open a file and read source
- [ ] breadcrumb and back
- [ ] copy a path

## 4. Settings (10 jobs)

Search, theme, language, terminal font/line-height/scrollback/cursor, notifications and quiet hours,
machines, keyboard, quick replies, data export/import/reset, About with version and diagnostics.

- [ ] search filters sections by keyword, from `back-layers.ts`'s section list
- [ ] theme: dark / light / follow system, applied without a flash on load
- [ ] language: English default, Vietnamese loads its chunk in parallel (via 05's `lang-boot`)
- [ ] every control persists and survives reload
- [ ] About shows the real build version (the `__HV_VERSION__` replacement)

## Matrix rows

`insights-trends` (run alone), `insights-milestones` (run alone), `insights-notes`,
`explorer-activity`, `s8-shell` — five rows.

## Acceptance for all four

- [ ] shots per screen, 1440×900 and 390×844
- [ ] base components credited per screen, as 06's pattern note describes
- [ ] no inline English string; every visible label through `t()`

## Notes

- `s8-shell` covers the Settings shell, not just Settings' contents — the section index, the search
  field, the back behaviour.
- Settings is the natural home of the tokens demo: it is the screen that shows theme and colour, so if
  the eleven tokens are insufficient anywhere, it shows here first.
