// Local, per-request checkpoints. Reports are diagnostic data, never a source
// of input, delivery claims, or pane ownership. The Pi JSONL stays separate.
import { randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sessionDir } from "./transcript.mjs";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
// A report holds a request's record and, at most, one whole VerifyProof (400 suites and 50 findings,
// pretty-printed: about 240 KiB in the worst case). Anything larger is not a report this plugin wrote.
const MAX_REPORT_BYTES = 512 * 1024;

export function reportFile(state, workerId, requestId) {
  if (!UUID.test(workerId ?? "") || !UUID.test(requestId ?? "")) throw new Error("Use the full worker and request IDs to locate a report");
  return join(state, "reports", workerId, `${requestId}.json`);
}

export function reportRecord(state, worker) {
  const { request, id: workerId, workflowId, role, mode, cwd, paneId, workspaceId, branch, worktree, error, errorStage, errorDetail } = worker;
  return {
    v: 1, workflowId, workerId, requestId: request.id, role, mode,
    startedAt: request.startedAt, phaseAt: request.at, phase: request.phase, workerStatus: worker.status,
    // How the request started: the parent's `send` (`cli`) or a turn typed in the worker's pane (`pane`,
    // the one A2 adopted). An adopted turn also keeps the floor it was placed at; a CLI request has no
    // floor to place, so the key is absent rather than null.
    source: request.source ?? "cli", ...(request.source === "pane" && Number.isInteger(request.floor) && request.floor >= 0 ? { floor: request.floor } : {}),
    cwd, paneId, workspaceId, branch, worktree, error, errorStage, reason: request.reason,
    // The reason behind `error` (a code says a call failed, not why), kept beside it; null when there
    // is no error to explain, so `report` never shows a reason the request did not raise.
    errorDetail: errorDetail ?? null,
    interruptRequested: request.interruptRequested, retirement: request.retirement,
    delivery: request.delivery && { phase: request.delivery.phase },
    // The Git tree the request ran in (O.7 §1) and the verification bound to it (§2): the report is
    // where both outlive the registry record. So is the proof taken before the prompt (§3): it is what
    // `trace` and the `usage` of a closed request are read through.
    tree: request.tree, verification: request.verification, proof: request.proof ?? null,
    result: request.result, progress: request.progress, verdict: request.verdict,
    policy: request.policy?.text, retry: request.retry,
    transcriptDir: sessionDir(state, workerId),
  };
}

export function writeReport(state, worker) {
  const path = reportFile(state, worker.id, worker.request.id);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(reportRecord(state, worker), null, 2) + "\n", { flag: "wx", mode: 0o600, flush: true });
    renameSync(temporary, path);
  } finally { rmSync(temporary, { force: true }); }
}

// The registry and the callback carry the first part of a long answer; the
// whole text is kept beside its report, so the parent reads the rest without
// the worker's transcript. A failed write leaves the bounded reply as is.
export function writeReplyFile(reportPath, requestId, text) {
  const path = join(dirname(reportPath), `${requestId}.reply.md`);
  try {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary, text, { flag: "wx", mode: 0o600, flush: true });
      renameSync(temporary, path);
    } finally { rmSync(temporary, { force: true }); }
    return path;
  } catch { return undefined; }
}

export function readReport(path, workerId, requestId) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_REPORT_BYTES) throw new Error("Invalid request report");
    const report = JSON.parse(readFileSync(fd, "utf8"));
    if (report?.v !== 1 || report.workerId !== workerId || report.requestId !== requestId) throw new Error("Request report identity mismatch");
    return report;
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("No durable report for this request (reports start with Agents 0.11.0)");
    throw error;
  } finally { if (fd !== undefined) closeSync(fd); }
}

// The parent's verdict on a request, the retirement a `forget` writes, and a verification attached to
// an earlier request, all outlive the registry record (a retired worker is removed from it); the report
// is where they are kept. Only fields the parent may add are written; nothing already recorded is rewritten.
export function annotateReport(path, workerId, requestId, patch) {
  const report = readReport(path, workerId, requestId);
  const keys = Object.keys(patch);
  if (!keys.length || keys.some(key => !["verdict", "verification", "retirement"].includes(key))) throw new Error("Invalid report annotation");
  const merged = { ...report };
  for (const key of keys) merged[key] = patch[key];
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(merged, null, 2) + "\n", { flag: "wx", mode: 0o600, flush: true });
    renameSync(temporary, path);
  } finally { rmSync(temporary, { force: true }); }
  return merged;
}
