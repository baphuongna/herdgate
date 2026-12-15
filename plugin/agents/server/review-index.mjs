// The review index of a host (O.9 §4, D11-C1): one row per request this Herdr session holds a record
// of — every report file it can read, plus the current request of every worker still in the registry
// (control.mjs `reviewIndex` gathers those; this module is the pure half). The queue's law: the rows
// a parent has not given a verdict come first, then the ones they have, each newest first; a cursor
// (`<startedAt>:<requestId>` of the last row shown) continues after that row, and one the index no
// longer holds is refused so the client reads again from the start. Nothing is written, no time is
// invented and no risk is scored; a verdict is only ever the parent's own recorded words.
// A row is a whitelist of ids, phases, times and codes: no path, no reply, no brief (the detail reads
// its own report), no session, no suite list — the proof travels compact, as every view of a request
// carries it. An entry that cannot make a row (an unreadable file, a malformed record) is counted in
// `skipped`, never silent.
import { compactVerification } from "./verify-proof.mjs";

const FINAL = new Set(["settled", "response_observed", "unverified", "rejected"]);   // as history() reads a request's end
/** Reports start with Agents 0.11.0 (`readReport`): an index from before that has nothing to say. */
export const REVIEW_SINCE = "0.11.0";
export const DEFAULT_REVIEW_LIMIT = 50;
export const MAX_REVIEW_LIMIT = 200;
/** A cursor this module hands out: `<startedAt>:<requestId>` — epoch milliseconds, then the request's id —
 *  and `:v` after it when that row had the parent's verdict: where the page ended in the queue's order. */
const CURSOR = /^\d+:[0-9a-f][0-9a-f-]{0,63}(?::v)?$/;
const SHA = /^[0-9a-f]{40}$/;

const code = (value, max = 40) => typeof value === "string" && value ? value.slice(0, max) : null;
const num = value => typeof value === "number" && Number.isFinite(value) ? value : null;
const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);
const sha = value => typeof value === "string" && SHA.test(value) ? value : null;

/** One entry (a report file, or a live request's `reportRecord` shape) as a queue row, or `null` when
 *  the entry cannot make one (counted by the caller). Only the queue's own fields are read: everything
 *  else the report carries — paths, the reply, the brief, the session — never enters the index. */
function rowOf(report, now) {
  if (!isRecord(report)) return null;
  const requestId = code(report.requestId, 64);
  const workerId = code(report.workerId, 64);
  const startedAt = num(report.startedAt);
  if (!requestId || !workerId || startedAt === null) return null;
  const phase = code(report.phase);
  const phaseAt = num(report.phaseAt);
  const result = isRecord(report.result) ? report.result : null;
  const delivery = isRecord(report.delivery) ? report.delivery : null;
  // A verdict is the parent's recorded decision; a record without one (or with junk) is pending.
  const judged = isRecord(report.verdict) && code(report.verdict.decision) ? report.verdict : null;
  const compact = compactVerification(report.verification);
  const proof = compact ? { status: compact.status, headSha: compact.headSha, headMatch: compact.headMatch, reportHash: compact.reportHash, exit: compact.exit, source: compact.source } : null;
  const tree = isRecord(report.tree) ? report.tree : {};
  return {
    requestRef: { workflowId: code(report.workflowId, 64), workerId, requestId },
    asOf: now, startedAt,
    // The end of the request's last phase, as the `request` event dates it — only once it is final.
    endedAt: phase != null && FINAL.has(phase) && phaseAt !== null && phaseAt !== startedAt ? phaseAt : null,
    outcome: result ? code(result.status) : null,
    mode: code(report.mode), role: code(report.role),
    delivery: delivery ? { phase: code(delivery.phase), ...(code(delivery.outcome) ? { outcome: code(delivery.outcome) } : {}), ...(num(delivery.acceptedAt) !== null ? { acceptedAt: num(delivery.acceptedAt) } : {}) } : null,
    // The verification bound to the request, compact: no suites, no findings, no paths.
    ...(judged ? { verdict: { decision: code(judged.decision), note: typeof judged.note === "string" ? judged.note : null, at: num(judged.at), by: code(judged.by) } } : {}),
    proof,
    candidateSha: (proof && proof.headSha) || sha(tree.headAtEnd) || null,
    dirtyAtEnd: typeof tree.dirtyAtEnd === "boolean" ? tree.dirtyAtEnd : null,
    worktreeRef: code(tree.branch, 80) ? { branch: code(tree.branch, 80) } : null,
    retired: isRecord(report.retirement),
  };
}

