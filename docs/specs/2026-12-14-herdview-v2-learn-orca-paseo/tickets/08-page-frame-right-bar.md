# 08 — One page frame for Needs you, Machines and Activity; right-bar counts and per-view visibility

**Status:** ready-for-agent — step 1 (measure first) is done by the parent Pi and recorded under Comments; nothing
is built yet. **Wave:** 3. **Blocked by:** 07 ✓ (`386d35df`). **Blocks:** –.

From Orca's rail page (`orca/src/renderer/src/components/rail-page/RailPage.tsx:7-22`: a flush surface stacking
a 52 px title row, a 42 px tool row when needed, a one-line notice when needed, then the content; narrow comes
from a container query alone; a single gutter variable; the scroll container itself unpadded), its right sidebar's **counts** and
**per-view visibility** (`right-sidebar/activity-bar/right-sidebar-default-activity-items.ts:60-62`,
`visibility/right-sidebar-visibility.ts`), and its left column that never remounts the list
(`app-shell/chrome/AppShellLeftColumn.tsx:11-21`). Spec: [04-spec.md §3.3, §6](../04-spec.md).

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- Right sidebar tabs: `"agent" | "files" | "git"` (`lib/client/workbench-dock.ts:11`); the host is 280–460 px
  on desktop, a drawer on the phone (`components/workbench/RightSidePanel.tsx:4-5`). No counts on the tabs;
  the bar opens on every workbench state alike.
- Needs you (`components/agents/NeedsYouScreen.tsx`, 510 lines), Machines (`components/machines/MachinesScreen.tsx`)
  and Activity (`components/insights/ActivityScreen.tsx`) each compose their own header / toolbar / body.
- Whether the sidebar's tree survives a route change has not been measured (`components/shell/ShellSidebar.tsx`
  sits in the `AppShell` fork, `components/shell/ShellFrame.tsx`, 405 lines).

## Target

1. **Measure first** (recorded in Comments before any change): with a mount counter in a test build (or
   `data-mount-count` written from a `useEffect`), go Workbench → Needs you → Machines → Activity → Workbench
   at 1440 and 390: does the tree (and its scroll position, open spaces, the filter text) remount? Record the
   header / toolbar / body heights of the three pages and their gutters.
