# 05 — Usage across a worker's requests: a plugin read, then a kit item

**Status:** done — removed 2026-12-16 (Q3), see usage-quota/tickets/01-remove-worker-usage.md.
**Wave:** decision. **Blocked by:** –. **Blocks:** –

From the learn round: runs are bars, sessions are tables (01-learn §5.7); the kit holds two typed items for
exactly this — `token-budget` (one bar per run against a limit line, `token-budget/index.tsx:9-11, 94-98`) and
`model-usage` (tokens / cost / requests per model, `model-usage/index.tsx:26-60`, `UsageMetric` at `:26`, `ModelUsageProps` at `:48`) — and the
kit-reference already said both wait on "a list of usage across requests" (`04-components-f-w.md:180-183, 445-447`).
Spec: [03-spec §10](../03-spec.md).

## Today (measured on `d4d94cb0`)

- Usage is read per request at `report` time, straight from the transcript rows
  (`plugin/agents/server/run-trace.mjs:146-168`; `herdview_v2/src/lib/protocol/subagents.ts:753`); history
  events carry no usage (`readSubagentHistory`, `:1110-1130`). A worker's requests summed, or the fleet's,
  would cost N `report` calls from the device.
- The CLI can already print one request's usage (`delegate.mjs:33, 205-210`); nothing sums requests.

## Target (if triaged in)

1. Plugin: `agents.usage <worker-id>` → `{ workerId, requests: [{ requestId, startedAt, endedAt, usage }],
   sum: SubagentRunUsage }` — walk the worker's request refs (`state.mjs`), read each ended request's rows once
   (`usageOf`, cached per request: an ended request's rows do not change), sum the columns under the same
   all-or-nothing rule as one request (`run-trace.mjs:153`), cost under the basis rule (`:156`). Protocol:
   `SubagentUsageList` in `src/lib/protocol/subagents.ts` with `toRunUsage` per row. CLI: `usage <id>`.
2. Screen: the worker's detail, a "Usage" fold beside Evidence / Timeline / Handoffs / Results
   (`SubagentDetail.tsx:180-192`), laid out from **`model-usage`** (A, typed: by model, tokens / cost /
   requests, no budget concept) — `token-budget` only if the owner wants a per-request budget, which herdgate
   does not have ("`contextLimit` is a context size, not a budget", `04-components-f-w.md:445`).
3. Tests: plugin unit test over a fixture transcript set (two requests, one with a missing usage row → the sum
   is partial and says so); protocol test; a suite row for the fold.

## Decision asked

- **(a)** Add the read and publish the plugin? **(b)** `model-usage` by model (default) or `token-budget` with a
  budget the owner names? **(c)** Where: the worker's detail only, or also Needs you rows as one compact
  figure ("$0.12 · 3 requests")?

## Acceptance (when claimed)

- [x] Plugin read + CLI + protocol + screen + tests (done); `npm publish` on the owner's word — **pending**; the Windows host update
      noted in the reply.

## Comments

**2026-12-15 — built across two workers (`14a121bc`: the read; `82696370`: the fold), finished, gated and committed
by the parent** at `e174b974` (05a) + `0cfbc0a0` (05b) on `main`.

The read (measured, `plugin/agents/server`): a worker's ended requests are the JSON files of
`<state>/reports/<workerId>/` (`report.mjs:15-16`, what `history` enumerates at `control.mjs` ~`:2139-2147`) plus the
live `worker.request`; each is read once through its own proof (`traceRequest` → `usageOf`, `run-trace.mjs:146-168`);
an ended request's complete reading is cached for the process. No new record was needed.

Decisions while building:

- **`partial` counts only rows nothing could be read from** (`usage === null`; reasons: the trace's own words, `no_report`,
  `unreadable`). A read that came back incomplete — the live request while Pi is still writing — is a row WITH its usage
  and reason `incomplete`: part of the sum, it makes `sum.complete` false, and the fold says "A request is still running —
  the sum will grow." The brief's first wording would have made every running worker read "partial (1 of m) — incomplete".
- The sum follows the one-request rule column by column (a column any request lacks is `null`, never 0); cost needs a figure
  from every request and one basis, else `mixed`; the context is the LAST request's (a size, not a total); `complete` only
  when every read was complete.
- `control.usage()` returns the list with the public `worker` riding along for the CLI's head line (the adapter's reader
  does not forward it — tested).
