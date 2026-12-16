# 01 — `usage-format.ts` and `usage-view.ts`: the numbers and the states, pure

**Status:** ready-for-human: built on `herdview-v2-usage` (`327f5f0c`, rebased from the worker branch `hv-usage-01`), not merged, not deployed. **Wave:** 1. **Blocked by:** –. **Blocks:** 02, 03, 04.

From the learn round: compact localized numbers (Paseo `usage/format.ts`, Orca `stats/usage-formatters.ts`),
tone thresholds at the kit's (`usage-meter/index.tsx:217`), a partial reading that says why (Orca
`usage-overview-model.ts:35-42`), reasoning as a note and the cache share as a figure (Orca
`usage-overview-sections.tsx:103, 120-125`, `usage-overview-model.ts:71-72`). Spec:
[03-spec §2, §3](../03-spec.md). Decisions U2, U4, U5.

## Today (measured on `d4d94cb0`, `herdview_v2/src/`)

- `formatCost` (`src/ui/agents/evidence/evidence-model.ts:216-221`) prints up to six decimals and an
  exponential for tiny values; nothing formats tokens, percent, duration or age.
- `metricsOf` (`:193-215`) sorts a reading into `none | partial | unknown | measured` but `partial` does not
  say whether turns are missing (`turnsWithoutUsage`) or the request is still running (`complete: false`).
- `SubagentRunUsage` (`src/lib/protocol/subagents.ts:617-639`) carries `startedAt`, `endedAt`, `observedAt`,
  `reasoningTokens`, `contextUsed`, `contextLimit`; none is derived into duration, shares or tone anywhere
  (`grep -rn 'endedAt\|reasoningTokens\|contextLimit' src/ui src/components` → only `evidence-model.ts:200-212`).
- Pi's rows are additive: `totalTokens = input + output + cacheRead + cacheWrite` (01-learn §1), so the four
  token kinds are parts of the whole and reasoning is a note on the output.

## Target

