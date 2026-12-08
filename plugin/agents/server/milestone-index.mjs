// The milestone index of a host (O9-5, D13 `04-decisions.md:572–588`) — the pure half; `control.mjs`
// `milestoneIndex()` gathers the same reports and live requests `reviewIndex()` reads.
//
// One row per moment the host actually recorded, three kinds, nothing invented:
//   • `request` — a request was dispatched (`startedAt`);
//   • `verdict` — the parent decided (`verdict.at`);
//   • `verify`  — a verification run finished (`verification.finishedAt`).
// No other moment of a request exists here: the phase ends, the delivery and the retirement all live in
// the review index, which is a queue, not a timeline.
//
// The law this module keeps: `at` is only a time someone wrote down. A report without `verdict.at`, or a
// verification without `finishedAt` (a proof attached by hand, or one the runner never stamped) makes no
// row at all and is counted in `skipped` — a milestone index that guesses is worse than a shorter one.
// `id` is stable so two rows of the same millisecond stay apart, and every row is a whitelist: no path,
// no verdict note, no reply, no brief, no session, no pane name. The detail a row points at is read by
// id afterwards (`agents.report {id, requestId}`), never copied in here.
const SHA = /^[0-9a-f]{40}$/;
/** The compact verification statuses worth a milestone; anything else is not a verification this host can name. */
const VERIFY_STATUSES = new Set(["verified", "partial", "failed", "dry_run", "unbound"]);
/** Kinds this module makes (the release kinds are the adapter's — see protocol/milestones.ts). */
export const MILESTONE_KINDS = Object.freeze(["request", "verdict", "verify"]);

const code = (value, max = 40) => typeof value === "string" && value ? value.slice(0, max) : null;
const num = value => typeof value === "number" && Number.isFinite(value) ? value : null;
const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);
const sha = value => typeof value === "string" && SHA.test(value) ? value : null;
const iso = ms => Number.isFinite(ms) ? new Date(ms).toISOString() : null;

/** The three ids a request row carries; `null` when the report does not name one (and the row is dropped). */
function requestIds(report) {
  const requestId = code(report.requestId, 64);
  const workerId = code(report.workerId, 64);
  if (!requestId || !workerId) return null;
  return { workflowId: code(report.workflowId, 64), workerId, requestId };
}

/** `sourceRef` of a request row: the proof's HEAD, else the tree's HEAD at the end, else the branch, else null. */
function requestSourceRef(report) {
  const verification = isRecord(report.verification) ? report.verification : null;
  const proofHead = verification ? sha(verification.headSha) : null;
  if (proofHead) return proofHead;
  const tree = isRecord(report.tree) ? report.tree : null;
  const treeHead = tree ? sha(tree.headAtEnd) : null;
  if (treeHead) return treeHead;
  return tree ? code(tree.branch, 80) : null;
}

/** One report (a file's record, or a live request's `reportRecord` shape) as up to three rows, or `[]`. */
function rowsOf(report) {
  if (!isRecord(report)) return [];
  const ids = requestIds(report);
  if (!ids) return [];
  const rows = [];
  const startedAt = num(report.startedAt);
  if (startedAt !== null) {
    const result = isRecord(report.result) ? report.result : null;
    rows.push({ at: startedAt, kind: "request", ...ids, sourceRef: requestSourceRef(report),
      status: result ? code(result.status, 40) : null, label: null, environment: null });
  }
  const verdict = isRecord(report.verdict) ? report.verdict : null;
  const decision = verdict ? code(verdict.decision, 40) : null;
  const verdictAt = verdict ? num(verdict.at) : null;
  // A verdict the parent left without a moment is not a moment: `verdict` is written on the report and
  // the index can only date it by `at` (a `verdict` without a decision is not a verdict at all).
  if (decision && verdictAt !== null) {
    rows.push({ at: verdictAt, kind: "verdict", ...ids, sourceRef: null, status: decision, label: null, environment: null });
  }
  const verification = isRecord(report.verification) ? report.verification : null;
  // `finishedAt` is an ISO string written by the runner (verify-proof.mjs:148). `at` of a proof is the
  // HEAD the run measured, not a time — reading it as one was the flaw this test pins.
  const finishedAt = verification && typeof verification.finishedAt === "string" ? Date.parse(verification.finishedAt) : NaN;
  const status = verification ? code(verification.status, 40) : null;
  if (Number.isFinite(finishedAt) && status && VERIFY_STATUSES.has(status)) {
    rows.push({ at: finishedAt, kind: "verify", ...ids, sourceRef: verification ? sha(verification.headSha) : null, status, label: null, environment: null });
  }
  return rows;
}

/** The stable id of a row: `${kind}:${requestId}` — the label joins it for the release kinds, which the
 *  adapter makes. Two rows of the same millisecond and kind cannot share a request id, so this is unique. */
export const milestoneId = row => `${row.kind}:${row.requestId}`;

/**
 * `milestonesOf({ reports, live })` → `{ rows, source }`. `reports` is what the controller read from
 * `reports/<workerId>/<requestId>.json` (`null` for a file it could not read); `live` is each registry
 * worker's current request as `reportRecord` writes it. A live request wins over its own report file —
 * the registry's copy is the fresher one, and one moment is one row. Rows carry `at` as epoch
 * milliseconds and are sorted oldest first with `id` breaking ties; the adapter does the paging, because
 * only it sees the release rows too.
 *
 * `source` counts every entry read into exactly one bucket: `workers` / `reports` when it made at least
 * one row, `skipped` when it made none — a file that would not parse, or a record that dates nothing. On
 * this machine `workers` is therefore 175 of 187 live requests: the other 12 carry `startedAt: null` (all
 * of 26/11, before the plugin wrote it) and make no row rather than a guessed one.
 */
export function milestonesOf({ reports = [], live = [] } = {}) {
  const rows = [];
  const seen = new Set();
  let skipped = 0, reportsRead = 0, liveRead = 0;
  const take = (entries, count) => {
    for (const entry of entries) {
      const made = rowsOf(entry);
      if (!made.length) { skipped += 1; continue; }
      count();
      for (const row of made) {
        const id = milestoneId(row);
        // A live record supersedes its file; a duplicate inside either list is the same record read twice.
        if (seen.has(id)) continue;
        seen.add(id);
        rows.push({ ...row, id });
      }
    }
  };
  // Live first so a live request's moments win over the file's copy of the same moments.
  take(live, () => { liveRead += 1; });
  take(reports, () => { reportsRead += 1; });
  rows.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  return { rows, source: { workers: liveRead, reports: reportsRead, skipped } };
}

/** The CLI's one line for a row: `<time> <kind> <8 hex> …` — ids and codes only, never a path. */
export function milestoneLine(row, clock = ms => iso(ms) ?? "-") {
  const short = value => String(value ?? "-").slice(0, 8);
  const target = row.kind === "request" || row.kind === "verdict" || row.kind === "verify" ? short(row.requestId) : short(row.releaseId);
  const label = row.label ? ` ${row.label}` : "";
  const status = row.status ? ` · ${row.status}` : "";
  return `   ${clock(row.at)} ${row.kind}${label} ${target}${status}`;
}