/** `reviewIndexOf({ reports, live, cursor, limit, now })`: `reports` is what the controller read from
 *  `reports/<workerId>/<requestId>.json` (an unreadable file is `null` — counted, never silent);
 *  `live` is each registry worker's current request as `reportRecord` writes it, with the registry's
 *  own delivery (its phase, outcome and acceptedAt; nothing else of it is read). A live request wins
 *  over its own report file. Returns `{ rows, nextCursor, sourceState: { reports, skipped, live,
 *  since } }`; `nextCursor` is null when the page ends the index. */
export function reviewIndexOf({ reports = [], live = [], cursor, limit, now = Date.now() } = {}) {
  const size = limit === undefined ? DEFAULT_REVIEW_LIMIT : limit;
  if (!Number.isInteger(size) || size < 1 || size > MAX_REVIEW_LIMIT) throw new Error(`limit must be a whole number from 1 to 200 (default ${DEFAULT_REVIEW_LIMIT})`);
  if (cursor !== undefined && (typeof cursor !== "string" || !CURSOR.test(cursor))) throw new Error("cursor must be <startedAt>:<requestId>, as `nextCursor` gave it");
  const rows = [];
  let reportsRead = 0, liveCount = 0, skipped = 0;
  const current = new Set();
  for (const entry of live) {
    const row = rowOf(entry, now);
    if (!row) { skipped += 1; continue; }
    current.add(row.requestRef.requestId);
    rows.push(row);
    liveCount += 1;
  }
  for (const entry of reports) {
    const row = rowOf(entry, now);
    if (!row) { skipped += 1; continue; }
    reportsRead += 1;
    // The registry's current request is the same request the file describes, and fresher: the file makes no row.
    if (!current.has(row.requestRef.requestId)) rows.push(row);
  }
  // The queue's order: what awaits the parent's verdict first, then what has it; newest first in each.
  const order = (a, b) => a.judged - b.judged || b.startedAt - a.startedAt || a.id.localeCompare(b.id);
  const keyOf = row => ({ judged: Number(row.verdict != null), startedAt: row.startedAt, id: row.requestRef.requestId });
  rows.sort((a, b) => order(keyOf(a), keyOf(b)));
  let from = 0;
  if (cursor !== undefined) {
    const [at, id, judged] = cursor.split(":");
    const key = { judged: Number(judged === "v"), startedAt: Number(at), id };
    if (!rows.some(row => row.requestRef.requestId === id && row.startedAt === key.startedAt)) {
      throw new Error(`Unknown cursor ${cursor}: no such request in the index (the report changed); read again from the start`);
    }
    // The page continues after the place the cursor names in the order, not after wherever its row is now:
    // a verdict given between two pages moves that row, and the rows after it must still be read.
    from = rows.findIndex(row => order(keyOf(row), key) > 0);
    if (from < 0) from = rows.length;
  }
  const page = rows.slice(from, from + size);
  const last = from + page.length;
  const tail = page[page.length - 1];
  const nextCursor = page.length && last < rows.length ? `${tail.startedAt}:${tail.requestRef.requestId}${tail.verdict != null ? ":v" : ""}` : null;
  return { rows: page, nextCursor, sourceState: { reports: reportsRead, skipped, live: liveCount, since: REVIEW_SINCE } };
}

/** The CLI's one line for a row: `<time> request <8 hex> <role> · delivery <phase> · verify <status> · verdict <decision|pending>`. */
export function reviewLine(row, clock) {
  const short = id => String(id ?? "").slice(0, 8);
  const delivery = row?.delivery ? `delivery ${row.delivery.phase}${row.delivery.outcome ? ` (${row.delivery.outcome})` : ""}` : "delivery —";
  const verify = row?.proof ? `verify ${row.proof.status}${row.proof.exit != null ? ` (exit ${row.proof.exit})` : ""}` : "verify none";
  const verdict = row?.verdict ? `verdict ${row.verdict.decision}${row.verdict.note ? ` — ${row.verdict.note}` : ""}` : "verdict pending";
  return `   ${clock(row?.startedAt)} request ${short(row?.requestRef?.requestId)} ${short(row?.role)} · ${delivery} · ${verify} · ${verdict}${row?.endedAt != null ? ` · ended ${clock(row.endedAt)}` : ""}${row?.retired ? " · retired" : ""}`;
}