1. `src/lib/client/usage-format.ts` — pure, no React, no `t` except `formatAgo(ms, t)`:
   `formatTokens(value, locale)`, `formatCost(value, locale)`, `formatPercent(ratio, locale)`,
   `formatDuration(ms)` (two floored units of h m s; seconds only under a minute), `formatAgo(ms, t)`
   (just now / N min / N h / N d), `contextTone(ratio)` (`ok` < 0.8 ≤ `warn` < 1 ≤ `limit`),
   `cacheShare(input, cacheRead)` (`cacheRead / (input + cacheRead)`, `null` when either is null or the sum is
   0). Rules and boundary values: [03-spec §2](../03-spec.md#2-usage-formatts-ticket-01).
2. `src/ui/agents/evidence/usage-view.ts` — pure: `usageView(t, usage, now)` returns the `UsageView` of
   [03-spec §3](../03-spec.md#3-usage-viewts-ticket-01): `state` with its **why**, `cost` (value + basis),
   `context` (percent, used, limit, ratio, tone), `duration` (value | `{ open: true }` | null), `parts` (four,
   with share of `totalTokens` or null), `reasoning` (compact count when > 0), `cacheShare` (percent or null),
   `facts` (the four counts as read), `freshness` (`{ observedAt }` or null).
3. Tests `test/usage-format.test.ts` and `test/usage-view.test.ts` (`node:test`, the repo's `helpers.ts`):
   every rule with its boundaries — tokens 999 / 1 000 / 1 050 / 999 960 / 1 234 567 / 1_000_000_000; cost
   0 / 0.0099 / 0.01 / 1.5 / 12.345; tone 0.79 / 0.8 / 0.99 / 1.0; duration 12_000 / 90_000 / 3_840_000 /
   90_061_000; ago 59_000 / 60_000 / 3_600_000 / 86_400_000; the five states (null usage; `complete: false`;
   `turnsWithoutUsage: 1, turns: 3`; every token column null; the fixture's values); parts null when
   `totalTokens` null and share null when the total is 0; reasoning only when > 0; cache share only when
   both inputs are known; duration open when `endedAt` is null and `startedAt` known; freshness null without
   `observedAt`; **no `Date.now()` inside** — `now` is a parameter (U5).
4. i18n: the keys of [03-spec §8](../03-spec.md#8-i18n-keys-en-herdview_v2srclibi18nts-vi-i18nvits-same-commit)
   that the view's words need (`ux.usage.ago.*`, `ux.usage.partUnknown`, `ux.usage.state.*`, the part labels),
   EN and VI in the same commit (`test/i18n-leak.test.ts` decides).

## Rules it must keep

- Pure modules: no React import, no DOM, no clock read (`grep -c 'Date.now\|new Date()' src/lib/client/usage-format.ts src/ui/agents/evidence/usage-view.ts` → only the `new Date(iso)` parses of the three instants).
- Nothing is invented (U2): a null stays a null or becomes a word through `t`; the cost gets no currency sign.
- Locale: the formatters take `locale` from the caller (the caller reads the app language in 02); `en` when
  omitted. Existing count formatting elsewhere is not touched.
- `src/lib/protocol/subagents.ts` is not edited; the types are imported.
- Source-refs law: no line from `source-refs/` or `vendor/`; the worker runs
  `python3 docs/specs/tools/provenance-shingles.py` over its diff before committing.
- Kit-usage gate unaffected: both files are outside `src/components/**`.

## Acceptance

- [x] `usage-format.ts` and `usage-view.ts` exist with the exports of [03-spec §2–§3](../03-spec.md) and a header comment naming the learn sources by path:line (rewritten, not copied).
- [x] `test/usage-format.test.ts`, `test/usage-view.test.ts` pass; every boundary above is a case.
- [x] `npm run typecheck` 0 errors; `npm run typecheck:test` 75 (the environmental baseline); `npm test` green; `i18n-leak` green with EN + VI in one commit.
- [x] `node scripts/kit-usage.mjs` still PASSED with the two totals quoted.
- [x] The reply (and this comment) list(s): files, the commands run with their counts, the shingle result, and anything the worker could not do.

## Evidence to leave in the reply

`node --test herdview_v2/test/usage-format.test.ts herdview_v2/test/usage-view.test.ts` output; the typecheck
counts; the shingle exit code.

## Comments

**2026-12-15 — built by worker `dfca4820` (three rounds), verified and committed by the parent** (rebased onto `main`: `327f5f0c`)
on `hv-usage-01` (base `d9cbca87`). Decisions taken in review, now in 03-spec (`cc6cb10f`): percent as `Intl`
prints it ("27%"); context ratio **unclamped** in the model, the block clamps the meter; six `*Tokens` columns
(`metricsOf`'s), the brief's "seven" was the parent's error; duration's second unit zero-padded; the
`partial/running` copy says "only part of the request was read" because `complete: false` does not mean running.

| Gate (in the worktree, each under `timeout`) | Result |
|---|---|
| `node --import ./test/loader/register.mjs --test test/usage-format.test.ts test/usage-view.test.ts` | 33 tests, 33 pass, 0 fail |
| `npm run typecheck` | 0 errors |
| `npm run typecheck:test` | 75 (the environmental baseline; none in the new files) |
| `npm test` (v2) | 1629 / 1614 pass / 0 fail / 15 skipped (14 "no production web build" — no `.next` in the worktree, `next build` is forbidden there; 1 "against the live Herdr"); two clean runs; one earlier run showed 1 unidentified failure while the worker's background root suite was competing for the CPU |
| `node scripts/kit-usage.mjs` | PASSED; 20 378 / 20 650 total, Activity 2 353 / 2 450 (unchanged — the files are outside `src/components`) |
| `provenance-shingles.py` over the four new files and the added lines of the three edited files | 0 shared runs |
| `npm test` at the root | not verified by the parent (the worker's run did not end within 900 s; the ticket touches only `herdview_v2/`) |

`test/alive-keys.test.ts` re-measured 200 / 196 / 21 (+4 `ux.usage.ago.*`) by parent and worker independently.

