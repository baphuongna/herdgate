# herdview v2: learn how to show what an agent used

**Owner's request, 2026-12-15:** *"tiếp tục học hỏi thêm UI/UX phần usage agent"* — the next learn round after
`2026-12-14-herdview-v2-learn-orca-paseo`, on the usage of an agent run: tokens by kind, cost and how it is
known, how full the context ran, turns, tool calls, compactions, time — and the usage-limit error beside them.
The same two repositories are read under `/home/bom/source/source-refs/` (`orca/` at `a81335d0a4`, MIT;
`paseo/` at `9975a771f9`, Apache-2.0), plus the vendored kit, which already holds items for this data. Read,
cite, rewrite; never copy (`herdgate/README.md`: reference projects are not runtime dependencies).

## How to read this spec

| File | What it holds |
|---|---|
| [01-learn.md](01-learn.md) | What herdview's usage contract already carries (and how the plugin fills it), what Paseo's context meter, number words, tones and cards do, what Orca's overview, formatters, cost honesty, token mix and usage-limit card do, and which kit items exist for this data — each rule cited at `<repo>/<path>:<line>` |
| [02-gap-analysis.md](02-gap-analysis.md) | herdview v2 today, measured at `d4d94cb0`, beside each learning: keep, upgrade, add, later, or not taken — and why; the kit-reference correction |
| [03-spec.md](03-spec.md) | The contracts the tickets share: decisions U1–U6, the modules, the formatters' rules, the view-model, the block's order and budgets, the usage-limit words, i18n and testid registries, the test plan |
| [`tickets/`](tickets/) | One file per ticket, numbered from `01` |

The worker agreement is the learn spec's
[`05-worker-agreement.md`](../2026-12-14-herdview-v2-learn-orca-paseo/05-worker-agreement.md) plus
[03-spec §7](03-spec.md#7-worker-agreement--one-addition): never build in the main checkout, which is the live
origin for ports 7848 and 7475 since 2026-12-15.

Decisions here are **U**-numbered; the K-series (kit first) and the L-series (learn orca/paseo) stay in force.

## The baseline, in one line

On `d4d94cb0` the only usage surface is a 10-row table of equal weight with the cost as a bare `0.0246` and
the context as `270/1000000`, the last 228 px of a long Evidence fold, with the value and unit cells touching
at 390 px (`~/.cache/hv-learn/sheets/usage-before-{1440,390}.png`). The data behind it is the richest of the
three products; the screen says the least.

## Tickets

| # | Title | Wave | Status |
|---|---|---|---|
| [01](tickets/01-usage-format-view.md) | `usage-format.ts` + `usage-view.ts`: the numbers and the states, pure | 1 | ready-for-agent |
| [02](tickets/02-usage-block.md) | The Evidence fold's Usage block: figures, parts, facts, why — in place of the table | 1 (after 01) | ready-for-agent |
| [03](tickets/03-usage-limit-reset-words.md) | The usage-limit error says when it resets | 2 | ready-for-agent |
| [04](tickets/04-timeline-context-figure.md) | The Timeline fold's context figure, from the trace | 3 | needs-triage |
| [05](tickets/05-usage-across-requests.md) | Usage across a worker's requests — a plugin read, then `token-budget` | decision | needs-triage |

## Correction to the record

`2026-12-12-herdview-v2-kit-first/kit-reference` dismissed `context-window`, `context-map`, `cost-waterfall` and
`context-compaction` as "no fit (no token data)" (`03-components-a-f.md:408-430`). `SubagentRunUsage` has carried
tokens, cost and context per request since O.7 §3 (`2026-12-05-herdview-ux-tavrix/O7-evidence-core.md`), so the
premise was false. Those four files are minified bundles (classes B/C), so no plan changes today; the correction
is recorded here and in [02 C1](02-gap-analysis.md#c-the-kit).

## Where the quota went (2026-12-16)

The owner corrected the noun: what a person wants per agent is the **provider quota** on a machine (Claude's
5-hour and weekly windows, Codex's, Pi → z.ai's), not a worker's spend. That work lives in
[`../2026-12-16-herdview-v2-usage-quota/`](../2026-12-16-herdview-v2-usage-quota/README.md): `herdgate usage`
on the host and a **Usage** tab in the right bar. Tickets 03–05 here (the usage-limit words, the timeline figure,
usage across requests) were removed with it; the figure grammar of ticket 02 (`figures.tsx`) is what the tab draws.
