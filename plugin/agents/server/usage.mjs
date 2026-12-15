// The usage of a worker's requests, summed (learn-usage 05; ticket Target 1, 03-spec §10).
//
// Where a worker's requests are on record, without a new record: one report file per request
// (`report.mjs`: `reports/<workerId>/<requestId>.json`, the same set `history` reads at
// control.mjs:2141-2145 and `gatherReports` at :2197-2209) plus the registry's current request
// (`worker.request`). Each report carries the proof taken before its prompt (`report.mjs:21-43`),
// and a request's usage is read through that proof (`run-trace.mjs` `traceRequest`, `usageOf` at
// :146-168 — the same door `report` uses at control.mjs:685-689). No usage is kept in the registry
// (`readSubagentHistory`, subagents.ts:1111-1131 carries none), so the list is enumerated from the
// reports directory and the live request, and each ended request is read once: its rows do not
// change, so its reading is cached in this process (keyed by state dir, worker and request).
//
// The sum follows the one-request rule column by column (`run-trace.mjs:153-158`): a column any
// request lacks is null, never zero; the cost needs a figure from every request and one basis
// across them, else `mixed` (the same rule as :156); `turns` and the tool counts add up; the context
// is the LAST request's (a context size is a size, not a total); `complete` only when every
// request's read was complete. A request that could not be read stays a row with `usage: null` and
// `reason` — the trace's own words (`no_file`, `no_proof`, `busy`, `lineage`, …) or `no_report` for
// a report file that could not be read, or `unreadable` when the read threw — and `partial` counts
// ONLY those rows (nothing was read) and names why, once. A reading that came back incomplete
// (`complete: false` — the live request while Pi is still writing, or a cut walk) is a row WITH its
// usage and reason `incomplete`: it is part of the sum (measured so far), it makes `sum.complete`
// false, and it is not "partial" — a running request is not a failure to read. The worker's live request (`worker.request`) is a row only when the
// worker has one, read through its proof like the rest, and never cached; an ended request's complete
// reading is. A row's `startedAt`/`endedAt` are the record's own (`history`'s `endedAt` rule,
// control.mjs:2148-2158: a phase that ended and an `at` that moved past the start).
import { basename, join } from "node:path";
import { readReport } from "./report.mjs";
import { readdirSync } from "node:fs";

/** Every column a sum adds up, all or nothing (`run-trace.mjs:153-154`). */
const COLUMNS = ["turns", "turnsWithoutUsage", "inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens", "totalTokens", "toolCalls", "toolErrors", "compactions"];
/** The phases that end a request (`history`'s FINAL, control.mjs:2148). */
const FINAL = new Set(["settled", "response_observed", "unverified", "rejected"]);
/** A process lives through many reads of a busy host; the oldest reading goes past this. */
const CACHE_MAX = 500;
const readings = new Map();

const iso = ms => Number.isFinite(ms) ? new Date(ms).toISOString() : null;
const finite = value => typeof value === "number" && Number.isFinite(value);

/** The registry's own record of a live request has the report's field names under other keys
 *  (`startedAt`, `at`, `phase`, `proof`), so both become one record before the read. */
function recordOf(requestId, { live = null, report = null } = {}) {
  if (live) return { requestId, startedAt: iso(live.startedAt), phaseAt: finite(live.at) ? live.at : null, phase: live.phase ?? null, proof: live.proof ?? null, readable: true };
  if (report) return { requestId, startedAt: iso(report.startedAt), phaseAt: finite(report.phaseAt) ? report.phaseAt : null, phase: report.phase ?? null, proof: report.proof ?? null, readable: true };
  return { requestId, startedAt: null, phaseAt: null, phase: null, proof: null, readable: false };
}

/** `endedAt` as `history` states it: a phase that ended, and an `at` that moved past the start. */
const endedAtOf = record => record.phase !== null && FINAL.has(record.phase) && record.phaseAt !== null && (record.startedAt === null || record.phaseAt !== Date.parse(record.startedAt))
  ? iso(record.phaseAt) : null;

/**
 * The sum over a worker's request readings, oldest first: `RunUsage` (`run-trace.d.mts`) or null
 * when there is none. `readings` carry `{ startedAt, endedAt, usage, reason }`.
 */
