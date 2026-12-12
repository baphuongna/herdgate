# 01 — Frame on `app-shell`, and the fork rules

**Status:** ready-for-agent. **Wave:** 1. **Blocked by:** –. **Blocks:** 02–08.

## Acceptance

- [ ] `screens/app-shell` imported (K2a); forked only if a job below cannot be reached through its props, with the reason written here. English default (K7): labels herdview passes in (`nav`, `groups`, `header`) go through `t()`; the shell's own fixed strings stay English
- [ ] sidebar: Workbench, Agents, Insights, Machines, Settings; machines and their spaces as projects; counts from the live board (waiting agents on Agents)
- [ ] page header carries each view's title and actions; the work area hosts a view's detail pane
- [ ] ⌘K opens `command-menu` fed by the existing palette sources; toasts through `toaster`
- [ ] `ShellHeader`, `ShellMenu`, `StatusBar` deleted (D4); their jobs (connection status, update notice, away notice, deep-link chooser) placed in the shell
- [ ] phone (390): sidebar collapses to the shell's own drawer; prefetch on intent kept
- [ ] shots 1440 and 390, dark and light; `verify --only shell` passes

## Comments
