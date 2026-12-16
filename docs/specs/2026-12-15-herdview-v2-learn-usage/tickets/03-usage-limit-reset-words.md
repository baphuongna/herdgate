# 03 — The usage-limit error says when it resets

**Status:** done — removed 2026-12-16 (Q3), see usage-quota/tickets/01-remove-worker-usage.md. **Wave:** 2. **Blocked by:** 01 (its `formatDuration`). **Blocks:** –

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

- [x] (in the new `test/reset-words.test.ts`; `request-outcome.test.ts` keeps its cases with the one expected string changed) `request-outcome.test.ts` gains the cases: each known class; an unknown class; reset words at −2 h, −30 s, now, +2 h, +2 d, +8 d, and past; an unparsable `resetAt`; the old cases unchanged.
- [x] The tree row shows the class word and the reset words; the detail shows `agents.subRequest` with the ticking span — asserted in a suite row, with a shot at 1440 and 390.
- [x] EN + VI keys in one commit; `i18n-leak` green; `npm run typecheck` 0; `npm run typecheck:test` 75; `npm test` green; kit-usage PASSED (Activity ≤ 2 450).
- [x] The reply lists files, commands with counts, the shingle result, anything not done.

## Evidence to leave in the reply

The suite's summary line and the two texts it read (row line, detail node); the unit test counts; the typecheck
counts.

## Comments

**2026-12-15 — built across two workers and finished by the parent** at `32634168` on `herdview-v2-usage`.
Worker `f8429cf2` (three rounds, its context filled: investigation, then the pure modules + UI + i18n + unit
tests, then the suite) — the parent de-shingled `reset-words.ts` / `reset-words.test.ts`, committed the work as
`8219bca0` and reopened on worker `d7416061`, which ran every gate; the parent then de-shingled the suite's wait
(the `node:timers/promises` import under a name the reference clones do not share), re-ran `verify --only
usage-limit` (PASS, 67 s), looked at both shots and amended (`32634168`).

Decisions while building:

- `requestLine(t, worker, report = null, now = null, locale = "en")`: the reset words are appended only when
  the caller passes `now` — the module never reads the clock; the tree row passes `Date.now()` (recomputed by the
  5 s `agents.list` poll — no timer in the list), the detail's span passes `useClock`'s value (U5).
- The row crosses the minute **before** the detail's 30 s tick (fresh `Date.now()` on each poll), so the suite
  asserts the row at load, the span ticked, and the row afterwards as the formatter's reading at the read's time
  or one poll old.
- Known classes get a word (`usage_limit` "Usage limit", `rate_limit` "Rate limit", `auth` "Sign-in needed",
  `billing` "Billing", `context_overflow` "Context overflow"); any other class stays in the generic sentence.
- VI: "Hết hạn mức sử dụng", "Giới hạn tốc độ", "Cần đăng nhập", "Thanh toán", "Tràn ngữ cảnh"; "đặt lại sau
  {duration}", "đang đặt lại", "đã qua lúc đặt lại"; "{time}", "{weekday} {time}", "{weekday}, {date} {time}";
  "Request" → "Yêu cầu". `request-outcome.test.ts:115`'s expected string is now the VI class word (the parent's
  round-1 brief had wrongly asked for that line to stay unchanged).
- The duration is `formatDuration`'s (zero units dropped, no day unit) — the spec's "2h 00m" figure was wrong
  and is corrected on `main` (`ba7d2b68`).
- `RequestLine.tsx` lives in `src/ui/agents/` (the brief's path), `useClock(30 s, running)` with `running`
  false once the reset is more than a minute past; the span carries `tabular-nums`.
- The second worker is opt-in: `failedWorker` exported from the harness, `agentsApp({ workers: [worker,
  failedWorker] })`; every other suite keeps the single worker and its counts.
- `alive-keys` re-measured: 211 reachable / 207 dotted / 21 family-only (+11).

| Gate (in the worktree, under `timeout`) | Result |
|---|---|
| `npm run typecheck` | 0 |
| `npm run typecheck:test` | 75 (environmental baseline; none in the ticket's files) |
| `npm test` before the build | 1633 / 1618 pass / 0 fail / 15 skipped (14 × "no production web build") |
| `npm test` after the build | 1633 / 1632 pass / 0 fail / 1 skipped |
| `verify --only usage-limit,s4-agents,evidence` | **PASS** — 71 s / 19 s / 13 s, 2 devices each |
| `node scripts/kit-usage.mjs --check` | PASSED; total **20 355** / 20 650 (+10), Activity **2 330** / 2 450 (+10); `SubagentsPanel.tsx` 97 → 98, `SubagentDetail.tsx` 261 → 270 |
| `provenance-shingles.py` | 0 on the four new files and on the added lines of every edited file |

Texts the suite read (both devices, dark): row `Usage limit · resets in 1h 59m · 11:17 PM` at load, span
`resets in 1h 59m · 11:17 PM`; after the first 30 s tick span `resets in 1h 58m · 11:17 PM`, row `Usage limit ·
resets in 1h 58m · 11:17 PM` (the poll). Shots: `03-shots/usage-limit-{1440,390}.png` (the row truncated by its
column as every row line is; the detail's Request row carries the full words).

Not verified: the "resetting now" / "reset time passed" / weekday / date forms in a browser (unit-tested
only); VI on screen (the suite runs EN); the calm clock after the reset has passed.

**2026-12-16 — removed** by usage-quota ticket 01 (Q3), see ../../2026-12-16-herdview-v2-usage-quota/tickets/01-remove-worker-usage.md.

