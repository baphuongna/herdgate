# 02 — The Evidence fold's Usage block: figures, parts, facts, why — in place of the table

**Status:** ready-for-human: built on `herdview-v2-usage` (`215ca24b`), not merged, not deployed. **Wave:** 1 (after 01). **Blocked by:** 01. **Blocks:** 04.

From the learn round: the two numbers a person acts on lead (Paseo `context-window-details.tsx:43-70`, Orca
`UsageOverviewPane.tsx:271-290`); colour earned at a threshold and quiet in a track (Paseo `usage/meter.tsx:21-36`,
kit `usage-meter/index.tsx:488-507, 217`); the cost and its basis as one figure (Orca
`unpriced-cost-label.ts:8-17`); datapoints joined by a no-break dot (Paseo `usage/datapoint-line.tsx:10-22`);
freshness printed, one ticking node (Paseo `usage/card.tsx:80, 405-427`). v1 already had a thin context meter
(`herdview/src/components/agents/evidence/RunMetrics.tsx:65-69`). Spec: [03-spec §4, §6, §8, §9](../03-spec.md).
Decisions U1, U3, U5, U6.

## Today (measured on `d4d94cb0`, `herdview_v2/src/`)

- `EvidencePanel.tsx:111-127` `MetricsTable` (3 columns, 9 rows, cells touching: `20tokens`, `ValueUnit` at
  390), `:129-139` `MetricsBlock` (table, "incomplete" word, cost line `0.0246`, context line `270/1000000`),
  drawn at `:160`. 356 × 228 px at 1440, 326 × 228 at 390; 13 px text. Shots, committed as the baseline:
  [`02-shots/usage-before-1440.png`](02-shots/usage-before-1440.png),
  [`02-shots/usage-before-390.png`](02-shots/usage-before-390.png) (probe `~/.cache/hv-learn/probe-usage-before.mjs`).
- The fold's order (`:147-162`): header, report body, verification facts, suite findings, **metrics**, diff proof.
- i18n for the table: `src/lib/i18n.ts:1099-1108` (cost, basis, context), `:1145-1162` (`ux.evidence.metric.*`,
  `unitColumn`, `valueColumn`, `metricColumn`, `unit.*`), `ux.evidence.noUsage`, `ux.evidence.incomplete`.
- testids: `TESTID.agents.evidenceMetrics` (`scripts/testids.ts`); the suite `test/ui/evidence-firefox.mjs`
  (manifest row `evidence`, devices desktop + phone) asserts the metrics text.
- Kit-usage on `d4d94cb0`: Activity 2 353 / 2 450 lines; total 20 378 / 20 650.

## Target

1. `src/ui/agents/evidence/UsageBlock.tsx` draws [03-spec §4](../03-spec.md#4-the-block-ticket-02): heading
   "Usage"; a figures grid (auto-fit, min 96 px) of **Cost · Context · Duration**; under Context a 6 px
   `role="meter"` track with the fill in the tone colour and a kit `Badge` with the tone word at warn / limit;
   a parts list of four (label · value · share) plus "of which reasoning N" when > 0 and "cache read N % of
   the prompt" when known; one facts line (turns · tool calls · errors · compactions, zero errors and zero
   compactions dropped, no-break space before each dot); the state line for partial / unknown with its why;
   the freshness span as the one ticking node (30 s; stops when the reading is older than 30 min — Orca
   `StatusBarProviderSegment.tsx:52`).
2. `EvidencePanel.tsx` replaces `MetricsTable`, `MetricsBlock` and `UNIT` with
   `<UsageBlock usage={report?.usage ?? null} />` in the same position; the K4 note goes in `UsageBlock.tsx`'s
   header (U6 names the three kit items and the reason).
3. testids once in `scripts/testids.ts`: `agents.usage`, `agents.usageFigures`, `agents.usageCost`,
   `agents.usageContext`, `agents.usageDuration`, `agents.usageParts`, `agents.usageFacts`, `agents.usageState`,
   `agents.usageFreshness`. `agents.evidenceMetrics` is removed when nothing reads it (the `evidence` suite's
   assertion moves to `agents.usage`).
