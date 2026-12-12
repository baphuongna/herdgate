# Kit screens (non-`agent*`): what they are and how herdview can use them

Scope: the 32 screens under `herdview/vendor/tavrix/code/screens/` whose names do not start with `agent`.
Kit root: `/home/bom/source/herdgate/herdview/vendor/tavrix/code/`. Section numbers such as "§10" refer to
`docs/specs/2026-12-10-herdview-v2-nextjs/05-screens.md`. Decisions K1–K7 are in
`docs/specs/2026-12-12-herdview-v2-kit-first/README.md`.

All screens share these conventions:
- Every screen except `onboarding-website/brand/tone/ready` renders inside `AppShell` and takes
  `...AppShellProps`. The screen's own `nav`/`groups`/`active` come first and the caller's props come last, so
  `{...shellProps}` **overrides the screen's demo menu**. The pilot's `useKitShell()` depends on this.
- **Data props are almost always *initial* values.** Each screen copies them into local `useState`. Edits stay
  local and are reported through `onSave`/`onDecide`/… only where such a callback exists. Several screens
  (`integrations`, `kanban`, `files`, `folder`, `assistant-home`, `analytics` period, the shell's chat list) run
  their actions **only as local or fake effects** (a timer, then a toast) and have no callback.
- State props follow one pattern: `loading` (skeletons that keep the final layout, wrapped in `Loading` with
  `role=status`) and `empty` (an `EmptyState` with an action). Only `inbox` has a `labels` prop for its strings.
  Error states do not exist anywhere in this scope.
- Responsive behaviour uses **container queries**, not the viewport. `ui-as` is the shell root and `ui-as-main` is
  the page. The shell turns into its phone form at **≤ 900 px of the shell's own width**, and most pages reflow at
  `ui-as-main` ≤ 600 px. At 390 px every screen below is in its phone form.
- Theming uses `--aui-*` tokens with light fallbacks. Dark mode applies under `.dark` or `[data-theme="dark"]` on an
  ancestor.

---

## 1. app-shell (the frame of every herdview view)

Files: `index.tsx` (248, the typed public API), `shell.tsx` (9 892, an untyped `@ts-nocheck` port of upstream's
minified chunk), `index.css` (4 429), `icons.ts` (989), `hugeicons.tsx`, `demo.tsx` (`ScreenStage`,
`useScreenNavigate`), `demo.css`.

### What it is
A three-column app frame (CSS grid `side | main | panel`):
- a resizable **sidebar** (workspace menu, search ⌘K, menu, groups/projects/chats, side cards, account menu);
- the **page** (`children`) as a rounded inset panel on a gray page (`layout="inset"`, the default) or edge to edge
  with hairlines (`layout="flat"`);
- an optional resizable and foldable **work area** on the right with tabs.

It also brings an optional app **rail** left of the sidebar, an optional full-width **header**, and a ⌘K
**command palette**. The root has `min-height: 560px; height: 100%`. `.ui-as-main` is the scroll container
(`overflow-y: auto`, `container: ui-as-main`).

### Props (`AppShellProps`, index.tsx:78–131; defaults from shell.tsx:2455–2485)
| Prop | Type | Default / notes |
|---|---|---|
| `children` | ReactNode | the page |
| `active` | string | **matched by label** against nav items, group items, projects and chat titles (`aria-current="page"`) |
| `onNavigate` | `(label: string) => void` | **string labels only, no ids.** It is called by nav, group items, projects, the rail, the back row, the palette's "Go to" commands, and by fixed menu items (see "Fixed English" below). Labels must be unique, and a machine called "Settings" would collide with the view. |
| `workspace` | string | `"Acme"`. Its first grapheme becomes the logo letter. |
| `workspaceMeta` | string | `"Pro · 8 members"`, shown in "Switch workspace ▸" |
| `user` | `{name, avatar?, email?}` | `{name:"Alex Morgan"}`. Without an avatar it shows initials. **The email is invented** as `first@workspace.com` when missing. |
| `nav` | `ShellNavItem[]` = `{label, icon: HugeIcon, count?}` | **default New chat / Folders / Integrations**. It is **shown even when `groups` is given**, so pass `nav={[]}` or your own list (SettingsShell does). `count` renders `999+` at most. |
| `projects` | `string[]` | `["Q3 Campaign","Brand assets","Hiring","Research"]`. Shown under a fixed "Projects" label with a folder icon. Hidden when `groups` or `chats` is given. |
| `groups` | `ShellNavGroup[]` = `{label, items: ShellNavItem[], empty?: ReactNode}` | Labelled sections that replace the projects. **`empty` is the only ReactNode slot inside the sidebar**, and it renders only while `items` is `[]` (class `ui-as-side__empty`: 13 px, faint colour, hidden when the sidebar is collapsed). |
| `chats` | `ShellChat[]` = `{id,title,folder?,pinned?,unread?}` | Turns projects into folders that hold chats. Sections: **Pinned / Projects / Chats** (fixed labels). See ChatRow below. |
| `chatsLoading` | boolean | skeleton rows in place of the chats |
| `onOpenChat` | `(chat) => void` | default `onNavigate(chat.title)` |
| `setup` | `ShellSetupGroup[]` | three groups of sample onboarding tasks; drives the "Getting started" card (`SetupGuide`) |
| `sidebarWidth` / `panelWidth` | `{default?,min?,max?}` | sidebar 272 (220–380), panel 360 (280–560). The panel's default and max are scaled by `width/1440` when the shell is wider than 1440. |
| `workArea` | `WorkAreaOptions \| WorkArea` | see "Work area" below |
| `panel` | ReactNode | shortcut: plain content becomes the only tab, named `panelTitle`. ⚠ The `+` New-tab button still shows, with **sample "Suggested" sources** (GEO…, Design tokens…), because `newTab` defaults to `{}`. Use `workArea={{tabs, newTab:false}}` instead. |
| `panelTitle` | string | `"Workspace"`. Also used in "Open/Close/Resize {title}". |
| `panelHeading` | ReactNode | the tab's label in place of the title |
| `back` | `{title: ReactNode, label?: string}` | replaces the workspace menu with a "← title" row that calls `onNavigate(label ?? "Back to app")`, and **hides the side cards** |
| `defaultPanelOpen` | boolean | `true` (always closed in the phone form) |
| `defaultCollapsed` | boolean | sidebar collapsed to icons (no collapse when `rail` is set) |
| `header` | `{title: ReactNode, actions?: ReactNode} \| false` | a full-width bar of 48 px. Left cell: workspace menu and collapse button. Main cell: `title` and `actions`. |
| `sideCards` | boolean | `true`: the "New in {workspace}" news cards (two fixed sample items, "Shared folders" and "Scheduled chats") and "Getting started" |
| `className` | string | |
| `layout` | `"inset" \| "flat"` | `flat` also follows a `[data-shell="flat"]` ancestor |
| `rail` | `{items: ShellNavItem[], bottom?: ShellNavItem[], active?: string}` | an icon rail with the workspace logo (menu), app icons (a dot when `count > 0`) and the account at the bottom. The sidebar head becomes "All projects ▾" (a project filter applied to chats) plus a search icon. |

**Missing props:** there is no callback for the user menu (Log out, Language and Appearance only change local
state, see below), no `commands` for the palette, no `onCollapse`/controlled collapse, no controlled panel
open/close, no sidebar footer slot, no `status` slot, and no slot for the sidebar head.

### Sidebar anatomy (shell.tsx:3044–3276)
1. **Head**: the workspace button (logo letter, name, ▾) opens the **workspace menu**, or the `back` row. There is
   a collapse button. With `rail`, the head is the project-filter menu and a search icon.
2. **Search button** "Search… ⌘K" opens the palette.
3. **`nav`** group.
4. **`groups`** (label, then items or `empty`), **or** "Projects" plus `projects`, **or** nothing when `chats` is
   set.
5. **ChatRow** when `chats` is set (or skeleton rows while `chatsLoading`).
6. **Footer**: news cards (when `!back && sideCards`, dismissible, 2 → 0), the Getting started card, which expands
   into `SetupGuide` with a height animation and keeps its ticks in **local state only**, and the account menu.

Collapsed state (`data-collapsed`, desktop only): icons only, with `title` tooltips. Labels, empty texts and the
footer cards are hidden.

**ChatRow** (shell.tsx:3953–4703) is the richest piece and also the least usable with live data:
- It copies `chats` and `projects` into `useState` **on mount and never re-syncs**. It is remounted only by the
  project filter's key. New panes or renamed spaces from props would not show.
- Actions are all local, with toasts and **no callbacks**: drag to reorder chats and folders, drag a chat onto a
  folder, pin and unpin (hover pin button), Rename (inline input, ⌥⌘R), Mark unread (⇧⌘U), move to a project,
  Section Pinned/Chats, Share/Copy link (copies `origin/chat/{id}`), Copy as Markdown, Copy chat ID, "Open in new
  window" (a toast only), Archive (⇧⌘A). Folder menu items: Pin, Rename, Section, **Open project page** (the only
  one that calls out, via `onNavigate(folder)`), Archive chats, Remove project.
