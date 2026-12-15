# 05 — Usage across a worker's requests: a plugin read, then a kit item

**Status:** needs-triage — a decision for the owner: it needs a new read in the Agents plugin, which is a
published package (`npm publish` on the owner's word). **Wave:** decision. **Blocked by:** –. **Blocks:** –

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

- [ ] Plugin read + CLI + protocol + screen + tests; `npm publish` on the owner's word; the Windows host update
      noted in the reply.
