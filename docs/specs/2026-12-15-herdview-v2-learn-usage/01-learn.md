# Learn — how Orca, Paseo and the kit show what an agent used

Sources, read-only under `/home/bom/source/source-refs/`: `orca/` at `a81335d0a4`, `paseo/` at `9975a771f9`.
Citations are `<repo>/<path>:<line>`. Read, cite, rewrite from the description; nothing is copied
(`docs/specs/tools/provenance-shingles.py` guards every ticket).

**"Usage" here** means what one run of an agent consumed: tokens by kind, cost and how the cost is known,
how full the context is, turns, tool calls, compactions, time. That is the data `SubagentRunUsage` carries
(`herdview_v2/src/lib/protocol/subagents.ts:617-639`). Two neighbours are read with it because both repos
mix them into the same surfaces: the **provider quota** (plan windows, credits — herdgate has none) and the
**usage-limit error** (herdgate has it: `errorClass` + `resetAt`, `subagents.ts:284-285`).

## 1. What herdview v2 has today (measured on `d4d94cb0`)

**The data is richer than either repo's per-session data.** `SubagentRunUsage` (`subagents.ts:617-639`):
`complete`, `model`, `thinking`, `turns`, `turnsWithoutUsage`, `inputTokens`, `outputTokens`,
`cacheReadTokens`, `cacheWriteTokens`, `reasoningTokens`, `totalTokens`, `cost {total, basis, fromProvider}`,
`contextUsed`, `contextLimit`, `toolCalls`, `toolErrors`, `compactions`, `startedAt`, `endedAt`, `observedAt`.
How the plugin fills it (`plugin/agents/server/run-trace.mjs`):

- A token column is **null when any turn lacks usage** (`:153`); `turnsWithoutUsage` counts them (`:151`).
  All-or-nothing, never a partial sum that reads as a total.
- Cost basis: every turn priced by Pi → `pi-price-table`; every turn by the provider → `provider`; both →
  `mixed`; any unknown → cost `null` (`:156`). `currency: null` — the type carries no currency (`:164`).
- `contextUsed` is the **last turn's prompt**: `input + cacheRead + cacheWrite` of the last assistant row
  (`:166`); `contextLimit` comes from the models store for that model (`:167`, `:48`).
- `observedAt` is when the transcript was read (`:159`); usage is read again at every `report`
  (`subagents.ts:753`), never stored on history events.
- Pi's own row is additive: `totalTokens = input + output + cacheRead + cacheWrite`, and `input` excludes
  the cache (measured on `~/.pi/agent/sessions/--home-bom--/2026-07-02T01-36-28-235Z_019f2078-….jsonl`:
  14 398 + 87 + 128 + 0 = 14 613; 606 + 204 + 14 464 + 0 = 15 274). So the four are parts of one whole;
  reasoning, when a provider reports it, is a note on the output, not a fifth part.
- The CLI already chose an order for the same facts (`plugin/agents/server/delegate.mjs:205-210`): turns
  (and how many without usage) · model thinking · total tokens (in, out, cache read, write, reasoning) ·
  cost with its basis in words ("Pi's price table, not an invoice" / "the provider's figure" / "mixed") ·
  context used / limit · tool calls, errors, compactions.

**The screen shows almost none of it as a number a person can act on.** The only surface is the Evidence
fold's "Request metrics" block (`herdview_v2/src/components/agents/EvidencePanel.tsx:111-139`, drawn at `:160`):
a 3-column `<table>` with 9 rows of equal weight, then two 13 px lines — "Reported cost: 0.0246 · by Pi's
price table, not a bill" and "Context: 270/1000000 tokens" (`src/lib/i18n.ts:1099-1108, 1145-1162`).
Measured with the fixture (`test/ui/agents-harness.mjs:63-65`, probe `~/.cache/hv-learn/probe-usage-before.mjs`,
shots `~/.cache/hv-learn/sheets/usage-before-{1440,390}.png`):

| | 1440 (panel 356 px) | 390 (panel 326 px) |
|---|---|---|
| block | 356 × 228 px, 13 px text, 10 rows incl. header | 326 × 228 px |
| cost | `0.0246` — no unit, no symbol (`formatCost`, `src/ui/agents/evidence/evidence-model.ts:216-221`) | same |
| context | `270/1000000` raw, no ratio, no tone | same |
| value/unit cells | `20tokens`, `2turns` — the cells touch (no gap, text-right then text-left) | `ValueUnit` header runs together |
| missing | duration (`endedAt − startedAt`), tokens per turn, shares, freshness (`observedAt`), which rows a `partial` reading affects | same |