- It has two levels only (folder → chat). The **first project is expanded by default**. Labels "Pinned",
  "Projects", "Chats", "No projects yet" and "No chats yet" are fixed.
- On touch devices (`hover: none`) the ⋯ button is always visible and the pin button is hidden. On coarse pointers
  rows are 36 px high.

### Header (`header` prop)
With `header`, the grid gains a 48 px top row. `.ui-as-bar--side` holds the workspace menu and the collapse
button, and `.ui-as-bar--main` holds `title` and `actions`. In the phone form the side and panel bars are hidden
and the main bar gets 50 px of left padding (and 50 px on the right when a work area exists) to leave room for the
floating open-sidebar and open-panel buttons. Kit pieces for the title: `BarPick` ("current item ▾"),
`SectionHead`, `Tabs`, `SearchField`, `MenuSelect`, `FilterButton`, `ShellMenu`.

### Search / ⌘K (shell.tsx:2625–2642, 3293–3321)
- ⌘K or Ctrl+K anywhere inside the shell root (an `onKeyDown` on the root, so focus must be inside the shell)
  opens `components/command-menu` in a modal (`role=dialog`). Escape or a click on the backdrop closes it and
  returns focus to the search button.
- **Only the "Go to" group is built from props** (nav or groups items, plus projects when there are no groups).
  Choosing one calls `onNavigate(label)`. **Every other group is command-menu's own demo data**: "Suggestions"
  (Write an email, Ask assistant, Create a task, Add contact to CRM, Schedule a meeting), "Share" (Post an update
  to Slack, Save as a Notion page) and "General" (New document, Invite teammates, Upload files, Switch to dark
  mode). Running those does nothing in the shell (`onRun` only handles `go:`).
- **To use it for herdview's palette (§10 "Command palette", "New… dialog") the shell needs a fork**: add a
  `commands?: CommandGroup[]` prop (or `onRun`) and stop merging `commandGroups`. Alternatively, leave the shell's
  palette closed and mount `command-menu` directly (the shell's ⌘K handler would still catch the key first).

### Menus
- **Workspace menu** (fixed, shell.tsx:2740–2813): Invite people → `onNavigate("Members")`, Workspace settings →
  "Members", Analytics → "Analytics", Billing → "Billing", Usage & limits → "Billing", Members → "Members", Learn
  more ▸ (Documentation, Changelog, Help & feedback: **no handlers**), Switch workspace ▸ (`{workspace}` ✓,
  "Personal – Free", "Create workspace": no handlers). **None of this is herdview's.** A fork must replace it or
  make it a prop.
- **User menu** (fixed, shell.tsx:2835–2939). The header shows the avatar, the name and the invented email.
  Language ▸ English/Deutsch/Français/Español with flags, **local state only, not wired**. Appearance ▸
  System/Light/Dark, **local state only, does not change the theme**. Integrations → `onNavigate("Integrations")`.
  Settings → `onNavigate("Profile")`. Download apps, Changelog, Learn more ▸, and **Log out have no handler**.
  herdview needs Language (en/vi, §8), Theme (§8) and Settings, so this menu has to be forked or made a prop.
- **Exported `ShellMenu`** = `components/dropdown-menu` in the shell's popover look. Props: `items` (DropdownMenu
  items: `label, icon, logo, description, shortcut, checked, divider, danger, submenu, onSelect`), `align`,
  `side`, `title`, `header`, `className`, and `trigger({open, toggle})`. This is reusable as is for the pane menu,
  the row ⋯ menus and the header actions.
- `ShellPopover`, `MenuSelect` (a select as a menu) and `FilterButton` (`filter-menu` in a popover with an
  active-count badge) are exported. The right-click `Menu`/`useMn` context menu (shell.tsx:5585–5837, with
  submenus, keyboard handling and viewport flipping) is **not exported**. Use `components/context-menu`.

### Work area: `useWorkArea(options)` / `useShellWorkArea()` (shell.tsx:4764–4955, 4984–5272)
- `WorkAreaOptions`: `tabs` (`{id,title,label?,icon?,count?,content}` page tabs, or `{artifact, from?}` file
  tabs), `defaultTabs` (ids to reopen after the last tab closed; `"new"` adds a New tab), `initialTabs`,
  `artifacts` (`Record<name, ShellArtifact>`), `onOpenArtifact`, `onArtifactChange`, `newTab`
  (`{tools?, sources?, onOpen?} | false`), and `loading`.
- Returned `WorkArea`: `open(name, from?)` (an artifact tab, revealing the panel), `show(id)` (a page tab,
  revealing the panel), `openNew()`, `artifact(name)`, and `state` (typed `unknown`; it holds `tabs`, `active`,
  `select`, `close`, `reset`, …).
- **Page tabs stay mounted while hidden** (`hidden` attribute; Pane at shell.tsx:5135). Artifact and New tabs
  mount only while active. That suits live content such as a terminal, git or files view, which would not lose
  state on a tab switch.
- The tab **content is read from the latest `options.tabs` on every render** (`state.page(id)`), so content
  updates live. The **tab list itself is internal state**: a tab id added to `tabs` later does not appear until
  `show(id)` is called. Tabs carry a count badge and a close × (always shown). Keys: arrows, Home/End, Delete or
  Backspace closes. The strip scrolls to the active tab and shows a fade when it overflows. "+" opens a New tab.
- Missing: **no `onClose`/`onSelect` callbacks, no controlled `active`, no tab reordering, no per-tab status
  colour**, and no way to keep a tab from being closed.
- Built-in artifact viewers (from `ShellArtifact`): `doc` (a contentEditable rich-text editor with a toolbar and
  markdown shortcuts), `table` plus `sheet` (a spreadsheet with formulas, formats and row/column menus), `code`
  (`<pre>` with a Copy / Select all context menu), `image` (Wireframe blocks), `files` (a Finder-like folder with
  icons/list, sort by Name/Kind/Size/Modified, Quick Look, rename, duplicate, trash, search, back/forward), and
  `preview` (any ReactNode). `code` could show a file read; `files` could browse a tree, but the folder viewer
  edits locally and only reports `onArtifactChange`.
