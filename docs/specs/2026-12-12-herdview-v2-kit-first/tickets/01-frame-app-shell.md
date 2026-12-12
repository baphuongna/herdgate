# 01 — Frame on a forked `app-shell`

**Status:** ready-for-agent. **Wave:** 1. **Blocked by:** –. **Blocks:** 02–08.

The reference is `kit-reference/02-screens-other.md` §app-shell. The fork goes in
`src/screens/app-shell/` (K2b) and keeps its diff small (O2).

## Acceptance

- [ ] **Fork:** add a `commands` prop so ⌘K shows herdview's palette sources, replacing the demo's
      `commandGroups`.
- [ ] **Fork:** the user menu's Language (en/vi) and Theme items really act, and Settings opens
      Settings. Log out and Billing are gone.
- [ ] **Fork:** an error state.
- [ ] Sidebar: Workbench, Agents, Insights, Machines, Settings.
- [ ] Hosts and their spaces come through `groups`, with `nav={[]}` so the demo's New Chat, Folders and
      Integrations menu does not show. `ChatRow` is not used.
- [ ] Header: each view's title and actions.
- [ ] `running-now` shows agents running or needing you.
- [ ] Connection, scope and pane count go in `header.actions`.
- [ ] `profile-menu` replaces `shell/ShellMenu.tsx`.
- [ ] `away-summary` (export) replaces `shell/AwayNotice.tsx`.
- [ ] `toaster` and `notification-stack` carry update and expiry notices.
- [ ] Offline and error pages use `EmptyState` with `frost-cloud` or `glow-cloud`.
- [ ] `ShellHeader`, `ShellMenu` and `StatusBar` are deleted. Their jobs are placed above, and the
      deep-link chooser and New dialog are kept.
- [ ] Phone (390): the shell's own drawers; prefetch on intent kept.
- [ ] Shots at 1440 and 390, dark and light; `verify --only shell` passes.

## Comments
