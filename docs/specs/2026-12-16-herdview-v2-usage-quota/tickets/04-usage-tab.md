# 04 — The Usage tab in the right sidebar, per machine

**Status:** done — built, merged (`4b5cba91`) and deployed 2026-12-16 (19:54); pushed `d75af118`. **Wave:** 3. **Blocked by:** 01, 03 (closed). **Blocks:** –.

Spec: [02-spec §4–§6](../02-spec.md). Q1 (Pi, Claude, Codex first; Antigravity when known), Q2 (a tab of its
own), Q5 (quiet reads).

## Build

1. `src/lib/protocol/quota.ts`: `HostQuota` and the parser `toHostQuota` (an unknown shape → `null`, never an
   empty list; `secrets` never copied); an old server → `AdapterError("quota_unavailable")` with words.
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
6. i18n EN + VI (`ux.quota.*` — `ux.usage.*` was taken) in the same commit; testids once in `scripts/testids.ts`.
7. Harness: `quotaFixture()` / `QUOTA_PANES` / `QUOTA_PANE_AGENTS` and `agentsApp({ quota, paneAgents })` with
   `stack.tui.answer` per page load; suite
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

## Comments (2026-12-16, parent — built after two workers could not)

- Round 1 by the parent after worker `49583401`'s reply came back as a loop of raw tool-call tokens (rejected,
  retired): `4db9b78d`. The RPC is **`usage.quota`**, not `quota`: health counts a family by the part before the
  dot and a dotless name folds into "other" (the frame-budget test `health-core` caught it: 22 ≠ 23 families).
- Round 2–3 [Đ], worktree `/tmp/hv-quota-04`, suite `usage-quota-firefox.mjs` **pass** in 109 s:
  - Host line `Local host · 127.0.0.1:…`; groups `Claude · Codex · Pi · Antigravity`; six accounts, statuses
    `ok / rate-limited / ok / rate-limited / unknown-source / no-credential`; lines measured: "Rate limited by
    OpenAI · retries 6:31 PM", "chiase has no quota read yet — no quota api", "No Antigravity login on this
    machine."; error after an answer swap: "Not read: http 502 from google"; a refused read: "The usage read is
    off: …" and no account drawn.
  - Bars where drawn: track **264 px** at 1440, 1024, 901 and 900 (the panel keeps 320 px; the tab's right edge
    1014 / 891 / 890 inside the viewport); fill 213.3 px = 80.8 % of the track; blocks **112 / 40 / 92 / 40 / 40 /
    40 px** (≤ 120); nothing scrolls sideways.
  - Four tabs (Agent, Files, Git, Usage) overflow the 320 px panel's strip by **40 px** (scrollWidth 312,
    clientWidth 272, measured at 1024 / 901 / 900): the strip now scrolls without a scrollbar and brings the chosen
    tab into view — the Usage tab's right edge 974.5 inside the strip's 974 and clear of the close button (978).
  - The panel's floor, walked and measured: open at **900**, closed at **880** (the shell's 900 is its frame's
    width; the aside stays mounted, `inert`). Measured too: the shell does **not** reopen a panel the resize
    closed — the header's toggle does (then Usage is a click away). Not this ticket's to change; noted for the
    owner.
  - Reset words on the 30 s clock: "resets in 16s · 6:13 PM" → "resetting now" (15 s after the reset) → "reset
    time passed". "read 2 min ago"; `Read again` → a second `usage.quota` with `force: true`, `host: "local"`.
  - Terminal pane: no Agent tab, the panel starts closed, the header toggle opens it on Usage; agent pane (the
    TUI pane runs Pi): Agent and Usage beside each other; each open reads once, nothing while away.
  - VI: tab "Hạn mức", "dang chạy", "đã qua lúc đặt lại", "đặt lại sau 47h 58m · Thứ 6 18:22", status lines, "đọc 3
    phút trước".
- **Live at deploy (16/12 20:00, build `3ScCWyCv…`, shell `35ed2ab42176`)** [Đ]: the tab on 7475 reads
  "Local host · 127.0.0.1:7475 · read just now", four groups, seven accounts. Same minute, tab vs
  `herdgate usage --json`: codex 2 % / 0 % = 2 / 0; pi:zai time 4 % / tokens 40 % = 4 / 40. Claude **"Not read:
  unauthorized"** in both (the credential, not the tab — the OAuth access token needs a `claude` login/refresh);
  pi:openai-codex "Not read: timeout" in the tab, ok 36/37 a few seconds later in the CLI (the 8 s abort, transient;
  the tab says so in words); Antigravity "Not read: verify-account" (the owner's browser check). The 7848 operator
  window: same `.next`, both units restarted 19:54:00; its `/w` is behind the `__Host-` cookie curl cannot keep —
  not probed in a browser.
- Not done / not verified: the **host switcher** is built (`hostChoices`, shown when the fleet has more than one
  host) and unit-tested (`quota-view.test.ts`), not seen in a browser — the fake fleet has one host. The dock keeps
  no tab across a reload (as for Agent/Files/Git). **Live numbers against `herdgate usage --json`**: at deploy.
- Adapter: the browser names this machine `"local"`; the adapter maps it to the hostname (a test pins it) —
  without that the live tab would have refused every read.
