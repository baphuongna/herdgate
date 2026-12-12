# 03 — Activity (replaces Insights)

**Status:** ready-for-human: built on branch herdview-v2-kit-first (18e22940), owner review pending. **Wave:** 2. **Blocked by:** 01. **Blocks:** 08.

Re-cut on 2026-12-12 to sketch A (K10–K12); the owner approved the sketch and ticket 01. Same frame as 01: the left sidebar stays, the page fills the centre. Use the kit components and look already in place from 01; no kit SaaS screen; no kit sample data. Data herdview does not have is left out and listed under Comments, never invented. Shots at 1440 and 390, dark and light, under `01-shots/`-style folder `NN-shots/`; `npm test` and the page's verify suites pass.

## Acceptance

Picture: [`sketches/a-act.jpg`](../sketches/a-act.jpg).
- [ ] Top nav Machines · Activity · Settings (as in the sketches); filter All / Agents / Commits / Machines.
- [ ] One line of today's numbers only (answered, finished, failed, commits, median wait) — no dashboard cards or charts on the page.
- [ ] A timeline grouped by day: agent asked / you answered / finished / failed, commits, releases, machine offline, each row with time, agent mark, who, what, a status pill.
- [ ] Notes, Milestones, Trends from Insights stay reachable as buttons below the timeline (their own view), not on the main page.
- [ ] `/insights` redirects to Activity.

## Comments
