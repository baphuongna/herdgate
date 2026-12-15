# 03 — The usage-limit error says when it resets

**Status:** ready-for-agent. **Wave:** 2. **Blocked by:** 01 (its `formatDuration`). **Blocks:** –

From the learn round: time to a reset is relative in two floored units plus an exact clock, the words change
by "today", and the clock re-renders one text node (Paseo `usage/format.ts:58-88, 118-126, 141-165`,
`card.tsx:404-405`; Orca `NativeChatUsageLimitCard.tsx:113-133`). Spec: [03-spec §5, §8](../03-spec.md).
Decisions U4, U5.

## Today (measured on `d4d94cb0`, `herdview_v2/src/`)

- `requestLine` (`src/lib/client/request-words.ts:52`) returns `"Model error: {class}"` for any class
  (`src/lib/i18n.ts:1078`; VI `i18n.vi.ts:1040` "Lỗi model: {class}"); `resetAt` is never read
  (`grep -rn resetAt src/components src/ui src/lib/client` → nothing). The plugin parses `resetAt` out of the
  provider's error text (`plugin/agents/server/transcript.mjs:153-172`) and knows six classes
  (`policy.mjs:9`): `auth, billing, context_overflow, rate_limit, usage_limit, unknown`.
- One surface reads the line: the worker tree's row (`src/components/agents/SubagentsPanel.tsx:66-71`,
  `buildSubagentTrees({ …, task: (worker) => requestLine(t, worker) })`, a string in a `useMemo` over
  `workers`). `DetailFacts` (`SubagentDetail.tsx:66-92`) shows outcome, phase, verdict, model, branch — no class.
- Tests: `test/request-outcome.test.ts:114-118` cover `requestLine`'s order (attention flag first, then the
  class, then the worker error, then the outcome); the fixture worker has `errorClass: null, resetAt: null`
  (`test/ui/agents-harness.mjs:56`).

## Target

1. `requestLine(t, worker, report = null, now = Date.now())`: a word per known class — `usage_limit` "Usage
   limit", `rate_limit` "Rate limit", `auth` "Sign-in needed", `billing` "Billing", `context_overflow`
   "Context overflow"; any other class keeps "Model error: {class}". When `worker.request.resetAt` parses to a
   valid instant, append `agents5.reset.*`: `resets in {duration}` (`formatDuration`, two units) then the clock
   form — `{time}` when today, `{weekday} {time}` within six days, `{weekday}, {date} {time}` later — joined by
   " · "; `resetting now` within the minute before; `reset time passed` once past. A `resetAt` that does not
   parse adds nothing.
2. The tree row keeps the string, computed with `now` at render (the `agents.list` poll re-renders it; no timer
   in the list — a list-wide tick would re-render every row, against U5).
3. `DetailFacts` gains a row when `worker.request?.errorClass` is set: `dt` "Request" (`agents5.detail.request`),
   `dd data-testid=agents.subRequest` holding the class word and a `<span data-testid=agents.requestReset>`
   that is the one ticking node (`src/ui/agents/evidence/use-now.ts` from 02; 30 s; `enabled` false once the
   reset is more than a minute past). If 02 has not landed, write the hook here with the same shape and say so.
4. i18n EN + VI in one commit: the five class words, `agents5.reset.{in, now, passed, clockToday,
   clockWeekday, clockDate}`, `agents5.detail.request`.
5. Fixture: a second worker in `test/ui/agents-harness.mjs` whose request reads
   `phase: "settled", outcome: "provider_error", errorClass: "usage_limit", resetAt: now + 2 h − 10 s` (the outcome
   vocabulary is at `src/lib/protocol/subagents.ts:282-285`; the duration is `formatDuration`'s — hours, minutes,
   seconds, zero units dropped, so exactly 2 h reads "2h", no day unit: a reset three days away reads "72h 15m"
   and the clock form carries the day); the row then reads "Usage limit · resets in 1h 59m · {time}"; the suite
   `s4-agents` (or the row that already opens a worker from the tree) asserts the row line and `agents.subRequest`
   at load and, after a 35 s wait under `timeout`, that the detail node re-rendered ("resets in 1h 58m").
   The second worker is opt-in in the harness (`agentsApp({ workers: [worker, failedWorker] })`): every other
   suite keeps the single worker and its counts.

## Rules it must keep

- The order of `requestLine` is unchanged (`test/request-outcome.test.ts:114-118` must keep passing): attention
  flag → class → worker error → outcome → phase.
- No protocol change; `resetAt` is already on `SubagentRequest` (`src/lib/protocol/subagents.ts:285`).
- Locale for the clock and weekday: the app language, read where other words read it (`useT()`'s locale); the
  two unit symbols `h`/`m`/`s` come from `formatDuration` and are not translated (U4).
- Firefox harness laws as in 02; `git checkout -- docs/` before committing; the shingle script before the
  commit.

## Acceptance

- [ ] `request-outcome.test.ts` gains the cases: each known class; an unknown class; reset words at −2 h, −30 s, now, +2 h, +2 d, +8 d, and past; an unparsable `resetAt`; the old cases unchanged.
- [ ] The tree row shows the class word and the reset words; the detail shows `agents.subRequest` with the ticking span — asserted in a suite row, with a shot at 1440 and 390.
- [ ] EN + VI keys in one commit; `i18n-leak` green; `npm run typecheck` 0; `npm run typecheck:test` 75; `npm test` green; kit-usage PASSED (Activity ≤ 2 450).
- [ ] The reply lists files, commands with counts, the shingle result, anything not done.

## Evidence to leave in the reply

The suite's summary line and the two texts it read (row line, detail node); the unit test counts; the typecheck
counts.