The fold sits under the report body, the verification facts and the suite findings, so the two numbers a
person most wants — what it cost and how close to the context limit it ran — are the last lines of a long
panel. `metricsOf` (`evidence-model.ts:174-215`) already sorts a reading into `none | partial | unknown |
measured`; the block prints only "incomplete" for `partial`.

**The usage-limit error is shown as its class name.** `requestLine` (`src/lib/client/request-words.ts:52`)
prints "Model error: usage_limit" (`i18n.ts:1078`); `resetAt` — which the plugin parses out of the provider's
error text (`plugin/agents/server/transcript.mjs:153-172`) — is drawn nowhere (`grep -rn resetAt
herdview_v2/src/components herdview_v2/src/ui` → nothing). v1 did not either.

**No aggregated read exists.** Usage is per request; a worker's requests summed, or the fleet's, would need
N `report` calls or a new plugin read. `token-budget`, `model-usage` and `breakdown-chart` in the kit wait on
exactly that (§4).

## 2. Paseo

### 2.1 The context meter is the one live number, in the toolbar

`ContextWindowMeter` sits in the composer toolbar as a 14 px SVG ring, stroke 2, track `surface3`
(`paseo/packages/app/src/components/context-window-meter.tsx:40-45, 106-145`). Colour is earned:
**> 90 % destructive, ≥ 70 % amber 500, else foreground muted** (`:76-84`). The percentage label is optional;
with it the ring shrinks to 12 px and sits beside the number (`:86-106`). The accessibility label says the
whole fact: "Context window 27 %" or a "no data" word (`:227-229`).

**How the details open follows the pointer, not a setting** (`:180`): fine pointer → hover card; wide
touch → tooltip on press (and then it has no Refresh, because a tooltip takes no presses, `:294`);
compact or touch-first web → a bottom sheet that can hold a pressable Refresh. Width is
`min(300, viewport − 24)` (`:41, 175`).

### 2.2 What the details lead with

`ContextWindowDetails` (`components/context-window-details.tsx:43-70`, the words at `:50, 53, 60, 63`): title, then **"27 % used"** as text,
then **"54k / 200k tokens"** as a muted detail line (`context-window-meter.utils.ts:1-15`: percent with no
decimals, tokens `≥ 1M → "1m"`, `≥ 1k → "12k"`), then the session cost **only when the provider does not
report a cost of its own** (`:40-42, 62-64` — a reported cost replaces the computed one), then the provider's
metrics list, then the account's usage cards. Order: the fill, the absolute, the money, the provenance.

### 2.3 Number words (`usage/format.ts`)

- Percent, 0 fraction digits, localized (`:37-42`); a percent **says whether it is used or remaining** under
  the user's preference (`model.ts:13-31`, `displayPercent`).
- Relative time in **two floored units so the text keeps changing**: "2d 23h" → "4h 59m" → "37m" (`:58-88`).
- Reset words: "resets in …", "resetting now", "reset time passed" (`:118-126`); the exact time is **a clock
  time today, a weekday within six days, a weekday plus date after** (`:141-165`); "runs out at …" for a
  forecast (`:167-172`).
- Ago: "just now" under a minute, then minutes, hours, days (`:174-194`).
- Money: **under a dollar keeps four decimals** ("$0.0123"), else two (`:197-216`); tokens compact with one
  decimal; a *short* amount for sidebars drops whole-dollar cents and abbreviates thousands ("$14", "$12.50",
  "$1.2K", "12K") (`:222-253`).

### 2.4 Tones and meters

Tone thresholds in one place: **> 90 danger, ≥ 70 warning, else default** (`usage/tone.ts:6-13`); a source may
override. `UsageMeter` is a 6 px bar, radius 3, track `surface3`, fill by tone with status colours, and a
**`quiet` fill for summaries — a row of tinted bars reads as noise** (`usage/meter.tsx:21-36`).

### 2.5 Cards and rows

`UsageCard` (`usage/card.tsx`): header = source icon, name, plan badge, a status dot + word when not
available, and a Refresh whose tooltip is the freshness; **on a surface without a hover the card itself prints when it
was last updated** (`:80`, `:405-427`: "updated 3 min ago" / "last updated …" / "no successful update"). Body =
notice, error lines, window bars, detail rows (label left, value right, `numberOfLines={1}`), footer (account,
freshness). Secondary datapoints are **one line joined by " · " with a no-break space before each dot so the
line wraps at the separators** (`usage/datapoint-line.tsx:10-22`). The relative clock updates **a single text node and
leaves the card alone** (`:404-405`). A pin row's accessible label reads as the pin's name followed by what the row shows, and its checked
state (`usage/model.ts:36-44`). The sidebar **remembers how many lines the summary last took** so the
placeholder reserves them and the footer does not jump (`usage/summary-lines.ts:16-33`).

