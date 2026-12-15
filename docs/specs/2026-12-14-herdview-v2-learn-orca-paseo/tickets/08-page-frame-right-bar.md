# 08 — One page frame for Needs you, Machines and Activity; right-bar counts and per-view visibility

**Status:** ready-for-human (built on `herdview-v2-learn`). **Wave:** 3. **Blocked by:** 07 ✓. **Blocks:** –.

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

- [x] Measurements table in Comments: before / after heights of header, toolbar, body and gutter for the three
      pages at 1440 and 390; the mount counts before / after.
- [x] `test/page-frame.test.ts` (jsdom): the bands render in order; a missing `toolbar` collapses its band;
      `--page-gutter` is the only horizontal padding on bands; the `notice` band takes one action.
- [x] `tools` / `agents` / `insights-screen` suites stay green (every job still reachable).
- [x] `shell` suite, new step: the Git tab shows the changed-files badge on the fixture repo; on Needs you the
      right-bar toggle is absent; back on the workbench it is present.
- [x] Shots at 1440 and 390, dark / light, for the three pages; eye-checked against the before shots.
- [x] `npm test` green (1595 / 0 / 1 at `ea48f2b9`); kit-usage PASSED (kit 13 / 14 files; no ceiling raised).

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

## Owner test script (5 minutes)

1. Desktop 1440: Needs you, Machines, Activity from the top nav — each has one 52 px header band (title, badge, actions), a 42 px toolbar band (Needs you: lanes + search; Machines: All / Online / Offline + search + sort; Activity: the range), then the body scrolling on its own. The sidebar tree does not flicker or lose its filter text when you switch pages.
2. Phone 390: the same pages open with a 48 px header and a leading button that opens the sidebar; the toolbar wraps (tabs, then search) and nothing scrolls sideways.
3. Workbench: the right bar's tabs carry badges — Git = changed files in the repo, Agent = waiting count (ticket 07), Files none; hidden at 0; the tab does not shift when the count arrives.
4. On Needs you / Machines / Activity / Settings the right bar's toggle is absent; back on the workbench it is there.
5. `#needs-you`, `#machines`, `#activity` deep links land on the framed pages.

## Comments