2. `components/kit/PageFrame.tsx` ([04-spec §3.3](../04-spec.md)): `header` (title; `back` on the phone; actions;
   48 px phone / 52 px desktop), `toolbar` (42 px; `SearchField`, `SortButton`, `FilterButton` from the fork),
   `notice` (one line; kit `badge` + text + one action), `body` (the page's own scroller). `--page-gutter`
   24 / 16 px; scrollers carry no padding; rows pad themselves. Built from the fork's exports — K2a import, not
   a new primitive (K4 header comment names `app-shell`'s `SectionHead` as the reference).
3. The three pages move onto `PageFrame` without losing a job: Needs you (header: counts from ticket 07; body:
   waiting cards, finished cards, running), Machines (header: "Add machine"; toolbar: tabs All / Online /
   Offline, search, sort; body: rows), Activity (toolbar: range; body: the existing cards). Their current
   heights and gutters are recorded before, the frame's after.
4. **Right bar**: a count on each tab — Git: changed files (`git.status` is already read by the Changes tab;
   reuse its store, read when the bar is open), Agent: waiting count (07); Files: none. Shown as the kit
   `badge`, hidden at 0. **Per-view visibility**: the bar's toggle is hidden on the pages where none of the
   three has content (Needs you, Machines, Activity, Settings); on the workbench it is always available.
5. If (1) shows a remount: give the sidebar body a keyed slot in the fork so a route change keeps it mounted
   (the Orca rule), and prove it with the counter (0 remounts across the same walk).
6. `data-testid`: `pageFrame.header`, `pageFrame.toolbar`, `pageFrame.notice`; `rightbar.tab.agent|files|git`
   with `data-count`.

## Rules it must keep

- K1: the frame follows the fork's `app-shell` exports; K5: kit-usage counts stay on the right side (the three
  pages **lose** hand-written header lines).
- The phone: Needs you and Machines keep their ticket-10 shapes; the frame's phone header is the 48 px one.
- L9: counts arrive late → the badge's box is reserved (`min-width`) so the tab does not shift.

## Acceptance

- [ ] Measurements table in Comments: before / after heights of header, toolbar, body and gutter for the three
      pages at 1440 and 390; the mount counts before / after.
- [ ] `test/page-frame.test.ts` (jsdom): the bands render in order; a missing `toolbar` collapses its band;
      `--page-gutter` is the only horizontal padding on bands; the `notice` band takes one action.
- [ ] `tools` / `agents` / `insights-screen` suites stay green (every job still reachable).
- [ ] `shell` suite, new step: the Git tab shows the changed-files badge on the fixture repo; on Needs you the
      right-bar toggle is absent; back on the workbench it is present.
- [ ] Shots at 1440 and 390, dark / light, for the three pages; eye-checked against the before shots.
- [ ] `npm test` green; kit-usage PASSED (the three views' `maxLines` may go **down**; raise nothing).

## Open

- Whether the page header should hold the needs-you **popover** (07's list of who waits) on every page or only
  on the workbench — the owner's call after seeing the shots.

## Comments

- 2026-12-14 — **step 1, measured before any change** (one-off `/tmp/hv-learn-08-measure.mjs` on the fake fixture:
  one local host, two spaces, three panes, one agent blocked and one working; build `_4Z0FcpgrjfuLVIPs_ANc` of
  `c5bbce98`; the full verify of that commit is PASS 43 / 0 / 0 / 0 / 0).
  **The tree does not remount on a route change** — Walk Workbench → Needs you → Machines → Activity → Workbench at
  1440×900 and at 390×844 (the drawer opened from the toggle each time on the phone): the tree's DOM node carried an
  expando through the whole walk on both (`probe: "kept"`), and the filter text typed before it ("p") was still there
  after. So step 5 (a keyed slot in the fork) is **not needed**; the Orca rule already holds. Not measured: a scroll
  position (the tree was not scrollable at 900 px with three panes) and a collapsed space (the probe's space header
  was not found under the filter; to redo with a bigger fixture when the frame's suite step exists).
  **Bands today** (px; "header" = the `<h1>`'s closest `header`, else its parent; "toolbar" = the lane/filter
  `SegmentedControl` itself, so a 24 px control inside a taller row; "body" = the first scroll container over 200 px
  high, or the page when none; gutter = the first card's left edge minus the scroller's):

  | page | 1440×900 | 390×844 |
  |---|---|---|
  | Needs you | header 44 (`<header>`), toolbar 24, body 856 with padding 16 / 16, gutter 228 (the 720 px column centred) | header 45, toolbar 24, body 799 with padding 12 / 12, gutter 12 |
  | Machines | no `<header>` element (the `<h1>` sits in `<main>` 852 tall), toolbar 24, body 852 with padding 24 / 24, gutter 641 (centred column) | no `<header>`, no scroll container of its own (the page scrolls), nothing to read as a band |
  | Activity | no `<header>` (the `<h1>`'s `<section>` is 345 tall), no toolbar found, the page itself is the scroller (900) with padding 0, gutter 906 (a two-column body) | `<section>` 407, the page scrolls (844), padding 0, gutter 6 |

  What this says for the frame: the three pages share no band structure today — Needs you has a real header and its
  own scroller with a padded column, Machines a padded `<main>` without a header element, Activity a page-level
  scroll with no padding — so "the frame's after" will be measured with the frame's own testids, not these selectors.
  **A blocker for the K2a plan**: this fork's `app-shell` exports no `SectionHead`, `SearchField`, `SortButton` or
  `FilterButton` (`src/screens/app-shell/index.tsx` exports `AppShell`, `EmptyState`, `Skeleton`, `Icon`, `ShellMenu`
  and icons only); `PageFrame` will be composed from the kit's own items (text-field, segmented-control, badge,
  icon-button) with Orca's `RailPage` named as the reference in its K4 comment.
- 2026-12-15 — owner: "làm liên tiếp toàn bộ ticket luôn, dùng subagent chiase/deepseek-4.1-flash max để thực hiện đồng thời nếu cần". Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-08-page-frame` from `herdview-v2-learn` @ `33b50d1e`; brief `/tmp/hv-learn/brief-08.md` (steps 2, 3, 4, 6; step 5 dropped — measured not needed; the fork has no page-header export, so `PageFrame` composes kit items); policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback.
