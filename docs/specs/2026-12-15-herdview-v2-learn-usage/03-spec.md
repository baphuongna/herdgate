# Spec — the contracts the usage tickets share

Decisions here are **U**-numbered and add to the K-series (kit first, `2026-12-12-herdview-v2-kit-first`)
and the L-series (`2026-12-14-herdview-v2-learn-orca-paseo/04-spec.md`), which stay in force: kit components
first, testids once, EN + VI in one commit, the suites as a floor, the kit-usage gate, the provenance
shingles. The worker agreement is the learn spec's
[`05-worker-agreement.md`](../2026-12-14-herdview-v2-learn-orca-paseo/05-worker-agreement.md) with one
addition (§7).

## Decisions

| # | Decision |
|---|---|
| **U1** | **The reading leads; the parts explain.** A request's usage opens with three figures — **Cost · Context · Duration** — then the token parts with their share of the whole, then one facts line, then why the reading is what it is. No table. (01 §5.1, §5.7; 02 B1, B8) |
| **U2** | **Nothing is invented.** A null is a word ("unknown") with its reason; the cost is never given a currency sign (the type carries none, `run-trace.mjs:164`) and always carries its basis words; a partial reading says which kind of partial it is (`turnsWithoutUsage` or `complete: false`). (02 A1, A2, B7) |
| **U3** | **Colour at the kit's thresholds, and only on the figure.** Context tone `ok < 0.8 ≤ warn < 1 ≤ limit` (kit `usage-meter` `warnAt`, `:217`); the tone word is a kit `Badge` only at warn and limit; the meter under the figure is a 6 px quiet track; nothing in a list row is coloured by usage. (02 B3) |
| **U4** | **Numbers are compact and localized.** Tokens: unit chosen from the printed value, one decimal (`999 → "999"`, `1 000 → "1.0k"`, `999 960 → "1.0M"`); percent with 0 decimals; duration in two floored units (`1h 04m`, `1m 30s`, `12s`); money with 4 decimals under 0.01 and 2 from there (`0.0246`, `1.50`), `0` as `"0"`; ago as just now / N min / N h / N d. All through `Intl.NumberFormat(locale)`; `tabular-nums`. (02 B2) |
| **U5** | **The clock ticks one text node.** Freshness ("read 3 min ago") and a reset countdown re-render one `<span>`; a calm reading (older than 30 min) stops ticking; the words are computed from `now` passed in, never from a hidden `Date.now()` in the model. (02 B5, B6) |
| **U6** | **The gate stays green by construction.** Models and formatters live in `src/lib/client/` and `src/ui/agents/evidence/`; `src/components/agents/EvidencePanel.tsx` loses the table and gains one element. The block's file header names the kit items it could have been and why not (K4): `stat-card` (a 24 px KPI with a change line and a chart slot that shows a sample sparkline when `chart` is omitted, `stat-card/index.tsx:189-199`), `usage-meter` (a plan-credits card with an Upgrade button and a period switch; its thin meter and share legend are borrowed by pattern, K2c), `compact-breakdown` (the right shape, a minified C bundle). (02 C1–C3) |

## 1. Modules

```
herdview_v2/src/lib/client/usage-format.ts      pure: formatTokens, formatCost, formatPercent, formatDuration, formatAgo, contextTone, cacheShare
herdview_v2/src/ui/agents/evidence/usage-view.ts pure: usageView(t, usage, now) → UsageView (words through t)
herdview_v2/src/ui/agents/evidence/UsageBlock.tsx the markup: figures, meter, parts, facts, state, freshness
herdview_v2/src/components/agents/EvidencePanel.tsx  <UsageBlock usage={report?.usage ?? null} />
herdview_v2/test/usage-format.test.ts             node:test over the numbers and thresholds
herdview_v2/test/usage-view.test.ts               node:test over the states, shares, facts, freshness
herdview_v2/test/ui/usage-firefox.mjs             the suite (manifest row `usage`), shots + measurements
```

## 2. `usage-format.ts` (ticket 01)