- 2026-12-15 — built by `5af5330a` (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on `learn-08-page-frame`: `0e38dc50` (the frame + the three pages), `d9fb859d` (the right bar's counts); its final answer never reached the parent (rate-limited after ~4.5 h; the pane held it — saved at `~/.cache/hv-learn/learn-08-reply.md`), its 13 shots were uncommitted and the parent committed them as `161211a3`. Cherry-picked as `292251fd`, `1589224f`, `ea48f2b9`. Shape: `src/components/kit/PageFrame.tsx` (113 lines, kit file 13 / 14, `concepts.ts` row + barrel export; K4 header: no fork page-header export exists, Orca's `RailPage` is the reference, composed from kit items), `src/ui/rightbar/counts.ts` (pure), `test/page-frame.test.ts` (4), `test/right-bar-counts.test.ts`, the `shell` step "learn-08", testids `pageFrame.*` and `rightbar-tab-agent|files|git` (`data-count`). Deviation accepted: the right-bar testids are flat (`rightbar.tabAgent…`), the registry flattens one level.
- **The parent's three fixes after the merge** (the first full verify on `ea48f2b9`: 40 / 3 fail): (1) `f8f88a35` — the toolbar band had `h-10.5 overflow-x-auto`, a sideways scroller at 390 that `fleet` ("no scroller wider inside than its room at 390", scrollWidth 825 vs 390) and `decision-card` ("no sideways scroller at 390") reject; it now wraps (`flex-wrap min-h-10.5`, no horizontal overflow): one 42 px row on the desktop, tabs then search on the phone — as the pages were before the frame. (2) `4cbe7811` — the `shell` step set `data-theme` by hand and read it 500 ms later; on `/activity` the stored theme came back once (a document still committing), so the step now sets it until it holds for 500 ms. (3) the step's phone assertion "toolbar 42 px" became "≥ 42 px and not a sideways scroller" to match (1). `decision-card`, `shell`, `fleet` pass alone on the fixed build [Đ].
- **Measurements** (the same probe `08-measure.mjs`, before at `c5bbce98` in the table above → after at `f8f88a35` [Đ]): desktop 1440×900 — Needs you header 44 → **52**, body 856 → 806 with padding 16 → **0** (rows pad themselves), gutter 228 → 252 (the 720 px column); Machines no `<header>` → **52**, body padding 24 → **0**, gutter 641 → 25; Activity no `<header>` → **52**, body 900 → 806, gutter 906 → 232. Phone 390×844 — header 45 / — / — → **48** on all three, body 799 / — / 844 → 731 / 735 / 754, gutter 12 / — / 6 → **16 / 17 / 16**. Mount counts: the tree's DOM node kept through Workbench → Needs you → Machines → Activity → Workbench on both viewports (0 remounts; step 5 not needed).
- Gates at `ea48f2b9` [Đ]: `typecheck` 0; `typecheck:test` 75 = base; `npm test` **1595 / 0 fail / 1 skipped** (+7); kit-usage PASSED. Full `verify --real` on `4cbe7811` → `~/.cache/hv-learn/verify-final/` (result appended below). Shots eye-checked [Đ] (2 of 13): `needs-you-frame-1440-dark` — header "Needs you" + badge 2 + Delegate…, toolbar lanes + search, cards, no right-bar toggle; `machines-frame-390-dark` — 48 px header with badge, "+ Add machine", ⋯, toolbar tabs + search, list + detail (the toolbar's "Refresh" sat at the edge before the wrap fix). The 11 others decoded by the worker only (dimensions + luminance).
- Not verified: 11 shots by eye; the `insights-screen` and `workbench-frame` suites on the final tree (in the final verify); VI copy by eye.
- 2026-12-15 — **full `verify --real` on `4cbe7811` [Đ]: 43 pass / 0 fail / 0 timeout / 0 refused / 0 skipped, 394 s**, report sha256 `1ae0a78212cba75ea52c91d8cb2aa966a9ae8ca9c0fcc99c2ac02e47fe51ff21` (`~/.cache/hv-learn/verify-final/`). This is the merge candidate for tickets 01–12 of this spec: `herdview-v2-learn` = `main` (`0807b645`) + the spec's commits; merge, push and deploy await the owner's word.
- 2026-12-15 — **the parent's eye-check of all 13 shots [Đ]** (contact sheets at `~/.cache/hv-learn/sheets/`; the six phone shots were re-shot on `f8f88a35` and the files in `08-shots/` are from the worker's pre-fix build — the committed `needs-you-frame-390-*` and `machines-frame-390-*` show the single-row scrolling toolbar that `f8f88a35` replaced; the final layout is the one the `shell` step asserts and is described here): 1440 — Needs you: header + badge 2 + Delegate…, lanes + search one row, cards, Finished lane; Machines: "+ Add machine", segmented links + All/Online/Offline + search + "Refresh machines ⌄", table + Local host detail; Activity: header alone, links + All/Agents/Commits/Machines, Worth a look, Today, list, More views; workbench right bar "Agent 2 · Files · Git 3". 390 — Needs you: lanes then search (65 px band), cards; Machines: All/Online/Offline + search (field 174→374, inside the gutter), then "Refresh machines ⌄"; Activity: chips only, rows, list. Light variants match. Nothing clipped, nothing sideways. Two things seen on Activity and Machines at these shots went to the rubric as F23/F24 (pre-existing; tickets 22/23); F25 (the "0" badge) to ticket 20. Measured clean: the lane filter's last chip (275→312 in a 16→374 band, fade 0), the phone search field, the `hidden sm:flex` cross-page links. Observation: the toolbar band mounts only once the board confirms (`NeedsYouScreen.tsx:310`), so the header stands alone during the load.
- 2026-12-15 — after the round-3 fix (`653d4871`, ticket 10's Back button) the gates were re-measured on the final HEAD `a0a26935` [Đ]: full `verify --real` **43 pass / 0 fail / 0 timeout / 0 refused / 0 skipped, 417 s**, report sha256 `dcc29d58c0afdfce68e101f5f9e3497933ed4deed9b1dea5e7acfd93c44f6d13` (`~/.cache/hv-learn/verify-final2/`); `npm test` 1595 / 1594 pass / 0 fail / 1 skipped; `typecheck:test` 75 = base; kit-usage PASSED (kit 13 files, 1088 lines). **This is the merge candidate** (`herdview-v2-learn` @ `a0a26935` + this docs commit); merge, push and deploy await the owner's word.
- 2026-12-15 — **the harness under the suites, three fixes of the parent's** [Đ]: (1) `test/ui/firefox.mjs` waited for BiDi with 60 × 90 ms sleeps (5.4 s); on a box building three Next apps the same run failed three different suites (`kit`, `insights-real`, `s6-machines`) with "Firefox BiDi did not start" and each passed alone — it is now a time budget (`HV_FIREFOX_BOOT_MS`, default 20 s) and the error names the exit code and the last three stderr lines (`c134c60a`). (2) `ChatTranscript.tsx:276` kept its own `prefers-reduced-motion` copy beside the chat's helper — now `prefersReducedMotion()` from `follow-bottom.ts` (`7d51efa8`). (3) `tools` S10b timed out once under parallel load and passed alone (31/31); the final run at `--concurrency 2` had no flake. **Final full `verify --real` at `c134c60a` [Đ]: 43 pass / 0 fail / 0 timeout / 0 refused / 0 skipped, 529 s**, report sha256 `d34dddf5c3a504460927c46c441b09b115bf9e509a0388a2cb5756b6a5643f5a` (`~/.cache/hv-learn/verify-final6/`), project gates: `npm test` 1596 / 1595 / 0 / 1; typecheck 0; `typecheck:test` 75 = base; kit-usage PASSED. Merge candidate now: `herdview-v2-learn` @ `c134c60a` + this docs commit.
