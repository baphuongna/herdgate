# Gap analysis — herdview v2's usage screens beside the learnings

Measured on `main` = `d4d94cb0` (`herdview_v2/src/<path>:<line>`). Baseline shots and numbers:
[01-learn §1](01-learn.md#1-what-herdview-v2-has-today-measured-on-d4d94cb0). Verdicts: **keep**,
**upgrade**, **add**, **later** (needs data no read returns), **not taken** (with the reason). The ticket that
carries each change is named in the last column.

## A. The data contract

| # | Learning | herdview today | Verdict | Ticket |
|---|---|---|---|---|
| A1 | A missing value is a word, never 0; a partial reading says so (01 §5.2, §5.4) | Already in the contract: null columns when any turn lacks usage (`run-trace.mjs:153`), `turnsWithoutUsage`, `complete`, `basis`, `observedAt` (`subagents.ts:617-639`) | **keep** — richer than Orca's or Paseo's per-session data | — |
| A2 | Every number says how it is known: basis in words, "excludes unpriced models" only when a total exists (01 §3.3) | `basis` is drawn in a 13 px line after the number (`EvidencePanel.tsx:136`, `i18n.ts:1106-1108`); the CLI says it better ("Pi's price table, not an invoice", `delegate.mjs:208`) | **upgrade**: the cost figure and its basis are one figure, basis words as the figure's own line; the "unknown" cost is a word, not a hidden row | 02 |
| A3 | Reasoning is a note on the output, never a fifth segment; the four token kinds are parts of one whole (01 §1, §3.4) | The table lists seven token rows as peers, including a "Total" row that is not their sum (the fixture's 270 vs 170, `agents-harness.mjs:63-64`; Pi's real rows add up) | **upgrade**: parts = input, cache read, cache write, output with their share of the total; reasoning as "of which reasoning N" | 02 |
| A4 | The cache share of the prompt is a figure of its own (01 §3.4) | `cacheReadTokens` is one row of nine | **add**: "cache read 83 % of the prompt" as a derived figure (`cacheRead / (input + cacheRead)`, Orca's `cacheShare` with herdview's non-overlapping input) | 02 |
| A5 | Lists of runs are bars; aggregations need a read that sums (01 §3.5, §4) | Usage is per request, read at `report`; no list, no sum (`subagents.ts:753`) | **later**: `token-budget` / `model-usage` wait for an `agents.usage` read in the plugin (published package; owner's word) | 05 (decision) |

## B. Where and how it shows

| # | Learning | herdview today | Verdict | Ticket |
|---|---|---|---|---|
| B1 | Lead with the two numbers a person acts on — cost and context fill (01 §5.1) | Nine rows of equal weight; cost and context are the last two 13 px lines of a 228 px block at the bottom of a long fold | **upgrade**: the block opens with Cost · Context · Duration as figures; parts and facts follow | 02 |
| B2 | Compact, localized numbers: "12k", "1.0M", under a dollar four decimals, `tabular-nums` (01 §5.2) | `toLocaleString()` of raw counts ("270/1000000"), cost as a bare `0.0246` (`evidence-model.ts:216-221`, no currency in the type) | **upgrade**: a tokens formatter (unit from the printed value, one decimal), a cost formatter that keeps four decimals under 0.01 and says "unknown" for null, and never invents a currency sign — the number is followed by its basis words | 01, 02 |
| B3 | Colour is earned and local: thresholds 70/90 (Paseo) or 80/100 (kit `usage-meter`); quiet in lists (01 §5.3) | No tone anywhere; "incomplete" is the only coloured word | **add**: context tone `ok / warn / limit` at the kit's 0.8 / 1.0 (K8: the kit decides the look), a 6 px quiet meter under the context figure, the tone word as a kit `Badge` only at warn/limit; never coloured in a row of a list | 02 |
| B4 | The context meter is the one live number in the toolbar (01 §2.1) | A running request's usage is readable through `agents.timeline` (`SubagentRunTrace.usage`, `inFlight`), but the Timeline fold draws no figure from it | **add** (later wave): a context meter and a cost figure in the Timeline fold's header, from the trace; the Evidence fold keeps the settled reading | 04 |
| B5 | Freshness is printed where there is no hover; the clock re-renders one text node (01 §2.5) | `observedAt` is carried and never drawn | **add**: "read 3 min ago" under the figures, one ticking text node, calm after 30 min (Orca §3.6) | 02 |
| B6 | Time to a reset: relative in two units plus an exact clock, words change by "today" (01 §5.5) | "Model error: usage_limit" — the raw class; `resetAt` drawn nowhere (`request-words.ts:52`, `grep resetAt src/components src/ui` → nothing) | **add**: class words for the known classes; "Usage limit · resets in 2h 5m · 14:00" / "· Tue 14:00"; "reset time passed" when past; a 30 s tick | 03 |
| B7 | Failure words carry the remedy (01 §3.8, §2.6) | The usage block has one "incomplete" word; `none / partial / unknown` say nothing about why | **upgrade**: each state says why in one line — no transcript read yet; N of M turns without usage; the request still running (`complete: false`); every token column null | 02 |
| B8 | A table serves a recent-sessions list, not one request (01 §5.7) | One request drawn as a 10-row table; at 390 the value and unit cells touch (`20tokens`, header `ValueUnit`) | **upgrade**: no table; a figures row, a parts list (label · value · share), one facts line; at 326 px nothing overflows and no two cells touch | 02 |
| B9 | The context meter is the one live number (01 §2.1) | v1's `RunMetrics` already drew a thin context meter with `data-over` at ratio ≥ 1 (`herdview/src/components/agents/evidence/RunMetrics.tsx:65-69`) and the three clocks as rows (`:57-59`); the v2 port kept the table and dropped both (`EvidencePanel.tsx:111-139`) | **upgrade**: the meter returns at the kit's thresholds (B3); the clocks become Duration and "read N ago" (B5) | 02 |

## C. The kit

| # | Learning | herdview today | Verdict | Ticket |
|---|---|---|---|---|
| C1 | The kit's typed items for this data: `usage-meter` (thin meters, share legend, reset words, state), `token-budget` (bars per run), `stat-card` (01 §4) | Only `stat-card` is used, by Insights; the kit-reference dismissed `usage-meter` ("no credits or plan", true for the card) and the four context/cost items as "no token data" (`kit-reference/03-components-a-f.md:408-430`, `04-components-f-w.md:441-503`) | **correct the record**: the "no token data" premise is false since O.7 §3; the items are bundles (B/C), so nothing changes now; the typed parts are borrowed by pattern (K2c) and named in the K4 note of the new block | 02 (K4 note), README |
| C2 | K2: import is the default when the props carry herdview's data | `StatCard`'s props would carry a figure, but it is a 24 px KPI with a change line and a chart slot that **shows a sample sparkline when `chart` is omitted** (`stat-card/index.tsx:189-199`) | **not taken** for the side panel: one reading, no series, no change; a 356 px panel; StatCard stays where it fits (Insights) | — |
| C3 | K5: hand-written lines are counted in `src/components/**` only | Activity view 2 353 / 2 450 lines; total 20 378 / 20 650 (`node scripts/kit-usage.mjs` on `d4d94cb0`) | **keep the gate green by construction**: the block's model and markup live in `src/ui/agents/evidence/` and `src/lib/client/`; `EvidencePanel.tsx` shrinks | 01, 02 |

## D. Not taken, with the reason

- **Plan-quota surfaces** — Paseo's provider cards with windows, balances, pins and refresh; Orca's per-provider
  panes, the kit `usage-meter` card with its Upgrade button and period switch: herdgate has no plan, credits or
  quota data, and no button to press.
- **Daily intensity heatmaps, "best day", share cards** (`ShareUsageCard`), KPI pages with four `StatCard`s:
  no series across days exists (A5); the fleet has no usage overview page to host them.
- **Provider quota sources** (`paseo/plugins/claude-usage-source`, `kimi-usage-source`): those read plan
  windows from provider CLIs; herdgate's law is that the host reports, the device never calls a provider.
- **A used/remaining percent preference** (Paseo `preferences.ts`): one preference for one figure; the
  context figure says "used" always.
- **A context ring in the composer** (Paseo §2.1): a plain pane's transcript carries no usage in herdview's
  adapter; only worker requests do. Ticket 04 puts the meter where a worker's trace already is.