```ts
export type ContextTone = "ok" | "warn" | "limit";
export function formatTokens(value: number, locale?: string): string;   // 999 | "1.0k" | "12.3k" | "1.0M"
export function formatCost(value: number, locale?: string): string;     // 0 | 0.0040 | 0.0246 | 1.50 | 12.35
export function formatPercent(ratio: number, locale?: string): string;  // 0.271 → "27%" (whatever Intl prints for the locale)
export function formatDuration(ms: number): string;                    // 90_000 → "1m 30s"; 3_840_000 → "1h 04m"; 12_000 → "12s"
export function formatAgo(ms: number, t: Translate): string;           // < 60 s "just now"; N min; N h; N d
export function contextTone(ratio: number): ContextTone;               // < 0.8 ok; < 1 warn; else limit
export function cacheShare(input: number | null, cacheRead: number | null): number | null; // cacheRead / (input + cacheRead); null when either null or sum 0
```

Token rule (Orca's, rewritten): below 1 000 the whole count with grouping; else try `k` then `M` then `B` and
**take the first unit whose printed value is below 1 000**, exactly one decimal through `Intl.NumberFormat`
(`minimumFractionDigits: maximumFractionDigits: 1`; "1.0k", "1.0M" — a stable width beats a dropped zero). Money
rule: `0 → "0"`; `|x| < 0.01 → 4 decimals`; else `2 decimals`; never a sign. Duration: the two largest
non-zero units of `h m s`, floored, joined with a space, the second unit zero-padded ("1h 04m", "1m 05s"),
a single unit unpadded ("12s", "1h"); under a minute seconds only; 0, negative or non-finite → "0s". Percent:
`Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 })`.

## 3. `usage-view.ts` (ticket 01)

```ts
export type UsageState =
  | { kind: "none" }                                              // no report yet
  | { kind: "measured" }
  | { kind: "partial"; why: "turns"; missing: number; turns: number }
  | { kind: "partial"; why: "running" }                           // complete === false
  | { kind: "unknown" };                                          // every token column null
export interface UsageView {
  state: UsageState;
  cost: { value: string; basis: RunCostBasis; fromProvider: boolean } | null;   // null → words "Cost unknown"
  context: { percent: string; used: string; limit: string; ratio: number; tone: ContextTone } | null;  // ratio unclamped: 1.25 → "125%", tone limit
  duration: { value: string } | { open: true } | null;              // endedAt missing → open; startedAt missing → null
  parts: { key: "inputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "outputTokens"; value: string; share: string | null }[] | null;
  reasoning: string | null;                                        // compact count when reasoningTokens > 0
  cacheShare: string | null;                                       // percent
  facts: { turns: number | null; toolCalls: number | null; toolErrors: number | null; compactions: number | null };
  freshness: { observedAt: string } | null;
}
export function usageView(t: Translate, usage: SubagentRunUsage | null, now: number, locale: string = "en"): UsageView;  // locale from useLang() (i18n.ts:2043); added by ticket 02
```

Rules: `state` follows `metricsOf` (`evidence-model.ts:193-215`) and adds the **why**: `partial` when
`!complete` (why `running`) or `turnsWithoutUsage > 0` (why `turns`, with the two counts); `unknown` when the
six `*Tokens` columns `metricsOf` reads (`evidence-model.ts:199`) are all null; `none` for null usage.
`context.ratio` is `used / limit` **unclamped** — the label tells the truth, the block clamps only the meter's
width (Paseo `context-window-meter.tsx:76-84, 130-134`). `why: "running"` means `complete: false`, which the
protocol defines as "not read to the end, or the request has not ended" (`subagents.ts:618-619`); the copy says
"only part of the request was read", never "running". `parts` is `null` when `totalTokens` is null; a part's `share` is
`null` when the total is 0. `facts` passes the counts through; the block drops zero `toolErrors` and zero
`compactions` (Orca's conditional "•" clauses). `freshness` is null without `observedAt`.

## 4. The block (ticket 02)

Order and testids (once, in `scripts/testids.ts`):

```
section[data-testid=agents.usage]
  h4 "Usage"                                                 (ux.usage.title)
  div[data-testid=agents.usageFigures]  grid, auto-fit minmax(96px, 1fr)
    figure[data-testid=agents.usageCost]      dt "Cost"      dd "0.0246" + small "Pi's price table, not a bill" | "Cost unknown" + why
    figure[data-testid=agents.usageContext]   dt "Context"   dd "27%" + small "54k / 200k" + meter[role=meter] 6px (fill width min(100 %, ratio)) + Badge(tone) at warn/limit
    figure[data-testid=agents.usageDuration]  dt "Duration"  dd "1m 30s" | "Not finished"
  ul[data-testid=agents.usageParts]         li × 4: label · value · share ("Input 20 · 12 %")  + li "of which reasoning 3" (only when > 0)
                                           + li "cache read 83 % of the prompt" (only when cacheShare ≠ null)
  p[data-testid=agents.usageFacts]          "2 turns · 3 tool calls · 1 error"   (nbsp before each dot, Paseo's separator)
  p[data-testid=agents.usageState]          only for partial / unknown: the why
  span[data-testid=agents.usageFreshness]   "read 3 min ago" — the one ticking node (U5)
```

- The figure `dd` is 15 px/600, `tabular-nums`; the unit or share that follows a value sits in its own `<span>`
  with `margin-left: 4px` (02 B8: today the cells touch).
- Meter: `<span role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}
  aria-valuetext="54k / 200k tokens · 27%">` with a 6 px track (`--aui-border`) and a fill in the tone colour:
ok `--aui-muted`, warn `--aui-warning`, limit `--aui-danger` (`src/app/tokens.css:25-53`; the names in the
  first draft did not exist — corrected by ticket 02's worker before the first edit).
- **Budgets** (measured in the suite, recorded in the ticket): at 1440 in the 356 px panel the block is
  **≤ 200 px tall** (today 228) with every figure ≥ 15 px; at 390 (326 px) `document.documentElement.scrollWidth
  === 390`, the figures grid wraps to at most 2 rows, and the measured gap between a value and its following
  span is ≥ 4 px.
- States the suite shoots: measured (the fixture), partial by turns (`turnsWithoutUsage: 1`), partial by
  running (`complete: false`), unknown (all token columns null, cost null), none (no usage) — each at 1440
  and 390, dark; one light shot at 1440.
- `EvidencePanel.tsx` keeps `metricsOf` for its other reader(s) if any; the `MetricsTable`, `MetricsBlock`,
  `UNIT` and the `ux.evidence.metric*`, `valueColumn`, `unitColumn`, `incomplete` keys go when nothing else
  reads them (`grep` in the ticket; `i18n-leak` and `kit-lint` decide).

## 5. The usage-limit words (ticket 03)

Two surfaces read a failed request's class today, measured on `d4d94cb0`: the worker tree's row line
(`src/components/agents/SubagentsPanel.tsx:66-71`, `buildSubagentTrees` `task: (worker) => requestLine(t, worker)`, a
string recomputed on every `agents.list` poll) and nothing else — `DetailFacts` (`SubagentDetail.tsx:66-92`)
shows outcome, phase, verdict, model and branch, no error class; Needs you shows attention flags, not classes.
`requestLine` (`src/lib/client/request-words.ts:52`) prints `agents5.errorClass` = "Model error: {class}" with
the raw class. The plugin's classes are `auth, billing, context_overflow, rate_limit, usage_limit, unknown`
(`plugin/agents/server/policy.mjs:9`, `transcript.mjs:139-146`).

Target: `requestLine(t, worker, now)` prints a word per known class (`agents5.errorClass.usage_limit` "Usage
limit", `.rate_limit` "Rate limit", `.auth` "Sign-in needed", `.billing` "Billing", `.context_overflow`
"Context overflow"; any other class keeps "Model error: {class}"), and when `resetAt` is a valid instant appends
the reset words: `resets in {2h 05m}` · `{14:00}` (today) / `{Tue 14:00}` (within six days) / `{Tue, Dec 23 14:00}`
(later); `resetting now` within the minute before; `reset time passed` after. The tree row gets the words as a
string computed with `now` at render (the poll re-renders it; no extra timer in the list). `DetailFacts` gains a
row "Request" (`agents.subRequest`) whose `<dd>` is the one ticking node (`use-now.ts`, 30 s, stopped once the
reset is more than a minute past). Format rules from `usage-format.ts` (`formatDuration` two units; clock via
`Intl.DateTimeFormat(locale, { minute: "2-digit", hour: "numeric" })`; weekday and date forms as Paseo's
`formatResetTime`, `usage/format.ts:141-165`). No protocol change.

## 6. Timeline fold (ticket 04, wave 3)

The fold's header gets `agents.timeline.context`: the same context figure and quiet meter, from the trace's
`usage` (`SubagentRunTrace.usage`, `agents.timeline`), with "still running" when `inFlight`. Cost is shown
there too when the trace carries one. Same `usageView`, same words, no second formatter.

## 7. Worker agreement — one addition

**Never run `npm run build`, `next build` or `verify.mjs` in `/home/bom/source/herdgate`**: that checkout is
the live origin for `herdview-v2-operator.service` (7848) and `herdview-v2.service` (7475); a build there
rewrites `.next` under running servers (2026-12-15: 7475 served a shell that named chunks the build had
deleted). Work only in the dispatched worktree.

## 8. i18n keys (EN `herdview_v2/src/lib/i18n.ts`, VI `i18n.vi.ts`, same commit)

```
ux.usage.title                        Usage
ux.usage.cost / costUnknown / costUnknownWhy
ux.usage.context / contextUnknown
ux.usage.duration / durationOpen
ux.usage.tone.ok / warn / limit       (only warn and limit are drawn)
ux.usage.part.inputTokens / cacheReadTokens / cacheWriteTokens / outputTokens
ux.usage.partUnknown                  unknown
ux.usage.reasoning                    of which reasoning {tokens}
ux.usage.cacheShare                   cache read {share} of the prompt
ux.usage.turns                        {n} turn(s)          — the house style for a count that may be 1 (i18n.ts:1198 "{n} report(s)")
ux.usage.toolCalls                    {n} tool call(s)
ux.usage.toolErrors                   {n} error(s)
ux.usage.compactions                  {n} compaction(s)
ux.usage.state.partial.turns          {missing} of {turns} turns wrote no usage
ux.usage.state.partial.running        Only part of the request was read — read again for the whole.
ux.usage.state.unknown                The provider wrote no usage for this request.
ux.usage.freshness                    read {ago}
ux.usage.ago.now / minutes / hours / days
ux.usage.contextOf                    {used} / {limit}
agents5.errorClass.usage_limit / rate_limit / auth / billing / context_overflow
agents5.reset.in / now / passed / clockToday / clockWeekday / clockDate
agents5.detail.request                 Request
```

`ux.evidence.costBasis.*` stays (the basis words are already right). Removed with the table: see §4.

## 9. Test plan

| Ticket | Unit (`node:test`) | Browser (Firefox, manifest row) | Gates |
|---|---|---|---|
| 01 | `usage-format.test.ts`: every rule in §2 with the boundary values (0.79/0.8/0.99/1.0; 999/1 000/999 960; 0/0.0099/0.01/1.5); `usage-view.test.ts`: the five states, parts null/zero rules, reasoning and cache-share conditions, facts pass-through, freshness null | — | typecheck, typecheck:test, npm test |
| 02 | `evidence-model.test.ts` keeps passing; `i18n-leak` (EN + VI) | `usage-firefox.mjs`: the five states × 2 devices, light shot, measurements JSON (`scrollWidth`, block height, gaps) asserted in the suite | kit-usage (`PASSED`, totals quoted), kit-lint, kit-conventions, tokens, frame-budget |
| 03 | `request-outcome.test.ts`: the class words (known and unknown); reset words at −2 h, −30 s, now, +2 h, +2 d, +8 d (weekday and date forms), past; `requestLine` without `now` keeps today's output | the agents suite row gets one `usage_limit` worker with `resetAt` two hours ahead: the tree row's line and `agents.subRequest` at load; after a 31 s tick the detail node changed and the row did not need to | i18n-leak |
| 04 | reuse `usage-view.test.ts` | timeline suite row: the figure at load, "still running" when `inFlight` | as 02 |

## 10. Out of scope

Aggregation across requests (ticket 05 is a decision for the owner: it needs a plugin read, and the plugin is a
published package); provider quotas and plan windows; a context ring in the composer (a plain pane carries no
usage); Insights usage pages (no series exists).
