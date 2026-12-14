# Learning from Orca — layout and UX of features

Read at `a81335d0a48` (2026-12-14). Paths are relative to `/home/bom/source/source-refs/orca/`.
Orca is an Electron + React + Tailwind app (shadcn `new-york-v4`, neutral base — `components.json`; 78
primitives in `src/renderer/src/components/ui/`; 4 570 `.tsx` under `src/renderer/src`). Scale is not the
lesson; the **written rules** and the **shell's shape** are.

## 1. The law comes first: `docs/STYLEGUIDE.md`

`AGENTS.md` § Design System: *all UI work — layout, colour, typography, spacing, component selection, UX
behaviour — must follow `docs/STYLEGUIDE.md`*; tokens live in one canonical file (`src/renderer/src/assets/main.css`);
*"don't invent new color values, font sizes, or shadow tiers when a documented one already covers the role"*.
Deep dives under `docs/styleguide/`: `color.md`, `components.md`, `native-chat.md`, `ux-rules.md`,
`ux-review-rubric.md`.

Rules herdview takes (L9, L10), with the line:

| Rule | Where |
|---|---|
| Never a hex in component code when a token covers it; a new token goes in `:root` and `.dark`; tints are `color-mix` against a token | `docs/STYLEGUIDE.md:24`, `docs/styleguide/color.md:47-53` |
| A token is a **surface + foreground pair**; `primary` is the single affirmative action, never decoration (`:41`); `accent` is hover/active for ghost buttons and rows, not a filled button; `destructive` is never Cancel (`:44`); `border` is hairlines, `ring` focus only (`:45`) | `docs/STYLEGUIDE.md:41-45`, `docs/styleguide/color.md:11-27` |
| List rows: idle transparent, hover `bg-accent`, keyboard-selected uses an inset ring recipe (flat `bg-accent` vanishes on light popovers), current row is `bg-accent` + `data-current="true"`; never invent a "selected" colour | `docs/styleguide/color.md:37-46` |
| Three elevation levels, no fourth: hairline border; `shadow-xs` for outline buttons and embedded cards; `shadow-floating` for popovers only | `docs/STYLEGUIDE.md:61-62` |
| Picking a primitive: Tooltip (icon labels), HoverCard (rich preview), DropdownMenu (click menu), ContextMenu (right-click), Popover (form/picker), Dialog (blocking decision only), Sheet (edge panel), Select (known list), Command in Popover (search); don't style one to act like another | `docs/STYLEGUIDE.md:68` |
| Tooltips only **name** controls: never for visibly labelled controls, interactive content, or critical messages | `docs/STYLEGUIDE.md:71` |
| Shortcut chips always through one component, only for bindings that really exist, never on Cancel / Dismiss / link actions | `docs/STYLEGUIDE.md:73` |
| **In-flight feedback by duration**: 0–100 ms none; 100 ms–1 s disabled only; 1–3 s disabled + spinner or label swap; 3 s+ stage labels. Pre-reserve the space (`width`, not `min-width`). Bind disabled at once; show loading after ~200 ms so local stays clean and SSH gets feedback | `docs/STYLEGUIDE.md:82`, `docs/styleguide/ux-rules.md:5-19` |
| Match siblings: adjacent components in one flow share icons, shortcut conventions and submit semantics | `docs/STYLEGUIDE.md:83`, `ux-rules.md:21-27` |
| **Fold arrows lead section headings** (chevron before the title, so every arrow sits in one column) | `docs/STYLEGUIDE.md:84` |
| **The back-out path is quiet**: Cancel / Dismiss / Close / Discard are ghost, no colour, no shortcut chip; Esc still works | `docs/STYLEGUIDE.md:85`, `ux-rules.md:29-31` |
| Reduced motion per element: `motion-reduce:` for movement, a still-but-working spinner, `motionSafeScrollBehavior()` for scripted scrolls | `docs/STYLEGUIDE.md:87` |
| Missing data shows the **direct action to acquire it**; toasts for transient results, inline persistent errors when the reader must act | `docs/STYLEGUIDE.md:88` |
| **Copy must not overclaim**: no result verb ("skipped", "verified", "deleted") without real result data; neutral process language while pending; no "please", "simply", "just" | `docs/STYLEGUIDE.md:81` |
| Settings subtext: one line (≈ 80 chars), says what the thing is, not how it works; omit what the title already says | `docs/styleguide/ux-review-rubric.md:23` |
| Every check must hold under 50–200 ms of SSH latency | `docs/STYLEGUIDE.md:97` |

The **review rubric** (`docs/styleguide/ux-review-rubric.md:11-32`) names what to judge on a screen:
progressive disclosure, action hierarchy, click count, default focus and Enter / Esc, keyboard navigation
(searchable surfaces for long lists), shortcut labels, alignment to a grid, copy quality, dialog size,
empty and error states, external links near the error they explain, affordance, density, cards (no card in a
card), side-by-side only when comparison is the point, animation, SSH latency. Ticket 11 rewrites this list
for herdview.