- Duration is not summed across requests (`endedAt − startedAt` per request counts waits twice); the fold shows Cost and
  Context in the Usage block's grammar (the `CostFigure`/`ContextFigure` exports of ticket 04) and the kit `model-usage`
  chart by model (Tokens / Cost / Requests) with one bar per model; a `null` figure reads "unknown" (U2).
- The fold reads once on open (one `agents.usage` call); no polling — a request ends through the detail's own refresh.
- The fifth fold tab makes the detail's `SegmentedControl` overflow its column at 1440 and 390 (it scrolls; "Evidence" is
  off-screen when "Usage" is selected) — the strip already scrolled with four tabs because of "Handoffs by current
  holder"; a shorter label or a wrapping strip is a follow-up for the owner (the key `ux.delegate.lanes` is shared).
- `plugin/agents/server/install.mjs`: `server/usage.mjs` added to the bundle's assets — `agents-install.test.ts` caught
  that an installed bundle could not load `control.mjs` without it. **The live parent session's plugin bundle must be
  reinstalled before the fold's read works against real workers** (the adapter otherwise says "no usage list yet").
- VI: "Theo model", "Token", "Request", "{n} trong {total} request không đọc được — {reason}", "Một request vẫn đang chạy —
  tổng sẽ còn tăng.", "Tổng chưa đủ — không phải mọi request đều được đọc hết.", "Không đọc được dữ liệu sử dụng của worker này.".
- `alive-keys` unchanged (211 / 207 / 21): the keys are named from `src/ui`, not `src/lib`.

| Gate (in the worktree, under `timeout`) | Result |
|---|---|
| root `node --test test/agents-plugin.test.ts test/agents-usage.test.ts` | 104 / 104 |
| root `node --test test/agents-install.test.ts` (after the asset fix) | 6 / 6 |
| root `npm test` (full) | see the reply — the parent's first run timed out at 40 min before the summary with the two install tests red (fixed); the second run is quoted in the landing reply |
| `herdview_v2` `typecheck` / `typecheck:test` | 0 / 75 (baseline; none in the ticket's files) |
| `herdview_v2` `npm test` | 1648 / 1647 pass / 0 fail / 1 skipped |
| `verify --only usage-across,usage,usage-limit,s4-agents,timeline` | **PASS** (usage-across 10 s after one suite fix — the page function called `querySelectorAll` on a selector string) |
| `node scripts/kit-usage.mjs --check` | PASSED; total **20 369** / 20 650 (+4), Activity **2 344** / 2 450 (+4) |
| `provenance-shingles.py` | 0 on every new file and the added lines of every edited one (the parent replaced a local `messageOf` with the shared one) |

Texts the suite read (dark, both devices): `Cost 0.09 by Pi's price table, not a bill · Context 40 % 400.0k / 1.0M`;
rows `zai/glm-5.4 · 2.0k · 0.04 · 2` and `zai/glm-4.7 · 500 · 0.05 · 1`; one kit bar per model, chart `Model usage, By model`;
partial fixture → `1 of 2 request(s) could not be read — no_proof` + `The sum is incomplete — not every request was read to
the end.` Shots: `05-shots/usage-across-{1440,390}.png`.

Not verified: the fold against a REAL worker's reports (the fixtures stand in; the first real read happens after the
plugin bundle is reinstalled); VI on screen; the fold on a worker with many requests (the 200-row cap).

**Release prep (2026-12-16, parent):** `chore(release): 0.18.0` = `a4461c44` on `main` (bump only; the notes are
the commit body), tag `v0.18.0`, both pushed. `npm run build:release` → `dist/0.18.0/` (`bom0792-herdgate-0.18.0.tgz`
3.47 MB, cloud tar.gz, host zip, `SHA256SUMS`); `npm publish --dry-run` of the tgz is clean (1171 files). Release
record `rel_a4461c4_0.18.0`: bump / tag / package **pass**, registry **pending** (E404 — not published), deploy /
probe skipped (the gate host). **Still the owner's:** `npm publish dist/0.18.0/bom0792-herdgate-0.18.0.tgz` (this
shell has no npm auth: `whoami` → 401), then the Windows host drive update once `dist-tags.latest` flips, and
`herdgate release prove registry` + `approve` on the gate.

**2026-12-16 — removed** by usage-quota ticket 01 (Q3), see ../../2026-12-16-herdview-v2-usage-quota/tickets/01-remove-worker-usage.md.

