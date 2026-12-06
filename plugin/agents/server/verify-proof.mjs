// VerifyProof: the evidence one verification run leaves, bound to the request it speaks for.
//
// The plugin never trusts `report.hash`: it recomputes the SHA-256 of the bytes of report.json, and
// a proof is `unbound` unless the two agree. `verified` then says only that the report is intact and
// every job it selected ran and passed; it is not a verdict on the worker's answer. Pure functions
// over a run directory and a request: nothing here reads the registry, Herdr or a checkout, and
// control.mjs alone decides where a proof is kept (the request's record, or its report file).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** At most this many suites and findings travel in a proof; the rest is cut and the proof says so. */
export const MAX_SUITES = 400;
export const MAX_FINDINGS = 50;
/** The compact form (ls, status, callback) carries fewer findings; the whole list is in `report`. */
export const MAX_COMPACT_FINDINGS = 20;
/** Longest free text (a reason, a log line, a path) in a proof. */
export const MAX_TEXT = 240;
export const STATUSES = Object.freeze(["verified", "partial", "failed", "dry_run", "unbound"]);
const SOURCES = new Set(["run", "attach"]);
/** Skips that keep an otherwise passing run from `verified`. `known_fail` and `real_fixture` are expected and do not. */
const IGNORED_SKIP = new Set(["known_fail", "real_fixture"]);
export const SKIP_KINDS = new Set(["selected", "builds", "changed", ...IGNORED_SKIP]);
const SHA = /^[0-9a-f]{40}$/;
export const HASH = /^sha256:[0-9a-f]{64}$/;
const JOB_STATUS = new Set(["pass", "fail", "timeout", "refused", "skipped"]);
const FINDING_STATUS = new Set(["fail", "timeout", "refused"]);
const COUNTS = ["pass", "fail", "timeout", "refused", "skipped", "total"];
const CONTROLS = /[\x00-\x08\x0B-\x1F\x7F-\x9F]/g;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

export const sha256Of = bytes => "sha256:" + createHash("sha256").update(bytes).digest("hex");

/** One run directory as the runner left it: the bytes of report.json, the hash recomputed from them
 *  (`reportHash`) and the one the runner recorded (`recorded`, trimmed). `null` when report.json or
 *  report.hash is missing or unreadable, or report.json is not a v1 object. A recorded hash of the
 *  wrong shape is left for `bindVerification` to refuse, so the proof can say why. */
export function readRun(dir) {
  try {
    const file = join(dir, "report.json");
    const bytes = readFileSync(file);
    const report = JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(bytes));
    if (!report || typeof report !== "object" || Array.isArray(report) || report.v !== 1) return null;
    return { dir, file, bytes, report, reportHash: sha256Of(bytes), recorded: readFileSync(join(dir, "report.hash"), "utf8").trim() };
  } catch { return null; }
}

