# TavrixUI kit reference for herdview

Written on 2026-12-12 after reading the whole kit: 51 screens, 163 components, 16 blocks,
31 illustrations, 8 motion items, the 10 design-system pages, `catalog.json` and `docs.json`. Each
item was read in its source, not just its docs. The design in [`../README.md`](../README.md) is
built on these files.

| File | Scope |
|---|---|
| [01-screens-agent.md](01-screens-agent.md) | the 19 `agent*` screens |
| [02-screens-other.md](02-screens-other.md) | the other 32 screens, including a deep read of `app-shell` and the shared settings layout |
| [03-components-a-f.md](03-components-a-f.md) | components `agent-branches` … `filter-menu` (82) |
| [04-components-f-w.md](04-components-f-w.md) | components `flow-builder` … `writing-assistant` (81) |
| [05-blocks-art-motion.md](05-blocks-art-motion.md) | blocks, illustrations and motion |
| [06-design-system.md](06-design-system.md) | design rules, a dependency table, shared screen infrastructure, and where v2 breaks the rules |

## Facts that hold across the kit

These change how any item can be used. The first three were checked again in the source after the
reports came in.

1. **Code wins over `docs.json`.** Dozens of items differ from their docs, including at least 7
   blocks and every demo-only component in fact 2: documented props are missing, or the defaults
   are different. Plan from the source.
   - Examples: `mission-timeline` has none of its documented callbacks. `progress-pill` takes only
     `className`. `segmented-control` defaults to `"buttons"`. `metering-chart` defaults to
     `live=true`.
2. **Some files export only their demo.**
   - 35 components export a no-prop demo and keep the real component as a private, minified function
     in the same file. Examples: `decision-card`, `approval-card`, `combobox`, `commit-trail`,
     `away-summary`, `dropzone`, `agent-trail`, `flow-builder`, `handoff-relay`, `writing-assistant`.
   - Using one takes a K2b fork that only adds the export and its types.
   - `agent-checkpoints` and `agent-crew` are scripted demos with no component behind them at all.
3. **The ⌘K palette in `app-shell` is wired to the demo's `commandGroups`** (`shell.tsx:21`,
   `:2642`), and no prop replaces it. Other parts of the shell's menus and chat rows are also not
   wired:
   - The user menu's Language and Appearance items change nothing.
   - Log out has no handler.
   - `ChatRow` copies `chats` once on mount, and its actions only show toasts.
4. **Missing props fall back to sample data.** Many screens, blocks and components fill a prop that
   is not passed with vendor samples. An adapter must pass every data prop, even as `[]`.
   - Screens include `inbox` (`items = sampleItems`), `agent-thread` (`decisions`, `tasks`,
     `artifacts`, `running`), `running-now`, `permission-request`, `stat-card`, `integration-picker`.
   - The `app-shell` work area also shows a "+" tab with sample suggestions when only `panel` is
     given.
5. **About 30 files are minified, `@ts-nocheck` bundles.** They work, but need a small typed wrapper.
   Examples: `agent-tree`, `agent-recap`, `agent-time-split`, `agent-monitor`, `agent-handoff`,
   `data-table`, `command-menu`, the `agent-thread` / `agent-chat-rail` pair.
6. **Use the named export for blocks.** For `kpi-board`, `agent-overview` and `invoice-credit`, the
   default export is the demo. Use the named export (`KpiBoard`, `AgentOverview`).
7. **Some items keep their own state and ignore later prop changes.**
   - `mission-control`'s inbox actions only change its own state.
   - Once an agent is answered, its status from props is ignored until the component remounts.
   - Herdview's live data cannot drive these without a fork.
8. **No screen or block has an error state.** They have `loading` and `empty` only. The shell's
   `useToast` shows success messages only. Errors use `EmptyState` with an icon, `toaster` or
   `notification-stack`.
9. **Nothing is grouped by host, and nothing shows stale or offline data.** Herdview's filter by host,
   its per-host fleet and its "stale" marking are always herdview's own additions.
10. **Replies are decision-shaped.** Every agent item answers with approve, reject, retry or dismiss.
    Herdview's reply is a shell line, free text or a key, so it always rides in a slot or a fork (the
    pilot's `renderActions`).
11. **Screens draw their own markup.** Most screens import almost no kit components, so importing a
    screen, or forking it, is the only way to get its look. Composing components alone does not
    reproduce it.
12. **Fork shared modules once.** Settings screens and agent screens import each other's TS and CSS:
    - `settings-general/settings-layout.tsx`;
    - `settings-profile/settings-rows.tsx`;
    - `agent-activity/agent-layout.tsx`;
    - `onboarding-website/onboarding-flow.tsx`.

    Fork the shared module once, not once per screen.
13. **Fixed English everywhere.** Under K7 this is accepted. `Flag` and the kit's language lists have
    no Vietnamese, so herdview supplies its own language option.

## Mapping errors in the first draft (names-only), now corrected

| Draft said | Reality |
|---|---|
| `agent-branches` for git | It is a sub-agent fork timeline |
| `change-summary` for git and review | It is a metric recap. Insights only |
| `approval-gates`, `progress-tracker`, `run-controls` for release | Release is read-only proof. `progress-tracker` is ticked by the user, and `run-controls` is a chat composer. Use `agent-trail` (fork) |
| `inline-diff` for review and git | It diffs prose, not git patches |
| `otp-input` for pairing | Pairing uses a token, not a code |
| `cost-waterfall`, `context-window`, `token-budget`, `usage-meter`, `plan-vs-actual`, `diff-timeline` | They need cost, token, plan or per-edit time data herdview does not have |
| `integration-settings` | Its fields are fixed |
| `thinking-state`, `reasoning-summary`, `message-actions` | They need streamed model output. herdview has a terminal |
| `review-center` | Herdview's review queue is read-only, so this fits only if a verdict write is added |
| `agent-tasks` for Insights | It is really an explorer: a project → task tree with keyboard moves. Two levels only |