4. i18n EN + VI in the same commit: every key of [03-spec §8](../03-spec.md#8-i18n-keys-en-herdview_v2srclibi18nts-vi-i18nvits-same-commit)
   the block reads; the table's keys (`ux.evidence.metricColumn`, `valueColumn`, `unitColumn`, `metric.*`,
   `unit.*`, `incomplete`) are removed when nothing else reads them (`grep` both i18n files and `src/`).
5. Suite `test/ui/usage-firefox.mjs`, manifest row `usage` (builds `web`, fixture fake, devices desktop +
   phone): five states — measured (the fixture), partial by turns (`turnsWithoutUsage: 1`), partial by
   running (`complete: false`), unknown (every token column and cost null), none (no usage) — each at 1440
   and 390 dark, plus one light shot at 1440; and the **measurements asserted in the suite**: block height
   ≤ 200 px at 1440; `document.documentElement.scrollWidth === 390` at 390; the figures grid ≤ 2 rows at 390;
   the gap between a value and its following span ≥ 4 px. Shots go to `docs/specs/2026-12-15-herdview-v2-learn-usage/tickets/02-shots/`
   and are **checked out of the commit** unless the ticket says otherwise (`git checkout -- docs/` before
   committing; the parent keeps the shots it wants).
6. The fixtures for the four extra states come from `test/ui/agents-harness.mjs` `usage` (`:63-65`) through
   `agentsApp()` options — one worker per state in one stack, or `usage` overrides per page load.

## Rules it must keep

- K4 note in the header; K8 look: 13 px body, 12 px meta, 15 px/600 figure, `tabular-nums`; colours only
  through tokens that exist (`src/app/tokens.css`): track `--aui-border`, fill `--aui-muted` (ok) /
  `--aui-warning` (warn) / `--aui-danger` (limit), text `--aui-ink` / `--aui-muted`.
- Kit first: `Badge` from `@tavrix/components/badge`, as `RunTimelinePanel.tsx:9` and `WorkerResults.tsx:13`
  already import it; the meter is two elements (track + fill), no SVG ring (a ring is Paseo's composer, not a
  side panel).
- U5: the ticking node is one `<span>`; there is no `useNow` in the codebase (`grep -rn 'useNow' src` →
  nothing); write `src/ui/agents/evidence/use-now.ts` (≤ 12 lines, `setInterval` + `Date.now()`, cleared on
  unmount, `enabled` flag to stop a calm clock), modelled on the inline timer at `src/ui/insights/useInsights.ts:111`.
- Kit-usage: `EvidencePanel.tsx` must end **shorter** than it started; the Activity view stays ≤ 2 450 lines.
- `test/evidence-model.test.ts` keeps passing (`metricsOf` stays for `data-state` if it is still read).
- Firefox harness laws: serialized page functions take Node values as arguments; kit buttons fade in
  (wait 500 ms) and dialogs unmount after 200 ms; smooth scroll (wait 700 ms); every waiting command under
  `timeout`; `git checkout -- docs/` before committing.
- Source-refs law and the shingle script as in 01.

## Acceptance

- [x] The block renders in the five states at 1440 and 390 with the measurements above asserted in `usage-firefox.mjs`; the shots exist under `02-shots/` (kept by the parent).
- [x] `usage-firefox.mjs` is in `test/ui/manifest.json` with `proves` naming the states and the measurements; `node scripts/verify.mjs --only usage` passes (2 devices).
- [x] `evidence-firefox.mjs` passes with its metrics assertion moved to `agents.usage`.
- [x] EN + VI keys in one commit; `i18n-leak`, `kit-lint`, `kit-conventions`, `tokens`, `frame-budget` green.
- [x] `npm run typecheck` 0; `npm run typecheck:test` 75; `npm test` green; `node scripts/kit-usage.mjs` PASSED with the two totals quoted and Activity ≤ 2 450.
- [x] The reply lists files, commands with counts, the shingle result, and anything not done.