- The New tab (`WorkspacePanel`): a "Search or enter URL" field (it does nothing), **Tools** (default Terminal
  ⌃\`, Browser, Notes; each ⋯ "More" button has no handler) and **Suggested** sources. `onOpen(id)` is called; a
  source with `artifact` opens it in place.
- Panel sizing: 360 px wide by default (280–560). In the phone form it becomes an overlay drawer
  `min(360px, 100% − 56px)` from the right, with a scrim. **The work area is a side panel, not the main stage.**
  For the Workbench the terminal belongs in `children` (main), and the work area holds pane tools: git, files,
  chat sheet and evidence (§6, §7).

### Toasts
`useToast()` returns `[element, show(text)]`: a single "✓ text" toast for 2.2 s, `role=status`, absolutely
positioned at the bottom centre of the nearest positioned ancestor (the page in `.ui-as-main`, or the shell root
for ChatRow). There is no queue, no error or warning tone, no action button and no persistence. herdview's notices
(away, error, expiry, update available, §10) need `components/toaster` or `notification-stack`. Keep `useToast`
for "Copied" and "Saved" confirmations.

### Phone behaviour (≤ 900 px shell width; `@container ui-as`, index.css:2229–2520)
- The sidebar becomes an off-canvas **drawer** (`min(264px, 100% − 56px)`) with a scrim. A floating "open sidebar"
  button sits at top-left and a floating "open panel" button at top-right. The page takes the full width.
- The work area becomes a right-hand drawer, closed by default, closed by Escape or a scrim tap, and opened by
  `open()`/`show()` (the `reveal` counter).
- Focus moves into whichever drawer opens. The other regions become `inert`. Focus returns to the opener on close.
- No resizers; the collapse feature is replaced by the drawer.
- At ≤ 600 px: frame gap 6 px, menu submenus become inline accordions, news cards are hidden, `.ui-as-page`
  padding is `52px 16px 40px` (leaves room for the floating button) and the title is 20/26. Toolbars wrap, the
  search field takes a full row, and Tabs scroll horizontally.
- `pointer: coarse`: sidebar rows 36 px, menu items 40 px min, user button 40 px.
- **No bottom navigation, no "⋯" phone menu and no key-bar slot.** herdview's phone chrome (§10 "Phone chrome",
  §1 key bar) has to live in the page or the header actions.

### Exported for reuse (index.tsx:136–222)
Layout and states: `AppShell`, `useWorkArea`, `useShellWorkArea`, `EmptyState{title,text?,action?,icon?,bare?}`,
`Spinner{size?,label?}`, `Skeleton{width,height,radius}`, `Loading{label,children}` (role=status, aria-busy,
fades in after 150 ms), `WorkspacePanel`, `ArtifactChips{names,onOpen}`, `TemplateCard`, `Wireframe`.
Page toolbar: `SectionHead{title,count,left,right}`, `Tabs{items: string[],value,onChange}` (pill tabs, roving
keys), `BarPick`, `SearchField{placeholder,width,value,onChange}` (TextField sm, clearable), `SortButton`,
`ViewToggle` (grid/list), `FilterButton`, `MenuSelect`, `ShellMenu`, `ShellPopover`.
Utilities: `useToast`, `rovingKey`, `fileGlyph(name)`, `fileKinds`, `Icon{icon,size=16,stroke=1.9}`, `Flag{gb|de|fr|es}`
(**no Vietnamese flag**), `defaultProjects`, `sampleArtifacts`, `sampleSources`, and about 24 Hugeicons
(AnalyticsIcon, ChatsIcon, SettingsIcon, ComputerIcon, Moon02Icon, Sun03Icon, Plug01Icon, UserIcon, …). More
icons are in `app-shell/icons.ts` (Search01Icon, MoreHorizontalIcon, PinIcon, Folder01Icon, Copy01Icon, …).
CSS page classes: `.ui-as-page`, `.ui-as-page-title`, `.ui-as-page-sub`, `.ui-as-center`, `.ui-as-toolbar`,
`.ui-as-rise` (staggered entrance, `--i`), `.ui-as-icon-btn`, `.ui-as-file-grid`.
`demo.tsx` exports `ScreenStage` (a 1440×900 scaled canvas, demo only) and `useScreenNavigate` (catalog routing,
demo only).

### Fixed English (no prop)
"Search…", "⌘K" (shown even on Linux and Windows; Ctrl+K works), "Projects", "No projects yet", "Pinned",
"Chats", "No chats yet", "All projects", "New project", the whole workspace and user menus, "New in {workspace}",
"Shared folders" and "Scheduled chats" with "Full changelog", "Getting started", "{n}% done" with "Let's go!",
"Great start!", "Almost there!" and "All done!", "Back to app" (when `back.label` is not given), "New tab", "Search or
enter URL", "Tools", "Suggested", "No tools connected yet", "Nothing suggested right now", "Nothing here yet",
"Workspace" (the `panelTitle` default), every aria label ("Open sidebar", "Collapse sidebar", "Resize sidebar",
"Close {panelTitle}"…), all ChatRow menu items and toasts, the palette's demo groups, and every doc, sheet and
Finder string. K7 accepts kit English. The menu *contents*, however, are wrong for herdview and not only English.

### Kit pieces it is built from
`command-menu`, `dropdown-menu`, `filter-menu`, `popover`, `setup-guide`, `skeleton`, `spinner`, `empty-state`,
`text-field`, `icon-button`.

### herdview fit
- §10 Shell: "Switch views" → nav and `onNavigate`. "Tab strip with live badges" → work-area tabs (`count`) or the
  nav `count`. "Command palette" → ⌘K (**needs commands from props**). "Toasts" → partly. "Dialog host / Esc" →
  the shell handles Escape for its own drawers and menus only. "Phone chrome" → the drawers. "Status bar" → **no
  slot**: put it in `header.actions` or in the page.
- §2 Explorer (host → space → pane): **does not fit `chats`.** It has two levels, no live re-sync, local-only
  actions and fixed labels. Choose one: (a) `groups` with one group per host whose items are spaces, with panes
  opened in the page; (b) the **`groups[i].empty` slot** with `items: []` to place a kit `tree-view`/`agent-tree`
  inside the sidebar (it works, but is hidden when the sidebar is collapsed and is styled as faint text, so the
  tree must set its own colours); (c) fork ChatRow so it is controlled (`chats` synced, plus
  `onRename/onPin/onMove/onArchive` callbacks) with three levels. (c) gives the kit look with herdview's jobs.
- §8 Settings → the `back` row plus `groups` (see SettingsShell).
- v2 data: views from `useKitShell` (the pilot, `herdgate-kit/herdview_v2/src/screens/kit-shell.tsx`), machines
  from `lib/client/hosts` (`useHosts`, `hostLabelOf`), counts from the agents inbox (`client/subagents.ts`).

### Verdict: **fork** (`herdview_v2/src/screens/app-shell/`), with a narrow, recorded diff
1. A `commands` prop (palette groups and an `onRun` that receives the full id); drop the demo `commandGroups`.
2. `workspaceMenu?: DropdownItem[]` and `userMenu?: DropdownItem[]` props, or `false`. Wire Language (en/vi),
   Theme (system/light/dark) and Settings to herdview, and remove Log out, Billing and Members.
3. A controlled ChatRow (re-sync `chats`, callbacks), or leave it unused and render the explorer through `groups`.
4. Optional: a `footer` slot in the sidebar (status, connection) and `onTabClose`/`onTabSelect` in `useWorkArea`.

Everything else (layout, drawers, resizers, tabs, `ShellMenu`, `Loading`, `EmptyState`, `SectionHead`, `Tabs`,
`SearchField`) can be **imported as is**. Without the fork, the shell can still be imported today with
`nav`, `projects` or `groups`, `sideCards={false}` and `header`, but the user and workspace menus and the palette
would show items that do nothing or belong to another product.

---

## 2. app-shell-flat
**What it is:** the same `AppShell` with `layout="flat"` (a gray sidebar and an edge-to-edge page split by
hairlines) and a default `header`: `BarPick(active ?? "Home")` with Share and More icon buttons that **have no
handlers**. It has no CSS of its own; the flat rules live in app-shell's index.css. The phone form is the same as
app-shell's.
**Props:** `AppShellFlatProps = Omit<AppShellProps,"layout">`. `header` replaces the default header.
**Built from:** app-shell (`AppShell`, `BarPick`, `Icon`).
**herdview fit:** a denser frame for the Workbench (§1), where a terminal wants every pixel and the inset rounding
wastes about 8 px per side. It suits the same views as app-shell.
**Verdict:** **import as is** (once app-shell is forked, point it at the fork or pass `layout="flat"`). Always pass
your own `header`, because the default Share and More buttons do nothing. Recommended for the Workbench view;
`inset` for the others, or flat everywhere for a consistent look.

---

## 3. Shared settings layout (`settings-general/settings-layout.tsx`, `settings-profile/settings-rows.tsx`)

**What it is:**
- `SettingsShell({active, …AppShellProps})` is `AppShell` with `nav={[]}`, `groups={settingsGroups}` and
  `back={{title:"Settings"}}`. Every AppShell prop still wins. The back row calls `onNavigate("Back to app")`.
- `settingsGroups` is **fixed sample IA**: Personal (Profile, Preferences, Notifications, Privacy) and Workspace
  (General, Members, Models, Security, Billing). `SettingsPage` is a union of those nine labels, and `active` is
  typed to it, so herdview's own sections need `groups` passed explicitly plus a cast, or a small local
  `SettingsShell`.
- Skeleton parts: `SettingsSkeletonCard{label,className}`, `SettingsSkeletonRow{row,title,note,control}`,
  `SettingsSkeletonLine{width,bar,line,inline}`, `SettingsSkeletonControl{kind:"field"|"button",width}`,
  `SettingsSkeletonSwitch`, `SettingsSkeletonGhost` (a real control, invisible, under a gray shape), and
  `SettingsSkeletonArea` (a text area). All keep the final layout.
- `settings-profile/settings-rows.tsx` holds the generic row kit: `SettingsHead{title, children}`,
  `SettingsCard{label, alone?, prefix}`, `SettingsRow{title, note, as:"div"|"label"}`, `SettingsLabel`,
  `SettingsControl`, and `SettingsSelect{label,value,options,icon,onChange}`. Every part takes `prefix`
  (`ui-sp`, or `ui-sg` to match the other screens).
- `settings-security/focus.ts` provides `focusAfterRemove` and `useReturnFocus`. `settings-security` exports
  `SkeletonEmpty`.

**Page layout (all settings-*):** `.ui-as-page` → `h1.ui-as-page-title` → `p.ui-as-page-sub` → for each section,
`header.ui-sg-head` (h2 and an optional p, plus a right-hand button in the `ui-ss-head` variant) →
`section.ui-sg-card` of `.ui-sg-row` rows (label and note on the left, a control on the right) → a "Danger zone"
card with an **inline typed confirmation**. Every change is saved at once and confirmed with a `useToast`.
At `ui-as-main` ≤ 600 px, rows stack (label above control, the control 100 % wide), except a switch, which stays
beside its label.

**herdview fit:** §8 Settings (all 10 jobs) as **compose (K2c) on SettingsShell plus settings-rows**, each
section a herdview settings group: Appearance, Language, Terminal, Notifications, Machines, Keyboard, Quick
replies, Data, About. v2 sources: `components/settings/{AppearanceSection, TerminalAlertsSections,
MachinesKeysRepliesSections, DataAboutSections, DiagnosticsDialog, GuideTips}.tsx`, `ui/settings/{shared,
lang-switch}.ts`, `client/prefs.ts`, `notify.ts`, `alerts.ts`, `shortcuts.ts`, `key-bindings.ts`,
`settings-data.ts` and `diagnostics-report.ts`. "Search settings" (§8) has no kit equivalent: put a
`SearchField` at the top of the page, or in `groups[0].empty` in the sidebar.
**Verdict:** **import `SettingsShell` (with herdview `groups`) and `settings-rows` as is**, and compose each
section. This is the strongest reuse in the settings area. The individual settings screens below are reference
layouts only.

## 4. settings-general
**What it is:** the workspace basics. An icon card (upload, replace or remove, PNG/JPEG up to 512 KB), name, a URL
with a fixed `app.workspace.ai/` prefix (slugified on blur), a "Company context" TextArea with a token count, and a
Danger zone (delete the workspace after typing its name).
**Props:** `workspace?: {name,slug,context,icon?}`, `onSave(ws)`, `onDelete()`, `loading`, and shell props.
Fixed: every label and the URL prefix.
**Built from:** button, text-field, text-area, and settings-layout.
**herdview fit:** only as a pattern. The typed-name danger confirmation fits §3 "removal asks twice" and §8 Data
"reset". The upload row does not apply.
**Verdict:** **borrow layout only** (the danger-zone confirmation and the field rows).

## 5. settings-preferences
**What it is:** personal preferences. Default chat and image models (ModelPick plus an "Auto" nudge), **Language
(Select with flags) and Appearance (SegmentedControl System/Light/Dark)**, a "Find app actions" switch with a Beta
badge, Chat tools as checkbox tiles, Custom instructions (a switch and two expandable TextAreas saved on blur), and
Memory (a list with forget, or "Clear all" with confirmation, plus an empty state).
**Props:** `preferences?: Preferences` (`chatModel,imageModel,language: "English"|"Deutsch"|"Français"|"Español",
theme,findActions,tools,instructionsOn,about,style,memories`), `providers?: ModelProvider[]`, `onSave(prefs)`,
`loading`, `empty`. The language list is fixed to four entries (**no Tiếng Việt**). Tool tiles and all copy are
fixed.
**Built from:** button, segmented-control, select, switch, text-area, settings-models (`ModelPick`,
`AutoExplainer`), and settings-security/focus.
**herdview fit:** §8 Theme and Language. The Language and Appearance card is exactly herdview's
(`client/prefs.ts`, `lib/i18n.ts`, `ui/settings/lang-switch.ts`). The Memory list resembles §7 "Quick replies:
templates" (a list with remove and clear all).
**Verdict:** **borrow layout**. Copy the Language and Appearance rows using `Select` (en/vi) and
`SegmentedControl`. Importing it would bring model pickers and AI copy that herdview does not have.

## 6. settings-notifications
**What it is:** a Digest card (a switch, "Send at" with a time Select, a weekly report switch), "Notification types"
(one row per type with a channel Select, plus a "Notify on ▾" ShellMenu that applies to all), and "Quiet hours"
(a switch, then from/to time Selects).
**Props:** `notifications?: {digest,digestTime,weeklyReport,types: {id,title,note,channel}[],quiet,quietFrom,
quietTo}`, `onSave(n)`, `loading`. **Types are data**, but channels are fixed (`both|email|mobile|inbox`,
exported `notificationChannels`). Times are fixed lists. "Europe/Vienna" is fixed text.
**Built from:** select, switch, ShellMenu, and settings-layout.
**herdview fit:** §8 Notifications "on/off, sound, quiet hours" (`client/notify.ts`, `alerts.ts`). Quiet hours
match one to one. The per-type rows could become herdview alert kinds (agent waiting, run done, run failed,
disconnect), but the channel Select (Email/Mobile/Inbox) does not fit: herdview needs on/off and sound.
**Verdict:** **borrow layout** (the SwitchRow and TimeSelect pattern and quiet hours). A fork would only rename
channels to "Sound and banner / Banner / Off", which is cheap. Acceptable if the owner wants the import path.

## 7. settings-privacy
**What it is:** switches for data and cookies (with an inline per-browser cookie panel), product emails, **Active
sessions** (a device tile, name, "This device" badge, meta, "Sign out" per row, "Sign out others"), chats shared
by link (scope, copy, stop sharing), and a Danger zone (export my data, delete all chats with confirmation).
**Props:** `privacy?: {adMeasurement,analytics,training,cookies,updates,sessions: {id,device:
"laptop"|"phone"|"desktop",name,meta[],current?}[],shared[]}`, `onSave`, `onExport`, `onDeleteChats`, `loading`,
`empty`.
**Built from:** button, segmented-control, switch, and the settings-layout and notifications/security helpers.
**herdview fit:** the **Active sessions** list fits §3 "Pair a device / pairing remembered and synced"
(`client/cloudPairing.ts`, `credential-sync.ts`, and v2 `components/machines/PairingsSection.tsx`): paired
devices with "This device" and revoke. The Danger zone "Export my data" fits §8 Data "export" (`settings-data.ts`).
**Verdict:** **borrow layout** (the sessions list and the export/delete danger rows).

## 8. settings-security
**What it is:** Email domains (add, **verify through a DNS TXT record with an async `onVerifyDomain`**, a
pending/verified badge, remove), Sign-in (join by domain, SSO, two-step, session length Select), Identity provider
URLs with copy buttons, an IP allowlist (add and remove CIDR rows), and a "Sign out everyone" inline confirmation.
**Props:** `security?: {domains,joinByDomain,sso,metadataUrl,twoStep,session,ipRanges}`, `onSave`,
`onVerifyDomain(domain) => Promise<boolean>`, `onSignOutAll`, `loading`, `empty`. Exports `SkeletonEmpty` and
`securitySessionLengths`.
**Built from:** button, select, switch, text-field, settings-layout, and `focus.ts`.
**herdview fit:** the "add → pending → verify (async) → verified, remove" row pattern fits §3 "Pair a device: show
code, confirm, verify" and §8 "Machines: saved hosts". The copy-value rows fit §3 "Connection dialog: bridge URL"
(copy the Bridge URL). The add-row form fits "Add a machine".
**Verdict:** **borrow layout** (the domain verify rows and the copy rows). The best settings-style reference for
machine pairing.

## 9. settings-profile
**What it is:** picture (upload up to 10 MB), first and last name (saved on blur), role (a Select with icons), email
(read-only, "Change" sends a link), timezone, first weekday, personal context, password. It also ships
**`settings-rows.tsx`**, the generic row kit (see §3).
**Props:** `profile?: SettingsProfile`, `onSave`, `loading`. Roles, timezones and weekdays are fixed exported
lists.
**herdview fit:** herdview has no accounts (the pilot uses "the operator is whoever holds this device"). Only the
row kit is useful.
**Verdict:** **not useful as a screen; import `settings-rows.tsx` as is.**

## 10. settings-members
**What it is:** a Members tab (overview figures, a note, search plus a role filter, Export CSV, an "Invite members"
popover, a bulk bar once rows are ticked, a members table with role and plan menus, a usage bar and a More menu)
and a Teams tab.
**Props:** `members?: WorkspaceMember[]`, `teams?`, `me?`, `defaultTab?`, `loading`, `empty`. **No callbacks**:
everything is local, with toasts.
**Built from:** button, checkbox, filter-menu, text-field, and helpers from crm, kanban and security.
**herdview fit:** the table with checkboxes, a bulk bar and a per-row ⋯ menu resembles a machines list with bulk
remove (§3), but `data-table` is the better base.
**Verdict:** **borrow layout only** (the bulk bar and the table toolbar), if at all.

## 11. settings-models
**What it is:** default chat and image models (`ModelPick`, `AutoExplainer` with a Model Wheel), providers grouped
by region with a per-model switch and access menu, custom endpoints, and API keys.
**Props:** `providers?`, `defaultChat?`, `defaultImage?`, `keys?`, `onSave(state)`, `loading`, `empty`. It
exports `ModelPick`, `AutoExplainer` and `sampleProviders`.
**herdview fit:** at most §7 "Agent manifests: what each agent is and runs" (claude, codex, pi with a switch per
agent). That is weak, because herdview does not configure models.
**Verdict:** **not useful** (perhaps `ModelPick` as a picker that shows logos).

## 12. settings-subscription
**What it is:** the current plan and upcoming bill, four usage meters, plans with a monthly/yearly toggle and a
comparison table, a Workflows add-on, billing details edited inline, invoice history, and Cancel with a popover.
**Props:** `loading`, `empty` only. **All data comes from module constants** (`billingPlan`, `billingOffers`,
`billingUsage`, …), with no data props.
**herdview fit:** none. The usage-meter row is the only borrowable piece (Insights usage), and `usage-meter`
exists as a component.
**Verdict:** **not useful.**

---

## 13. inbox (Agent / Inbox)
**What it is:** "everything the orchestrator needs from you". Left, a list (`listbox`) with a title and count, an
Open/Done segmented tab, rows with a kind glyph, the question, the task and an age, and an unread dot. Right, the
item: meta (kind, Approval badge, task · age), the question as h2, context, then by kind **decision** (option cards
with pros, cons and a Recommended badge), **pick** (thumbnails), **approval** (facts) or **question** (free text
with suggestion chips). A footer holds "Or tell it something else…", Later, Decline and Send/Approve. Sent items
show "Sent – it'll take it from here", fold away and move to Done, where Reopen restores them. "You're all caught
up" lists running tasks. The **work area "Task" tab** shows goal, status, project, started, steps (with "Needs
you"), artifacts as chips and "Decided" history. Keys: j/k or ↑/↓, 1–9 pick, r or / write, l later, Enter send,
Esc. **Below 640 px of its own width the list and the item take turns** (a Back button, Esc).
**Props:** `items?: InboxItem[]` (re-synced when the prop identity changes; this screen does re-sync), `running?`,
`defaultTab?`, `defaultSelected?`, `onDecide(id, answer: "approve"|"decline"|{option?,text?})`, `onLater(id)`,
`onReopen(id)`, `onSelect(id|null)`, `tasks?: Record<task, {goal,project,status,started,steps,artifacts}>`,
`artifacts?`, `defaultOpenArtifacts?`, `onOpenArtifact(task,name)`, `onArtifactChange`, `suggested?`, **`labels?`
(about 16 strings, the only screen in scope that exposes them)**, `loading`, `empty`, and all shell props (they
override the screen's own nav: Thread, Inbox, Tasks, Memory, Settings). Fixed: the kind labels ("Decision", "Pick
one", "Approval", "Question"), the empty-state copy and toasts, and `workspaceMeta="Pro · Personal"` (overridable).
**Built from:** button, app-shell (`useWorkArea`, `ArtifactChips`, `EmptyState`, `Loading`, `Wireframe`,
`rovingKey`, `useToast`), and icons from agent-chat and agent-chat-rail.
**herdview fit:** §4 Agents, "Inbox of requests needing a human", "Reply from the row" and "Decision card: a native
prompt with choices": `decision` with `options`, or `question` for free text. "Request detail: phase, outcome,
verdict" fits the Task tab (status, steps, Decided). Data: `client/subagents.ts` and `protocol/subagents.ts`
(requests), `client/s7-prefs.ts` (`knownState`, `outcomeWordKeyOf`), `request-outcome.ts`, and
`client/s7-agents.ts` (sending the reply). An answer maps as follows: `{option}` sends the choice key,
`{text}` sends a text line, and approve/decline send y/n keys.
**What does not fit:** herdview's reply has **three modes (shell line / text / key)**, while the inbox has one
free-text field. A "Filter by lane and by host" control is missing (it could be added via shell `groups` per host
plus a lane `Tabs`). Items are not grouped by host. "Later" reorders locally. The 1.1 s "Sent" animation assumes
the send always succeeds.
**Verdict:** **import, then fork if the three reply modes are required.** Import works with `labels`, `items`
from an adapter, `onDecide` → `s7-agents` send, and shell props from `useKitShell`. Fork only to add an
input-mode `SegmentedControl` (shell/text/key) in `.ui-ib-foot` and an error path for a failed send. It is
complementary to `agent-inbox-board` (another reviewer's scope): board for lanes, inbox for answering.

---

## 14. folder
**What it is:** one folder's page. A breadcrumb "Files / name", a "← Files" back link, a head (FolderMark, h1, a
More `ShellMenu` with Rename, Copy link and Delete folder, Share, Upload files), then file `TemplateCard`s in a
grid, with an empty state "No files yet" and "Work in folder".
**Props:** `folder?`, `folders?: FolderItem[]`, `loading`, `empty`, and shell props. **No callbacks**: Rename
shows "coming soon", Delete navigates to "Folders", and Upload is local.
**Built from:** button, app-shell (`ShellMenu`, `TemplateCard`, `EmptyState`, `Loading`), and files/folders.
**herdview fit:** the README maps it to the **head of one machine's page** (§3 "Machine detail"): breadcrumb
"Machines / host", back link, a mark and the host name, a ⋯ menu (Rename, Copy address, Remove twice), and
primary actions ("Check again", "Open terminal"). v2: `components/machines/MachineDetailScreen.tsx`,
`ui/machines/useHostHealth.ts`, `health-model.ts`.
**Verdict:** **borrow layout only** (the `.ui-as-crumbs`, `.ui-as-back` and `.ui-as-folder-head` markup and
CSS). The file grid does not apply.

## 15. files
**What it is:** the Folders page. A title and subtitle, `SectionHead("Folders", count, left=Tabs All/Shared/
Private, right=SortButton, ViewToggle, SearchField, "Create folder")`, folder cards (grid or list), then a second
SectionHead for "File templates" with `FilterButton` (Type) and TemplateCards. Each list replays its rise animation
when a control changes. There are empty and "no match" states.
**Props:** `folders?`, `templates?`, `loading`, `empty`, `onOpenFolder(name)`. Create and Add are local.
**Built from:** button, filter-menu, and app-shell toolbar pieces.
**herdview fit:** **the reference for a list page with a toolbar.** Machines list (§3 "List machines with health",
"Search hosts"): `SectionHead("Machines", n, left=Tabs All/Online/Offline, right=Sort, ViewToggle, Search, "Add
machine")` with machine cards; the grid/list toggle matches "fleet board / table". Data:
`client/machines.ts`, `machines-table.ts`, `hosts.ts`, and v2 `components/machines/{MachinesScreen,
FleetSection, MachineRow}`.
**Verdict:** **borrow layout** (compose with the exported `SectionHead`, `Tabs`, `SortButton`, `ViewToggle`,
`SearchField` and `FilterButton`). The folder cards themselves are generic enough to copy.

## 16. integrations
**What it is:** a directory. A title and subtitle, a toolbar (`Tabs` All/Connected/Available, `SearchField`, a
"Request" button with a popover form), titled sections in two columns of rows (logo tile, name, Official badge,
description, and a +/spinner/✓ toggle), a "Stripe, Zapier and 2 more" fold, and four empty states (no match,
none, nothing connected, all connected). Below 760 px of page width it becomes one column.
**Props:** `sections?: {title, items: IntegrationApp[], more: IntegrationApp[]}[]` (`id,name,vendor,description,
logo,tile,essential,connected`), `loading`, `empty`. **No `onConnect`/`onDisconnect`/`onRequest`.** Connecting
is a 900 ms fake timer followed by a toast.
**Built from:** button, text-field, and app-shell (`Tabs`, `SearchField`, `ShellPopover`, `Spinner`).
**herdview fit:** README maps it to Machines. It suits §3 "Herdr's own saved SSH machines" and "Add a machine"
as a directory: sections "This network / Saved in herdr / Cloud", where each row is a machine with a connect
toggle (`adapter/herdr-machines.ts`, `client/herdr-machines-state.ts`, `cloudHosts.ts`). Status is binary,
which is too coarse for health (online, stale, offline, error, §3 "A failed backend says so").
**Verdict:** **fork**. Add `onToggle(app, next) => Promise<boolean>` (the real connect, then a spinner, then
success or error), `onRequest(text)`, and a `status` field with tones for the toggle (offline, error). The layout
is good. Without the fork it is only a layout to borrow.

## 17. onboarding
**What it is:** a four-step setup inside the shell. A checklist aside (done, skipped or current, and jump back to
any step) next to a step card (heading, text, "About 1 min", the form, then Skip and Continue). The fixed steps
are Workspace (name, URL, team size), Connect tools (six fixed apps), Invite team (TagInput emails plus role) and
First agent (templates). A success panel shows next steps. At page width ≤ 1000 px the aside goes on top; at
≤ 620 px everything is one column.
**Props:** `defaultStep?`, `defaultInvites?`, `onComplete(result)`, and shell props. **The steps, tools and
templates are fixed constants.**
**Built from:** button, segmented-control, switch, tag-input, text-field, and app-shell (`MenuSelect`).
**herdview fit:** §11 First run, §3 "Pair a device: show code, confirm, verify", and "Connection dialog: bridge
URL, cloud sign-in, pair, retry" form a natural four-step flow: 1 Bridge URL or "local" → 2 sign in → 3 pair
(show code, then `otp-input`) → 4 verify, then the success panel ("Open Workbench", "Agents", "Settings"). Data:
`client/{bridge-url,cloudCredentials,cloudPairing,cloudTransport,fleet-boot}.ts`, and v2
`components/machines/{ConnectionDialog,ConnectionPanes,useConnectionPairing}`.
**Verdict:** **fork** (replace `STEPS` and the four step bodies with the pairing steps, keep the checklist aside,
the step card, the footer and `OnboardingSuccess`). Alternatively, borrow its layout on `stepper-form`. It is the
closest kit screen to a first-run setup that lives *inside* the app frame.

## 18. onboarding-website (with `onboarding-flow.tsx`, the shared flow)
**What it is:** step 1 of a full-page (no shell) flow. `OnboardingLayout` has a header (logo, Back, "Logged in as
<email>", Log out), a centred step on the left, a decorative product preview on the right and a footer
"© 2026 {product} · Terms · Privacy". The step adds website domains into a `ChipField`, with validation.
**Props (`OnboardingLayoutProps`):** `children`, **`preview` (ReactNode)**, `email`, `product`, `onBack`,
`onLogout`, `logo`, `autoFocus`, `layout`, `className`. The website step adds `defaultDomains`, `autoType`, and
`onContinue(domains)`, `step`, `steps`. Exports `OnboardingSteps{step,steps}`,
`ChipField{chips,onRemove,hint,label,children}`, `AgentMark`, `AgentPreview` (a fake product UI), `Monogram`,
`normalizeDomain`, `isDomain` and `brandFromDomain`. Fixed: "Logged in as", "Log out" (**always rendered, even
without `onLogout`**), the footer links, and "© 2026".
**Phone:** at its own width ≤ 900 px the preview and the account line are hidden, and the step takes the full
width.
**Built from:** only app-shell icons and its own CSS (`onboarding-flow.css`, 1 022 lines).
**herdview fit:** §11 First run *before* any machine exists (no sidebar is useful yet). `OnboardingLayout`
wraps the step: `OnboardingSteps` plus a `ChipField` for "machine addresses to add", or a single Bridge URL
field; the `preview` slot holds a terminal or fleet mock (or a real `Wireframe`). Also §11 Operator login.
**Verdict:** **import `OnboardingLayout`, `OnboardingSteps` and `ChipField` as is**. Pass `product="herdview"`,
`logo`, and `email` (or a fork that drops the account line, since herdview has no accounts). Do not import the
Website step itself.

## 19. onboarding-brand / 20. onboarding-tone / 21. onboarding-ready
**What they are:** steps 2–4 of the same flow. Brand: company names and aliases in a ChipField. Tone: assistant
name, tone (friendly/neutral/formal), reply length and a hand-over email, with a live preview chat. Ready: a
summary `dl` (label, value, "Edit" per row through `onEdit(step)`) and "Open dashboard" (`onFinish`) while the
preview "goes live" after 1.3 s.
**Props:** layout props plus their step fields and `onContinue`. Ready adds `onFinish` and `onEdit`.
**herdview fit:** brand and tone have none. **Ready** fits §11's last step: "Your machine is ready". Its summary
rows would be machine, address, agents found and the default space, with Edit returning to the step and "Open
Workbench".
**Verdict:** brand and tone are **not useful**. **onboarding-ready: borrow layout** (the summary `dl` and its
Edit pattern inside `OnboardingLayout`). Its rows are hard-coded to the assistant fields, so it cannot be
imported for herdview data.

---

## 22. analytics (Analytics / Revenue)
**What it is:** a dashboard. A head (path title, a period menu for 7/30/90 days, Export, "Save as report"), four
`StatCard`s each with a small bar chart, "Revenue by channel" (`TrendChart`) next to "Revenue breakdown" (rows
with sparklines), then "Top products" (share bars), "Sessions over time" and "Average order value" chart cards.
It has loading and empty ("No revenue yet" with Connect store) states. Layout breakpoints are at page widths of
900, 820 and 560 px; on a phone everything is one column and the stats are two by two.
**Props:** `stats?: {label,value,delta?,good?,bars}[]`, `breakdown?: {label,value,spark,tone}[]`,
`products?: {label,value,share}[]`, `channels?: TrendSeries[]`, `loading`, `empty`, `onConnect`. **The period
menu only rescales numbers locally. Sessions and AOV are generated from sample data. Chart titles are fixed.**
**Built from:** button, `stat-card`, `trend-chart`.
**herdview fit:** §5 Insights Overview and Trends (`client/insights-map.ts`, `insights-trends.ts`,
`protocol/series.ts`, v2 `ui/insights/{useInsights,use-metric-series}`, `components/insights/{OverviewTab,
TrendsTab}`). Stat row: panes, agents waiting, runs today, failures. Chart: a metric series. Breakdown with
sparklines: per host.
**Verdict:** **borrow layout** (the order and density: stats row → chart and breakdown → secondary cards). The
`agent-usage` and `agent-analytics` screens (another reviewer's scope) are probably closer in domain. Importing
would require a fork for the fixed chart titles and the period behaviour.

## 23. kanban (Issues / Kanban)
**What it is:** a board. A path bar with a star and tools (filter, sort, Board/List), scopes (All/Open/Completed),
"New task" (a modal dialog), priority columns with draggable cards (title, two-line text, status, counts), and an
issue detail opened in place (editable title, sub-issues, activity and comments, a Details card with menus).
Phone: horizontal column scroll, columns 248 px wide.
**Props:** `columns?: {id,label,tone}[]`, `cards?: KanbanCard[]`, `loading`, `empty`. **No callbacks at all**
(drag, edit and create are local).
**Built from:** button, switch, text-area, text-field, and agent-chat icons.
**herdview fit:** §4 lanes (waiting, running, done) as columns, with cards for agent panes. `agent-inbox-board` is
the domain-right screen and has callbacks.
**Verdict:** **not useful** beyond borrowing the column CSS (`agent-inbox-board` supersedes it).

## 24. evals
**What it is:** one prompt's eval run. A header (version picker, model, "Run eval"), four key figures, pass rate
by version (`kpi-chart`), the latest prompt change as an `inline-diff`, and a test-case table filtered by result.
"Run eval" animates queued → running → scored with a progress bar.
**Props:** `title?`, `model?`, `versions?`, `cases?`, `change?`, `loading`, `empty`, `onAddCase`. Running is
simulated.
**Built from:** button, inline-diff, kpi-chart, segmented-control.
**herdview fit:** weak. The "four figures + KPI chart + inline diff + results table" shape is close to §4
"Evidence per request: report, verification, metrics" and "Diff proof". `agent-run` and `review-center` are
better matches.
**Verdict:** **borrow layout only** for the Evidence detail (figures, then the diff, then a verification table),
if the agent-* screens do not cover it.

## 25. crm
**What it is:** a Sales workspace. A path with a view menu and a star, open views as tabs (Company CRM, Deals,
Contacts, Renewals) and the selected view as an editable `data-table` in a card. It has loading (skeleton table)
and empty states.
**Props:** `companies?: CrmCompany[]`, `loading`, `empty`, `onAdd(view)`. The views and columns are fixed.
**Built from:** button, `data-table`.
**herdview fit:** the "tabs of saved views + data-table in a card" shape fits a **Machines table** (§3 "List
machines with health", the machines table in `client/machines-table.ts`) and the Insights milestones and activity
tables.
**Verdict:** **borrow layout** (use `data-table` directly).

## 26. prompt-explorer (AI Search / Prompt Explorer)
**What it is:** a gradient hero with a prompt combobox (suggestions with volume), bulk and URL modes, Analysis
cards (volume, change, 12-month trend, mention rate), and Popular and Trending keyword lists.
**Props:** `title?`, `prompts?`, `popular?`, `rising?`, `falling?`, `onAnalyse(prompts, mode)`, `loading`,
`empty`.
**herdview fit:** none. The hero combobox resembles a "jump to pane" search but is styled for marketing.
**Verdict:** **not useful.**

## 27. workflow-builder
**What it is:** a node canvas (breadcrumbs, Publish, a palette of triggers, tools, logic and actions, draggable
nodes with ports, comments, toolbar zoom and fit, a settings panel per node, and a bottom run panel stepping
through a test run). It has rich keyboard support. `workflow.tsx` is 4 146 lines.
**Props:** `workspace?`, `project?`, `branch?`, `nodes?`, `edges?`, `palette?`, `comments?`, `stepResults?`,
`labels.publish`, `loading`, `empty`, `children`. No change callbacks.
**herdview fit:** §4 "Handoffs: lanes, edges, unlinked" or the subagent tree could be drawn as a read-only graph,
but `handoff-swimlanes` and `agent-tree` are the right components.
**Verdict:** **not useful** (too heavy, and it is an editor).

## 28. assistant-home (AI Chat / Start)
**What it is:** a start page with a greeting by time of day, `chat-composer` with a tray ("Work in a folder" uses
`defaultProjects`; "Connect apps" lists Gmail, Slack and ClickUp), and suggestion chips. Sending fades the page
into a chat with **scripted replies** (`replyFor`). The work area is folded and the sidebar uses `chats`.
**Props:** `title?: ReactNode|false`, `below?: ReactNode` (replaces the chips), `loading`, and shell props.
**There is no `onSend`**, and the reply logic is internal.
**Built from:** `chat-composer`, app-shell, agent-chat.
**herdview fit:** §7 "New session: start an agent in a space" and the Workbench empty state (no pane attached): a
greeting, a composer that starts an agent, and chips for "claude in ~/repo", "codex …" (`client/s7-agents.ts`,
`hosts.ts`).
**Verdict:** **borrow layout** (`.ui-as-start`: title, composer, chips). Use `chat-composer` directly. Importing is
pointless without `onSend`.

## 29. assistant-overview (AI Chat / Overview)
**What it is:** assistant-home with an overview heading and, below the composer, a **40-week activity heatmap**
(hover, tap or arrow keys show the day), recent chats, credits used, files made and month-over-month figures.
**Props:** `loading`, `empty` only. **All numbers are sample data.**
**Built from:** button, assistant-home.
**herdview fit:** §5 Insights Activity: the heatmap of activity per day, and the "this month vs last" figures.
**Verdict:** **borrow layout** (copy the heatmap markup and CSS `ui-ov-heat*` into an Insights card fed by
`insights-map.ts` and `insights-worth.ts`). It cannot be imported because it has no data props.

## 30. ai-chat-agents (AI Chat / Agent Run)
**What it is:** a chat on the left and a canvas on the right with the orchestrator on top and sub-agent cards
below. A light runs down the connecting lines. When an agent needs you (a missing connection, a failed call, an
approval) a **block** drops under its card and the same buttons appear in the chat; clicking a card overlays its
steps. The canvas pans and zooms. On a phone it switches between chat and run panes.
**Props:** `prompt?`, `onPrompt(prompt)`, `onResolve(agent, block, action)`, `chats?`, `loading`, `empty`, and
shell props. **The team and the run are internal** (`idleTeam()` plus a scripted run on mount). The exported
types (`AgentRunAgent{id,name,role,model,parent?,status,steps,block?}`, `AgentRunBlock{tone,title,text,actions}`,
`AgentStatus` idle…stopped) are exactly a subagent model, but they are not props.
**Built from:** `chat-composer`, app-shell, agent-chat.
**herdview fit:** §4 "Subagent tree: parent → children → phases" and "Decision card" (block actions are the
native prompt's choices), with replies via `onResolve`. Data: `protocol/subagents.ts` (`agents5.*`). The "needs
you" block on the card is a strong visual for herdview's waiting panes.
**Verdict:** **fork** if the owner wants this canvas: add `agents?: AgentRunAgent[]` (controlled) and remove the
scripted run (`idleTeam`, the play timers). This is a large edit to a 1 546-line file. Otherwise compare with
`agent-orchestration` and `agent-run-detail` (another reviewer's scope), which probably take agents as props.

## 31. ai-chat-revenue / 32. ai-chat-spend (and the shared `ai-chat-revenue/ai-chat.tsx`)
**What they are:** chats whose answers are cards: the text typed out, KPI tiles, an askable chart (trend against
last year, forecast, or split; drag or click a part to ask about it), sources, actions and follow-ups. Spend adds
a lever-driven plan (`SpendPlanView`).
**Props:** `AiChatScreen{config: AiChatConfig, turns?: AiChatTurn[], onAsk?(text, pick) => AiChatAnswer |
Promise, loading, empty}`. **This one is genuinely data-driven**: `AiChatAnswer{text,kpis?,chart?,caption?,
sources?,next?}`, and `chart` may be `custom` with `render`.
**Built from:** `trend-chart`, `model-usage`, `chat-composer`, crm.
**herdview fit:** a possible "Ask about your fleet" surface in Insights (§5). Nothing in herdview's job list asks
for it.
**Verdict:** **not useful now.** Note that `AiChatScreen` is importable if an Insights Q&A ever appears.

## 33. brand-regions (AI Search / Regions)
**What it is:** a world map shaded by a measure next to a ranked country list, with period and filter menus.
**Props:** `brand?`, `regions?`, `answers?`, `date?`, `defaultTab?`, `onTab`, `onAnswers`, `loading`, `empty`.
**herdview fit:** none.
**Verdict:** **not useful.**

---

## Recommended mapping for my scope

| herdview view | Use | How |
|---|---|---|
| **Frame** (all views) | `app-shell` (fork) | Fork for palette commands, the workspace and user menus (Language en/vi, Theme, Settings; no Log out or Billing), and a controlled ChatRow or none. Import `ShellMenu`, `Loading`, `Skeleton`, `EmptyState`, `Spinner`, `SectionHead`, `Tabs`, `SearchField`, `SortButton`, `ViewToggle`, `FilterButton`, `MenuSelect`, `BarPick`, `useToast` (confirmations only), `Icon` and the icons. `header={{title, actions}}` carries each view's title and actions; status lives in `header.actions`. |
| **Workbench** frame | `app-shell-flat` (or `layout="flat"`) | The terminal and splits in `children`. Pane tools (git, files, chat sheet) as **page tabs of `useWorkArea`** (kept mounted), with `newTab:false`. Explorer through `groups` (host → spaces) or a `tree-view` placed in `groups[i].empty`. |
| Workbench: new session / no pane | `assistant-home` (layout only) | Greeting, `chat-composer` and agent chips. |
| **Agents**: inbox and answering | `inbox` (import; fork for shell/text/key modes) | `items` from `client/subagents.ts`, `onDecide` → `s7-agents` send, `labels`, `tasks` for the detail. Together with `agent-inbox-board` for lanes. |
| Agents: subagents canvas | `ai-chat-agents` (fork, only if the canvas is wanted) | Otherwise use the agent-* screens. |
| Agents: evidence | `evals` (layout only, fallback) | Figures → diff → verification table. |
| **Insights**: overview and trends | `analytics` (layout only) | Stats row, then chart and breakdown, then secondary cards. |
| Insights: activity | `assistant-overview` heatmap (layout only), `crm` table shape | The heatmap per day, `data-table` for activity and milestones. |
| **Machines**: list | `files` toolbar pattern (layout), `crm` (data-table), `integrations` (fork for a directory of saved and SSH machines) | `SectionHead` with Tabs (All/Online/Offline), Sort, ViewToggle, Search and "Add machine". |
| Machines: one machine | `folder` head (layout) | Crumbs, back link, mark, name, ⋯ menu (Rename, Copy address, Remove twice), primary actions. |
| Machines: pairing | `settings-security` domain-verify rows, `settings-privacy` sessions (layout) | Add, pending, async verify, verified; device list with "This device" and revoke. |
| **Settings** | `SettingsShell` (with herdview `groups`), `settings-rows.tsx` and the skeleton parts (import) | Compose the sections. Borrow rows from `settings-preferences` (Language and Appearance), `settings-notifications` (quiet hours) and `settings-general` (typed danger confirmation). |
| **First run** (no machine) | `OnboardingLayout`, `OnboardingSteps`, `ChipField` from `onboarding-website` (import) and `onboarding-ready` (layout) | Full page. Steps: Bridge URL or machine address → sign in → pair (`otp-input`) → ready summary. |
| First run inside the frame (alternative) | `onboarding` (fork) | Replace the four steps with the pairing steps, keep the checklist aside and the success panel. |
| Not used | settings-models, settings-subscription, settings-members, settings-profile (screen), kanban, prompt-explorer, workflow-builder, brand-regions, ai-chat-revenue, ai-chat-spend, onboarding-brand, onboarding-tone | |

## Gaps (nothing in my scope covers these)

1. **Terminal, splits, key bar, find in scrollback and pane menu** (§1): no screen has them. Compose from
   `resizable`, `segmented-control` and `kbd` in the shell's `children`. The shell has no bottom or key-bar slot
   for phones.
2. **The palette's command list** (§10): the shell hard-wires command-menu's demo groups, so a fork (or bypassing
   it) is required. Also "New… dialog: terminal, space, agent" and "Deep link chooser".
3. **The explorer tree host → space → pane** (§2) with keyboard moves, "10 then more", pin and hide, and drag
   between spaces. ChatRow is two levels, uncontrolled and callback-free.
4. **Status bar** (§10: connection, scope, panes) and **offline or stale marking** (§3): no slot and no pattern.
5. **Error states**: no screen in scope has one. Only `loading` and `empty` exist. §3 "A failed backend says so"
   and the §10 error boundary need `EmptyState` with an error icon, or a callout component.
6. **Toasts with tone, action or persistence** (away, expiry, update available): `useToast` is success-only. Use
   `toaster` or `notification-stack`.
7. **Language switch to Vietnamese**: the shell's user menu and `settings-preferences` list four European languages
   and `Flag` has no `vn`. herdview must supply its own option list (a Select is fine).
8. **Theme wiring**: the shell's Appearance menu does not change the theme. herdview must apply `.dark` or
   `[data-theme]` itself.
9. **Work-area callbacks**: no `onClose`/`onSelect` or controlled active tab, which herdview needs to persist tabs
   (§1 "Create, switch, close tabs" and `s7-prefs.ts`). Either fork `useWorkArea` or read `state` (typed
   `unknown`).
10. **Machine health detail** (health samples by source, check again, §3), **Notes** (§5) and **Loop status** (§5):
    no matching screen here. Use `agent-schedules`, `agent-monitor`, `usage-meter` and `comments-panel`, which
    are outside this scope.
11. **Settings search** (§8) and the **Tips panel** and **PWA install row** (§10) have no kit screen. The shell's
    Getting started card (`setup`) could carry a tips or setup guide if `sideCards` is kept and the news cards
    are forked away (they are fixed sample content).
12. **Operator login** (§11): no login screen in scope. `OnboardingLayout` with one field is the closest frame.