const cut = (value, max) => value.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
/** Free text from a report: control characters dropped, trimmed, cut; `null` when nothing is left. */
export const clip = (value, max = MAX_TEXT) => {
  if (typeof value !== "string") return null;
  const clean = value.replace(CONTROLS, "").trim();
  return clean ? cut(clean, max) : null;
};
/** An ISO instant from the report's epoch milliseconds (what the runner writes) or ISO text; `null` when neither. */
const iso = value => {
  const ms = typeof value === "number" ? value : typeof value === "string" && ISO.test(value) ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
const sha = value => typeof value === "string" && SHA.test(value) ? value : null;
const integer = value => Number.isInteger(value) ? value : null;
const bool = value => typeof value === "boolean" ? value : null;
function summaryOf(value) {
  if (!value || typeof value !== "object") return null;
  const out = {};
  for (const key of COUNTS) {
    const count = integer(value[key]);
    if (count === null || count < 0) return null;
    out[key] = count;
  }
  return out;
}

/** Every job of the report as one suite row, in order; `null` when the report has no job list. A job
 *  whose status the runner never writes at the end (`queued`: the run stopped before it, or a dry
 *  run) is `skipped` without a kind: nothing claims it ran. */
function suiteRows(report) {
  if (!Array.isArray(report?.jobs)) return null;
  return report.jobs.flatMap(job => {
    if (!job || typeof job !== "object" || Array.isArray(job)) return [];
    const raw = typeof job.status === "string" ? job.status : "";
    const known = JOB_STATUS.has(raw);
    const skipped = raw === "skipped";
    return [{ name: clip(job.suite) ?? "unknown", build: clip(job.build), status: known ? raw : "skipped",
      exit: integer(job.exit), durationMs: Number.isFinite(job.durationMs) ? Math.round(job.durationMs) : null,
      skipKind: skipped && SKIP_KINDS.has(job.skipKind) ? job.skipKind : null,
      reason: clip(job.reason) ?? (known ? null : cut(`not run (${raw || "no status"})`, MAX_TEXT)),
      log: clip(job.log) }];
  });
}

/** Why a run did not bind, in one sentence for the parent; `null` when it did. The order is the law's:
 *  a report that cannot be read or whose hash does not hold is `unbound` whatever else it says. */
export function unboundWhy(run) {
  if (!run) return "no readable v1 report.json with a report.hash beside it";
  const { report, recorded, reportHash } = run;
  if (!report || typeof report !== "object" || report.v !== 1) return "the report is not a v1 report";
  if (!HASH.test(recorded)) return "report.hash is missing or not sha256:<64 hex>";
  if (recorded !== reportHash) return `report.json differs from what report.hash recorded (${recorded} against ${reportHash}): it changed after the run`;
  if (!Array.isArray(report.jobs) || !report.jobs.length) return "the report lists no job";
  if (report.dryRun !== true && !Number.isInteger(report.exit)) return "the report's exit code is not a whole number";
  return null;
}

/** The proof of one run for one request (`{ workflowId, workerId, requestId, tree }`). The law, in
 *  order: `unbound` (no intact v1 report with a job list and, unless a dry run, a whole exit code),
 *  `dry_run`, `failed` (a non-zero exit or a fail, timeout or refused job), `partial` (a job skipped
 *  for any reason but a known fail or a real fixture), else `verified`. `headMatch` compares the
 *  report's HEAD with the request's tree at its end; `null` when either is unknown. */
export function bindVerification({ run, request, source, now = Date.now() }) {
  const report = run && typeof run.report === "object" ? run.report : null;
  const rows = report ? suiteRows(report) : null;
  const headSha = sha(report?.head);
  const headAtEnd = sha(request?.tree?.headAtEnd);
  const dryRun = report?.dryRun === true;
  const exit = integer(report?.exit);
  const summary = { pass: 0, fail: 0, timeout: 0, refused: 0, skipped: 0, total: rows ? rows.length : 0 };
  for (const row of rows ?? []) summary[row.status] += 1;
  let status = "unbound";
  if (rows && !unboundWhy(run)) {
    if (dryRun) status = "dry_run";
    else if (exit !== 0 || rows.some(row => FINDING_STATUS.has(row.status))) status = "failed";
    else if (rows.some(row => row.status === "skipped" && !IGNORED_SKIP.has(row.skipKind))) status = "partial";
    else status = "verified";
  }
  const node = clip(report?.runner?.node, 40), platform = clip(report?.runner?.platform, 40);
  return {
    v: 1,
    request: { workflowId: clip(request?.workflowId, 64), workerId: clip(request?.workerId, 64), requestId: clip(request?.requestId, 64) },
    source: source === "run" ? "run" : "attach",
    reportHash: run && HASH.test(run.reportHash ?? "") ? run.reportHash : null,
    headSha,
    dirty: bool(report?.dirty),
    at: sha(report?.at),
    worktree: clip(report?.worktree),
    exit,
    dryRun,
    ranAt: iso(report?.startedAt),
    finishedAt: iso(report?.finishedAt),
    ...(node && platform ? { runner: { node, platform } } : { runner: null }),
    summary,
    suites: rows ? rows.slice(0, MAX_SUITES).map(({ log, ...row }) => row) : [],
    ...(rows && rows.length > MAX_SUITES ? { suitesTruncated: true } : {}),
    findings: rows ? rows.filter(row => FINDING_STATUS.has(row.status)).slice(0, MAX_FINDINGS).map(({ name, build, status, reason, log }) => ({ suite: name, build, status, reason, log })) : [],
    status,
    headMatch: headSha && headAtEnd ? headSha === headAtEnd : null,
    boundAt: new Date(now).toISOString(),
  };
}

/** What travels with every view of a request: no suite list, at most 20 findings. `null` for anything
 *  that is not a proof; a status outside the five is read as `unbound`, never thrown. */
export function compactVerification(proof) {
  if (!proof || typeof proof !== "object" || Array.isArray(proof)) return null;
  const findings = (Array.isArray(proof.findings) ? proof.findings : []).flatMap(finding => {
    const suite = clip(finding?.suite);
    return finding && typeof finding === "object" && suite && FINDING_STATUS.has(finding.status)
      ? [{ suite, build: clip(finding.build), status: finding.status, reason: clip(finding.reason), log: clip(finding.log) }] : [];
  }).slice(0, MAX_COMPACT_FINDINGS);
  return {
    status: STATUSES.includes(proof.status) ? proof.status : "unbound",
    source: SOURCES.has(proof.source) ? proof.source : null,
    headSha: sha(proof.headSha),
    headMatch: bool(proof.headMatch),
    reportHash: HASH.test(proof.reportHash ?? "") ? proof.reportHash : null,
    exit: integer(proof.exit),
    summary: summaryOf(proof.summary),
    findings,
  };
}
