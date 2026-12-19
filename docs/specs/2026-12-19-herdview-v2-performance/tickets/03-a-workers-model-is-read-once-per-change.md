# 03 — A worker's model is read once per change of its conversation

**Status:** done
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

- [x] Second `sessionModel` on an unchanged conversation: 0 read syscalls; a changed one answers the new model.
- [x] `status()` over 311 workers on this machine: the longest ping through a bridge that hosts the fixed plugin is
      under 100 ms (was 1,467 ms) — measured after `herdgate agents install`, on the owner's word.
- [x] Root `npm test` green (1,154 tests: 1,138 pass / 0 fail / 16 skipped); `npm run check` clean.

## Comments

### 2026-12-19 — done on `herdview-v2-performance` (`e434f2bd`) [Đ]

- `plugin/agents/server/transcript.mjs`: `sessionModel` remembers what a file said, keyed by its stamp (`dev:ino:size:
  mtimeMs:ctimeMs`, the fields `sameStamp` compares): unchanged → answered from memory, never opened; changed → read as before;
  gone → null; `MODEL_CACHE_MAX` 512, least recent dropped. `source` depends on the caller's `log`, so it is said per call
  (`modelAnswer`); every caller gets its own object.
- `plugin/agents/server/control.mjs`: `refresh` yields one turn after `REFRESH_GROUP` (8) workers or as soon as a turn has used
  `REFRESH_SLICE_MS` (16) — `endsSlice` — in both loops. Why the second rule: with 8 to a group the cold sweep over the 311
  left blocks of 124–147 ms, with 4 still 116 ms (a group holding the slowest conversation, 65 ms); the slice rule bounds a
  block by one worker's read.
- `test/agents-transcript.test.ts`: 50 calls on an unchanged conversation are 0 read syscalls — `/proc/self/io`'s `syscr`
  (`process.resourceUsage().syscr` is undefined on Node 22; the counter read is itself two reads, taken out); the same size with
  another model is read again; an appended row too; a gone file is null; another conversation is another entry. The test as the
  ticket named it (`resourceUsage().syscr`) cannot run on this Node: the counter is named above instead.
- `test/agents-plugin.test.ts`: `status()` over 13 Pi workers lets a callback scheduled before it run before it answers (turns
  counted: 0 without the yield — a mutant with the two yields removed says `the thread ran between groups (0 turns)`);
  `endsSlice` on both rules; every worker answers what a direct read answers. A mutant with `MODEL_CACHE_MAX = 0` fails the
  syscr test.
- Measured, `sessionModel` over every Pi worker of this session, three passes in one process (a fresh process twice):
  1297 / 10 / 10 ms and 1295 / 12 / 11 ms. Before: 1,290–1,325 ms every pass.
- Measured through a bridge that hosts this plugin: a second bridge from the branch (own port, stopped after) whose `herdr`
  is a shim that answers `plugin list` with the worktree's plugin root and forwards everything else; a raw client pings every
  25 ms and asks `agents.list` (2 pages, 311 workers). Two fresh bridges: the first call (cold cache) 1,798 and 1,848 ms, ping
  p50 9–10 / p95 41 / **max 66 and 72 ms**; warm calls 204–312 ms, ping max 11–38 ms; three calls 5 s apart: worst 30 ms;
  an old client's call: refused in 166–173 ms, ping max 18 ms; idle p50 1 / max 2–3 ms. Before: p50 117 / p95 1,317 / max
  1,467 ms. (About 100 ms of each warm call is the shim's `herdr plugin list`, run through Python twice; the plugin modules
  import in 54–55 ms.)
- The second acceptance box is open on purpose: it asks for the measurement after `herdgate agents install`, and the install
  and the restart of the two units are the owner's word. The bridge loads the installed bundle 0.13.3, not this repo, until then.
- Root gates: `npm run check` clean; `npm test` 1154 tests, 1138 pass / 0 fail / 16 skipped (two release tests need
  `herdview/node_modules` in the tree, linked as `scripts/verify.mjs` links it).

### 2026-12-19 — installed and deployed: `main` `9b5db571`, release 0.19.1 [Đ]

`node bin/herdgate.mjs agents install` on the owner's word: the active bundle `74fe8f…` → `3e13edc8…`, enabled; its
`control.mjs` and `transcript.mjs` byte-identical to the repo (`REFRESH_SLICE_MS`, `endsSlice`, `MODEL_CACHE_MAX`,
`modelCache` present). Both units restarted with the deploy at 22:29:51; the record is the README's "Deployed".

The second box, measured 2026-12-20 00:34 on a second bridge of the deployed checkout on `127.0.0.1:7479` — the
installed bundle, no shim; `/tmp/hv-perf/fix-stall.mjs`, a ping every 25 ms; stopped with SIGINT after, its cwd
checked first. The bridge's first `agents.list` over the 311 workers: 1,921 ms, ping p50 10 / p95 37 / **max 88 ms**
(under 100; was 1,467). The next four, 1 s apart: 407–771 ms, ping max 44 ms. Three at the 5 s cadence: ping max
45 ms. Idle: p50 0, max 3 ms. 88 against 66–72 on the worktree's bridges — another worker's headless Chrome ran on the
machine during this one. Log `/tmp/hv-perf/live-stall-7479.log`.