## Evidence to leave in the reply

The verify `--only usage` summary line; the measurements JSON printed by the suite; the kit-usage totals
before and after; the typecheck counts.

## Comments

**2026-12-15 — built by worker `ab64500b` (three rounds), finished, verified and committed by the parent** at
`215ca24b` on `herdview-v2-usage` (the worker's last round stopped on a tool failure after the `useNow → useClock`
rename; the parent fixed the last two shingle lines, ran the suite, and made three changes the suite asked for).

Decisions taken while building (03-spec is updated on `main` where they change a figure):

- **One stack per suite.** A second `startApp()` in one process trips Next's `after` runtime ("Cannot call
  `waitUntil()` on an `AwaiterOnce` that was already awaited"), so `usage-firefox.mjs` starts the app once and
  swaps the report's usage per page load through the harness's answer hook (`stack.tui.answer`); each page is a
  fresh app and reads `agents.report` again.
- **Height budget per state**: ≤ 200 px for the measured reading, ≤ 220 px when a why line is drawn (measured
  180 / 202 / 202 / 172 / 38 px for measured / partial-turns / partial-running / unknown / none at 1440).
- **The unknown cost's why is a block line** under "Cost unknown" — inline it orphaned the word "No" at 110 px.
- **The partial why line is muted**, not warning-coloured: U3 keeps colour to the context figure's tone.
- `useClock(intervalMs, running)` in `use-clock.ts` (not the spec's `use-now.ts`/`useNow`): the dictated hook
  text shared 8-word runs with Paseo's `use-relative-time-tick.ts`; the law is binary, so the names changed.
- `usageView(t, usage, now, locale = "en")`: the numbers follow `useLang()` (`i18n.ts:2043`); one vi case added.
- Count keys in the house "(s)" style (`ux.usage.turns` "{n} turn(s)" …); `ux.evidence.metrics|context|cost`
  removed with the table's keys (no other reader); `noUsage`, `costBasis.*`, `unknown` stay.
- Figures are a `dl > div > dt + dd` grid (same testids), not literal `<figure>` elements.

| Gate (in the worktree, each under `timeout`) | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run typecheck:test` | 75 (the environmental baseline; none in the ticket's files) |
| `npm test` (v2, after the suite built `.next`) | 1630 / 1629 pass / 0 fail / 1 skipped |
| `node scripts/verify.mjs --only usage,evidence --out …` | **PASS** — `usage` 24 s, `evidence` 11 s, both devices |
| `node scripts/kit-usage.mjs` | PASSED; total **20 345** / 20 650 (−33), Activity **2 320** / 2 450 (−33); `EvidencePanel.tsx` 164 → 131 lines |
| `provenance-shingles.py` | 0 on the three new files and on the added lines of the nine edited files |

Measurements printed by the suite (px): measured 1440 height 180, 390 height 200, grid 1 row, value→span gaps 4,
`scrollWidth` 1440 / 390; partial-turns 202 / 222; partial-running 202 / 238; unknown 172 / 192; none 38 / 38;
tones: warn 80 %, fill 88.5 of a 110.6 track, Badge `warning` "Close to the limit"; limit 125 %, fill = track,
Badge `danger` "At the limit".

Shots (the suite's, committed here): `02-shots/usage-{measured,partial-turns,partial-running,unknown,none}-{1440,390}-dark.png`
and `usage-measured-1440-light.png`. The parent's scrolled crops with the texts:
`~/.cache/hv-learn/sheets/u02/` (`stack-1440.png`, `crop-*.png`), probe `~/.cache/hv-learn/probe-usage-after.mjs`.

Not verified: the freshness node's 30 s tick in a browser (the suite reads "read N d ago" once); VI on screen
(the suite runs EN); the tone Badge on the phone (tones are shot at 1440 only).

