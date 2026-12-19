# 03 — A worker's model is read once per change of its conversation

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-19 [Đ]

`agents.list` runs the plugin's `refresh` (`plugin/agents/server/control.mjs:761`). After the observations it maps
every worker and, for each one driven by Pi, calls `readSessionModel` (`:780`) → `sessionModel`
(`plugin/agents/server/transcript.mjs:420`) → `withSnapshot` (`:61`) → `backwardLines` (`:337`) → `parseLine`
(`:403`): the saved conversation is opened and scanned backwards, line by line, `JSON.parse` on each, up to
`MAX_SCAN` (64 MiB, `:14`) — all of it synchronous, on the thread of whoever called.

- This Herdr session: 311 worker rows (301 Pi), 298 saved conversations, 312 MiB on disk, the largest 14.9 MiB.
- `sessionModel` over every Pi worker: **1,290–1,325 ms**; the slowest one 65 ms, most under 5 ms.
- In the bridge (CPU profile of the window): `refresh` 1,064 ms inclusive, `parseLine` 358 ms, `indexOfString`
  276 ms, `slice` 214 ms, `toString` 219 ms. One `agents.list` = one contiguous block of 1.43–1.52 s, measured as
  ping round trips (windows `[1144, 2667]` and `[6103, 7530]` ms, each ending with the refusal).
- The same scan runs again on the next call, although almost no conversation changed in between.

**How this reaches live.** The bridge does not load the plugin from the checkout: `herdview_v2/adapter/subagents.ts:79`
asks Herdr for the enabled plugin's root and loads that. Today that is the installed bundle 0.13.3 under
`~/.config/herdr/plugins/config/dev.herdgate.agents/herdgate-bundled/bundle-74fe8f…`, whose `transcript.mjs` and
`control.mjs` differ from this repo by a few committed fixes. So this ticket is done in the repo, and reaches the
bridge only after `herdgate agents install` from the merged checkout and a restart of the two units — the owner's word.

## Target

1. **Remember the answer while the file stays the same.** `sessionModel` keeps its last answer per conversation,
   stamped with the file's own stamp — the four fields `sameStamp` (`transcript.mjs:59`) already compares. An
   unchanged file costs an open, a stat and the 8 KB header that `withSnapshot` reads to check identity; no scan.
   A changed file is scanned as before. The cache is bounded (`MODEL_CACHE_MAX` entries) and every caller still gets
   its own object, as before.
2. **Let the thread run between workers.** `refresh` no longer maps the whole fleet in one go: every
   `REFRESH_GROUP` workers it yields once (`setImmediate`). The longest block becomes one group's reads, not the
   fleet's.

Out of scope: the Workbench's share of the payload (ticket 02), the scan's own cost on a cold cache.

## Tests

- `test/agents-transcript.test.ts` — a conversation is read for its model; a second call does not read the file
  again (the process's read syscalls, `resourceUsage().syscr`, do not move); a conversation rewritten with another
  model is read again and answers the new model.
- `test/agents-plugin.test.ts` — `status()` over many Pi workers lets a callback scheduled before it run before it
  answers; the answers are the same as without the yield.

## Acceptance

- [ ] Second `sessionModel` on an unchanged conversation: 0 read syscalls; a changed one answers the new model.
- [ ] `status()` over 311 workers on this machine: the longest ping through a bridge that hosts the fixed plugin is
      under 100 ms (was 1,467 ms) — measured after `herdgate agents install`, on the owner's word.
- [ ] Root `npm test` green; `npm run check` clean.