### 2.6 Problem words name the remedy

`usage/copy.ts:7-20`: a quota problem shows its detail; a rejected or expired login shows **how to fix it**
("run … to refresh" / "sign in again") with the expiry as relative time.

## 3. Orca

### 3.1 The overview page: four numbers, then shape, then providers

`UsageOverviewPane` (`orca/src/renderer/src/components/stats/UsageOverviewPane.tsx`): header "Usage Overview"
with **"Updated <time>" and, on the same line, "- some model prices are unavailable"** (`:169-178`), then one
alert per failure message naming the providers it hit (`:179-183`), a Refresh with a spinner (`:185-205`). The
empty state is a dashed box "Start tracking tokens" with one Enable button per provider (`:208-266`). Then a
**grid of four `StatCard`s — Total tokens, Est. cost, Active days, Cache share** — 1 column, 2 at `@md`, 4 at
`@4xl` (`:271-290`); then Daily intensity grid beside Token mix at ≥ 580 px (`:302-306`); then a Providers
section, one row each, with "N sessions" as a badge (`:310-345`). `StatCard` is icon + 18 px value + 12 px label
in a bordered card (`StatCard.tsx:7-18`).

### 3.2 Formatters (`stats/usage-formatters.ts`)

Tokens pick their unit **from the printed value**, so a count just under a million reads as one "1.0M" rather than a thousand "1000.0k"; one decimal
(`:10-23`). Cost: `null → "n/a"`; **under a cent keeps four decimals**, else two (`:25-31`). "Updated <time>"
and "Not scanned yet" (`:33-41`). Session time as month, day, hour, minute (`:56-65`).

### 3.3 Cost honesty is a model field, not a footnote

`hasPartialCost` — some of the provider's tokens were priced and others were not, so the estimate falls short
of the real bill (`usage-overview-types.ts:35-36`) — is **true only when some price is known**: when nothing is
priced the total already says n/a, and a "some prices unavailable" note would suggest a total exists
(`usage-overview-model.ts:35-42`). The
total cost is `null` unless some provider priced (`:47-49`). The label "• excludes unpriced models" is appended
**only when a total exists** ("'Excludes' promises a remainder", `unpriced-cost-label.ts:8-17`). A breakdown
row says "• inferred pricing" the same way (`UsageBreakdownSection.tsx:79-86`).

### 3.4 Token mix: monochrome, reasoning apart

`TokenMixBar` (`stats/usage-overview-sections.tsx:80-170`): a stacked 12 px rounded bar with three segments —
**new input (foreground), output (muted foreground), cache (border)** — theme shades, not hues; a comment
records why the buckets are normalized — one provider counts cached input inside its input, so the buckets keep
it from being counted twice (`:103`); **reasoning is a badge, never a segment** (`:120-125`); the legend lists label and value (`:159-168`);
an empty mix is a **dashed** bar (`:155`). Each segment's `aria-label` is "label: N tokens" (`:142-150`).
`cacheShare = cacheTokens / (newInputTokens + cacheTokens)` — a headline figure of its own
(`usage-overview-model.ts:71-72`).

### 3.5 Lists of things that ran

`UsageBreakdownSection.tsx:62-90`: **top 5** rows — label left, tokens right — with one muted line
"N sessions • N turns • inferred pricing • $x". `UsageRecentSessionsTable.tsx:50-90`: a table only for the
recent-sessions list — time, project, model (or an "unknown model" word), activity, input, output, trailing
tokens — `overflow-x-auto`, compact numbers, 12 px muted headers. The kit's `token-budget` (§4) is the other
way: **one bar per run** against a limit line.

### 3.6 The status bar: quiet by law

`StatusBarProviderSegment.tsx`: the mini bar is 6 × 48 px and **usage takes colour only within a provider's
detail card; the bar itself stays plain** (`:56-62`). A compact percentage is the number in foreground with its
unit at 0.82 em and 70 % opacity, `tabular-nums` (`:77-92`). A provider at **≥ 80 % keeps its chip when the bar
runs out of room** — 80 drives collapsing, not colour (`:136-141`). A calm reading is trusted for 30 minutes
(`:52`); **a clipped chip stops its countdown wakes** (`:231`).