## 2. The shell: left column, rail, rail pages, right sidebar, status bar

`src/renderer/src/app-shell/chrome/use-app-chrome-layout.ts` derives every chrome decision from store state:
which view is active, whether the sidebar is saved open, right-sidebar open + tab, status-bar visible, rail
visible and width, and `workspaceChromeActive = activeView === 'terminal' && hasActiveWorktree` (`:110`).
Terminals are refitted in a layout effect *before paint* when a column changes (`:131`).

**Left column — one keyed slot that never remounts the list** (`app-shell/chrome/AppShellLeftColumn.tsx:11-21`):
*the list (its focus, local state, and dialogs such as Workspace details with an unsaved draft) must survive
view changes … moving it would remount it*. The column is `titlebar-left` + optional **app rail** + list in a
`flex-row`; a rail page collapses the list to zero width for layout only and keeps the saved state.

**App rail** (`components/app-rail/`): a vertical strip of destinations — tasks, automations, artifacts,
skills, plugins, mobile — each with a "Show … button" switch in Settings (`app-rail-destinations.ts:16-47`);
re-opening the current destination is a no-op so its page state is kept (`:81-87`). Not taken for herdview
(K10's sidebar already carries Needs you + the tree; the footer has Activity and Settings).

**Rail pages** (`components/rail-page/RailPage.tsx:7-13`): *one frame for every rail page: a flush surface with
a 52 px header band, an optional 42 px toolbar band, an optional notice band and the page's own body. Narrow
(under 640 px) is a container query only, so a resize never re-parents a control or drops focus.*
`--rail-page-gutter` is the one edge every band, row and hairline lines up with (24 px; 16 px narrow);
scrollers are never padded — rows pad themselves, so sticky cells and hairlines stay aligned (`:10-11`;
the gutter tracker that keeps sticky cells aligned at `:22`). Parts: `RailPageHeader`, `RailPageToolbar`, `RailPageSearch` (+ its shortcut), `RailPageSortHeader`,
`RailPageFilterPill`. **Taken** in ticket 08 for Needs you, Machines and Activity.

**Right sidebar = activity bar + panel** (`components/right-sidebar/`): a vertical, sortable icon bar
(`activity-bar/`, drag, overflow menu, position menu, keyboard menu) with items explorer, workspaces, source
control, pr-checks, checks, ports, vault, plugin panels (`activity-bar/right-sidebar-default-activity-items.ts:42-140`),
counts on items (`count`, `countLabel`, `:60-62`), a shortcut per item, and **per-view visibility**
(`visibility/right-sidebar-visibility.ts`, read by `use-app-chrome-layout.ts:164`). Width is measured and
clamped (`layout/right-sidebar-width.ts`, `use-right-sidebar-panel-width.ts`), the seam is a resize band.
herdview already has the VS Code shape (`workbench-dock.ts:11`, `"agent" | "files" | "git"`, ticket 22); ticket
08 adds counts and the visibility rule.

**Status bar = composable segments with a visibility menu** (`components/status-bar/`): attention pill,
git blame, caffeinate, pet, usage, accounts, host connections, updates, resources, plugins; the user toggles
segments (`composition/StatusBarVisibilityMenu.tsx`, `use-available-status-bar-toggles.ts`). The **attention
pill** (`attention/StatusBarAttentionPill.tsx`) opens a popover of what waits (`StatusBarAttentionPopover.tsx`).
herdview has no status bar by decision (K3: connection, scope and pane count live in `header.actions`); the
**popover of who waits** is taken for the header pill (ticket 07).

## 3. Attention: a contract, a policy, a count with a lineage

`src/renderer/src/attention/` is a provider-neutral boundary (`agent-attention-contract.ts:1`):

- **Unread reasons**: `agent-completion`, `terminal-bell`, `manual-mark-unread`, `legacy` (`:4-6`).
- **A surface adapter answers** (`:58-70`): is there a live session; is *this exact surface the one the user
  is looking at right now* (`isSurfaceViewed`); is the workspace on screen; is it *active* (selected, even
  when the window is in the background); is it **muted**; which subject is on screen in a container.
- **A request carries flags** (`agent-attention-policy.ts:7-22`): `settlesTurn`, `hasFreshActivityEvidence`,
  `coordinatorOnlyNews` (*a dispatched worker finished: its coordinator gets the result, so the person gets
  nothing*), `botSpawnedNews`, `chatListOnlyNews`. A decision is `admitted` or names its cause (`:39-40`;
`muted-workspace` is decided at `:72`, a coordinator-only request is refused at `:74`).
- **Auto-ack by presence** (`agent-auto-ack-presence.ts`, `agent-auto-ack-surfaces.ts`): a request that is
  already on a viewed surface leaves no unread (`useReadOnScreenAttention.ts`, `on-screen-attention-scan.ts`).
- **Delivery**: notification sources and owners, mute per worktree (`worktree-notification-mute.ts`),
  hidden-workspace mute, a sound for the owner (`owner-notice-sound.ts`), window-foreground focus.
- **The count has a lineage** (`attention/unread/unread-badge-count.ts`, `unread-badge-lineage-invalidation.ts`):
  the dock badge is a selector over classified markers, so a cleared marker cannot linger.

**Taken** in ticket 07: reasons, cleared-by-viewing, mute per machine / space, "Finished · N". Not taken: bot
news, mail worktrees, the pet.

## 4. Settings: groups, search that finds a row, deep links that highlight, a scope per host

- **Density** (`docs/STYLEGUIDE.md:56`): 14 px row labels, 12.5 px help, 15 px section headings, rows ≥ 44 px
  (≈ 9 px vertical padding), selects 28 px, a centred column ≤ 720 px with ≥ 32 px gutters — scoped to the
  settings shell so shared primitives keep their defaults elsewhere.
- **Every card that holds rows is a `SettingsGroup`** (`components/settings/section-layout/SettingsGroup.tsx:1-30`):
  one 20 px side inset, rules between rows, **title outside the card**, `collapse`, subsections, nested rows at
  one indent step, a disclosure. Scroll-row and disclosure components are shared, never local padding.
- **Search**: fuzzy over setting labels (`settings/search/settings-search-fuzzy.ts`) plus a **keyword list per
  setting** (`settings-search-keywords.ts`), results as a list (`navigation/settings-search-results.ts`) that
  scrolls to and **highlights** the row (`section-layout/settings-target-highlight.ts:4-21`: an anchor id, or
  the rendered row found by title; the highlight measures the gap to the card's inner edge).
- **Deep links**: a target id watcher (`navigation/settings-deep-link-target-watcher.ts`), focus hand-off
  (`settings-target-focus.ts`), so another surface can send the reader to one switch.
- **Scope per host**: `host-scope/SettingsHostScopePicker.tsx`, `use-host-setting.ts` (a setting read and
  written per host), a scope label on the row (`setting-scope-label.tsx`); project trees and runtime hosts in
  the nav (`settings-project-tree.ts`, `use-settings-host-navigation.ts`).
- **Leave guard** for unsaved edits (`page/settings-leave-guard.ts`); lazy section renderers
  (`page/settings-*-section-renderers.tsx`, `settings-lazy-section-groups.tsx`) keep the first paint light.
- **Navigation metadata is built, not hand-written** (`navigation/build-settings-navigation-metadata.ts`,
  `useSettingsNavigationMetadata.ts`); keyboard navigation over the sidebar (`use-settings-keyboard-navigation.ts`).

**Taken**: row search + deep-link highlight (ticket 09), one page per machine (ticket 10, L7), row hint states
(ticket 10). Not taken: host-scope picker as a global mode (herdview has no per-host global scope; the machine
page carries the per-machine values instead), leave guard (herdview settings save at once).

## 5. Chat: what the composer must consider, and how a chat is sized

Orca's chat is bot-centric (connectors, automations, offer cards) and mostly not for herdview (L2). Two
pieces are:

- **The composer never renders alone** (`components/native-chat/composer/AGENTS.md:1-20`): any change must
  consider the find bar overlay, *Jump to latest*, the worker island, the docked task list, the goal banner,
  the question card (which replaces the composer), queued messages, the usage-limit card joined to the
  composer; and check stacking order, gaps, shared left and right edges, the icon column, and the narrowest
  width (320 px) as well as 390 and 720, both themes — with a **fixture shot before and after**.
  Taken in ticket 03 (fixture) and ticket 01 (mode table).
- **Chat type scale** (`docs/styleguide/native-chat.md`): five steps and no others, redefined from the Text
  size setting so every tier scales together; `text-chat-code` follows the Code size setting; colours mixed
  toward the foreground so they pass contrast in both themes. Not taken as settings (O6); the *principle* —
  one scale, no arbitrary sizes — is already K8.

**Drafts** persist in IndexedDB with a journal (`components/native-chat/drafts/`); a "draft not saved" icon
when the write failed. Taken in ticket 02 (in `prefs`, smaller).

## 6. Phone

Orca's mobile app is a separate Expo workspace (`mobile/`) with **one route per settings area**:
`mobile/app/terminal-settings.tsx`, `terminal-font-settings.tsx`, `terminal-keys.tsx`,
`appearance-settings.tsx`, `native-chat-settings.tsx`, `voice-settings.tsx`, `notifications.tsx`,
`connection-log.tsx`, `troubleshoot.tsx` (+ `troubleshoot-issue.tsx`), `pair*.tsx`, `new-workspace.tsx`.
The host is a route (`mobile/app/h/[hostId]`), so a host's screen has its own address.

herdview keeps the long page (L6, O8). The **troubleshoot / connection-log pages** are the idea to keep for a
later ticket: a per-machine page (ticket 10) that shows the bridge / pairing state and a log of the last
connection attempts, reached from the machine's row.
