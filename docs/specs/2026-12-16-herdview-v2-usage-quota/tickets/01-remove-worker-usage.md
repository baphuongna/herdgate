# 01 — Remove the worker-usage surfaces of learn-usage 03–05

**Status:** ready-for-agent. **Wave:** 1. **Blocked by:** –. **Blocks:** 04 (moves the figures to their new home).

Owner's word, 2026-12-16 (Q3): *"gỡ, vì không xem được như bạn bảo"* — a closed worker has no row, so the
Usage fold, the Timeline context line and the reset words in the tree have nothing to hang on. Spec:
[README](../README.md), [02-spec §6](../02-spec.md).

## What goes, what stays

The three feature commits are `9ad7fdaf` (03 reset words), `9f56d7a9` (04 Timeline line), `e174b974` + `0cfbc0a0`
(05 the read, the fold). Do **not** `git revert` them: the herdgate-teams merge (`2e7684e9`) afterwards touched
the same files (`adapter/subagents.ts`, `scripts/testids.ts`, both i18n files). Remove by hand, file by file.

**Goes — 05, the read and the fold**
- `herdview_v2/src/ui/agents/usage/{usage-across.ts,use-worker-usage.ts,UsageFold.tsx}` and the fifth tab in
  `src/components/agents/SubagentDetail.tsx`; the `usage()` read in `src/ui/agents/useSubagents.ts` if 05 added one.
- `agents.usage` in `adapter/subagents.ts` and in `src/lib/protocol/subagents.ts` (`SubagentUsageList`,
  `toSubagentUsageList`, the old-bundle `missing("usage list")`), and their rows in the contract test and the
  adapter test (the fake plugin's `usage` answer goes too).
- `plugin/agents/server/usage.mjs` + `usage.d.mts`; `control.usage` and its `usageList` import in `control.mjs`;
  the `usage <id>` command in `delegate.mjs` / `index.mjs`; the `server/usage.mjs` line in `install.mjs`'s asset
  list; the CLI paragraph in `plugin/agents/README.md`; `test/agents-usage.test.ts`; the `usage` line in
  `bin/herdgate.mjs` if any.
- Harness: `USAGE_LIST` / `USAGE_LIST_PARTIAL` fixtures and `agentsApp({ usageList })` in
  `test/ui/agents-harness.mjs`; testids `usageFold` and its children (`scripts/testids.ts`); the `ux.usage.across.*`
  keys (7 in each language file); the `usage-across` suite (`test/ui/usage-across-firefox.mjs`, its row in
  `test/ui/manifest.json`, its shots under the learn-usage `tickets/05-shots/`).

**Goes — 04, the Timeline line**
- `src/ui/agents/evidence/TimelineContextLine.tsx` and its use in `RunTimelinePanel.tsx`; the `agents.timelineContext*`
  keys; testids `timelineContext` and children; the `TRACE` / `TRACE_RUNNING` fixtures and `agentsApp({ trace })`
  in the harness; the `timeline` suite, its manifest row, `tickets/04-shots/`.

**Goes — 03, the reset words in the tree and the detail**
- `src/ui/agents/RequestLine.tsx` and its two uses (the tree row, the detail span); the `agents.requestReset*`
  testid; the i18n keys only it reads; the opt-in `failedWorker` fixture; the `usage-limit` suite, its manifest
  row, `tickets/03-shots/`; and the one expectation `request-outcome.test.ts` changed for it (`9ad7fdaf`'s diff
  of that file shows the line — restore the pre-03 expected string).

**Stays (the quota tab reuses it — ticket 04 moves it to `src/ui/usage/figures.tsx`)**
- `src/lib/client/usage-format.ts`, `src/lib/client/reset-words.ts`, `src/lib/client/request-words.ts`,
  `src/ui/agents/evidence/usage-view.ts`, `UsageBlock.tsx` with its exported `ContextFigure` / `CostFigure` /
  `DurationFigure` / `Freshness`, `use-clock.ts`, the `usage` suite (ticket 02 of learn-usage) and its shots,
  the short fold-tab words `ux.evidence.tabs.handoffs` / `.results` (the strip fits because of them).

The Evidence tab's usage block predates the learn-usage spec and stays as it is; whether it goes too is the
owner's call, not this ticket's.

## Acceptance

- [ ] `grep -rn "agents.usage\|usageList\|UsageFold\|TimelineContextLine\|RequestLine\|requestReset\|timelineContext\|usage-across\|usage-limit" herdview_v2/src herdview_v2/adapter herdview_v2/test herdview_v2/scripts plugin bin test` → 0 hits outside the learn-usage spec text.
- [ ] `plugin/agents/server/install.mjs`'s asset list has no dead entry; the installed bundle loads (`test/agents-install.test.ts`).
- [ ] Gates: `typecheck` 0; `typecheck:test` 0; v2 `npm test` with the count moved down by exactly the removed tests and 0 fail; `verify.mjs` PASS in the worktree; Firefox `usage`, `evidence`, `s4-agents` PASS; root `agents-plugin`, `agents-install`, `agents-team-*` PASS; shingles 0; alive-keys within budget.
- [ ] `git checkout -- docs/` before the commit; the three `*-shots/` directories removed in the same commit; learn-usage tickets 03–05 marked `**Status:** done — removed 2026-12-16 (Q3), see usage-quota/01`.
- [ ] The parent asks you to commit on the ticket branch when the gates are green; do not merge.