### 3.7 The usage-limit card

`NativeChatUsageLimitCard.tsx:80-170`: one row above the composer; a **phase — `unknown` (no reset time),
`waiting`, `ready` (the reset has passed)** (`:113`); the words carry the time and **switch between "back at
<clock>" and "back on <weekday>" by whether the reset is today** (`:115-133`); when the phase is `ready` the
primary action is Continue. Auto-continue and hand-off live in a More menu, never in the row.

### 3.8 Failure words each carry a remedy

`usage-failure-message.ts:5-24`: terminal → "Usage is unavailable. Try Refresh to reconnect."; a setting that
could not be confirmed; a refresh that did not complete; a read that failed — each with the next step.

## 4. The kit already has items for this data

Under `herdview/vendor/tavrix/code/components/` (vendored TavrixUI; `.tavrix/components/*.tsx` re-export them).
Export classes per `2026-12-12-herdview-v2-kit-first/kit-reference/03-components-a-f.md:15-21`.

| Item | Class | What it is | Fit for run usage |
|---|---|---|---|
| `usage-meter` (686 l.) | A typed | a plan-credits card: stacked category bar + legend with **value and share**, thin `limits` meters (`role="meter"`, `aria-valuetext "8 of 10"`, **warn at `warnAt` 0.8, limit at 1**, `∞` when unlimited, `:488-507`), daily sparkline, period switch, reset words "**Resets today / tomorrow / in N days / <date>**" (`:164-170`), state `ok/warn/limit` (`:217`), an Upgrade button, a polite live region | the card does not fit (no plan, no credits, no button to press); **its thin meter, its share legend and its reset words are the patterns to borrow** (K2c) |
| `token-budget` (232 l.) | A | **one bar per run, in its model's colour, the part above the limit pink**; scale from p90 (`:94`), over-limit count (`:97`), average (`:98`); arrow keys walk runs; legend by model | a worker's requests over time — **needs a list of usage across requests**, which no read returns (§1) |
| `model-usage` (439 l.) | A | stacked bars per provider of tokens / cost / requests per model, "+38 % since last week" | same need: an aggregation over reports |
| `stat-card` (211 l.) | A, in use | 24 px KPI, change %, chart slot (**a sample sparkline when `chart` is omitted**, `:189-199`) | an overview page's four numbers (Orca §3.1); too heavy for a 356 px side panel whose request has one reading, no series |
| `breakdown-chart` | B bundle | stacked bars over flat records, measure/slice/segment switches | an aggregation view later; needs a typed wrapper |
| `compact-breakdown` | C (`p`) | one total, ranked parts list + stacked bar, delta pill | the right shape for the parts of one request, but a minified bundle: a K2b fork to type |
| `context-window`, `context-map`, `cost-waterfall`, `context-compaction` | B / C bundles | context cells by part, a treemap with before/after compaction, a cost waterfall per step | kit-reference dismissed them as "no fit (no token data)" (`03-components-a-f.md:408-430`) — **a false premise**: `SubagentRunUsage` has carried context and cost per request since O.7 §3. The files are minified, so the correction changes no plan now |

## 5. What the three agree on

1. **Lead with the two numbers a person acts on — what it cost and how full the context is**; everything
   else is detail under them (Paseo §2.1–2.2; Orca §3.1).
2. **Numbers are compact and localized, and a missing value is a word, never 0**: "12k", "1.0M", "n/a",
   "unknown"; under a dollar keeps four decimals (§2.3, §3.2).
3. **Colour is earned and local**: only past a threshold (70/90, or 80/100), and never in a summary or a
   status bar — quiet meters in lists, coloured ones in details (§2.4, §3.6).
4. **Every number says how it is known**: the cost's basis in words, "excludes unpriced models" only when a
   total exists, "inferred pricing", "updated 3 min ago", and a partial reading says it is partial (§2.5,
   §3.3). herdgate's protocol already carries all of this (`basis`, `complete`, `turnsWithoutUsage`,
   `observedAt`); the screen says little of it.
5. **Time to a reset is relative in two units plus an exact clock**, the words change by "today", and the
   clock re-renders one text node (§2.3, §2.5, §3.7).
6. **Reasoning is a note on the output, never a fifth segment; the cache share of the prompt is a figure
   worth its own line** (§3.4).
7. **Runs are bars, sessions are tables**: a list of runs reads as one bar each with an over-limit count
   (kit `token-budget`); a table serves a recent-sessions list of ≤ 7 narrow columns (§3.5).
