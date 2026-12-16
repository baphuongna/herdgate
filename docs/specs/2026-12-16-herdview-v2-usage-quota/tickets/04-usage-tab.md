# 04 — The Usage tab in the right sidebar, per machine

**Status:** needs-triage (becomes `ready-for-agent` when 03 closes). **Wave:** 3. **Blocked by:** 01, 03. **Blocks:** –.

Spec: [02-spec §4–§6](../02-spec.md). Q1 (Pi, Claude, Codex first; Antigravity when known), Q2 (a tab of its
own), Q5 (quiet reads).

## Build

1. `src/lib/protocol/quota.ts`: `HostQuota` and the parser; an old server or an old remote herdgate →
   `missing("usage quota")` in the document, drawn as one status line per known agent (S6).
2. `adapter/quota.ts`: the `usage.quota` RPC — the local read through `plugin/server/quota.mjs` (imported from
   the repo, not spawned) under a 30 s timeout, a 60 s cache per host; a remote host is refused in words
   (`AdapterError("quota_unavailable")`) until the read runs on that machine. Tests with an injected reader.
3. `src/lib/client/workbench-dock.ts:11`: `RightSidebarTab` gains `"usage"`; the tab is offered for every pane
   the right panel is eligible for (`ShellFrame.tsx:173`); the saved tab survives reload.
4. `src/ui/usage/figures.tsx`: the four figures moved from `evidence/UsageBlock.tsx` (ticket 01 left them
   there); `UsageBlock.tsx` imports them from the new home — same DOM, same testids, the `usage` suite
   unchanged.
5. `src/ui/usage/{quota-view.ts, use-quota.ts, UsageTab.tsx}`: the view-model (S3 order, live marking, the
   status words of S9, the reset words of S8 through `reset-words.ts`, window labels as symbols); the hook (S11:
   read on open, ≤ 1 per host per 60 s while visible, `useClock(30 s)`, stop on close); the tab (host line with
   `Freshness` and a refresh button, host switcher when several hosts, one block per account: two bars by the
   kit meter item, further windows as lines, the status line). Kit first; new logic in the three directories.
6. i18n EN + VI (`ux.usage.*`) in the same commit; testids once in `scripts/testids.ts`.
7. Harness: `QUOTA_HOSTS` fixture and `usageQuotaApp({ quota })` with `stack.tui.answer` per page load; suite
   `usage-quota-firefox.mjs` in `test/ui/manifest.json`: tab from a terminal pane and from an agent pane; host
   switch; the five statuses in words; the reset tick; VI on screen; width measured at 1440 and at the panel's
   narrowest open desktop (S10), recorded in `tickets/04-shots/`.

## Acceptance

- [ ] On this machine, live: the tab shows Claude, Codex and Pi → z.ai with real percentages and reset words;
  the numbers agree with `node bin/herdgate.mjs usage --json` run at the same minute.
- [ ] The suite reads "resets …" → "resetting now" → calm without a reload; "read 2 min ago" after two ticks.
- [ ] No request leaves the browser while the tab is closed; at most one per host per 60 s while open (the
  suite counts through the harness).
- [ ] Gates: typecheck 0; v2 `npm test` 0 fail; `verify.mjs` PASS; Firefox `usage`, `usage-quota`, `workbench-frame`
  PASS; shingles 0; alive-keys within budget; `git checkout -- docs/` before the commit.
- [ ] Learn-usage's `README.md` points here for the quota tab; `herdview_v2` docs mention the tab where the
  right sidebar is described.