export function sumUsage(list, ref = { workflowId: null, workerId: null }) {
  if (!list.length) return null;
  const usages = list.map(row => row.usage ?? null);
  const every = key => usages.every(usage => usage !== null && finite(usage[key]));
  const column = key => every(key) ? usages.reduce((total, usage) => total + usage[key], 0) : null;
  const costs = usages.every(usage => usage !== null && usage.cost !== null && finite(usage.cost.total)) ? usages.map(usage => usage.cost) : null;
  const bases = costs ? new Set(costs.map(cost => cost.basis)) : null;
  const basis = costs === null ? null : bases.size === 1 ? [...bases][0] : "mixed";
  const first = list[0];
  const last = list[list.length - 1];
  const lastUsage = last.usage ?? null;
  const lastEnd = last.endedAt ?? (lastUsage !== null && lastUsage.complete === true ? lastUsage.endedAt : null);
  return {
    v: 1, request: { workflowId: ref.workflowId ?? null, workerId: ref.workerId ?? null, requestId: null }, source: "pi-transcript", observedAt: new Date().toISOString(),
    complete: usages.length > 0 && usages.every(usage => usage !== null && usage.complete === true),
    model: lastUsage?.model ?? null, thinking: lastUsage?.thinking ?? null,
    ...Object.fromEntries(COLUMNS.map(key => [key, column(key)])),
    cost: costs === null ? null : { total: costs.reduce((total, cost) => total + cost.total, 0), currency: null, basis, fromProvider: basis === "provider" },
    // A context size is the last request's, not a total; its model's limit is that request's too.
    contextUsed: lastUsage?.contextUsed ?? null,
    contextLimit: lastUsage?.contextLimit ?? null,
    startedAt: first.usage?.startedAt ?? first.startedAt ?? null,
    endedAt: lastEnd ?? null,
  };
}

/**
 * One worker's requests, each read once through its own proof: `{ workerId, requests, sum, partial }`.
 * `read(requestId, proof)` answers `{ usage, reason }` and owns how the rows are read; an ended
 * request whose reading was complete is cached for this process (`dispose` clears it between tests).
 */
export function usageList({ state, worker, read }) {
  const dir = join(state, "reports", worker.id);
  let files = [];
  try { files = readdirSync(dir).filter(name => name.endsWith(".json")).sort(); } catch { /* no report written yet */ }
  const live = worker.request ?? null;
  const records = [];
  for (const name of files) {
    const requestId = basename(name, ".json");
    if (live && live.id === requestId) continue;
    try { records.push(recordOf(requestId, { report: readReport(join(dir, name), worker.id, requestId) })); }
    catch { records.push(recordOf(requestId)); }
  }
  if (live) records.push(recordOf(live.id, { live }));
  records.sort((a, b) => (a.startedAt === null ? Infinity : Date.parse(a.startedAt)) - (b.startedAt === null ? Infinity : Date.parse(b.startedAt)) || a.requestId.localeCompare(b.requestId));

  const requests = records.map(record => {
    const endedAt = endedAtOf(record);
    if (!record.readable) return { requestId: record.requestId, startedAt: record.startedAt, endedAt, usage: null, reason: "no_report" };
    const key = `${state}|${worker.id}|${record.requestId}`;
    const cached = endedAt !== null ? readings.get(key) : undefined;
    let got = cached;
    if (!got) {
      try { got = read(record.requestId, record.proof); }
      catch { got = { usage: null, reason: "unreadable" }; }
      got = { usage: got?.usage ?? null, reason: got?.usage === null || got?.usage === undefined ? (got?.reason ?? "unreadable") : null };
      // An ended request's rows do not change: a complete reading is kept, an incomplete or failed one is read again.
      if (endedAt !== null && got.usage !== null && got.usage.complete === true) {
        if (readings.size >= CACHE_MAX) readings.delete(readings.keys().next().value);
        readings.set(key, got);
      }
    }
    const reason = got.reason ?? (got.usage !== null && got.usage.complete !== true ? "incomplete" : null);
    return { requestId: record.requestId, startedAt: record.startedAt, endedAt, usage: got.usage, reason };
  });

  const missing = requests.filter(row => row.usage === null);
  const partial = missing.length === 0 ? null
    : { requests: missing.length, reason: [...new Set(missing.map(row => row.reason ?? "unreadable"))].join(", ") };
  return { workerId: worker.id, requests, sum: sumUsage(requests, { workflowId: worker.workflowId ?? null, workerId: worker.id }), partial };
}

/** Clears the process's readings (tests with one state directory reused). */
export function forgetReadings() { readings.clear(); }
