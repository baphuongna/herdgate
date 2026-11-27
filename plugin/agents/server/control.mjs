import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { HerdrError, plain } from "./herdr.mjs";
import { fits, MIN_HEIGHT, MIN_WIDTH, planFreshTab, planLayout, planWorkerLayout, usable } from "./layout.mjs";
import { beforePrompt, matchingSession, outcome, savedSession, sessionDir } from "./transcript.mjs";
import { piSession, recordReturn, sameConversation } from "./return.mjs";
import { readReport, reportFile, reportRecord, writeReport } from "./report.mjs";
import { loadConfig, MODEL } from "./config.mjs";
import { dueNow, groupDue } from "./lifecycle.mjs";

const MAX_BRIEF = 12 * 1024;
const START_MS = 30_000;
const MAX_WORKER_PANES = 6;
const LONG_RUNNING_MS = 30 * 60_000;
const BLOCKED_MS = 10 * 60_000;
// Herdr's completion signal can precede Pi's final append. Hooks re-read the
// transcript inside this window before a request ends as unverified.
const SETTLE_GRACE_MS = 2_500;
const SETTLE_RETRY_MS = [400, 900, 1800];
const READY = new Set(["idle", "done"]);
const STATES = new Set([...READY, "working", "blocked", "unknown"]);
const PENDING = new Set(["dispatching", "submitted", "working", "blocked"]);
const BRANCH = /^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,119}$/;
const exec = promisify(execFile);
// Explicit Herdr replies, not a client/transport timeout after an unknown send.
const START_FAILURES = new Set(["timeout", "agent_start_failed", "agent_start_input_failed", "agent_name_taken", "invalid_agent_argument", "unsupported_agent_kind"]);
const PROMPT_REFUSALS = new Set(["agent_blocked", "agent_not_ready", "empty_agent_prompt"]);
const STOPPED = new Set(["gone", "exited", "closed"]);
const LOST = new Set([...STOPPED, "different_agent", "launch_failed", "launch_uncertain"]);
const FINAL_REQUEST = new Set(["settled", "response_observed"]);
const RETIRABLE = new Set(["reply", "provider_error", "interrupted", "response_limit"]);

export const workflows = {
  advisor: ["advisor"], committee: ["rca", "critic"], handoff: ["handoff"],
};
const instructions = {
  advisor: "Give an independent second opinion: findings, evidence, risks, and recommendation.",
  rca: "Independently diagnose the root cause. Compare hypotheses and propose discriminating tests.",
  critic: "Independently challenge the assumptions and evidence. Propose alternatives and risks.",
  handoff: "Continue the handoff within the scope and acceptance criteria in the brief.",
};

export function briefText(text) {
  const brief = typeof text === "string" ? text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim() : "";
  if (!brief || Buffer.byteLength(brief) > MAX_BRIEF || /[\x00-\x08\x0B-\x1F\x7F-\x9F]/.test(brief)) {
    throw new Error("Brief must be nonempty text (max 12 KiB, no terminal control characters)");
  }
  return brief;
}

export function readBrief(path) {
  if (!isAbsolute(path ?? "")) throw new Error("Brief file must be an absolute local path");
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > MAX_BRIEF) throw new Error("Brief file must be a regular file of at most 12 KiB");
    const bytes = Buffer.alloc(MAX_BRIEF + 1);
    const n = readSync(fd, bytes, 0, bytes.length, 0);
    return briefText(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, n)));
  } finally { closeSync(fd); }
}

function promptFor(role, brief, worktree) {
  const scope = role === "handoff" ? "Do not commit, merge, publish or delegate unless the user explicitly asked."
    : "Read only: do not modify files, run commands that mutate state, or delegate to another agent.";
  const base = worktree?.commit ? `, started at ${worktree.commit}` : "";
  const checkout = worktree ? `Checkout: Git worktree ${JSON.stringify(plain(worktree.path))} on branch ${worktree.branch}${base}.\n` : "";
  return `${instructions[role]} ${scope} Answer in this session.\n\n${checkout}${brief}`;
}

const sequence = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
// `null`: nothing conclusive on disk yet. `transient`: the read raced an append.
const inconclusive = result => !result || result.transient === true;
const needsOutcome = request => request.delivery
  ? request.delivery.phase === "pending" && !request.delivery.result
  : Boolean(request.reportPath && !request.result);
const unsettled = request => FINAL_REQUEST.has(request?.phase) && needsOutcome(request) && Number.isFinite(request.awaitingSince);

function observeRequest(worker, status, agent, state, now = Date.now()) {
  const { request } = worker;
  if (!request || request.phase === "dispatching") return request;
  const pending = PENDING.has(request.phase);
  const final = FINAL_REQUEST.has(request.phase);
  const awaiting = needsOutcome(request);
  if (!pending && !awaiting) return request;
  // One empty or torn read at the completion signal must not decide the
  // outcome: only a structural mismatch or a quiet grace window ends a request
  // as unverified. A reply that becomes readable inside the window is delivered.
  const settle = (next, result, fallback = { kind: "unverified_reply" }) => {
    if (!awaiting) return next;
    if (result && !inconclusive(result)) return recordReturn(next, result);
    const since = next.awaitingSince ?? now;
    next = { ...next, awaitingSince: since };
    return since + SETTLE_GRACE_MS <= now ? recordReturn(next, fallback) : next;
  };
  if (!agent) {
    if (!LOST.has(status)) return request;
    // A terminated Pi can leave a shell that Herdr still labels as an agent.
    // Capture the original request's own file evidence even if that terminal
    // no longer has a verifiable owner. Never scrape or signal its occupant.
    const progress = request.reportPath ? {} : undefined;
    const result = awaiting && (final || STOPPED.has(status) || (progress && status === "different_agent"))
      ? outcome(state, worker.id, request.proof, progress) : null;
    if (result && result.kind !== "unverified_reply") return recordReturn(final ? request : { ...request, phase: "response_observed", at: now }, result);
    let next = pending ? { ...request, phase: "unverified", at: now, reason: `agent_${status}` } : request;
    if (progress?.promptRecorded) next = { ...next, progress };
    // A worker that is gone cannot append anything more, but its last write
    // may still be in flight: only a final request waits for the grace window.
    return final ? settle(next, result, { kind: status }) : recordReturn(next, { kind: status });
  }
  const seq = sequence(agent.state_change_seq);
  const moved = seq !== null && request.floor !== null && seq > request.floor;
  const completed = ready(agent) && moved && sequence(agent.completion_seq) === seq;
  if (ready(agent)) {
    const result = awaiting || (pending && !completed) ? outcome(state, worker.id, request.proof) : null;
    // Only a verified or explicit error outcome may end a request before Herdr
    // reports completion; an unreadable one waits for that signal.
    if (result && result.kind !== "unverified_reply") {
      const phase = final ? request.phase : completed ? "settled" : "response_observed";
      return recordReturn(phase === request.phase ? request : { ...request, phase, at: now }, result, seq);
    }
    if (completed || final) {
      const phase = final ? request.phase : "settled";
      return settle(phase === request.phase ? request : { ...request, phase, at: now }, result);
    }
  }
  if (pending && moved && (status === "working" || status === "blocked")) return request.phase === status ? request : { ...request, phase: status, at: now };
  if (pending && moved && ready(agent) && request.phase !== "submitted") return { ...request, phase: "submitted", reason: "no_completion_sequence" };
  return request;
}

// `delivery.waiting` explains a verified result that cannot currently reach its
// Pi conversation. An `uncertain` delivery keeps its bounded reply readable.
function publicWorker(worker, { parentSession, live = true, autoRetire } = {}) {
  if (!worker.request) return worker;
  const { proof: _proof, awaitingSince: _since, result, progress: _progress, settledSeq: _settled, autoRetire: _auto, delivery, ...fields } = worker.request;
  const request = { ...fields, ...(result ? { outcome: result.status } : {}), ...(autoRetire ? { autoRetire } : {}) };
  if (!delivery) return { ...worker, request };
  const queued = delivery.phase === "pending" && delivery.result;
  // No identified Pi in the parent terminal (or no terminal) is `parent_gone`;
  // a live Pi with another conversation is `parent_session`.
  const waiting = !queued || !live ? null
    : !parentSession ? "parent_gone" : sameConversation(delivery.session, parentSession) ? null : "parent_session";
  const kept = delivery.phase === "uncertain" && delivery.result?.reply
    ? { reply: delivery.result.reply, truncated: Boolean(delivery.result.truncated) } : {};
  return { ...worker, request: { ...request, delivery: { phase: delivery.phase, outcome: delivery.outcome, ...(waiting ? { waiting } : {}), ...kept } } };
}

// The Pi conversation Herdr currently reports in the worker's parent terminal:
// Herdr's session reference, or `null` when that terminal shows no Pi session.
function parentSessionOf(snapshot, parent) {
  const pane = parent?.terminalId && snapshot.panes.find(p => p.terminal_id === parent.terminalId && p.workspace_id === parent.workspaceId);
  const agent = pane && snapshot.agents.find(a => a.pane_id === pane.pane_id && a.terminal_id === pane.terminal_id);
  return agent ? piSession(agent) : null;
}

function observe(worker, snapshot, state) {
  const pane = worker.terminalId ? snapshot.panes.find(p => p.terminal_id === worker.terminalId) : null;
  const occupant = pane && snapshot.agents.find(a => a.terminal_id === pane.terminal_id && a.pane_id === pane.pane_id);
  const agent = occupant?.name === worker.name && occupant.agent === "pi" && matchingSession(occupant, worker, state) ? occupant : null;
  let status = worker.status;
  if (agent) status = agent.launch_pending ? "starting" : STATES.has(agent.agent_status) ? agent.agent_status : "unknown";
  else if (pane && (occupant || pane.agent)) status = "different_agent";
  else if (pane && !["starting", "launch_failed", "launch_uncertain"].includes(status)) status = "exited";
  else if (!pane && worker.terminalId && status !== "closed" && worker.cleanup !== "closed_empty_pane") status = "gone";
  const parentSession = parentSessionOf(snapshot, worker.parent);
  const next = {
    ...worker, status,
    ...(pane ? { paneId: pane.pane_id, tabId: pane.tab_id, workspaceId: pane.workspace_id } : {}),
    ...(status !== worker.status || !worker.statusSince ? { statusSince: Date.now() } : {}),
    request: observeRequest(worker, status, agent, state),
  };
  return { worker: next, pane, agent, parentSession };
}

function attention(worker, now = Date.now()) {
  if (!worker.request || !PENDING.has(worker.request.phase) || !Number.isFinite(worker.request.startedAt)) return null;
  if (worker.status === "blocked") return now - Math.max(worker.statusSince ?? now, worker.request.startedAt) >= BLOCKED_MS ? "blocked_too_long" : null;
  return ["working", "idle", "done", "unknown"].includes(worker.status) && now - worker.request.startedAt >= LONG_RUNNING_MS
    ? "request_too_long" : null;
}

function parentPane(snapshot, selection) {
  const pane = snapshot.panes.find(p => p.pane_id === selection.pane && p.workspace_id === selection.workspace
    && p.terminal_id === selection.terminal && p.tab_id === selection.tab);
  if (!pane || !selection.terminal) throw new Error("The opening Herdr pane moved or closed; run Herdgate Agents again from the intended pane");
  return pane;
}

function workspace(snapshot, selection, cwd) {
  const pane = parentPane(snapshot, selection);
  const path = cwd ?? pane.foreground_cwd ?? pane.cwd;
  if (!isAbsolute(path ?? "") || !statSync(path).isDirectory()) throw new Error("The opening Herdr pane has no local working directory");
  if (!pane.tab_id) throw new Error("Herdr did not identify the opening pane's tab");
  return { id: pane.workspace_id, pane: pane.pane_id, terminal: pane.terminal_id, tab: pane.tab_id, cwd: realpathSync(path) };
}

function ready(agent) {
  return agent && READY.has(agent.agent_status) && agent.interactive_ready !== false && !agent.launch_pending;
}

class PlacementError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function diagnostic(error) {
  if (error instanceof HerdrError || error instanceof PlacementError) return error.code;
  return "control_failed";
}

async function gitCommit(cwd, ref) {
  // Read-only resolution in the recorded directory, not a repo redirected by
  // inherited Git environment. Never fetch a missing object for a delegation.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  Object.assign(env, { GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0" });
  try {
    const { stdout } = await exec("git", ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
      { cwd, env, timeout: 4_000, maxBuffer: 4096, windowsHide: true });
    const commit = stdout.trim();
    if (/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)) return commit;
  } catch { /* A missing Git, repo, or ref all mean no commit proof. */ }
  throw new PlacementError("worktree_commit_unavailable", "Could not resolve the Git commit locally; no prompt sent");
}

function realDir(path) {
  try { return isAbsolute(path ?? "") ? realpathSync(path) : null; }
  catch { return null; }
}

function freshRoot(snapshot, id, tab, root) {
  return id && tab?.tab_id && tab.workspace_id === id && root?.pane_id && root.terminal_id
    && root.workspace_id === id && root.tab_id === tab.tab_id
    && !snapshot.panes.some(p => p.tab_id === tab.tab_id || p.pane_id === root.pane_id || p.terminal_id === root.terminal_id);
}

export function controller(herdr, store, dirs, selection, { scope } = {}) {
  const dbRows = () => store.rows().sort((a, b) => b.worker.createdAt - a.worker.createdAt || a.worker.role.localeCompare(b.worker.role));
  let settings;
  const config = () => (settings ??= loadConfig(dirs.config));
  const resolve = ref => {
    if (!/^[0-9a-f]{8}[0-9a-f-]{0,28}$/.test(ref ?? "")) throw new Error("Use a worker ID from status (at least its first eight characters)");
    const rows = dbRows().filter(row => row.id.startsWith(ref));
    if (rows.length !== 1) throw new Error(rows.length ? "Ambiguous worker ID; use the full ID" : "Unknown worker ID in this Herdr session");
    if (scope && rows[0].worker.parent?.terminalId !== scope) throw new Error("Worker is not a subagent of this Herdr terminal");
    return rows[0];
  };
  async function refresh(rows = dbRows().filter(row => !scope || row.worker.parent?.terminalId === scope)) {
    let snapshot;
    try { snapshot = await herdr.snapshot(); }
    catch (error) { return { online: false, reason: diagnostic(error), workers: rows.map(r => ({ ...publicWorker(r.worker, { live: false }), stale: true })) }; }
    // The decision uses every record of this Herdr session, so a Committee
    // waits for its last accepted result even when only one member is shown.
    // Observe every shown record first, so a group decision sees the members as
    // they are now rather than as the previous sweep left them.
    const { autoRetireMs } = config();
    const observed = rows.map(row => {
      const { worker, parentSession } = observe(row.worker, snapshot, dirs.state);
      store.observe(row, worker);
      return { worker, parentSession };
    });
    const siblings = dbRows().map(entry => entry.worker);
    const workers = observed.map(({ worker, parentSession }) => {
      const warning = attention(worker);
      return { ...publicWorker(worker, { parentSession, autoRetire: groupDue(worker, siblings, autoRetireMs) }), ...(warning ? { attention: warning } : {}) };
    });
    return { online: true, workers };
  }

  async function report(ref, requestId) {
    let row = resolve(ref);
    const id = requestId ?? row.worker.request?.id ?? row.worker.lastRequestId;
    const reportPath = reportFile(dirs.state, row.id, id);
    if (row.worker.request?.id === id) {
      await refresh([row]);
      row = store.get(row.id);
    }
    // A follow-up may have started during the refresh. Its ID cannot address
    // the older checkpoint. For the current request keep a fallback if an
    // asynchronous checkpoint failed but SQLite still holds the evidence.
    const current = row.worker.request;
    let entry;
    if (current?.id === id && current.reportPath) {
      entry = reportRecord(dirs.state, row.worker);
      const progress = {};
      if (current.result?.status !== "reply") outcome(dirs.state, row.id, current.proof, progress);
      if (progress.promptRecorded) entry.progress = progress;
    } else entry = readReport(reportPath, row.id, id);
    let transcriptPath;
    try { transcriptPath = savedSession(dirs.state, row.id); } catch { /* Not all Pi turns persist a JSONL. */ }
    return { ...entry, reportPath, transcriptPath };
  }

  function checkpointProgress(worker) {
    if (worker.request?.reportPath && worker.request.result?.status !== "reply") {
      const progress = {};
      outcome(dirs.state, worker.id, worker.request.proof, progress);
      if (progress.promptRecorded) worker.request = { ...worker.request, progress };
    }
  }

  async function dispatch(worker, save, agent, text, replace = false, parentSession) {
    if (!ready(agent)) throw new Error("Agent is not ready for a new prompt; read the pane or resolve its blocked/working state first");
    if (worker.request && (PENDING.has(worker.request.phase) || worker.request.phase === "unverified") && !replace) {
      throw new Error("Previous submission is not settled; inspect the pane before using send-new for a new prompt");
    }
    const delivery = worker.request?.delivery;
    const inspectedUncertain = replace && worker.request?.phase === "unverified" && !delivery?.result;
    if (delivery?.phase === "sending" || (delivery?.phase === "pending" && !inspectedUncertain)) {
      // A queued result can only enter the Pi conversation that requested it.
      // When Herdr no longer shows that conversation in the parent terminal,
      // no wait or read can deliver it; only an explicit replacement supersedes it.
      const orphaned = delivery.phase === "pending" && delivery.result
        && !(parentSession && sameConversation(delivery.session, parentSession));
      if (delivery.phase === "sending" || !orphaned) throw new Error("Previous result is still queued for its parent session; no new prompt was sent");
      if (!replace) throw new Error("Previous result is queued for a parent Pi conversation that is no longer live in this terminal; no new prompt was sent. Read the worker, then use send --replace (dashboard: send-new) for a new request");
    }
    const id = randomUUID();
    const at = Date.now();
    const request = { id, phase: "dispatching", floor: sequence(agent.state_change_seq), at, startedAt: at,
      reportPath: reportFile(dirs.state, worker.id, id), proof: beforePrompt(dirs.state, worker.id, text),
      ...(selection.session ? { delivery: { session: selection.session, phase: "pending" } } : {}) };
    try {
      if (worker.request?.reportPath) {
        checkpointProgress(worker);
        writeReport(dirs.state, worker);
      }
      save({ ...worker, request, error: undefined, errorStage: undefined }, { requireReport: true });
    } catch { throw new PlacementError("report_unavailable", "Could not save the local worker report; no prompt sent"); }
    worker.request = request;
    try {
      // The unique live name is resolved by Herdr again at send time. A pane
      // ID alone would also address a different process in a reused pane.
      // promptFor supplies a fixed, non-option prefix. Herdr 0.9.5 does not
      // accept a `--` delimiter for this command.
      const { agent: current } = await herdr.json(["agent", "prompt", worker.name, text], 9_000);
      if (current?.terminal_id !== worker.terminalId || current.name !== worker.name || current.agent !== "pi"
        || !matchingSession(current, worker, dirs.state)) throw new Error("Herdr did not confirm the prompt target");
      worker.request.phase = "submitted";
      const status = STATES.has(current.agent_status) ? current.agent_status : "unknown";
      if (worker.status !== status) worker.statusSince = Date.now();
      worker.status = status;
      worker.request = observeRequest(worker, worker.status, current, dirs.state);
      delete worker.error;
      delete worker.errorStage;
      save(worker);
      return true;
    } catch (error) {
      const known = error instanceof HerdrError && PROMPT_REFUSALS.has(error.apiCode);
      worker.error = diagnostic(error);
      worker.errorStage = "prompt";
      worker.request = { ...worker.request, phase: known ? "rejected" : "unverified", reason: worker.error };
      if (known) worker.request = recordReturn(worker.request, { kind: "dispatch_rejected" });
      // Keep an ambiguous send eligible for a later matching transcript, but
      // never replay it. A rejection is independent of other pending workers.
      save(worker);
      return false;
    }
  }

  async function layoutFor(view, { allowZoom = false } = {}) {
    const { layout } = await herdr.json(["pane", "layout", "--pane", view.pane]);
    if (layout?.workspace_id !== view.id || layout.tab_id !== view.tab || typeof layout.zoomed !== "boolean" || !Array.isArray(layout.panes)) {
      throw new PlacementError("layout_changed", "The target Herdr tab layout is no longer available");
    }
    if (layout.zoomed && !allowZoom) {
      const message = view.overflow ? "The Agents tab was zoomed during placement; its zoom was not changed"
        : "Unzoom the calling Herdr tab before creating subagent splits; layout unchanged";
      throw new PlacementError("tab_zoomed", message);
    }
    return layout;
  }

  function workerAnchor(worker, snapshot, origin, view) {
    if (worker.parent?.terminalId !== origin.terminal || worker.terminalId === origin.terminal
      || (view.space ? worker.spaceId !== view.id : view.overflow && worker.overflowTabId !== view.tab)) return null;
    const pane = snapshot.panes.find(p => p.terminal_id === worker.terminalId && p.workspace_id === view.id && p.tab_id === view.tab);
    const agent = pane && snapshot.agents.find(a => a.pane_id === pane.pane_id && a.terminal_id === pane.terminal_id);
    return agent && agent.name === worker.name && agent.agent === "pi" && !agent.launch_pending && matchingSession(agent, worker, dirs.state) ? pane : null;
  }

  function anchorsFor(rows, snapshot, origin, view) {
    return new Map(rows.flatMap(row => {
      const pane = workerAnchor(row.worker, snapshot, origin, view);
      return pane ? [[pane.pane_id, row.id]] : [];
    }));
  }

  const workerRects = (panes, anchors) => panes.flatMap(({ pane_id, rect }) => {
    const workerId = anchors.get(pane_id);
    // Keep even a too-small owned pane in the candidate set. Otherwise an
    // exhausted worker region would be mistaken for a first delegation and
    // the planner would cut the caller again.
    return workerId && rect ? [{ rect, target: { workerId } }] : [];
  });
  const allOwned = (panes, anchors) => panes.length > 0 && panes.every(p => anchors.has(p.pane_id));

  async function newTab(snapshot, id, cwd, label) {
    const { tab, root_pane: root } = await herdr.json(["tab", "create", "--workspace", id, "--cwd", cwd, "--label", label, "--no-focus"]);
    if (!freshRoot(snapshot, id, tab, root)) throw new PlacementError("layout_changed", "Herdr did not confirm a fresh Agents tab; no prompt sent");
    return { id, root, fresh: "tab" };
  }

  // Reuse only a standalone Space with a live owned worker for the same cwd.
  // Put this workflow in a fresh tab so no other layout is changed.
  async function openSpace(snapshot, origin, label) {
    const known = new Map(snapshot.workspaces.map(w => [w.workspace_id, w]));
    const existing = dbRows().map(({ worker }) => {
      const space = known.get(worker.spaceId);
      if (!space || space.workspace_id === origin.id || space.worktree?.is_linked_worktree || worker.branch || worker.cwd !== origin.cwd) return null;
      const pane = snapshot.panes.find(p => p.terminal_id === worker.terminalId && p.workspace_id === worker.spaceId);
      return pane && workerAnchor(worker, snapshot, origin, { id: worker.spaceId, tab: pane.tab_id, space: true }) ? worker.spaceId : null;
    }).find(Boolean);
    if (existing) return newTab(snapshot, existing, origin.cwd, label);
    const { workspace, tab, root_pane: root } = await herdr.json(["workspace", "create", "--cwd", origin.cwd, "--label", `Agents ${origin.pane}`, "--no-focus"]);
    const id = workspace?.workspace_id;
    if (known.has(id) || workspace?.worktree?.is_linked_worktree || !freshRoot(snapshot, id, tab, root)) {
      throw new PlacementError("layout_changed", "Herdr did not confirm a fresh Agents Space; no prompt sent");
    }
    return { id, root, fresh: "space" };
  }

  async function openWorktree(origin, { branch, base, restoreWorktree, label }) {
    const commit = restoreWorktree ? restoreWorktree.commit : await gitCommit(origin.cwd, base);
    const snapshot = await herdr.snapshot();
    parentPane(snapshot, selection);
    const args = restoreWorktree
      ? ["open", "--cwd", origin.cwd, "--path", restoreWorktree.path]
      : ["create", "--cwd", origin.cwd, "--branch", branch, "--base", commit];
    const { workspace, tab, root_pane: root, worktree, already_open } = await herdr.json(["worktree", ...args, "--no-focus"], 30_000);
    const id = workspace?.workspace_id;
    const provenance = workspace?.worktree;
    const path = realDir(worktree?.path);
    if (!id || !provenance?.is_linked_worktree || !provenance.repo_key || worktree?.is_linked_worktree !== true
      || !path || (!restoreWorktree && path === origin.cwd) || realDir(provenance.checkout_path) !== path
      || worktree.branch !== (restoreWorktree?.branch ?? branch)
      || (restoreWorktree && (path !== restoreWorktree.path || (restoreWorktree.repoKey && restoreWorktree.repoKey !== provenance.repo_key)))) {
      throw new PlacementError("worktree_identity_changed", "Herdr did not confirm the requested linked checkout and branch; no prompt sent");
    }
    const view = { checkout: path, worktree: { path, branch: worktree.branch, base: restoreWorktree?.base ?? base, commit, repoKey: provenance.repo_key } };
    if (restoreWorktree && already_open) {
      const latest = await herdr.snapshot();
      parentPane(latest, selection);
      return { ...view, ...await newTab(latest, id, path, label) };
    }
    if (snapshot.workspaces.some(w => w.workspace_id === id) || !freshRoot(snapshot, id, tab, root)) {
      throw new PlacementError("layout_changed", "Herdr did not confirm a fresh worktree Space; no prompt sent");
    }
    return { ...view, id, root, fresh: "space" };
  }

  async function placeWorkflow(snapshot, origin, count, labelId, run, { allowOverflow = true, space = false } = {}) {
    const local = await layoutFor(origin, { allowZoom: space });
    const parentRect = local.panes.find(p => p.pane_id === origin.pane)?.rect;
    if (!parentRect) throw new PlacementError("layout_changed", "The calling pane is missing from its Herdr tab layout");
    const noRoom = () => new PlacementError("no_split_space", `No room for ${count} subagent pane(s) (${MIN_WIDTH}×${MIN_HEIGHT} minimum); enlarge Herdr or close an unused worker. Layout unchanged`);
    if (space) {
      // The TUI area is the same in every workspace: refuse before creating anything.
      const plan = planFreshTab(local.area, count);
      if (!plan) throw noRoom();
      return run({ space: true, overflow: true, label: `Agents ${labelId.slice(0, 6)}` }, plan);
    }
    const rows = dbRows();
    const anchors = anchorsFor(rows, snapshot, origin, origin);
    const reservedTerminals = new Set(rows.filter(({ worker }) => worker.parent?.terminalId === origin.terminal && worker.terminalId !== origin.terminal)
      .map(({ worker }) => worker.terminalId).filter(Boolean));
    // A retained shell or a different occupant is not safe to subdivide,
    // but the old worker region still exists. Don't cut the caller again.
    const reserved = snapshot.panes.some(p => p.tab_id === origin.tab && p.workspace_id === origin.id && reservedTerminals.has(p.terminal_id));
    const plan = planLayout(parentRect, workerRects(local.panes, anchors), count, { reserved });
    if (plan) return run(origin, plan);
    if (!allowOverflow) throw noRoom();

    // Provenance comes from a successful tab.create, never a user-controlled
    // label, and every pane in a reusable tab must still be an owned worker.
    const tabs = new Set(rows.filter(({ worker }) => worker.parent?.terminalId === origin.terminal && worker.overflowTabId)
      .map(({ worker }) => worker.overflowTabId));
    for (const tab of tabs) {
      if (tab === origin.tab) continue;
      const panes = snapshot.panes.filter(p => p.tab_id === tab && p.workspace_id === origin.id);
      if (!panes.length) continue;
      const view = { id: origin.id, tab, pane: panes[0].pane_id, overflow: true };
      const anchors = anchorsFor(rows, snapshot, origin, view);
      if (!allOwned(panes, anchors)) continue;
      const layout = await layoutFor(view, { allowZoom: true });
      if (layout.zoomed || !allOwned(layout.panes, anchors)) continue;
      const reuse = planWorkerLayout(workerRects(layout.panes, anchors), count);
      if (reuse) return store.placeInTab(tab, () => run(view, reuse));
    }

    const fresh = planFreshTab(local.area, count);
    if (!fresh) throw noRoom();
    const latest = await herdr.snapshot();
    parentPane(latest, selection);
    const opened = await newTab(latest, origin.id, origin.cwd, `Agents ${origin.pane} ${labelId.slice(0, 6)}`);
    const view = { ...opened, tab: opened.root.tab_id, pane: opened.root.pane_id, overflow: true };
    try { return await store.placeInTab(view.tab, () => run(view, fresh)); }
    catch (error) {
      await cleanupEmptyPane(opened.root, { fresh: "tab" });
      throw error;
    }
  }

  function emptyPane(snapshot, pane) {
    return snapshot.focused_pane_id !== pane.pane_id
      && !snapshot.agents.some(a => a.terminal_id === pane.terminal_id)
      && snapshot.panes.some(p => p.pane_id === pane.pane_id && p.terminal_id === pane.terminal_id
        && p.workspace_id === pane.workspace_id && p.tab_id === pane.tab_id && !p.focused && !p.agent && p.agent_status === "unknown");
  }

  async function cleanupEmptyPane(pane, { fresh = false } = {}) {
    // No atomic compare-and-close in Herdr 0.9.5. Close a last pane only
    // in a tab or standalone Space we just created; never remove a checkout.
    const untouched = snapshot => {
      if (!emptyPane(snapshot, pane)) return false;
      const sameTab = snapshot.panes.filter(p => p.workspace_id === pane.workspace_id && p.tab_id === pane.tab_id);
      const otherTab = snapshot.panes.some(p => p.workspace_id === pane.workspace_id && p.tab_id !== pane.tab_id);
      if (fresh === "space") return sameTab.length === 1 && !otherTab
        && snapshot.workspaces.some(w => w.workspace_id === pane.workspace_id && !w.worktree);
      return fresh === "tab" ? sameTab.length === 1 && otherTab : sameTab.length > 1;
    };
    try {
      if (!untouched(await herdr.snapshot())) return false;
      const { process_info: info } = await herdr.json(["pane", "process-info", "--pane", pane.pane_id]);
      const pid = info?.shell_pid;
      if (info?.pane_id !== pane.pane_id || !Number.isInteger(pid) || pid <= 0 || info.foreground_process_group_id !== pid
        || info.foreground_processes?.length !== 1 || info.foreground_processes[0].pid !== pid) return false;
      await layoutFor({ pane: pane.pane_id, id: pane.workspace_id, tab: pane.tab_id });
      if (!untouched(await herdr.snapshot())) return false;
      await herdr.json(["pane", "close", pane.pane_id]);
      return "closed_empty_pane";
    } catch { return false; }
  }

  async function launch(worker, save, origin, { brief, branch, base, restoreWorktree, session, view, placement, peer }) {
    worker.status = "starting";
    for (const field of ["error", "errorStage", "cleanup"]) delete worker[field];
    save(worker);
    let ownPane;
    let stage = "placement";
    try {
      if (placement.target.root && view.space) {
        // Record the attempt before creating anything; an ambiguous response
        // never triggers a fallback or a second launch elsewhere.
        const snapshot = await herdr.snapshot();
        parentPane(snapshot, selection);
        stage = restoreWorktree ? "worktree_open" : branch ? "worktree_create" : "space_create";
        const opened = branch || restoreWorktree
          ? await openWorktree(origin, { branch, base, restoreWorktree, label: view.label })
          : await openSpace(snapshot, origin, view.label);
        Object.assign(view, opened, { tab: opened.root.tab_id, pane: opened.root.pane_id });
      }
      if (!view.tab) throw new PlacementError("layout_changed", "The workflow's initial tab was not confirmed; no split created");
      const root = placement.target.root ? view.root : undefined;
      const cwd = view.checkout ?? origin.cwd;
      ownPane = root;
      stage = "layout_validate";
      const layout = await layoutFor(view);
      let snapshot = await herdr.snapshot();
      parentPane(snapshot, selection);
      const rect = (panes, id) => panes.find(p => p.pane_id === id)?.rect;
      let pane = root;
      let anchor;
      let owned;
      if (!root) {
        const { direction, ratio, target } = placement;
        if (view.overflow) {
          owned = anchorsFor(dbRows(), snapshot, origin, view);
          if (!allOwned(layout.panes, owned) || !allOwned(snapshot.panes.filter(p => p.tab_id === view.tab), owned)) {
            throw new PlacementError("layout_changed", "The Agents tab no longer contains only owned workers; no split created");
          }
        }
        anchor = target.parent ? origin.pane : workerAnchor(store.get(target.workerId).worker, snapshot, origin, view)?.pane_id;
        if ((!view.overflow && !usable(rect(layout.panes, origin.pane))) || !fits(rect(layout.panes, anchor), direction, ratio, peer)) {
          throw new PlacementError("layout_changed", "The planned Herdr split no longer fits or its worker pane moved");
        }
        stage = "pane_split";
        ({ pane } = await herdr.json(["pane", "split", "--pane", anchor, "--direction", direction, "--ratio", String(ratio), "--cwd", cwd, "--no-focus"], 8_000));
      }
      if (!pane?.pane_id || !pane.terminal_id || pane.terminal_id === origin.terminal
        || pane.workspace_id !== view.id || pane.tab_id !== view.tab) throw new Error("Herdr did not return a pane in the expected location");
      ownPane = pane;
      Object.assign(worker, { cwd, paneId: pane.pane_id, tabId: pane.tab_id, workspaceId: pane.workspace_id, terminalId: pane.terminal_id });
      if (view.worktree) worker.worktree = view.worktree;
      if (view.overflow && !view.space) worker.overflowTabId = view.tab;
      else delete worker.overflowTabId;
      if (view.space) worker.spaceId = view.id;
      else delete worker.spaceId;
      save(worker);
      stage = "layout_validate";
      const { panes } = root ? layout : await layoutFor(view);
      const required = [pane.pane_id, ...(anchor ? [anchor] : []), ...(!view.overflow ? [origin.pane] : [])];
      if (!required.every(id => usable(rect(panes, id))) || (peer && !fits(rect(panes, pane.pane_id), peer.direction, peer.ratio))
        || (root && (panes.length !== 1 || !emptyPane(snapshot, root)))
        || (owned && !allOwned(panes.filter(p => p.pane_id !== pane.pane_id), owned))) {
        throw new PlacementError("layout_changed", "The Herdr layout changed or the workflow no longer fits");
      }
      if (view.worktree) {
        stage = "worktree_binding";
        if (!root) snapshot = await herdr.snapshot();
        parentPane(snapshot, selection);
        const actual = snapshot.panes.find(p => p.terminal_id === pane.terminal_id && p.pane_id === pane.pane_id);
        const provenance = snapshot.workspaces.find(w => w.workspace_id === view.id)?.worktree;
        if (!emptyPane(snapshot, pane) || realDir(actual?.foreground_cwd ?? actual?.cwd) !== cwd
          || provenance?.is_linked_worktree !== true || provenance.repo_key !== view.worktree.repoKey || realDir(provenance.checkout_path) !== cwd) {
          throw new PlacementError("worktree_identity_changed", "The new worker pane is not idle in its worktree; no prompt sent");
        }
        if (branch && await gitCommit(cwd, "HEAD") !== view.worktree.commit) {
          throw new PlacementError("worktree_base_mismatch", "The checkout HEAD differs from the requested base; no prompt sent");
        }
      }
      stage = "pane_rename";
      await herdr.json(["pane", "rename", pane.pane_id, worker.name]);
      stage = "session_prepare";
      const dir = sessionDir(dirs.state, worker.id);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const { model, thinking } = worker.profile;
      stage = "agent_start";
      const { agent } = await herdr.json(["agent", "start", worker.name, "--kind", "pi", "--pane", pane.pane_id,
        "--timeout", String(START_MS), "--", "--session-dir", dir, ...(session ? ["--session", session] : ["--session-id", worker.id]),
        ...(model ? ["--model", model] : []), ...(thinking ? ["--thinking", thinking] : []),
        ...(worker.role === "handoff" ? [] : ["--tools", "read,grep,find,ls"])], START_MS + 4000);
      if (agent?.terminal_id !== worker.terminalId || agent.name !== worker.name || agent.agent !== "pi" || !matchingSession(agent, worker, dirs.state)) {
        throw new Error("Herdr did not confirm the agent owns its new terminal");
      }
      worker.status = STATES.has(agent.agent_status) ? agent.agent_status : "unknown";
      save(worker);
      stage = "prompt";
      if (brief) return await dispatch(worker, save, agent, promptFor(worker.role, brief, worker.worktree), true, parentSessionOf(snapshot, worker.parent));
      return true;
    } catch (error) {
      const code = error instanceof HerdrError ? error.apiCode : null;
      const uncertain = ["pane_split", "worktree_create", "worktree_open", "space_create", "agent_start"].includes(stage)
        && ((!code && !(error instanceof PlacementError)) || code?.endsWith("_transport_failed"));
      if (worker.status === "starting") worker.status = uncertain ? "launch_uncertain" : "launch_failed";
      worker.errorStage = stage;
      worker.error = diagnostic(error);
      if (stage === "prompt" && worker.request?.phase === "unverified") worker.error = worker.request.reason;
      if (ownPane && stage !== "prompt") {
        const canClose = !view.worktree && !uncertain && (stage !== "agent_start" || START_FAILURES.has(code));
        const fresh = ownPane === view.root ? view.fresh : false;
        worker.cleanup = (canClose && await cleanupEmptyPane(ownPane, { fresh })) || "pane_retained";
      }
      save(worker);
      return false;
    }
  }

  function checkCapacity(snapshot, parentTerminal, count) {
    const live = new Set(snapshot.panes.map(p => p.terminal_id));
    const tracked = new Set(dbRows().flatMap(({ worker }) => worker.parent?.terminalId === parentTerminal && live.has(worker.terminalId)
      ? [worker.terminalId] : []));
    if (tracked.size + count > MAX_WORKER_PANES) {
      throw new PlacementError("worker_limit", `Worker pane limit: ${tracked.size}/${MAX_WORKER_PANES} for this parent, need ${count}. Retire or inspect and close an unused worker; no new pane was created`);
    }
  }

  async function start(mode, text, options = {}) {
    if (!Object.hasOwn(workflows, mode)) throw new Error("Choose advisor, committee or handoff");
    if ((options.branch && !BRANCH.test(options.branch)) || (options.base && (!options.branch || !BRANCH.test(options.base)))) {
      throw new Error("Use --worktree <branch> [--base <ref>] with safe Git names (default base HEAD)");
    }
    const brief = briefText(text);
    if (options.model !== undefined && (typeof options.model !== "string" || !MODEL.test(options.model))) throw new Error("Specify a model as provider/model-id");
    const cfg = config();
    // Serialize capacity by terminal even if this parent changes tabs; still
    // protect geometry from two different parents in the same tab.
    return store.placeInTab(selection.tab, () => store.placeForParent(selection.terminal, () => startWorkflow(mode, brief, cfg, options)));
  }

  async function startWorkflow(mode, brief, cfg, options) {
    const snapshot = await herdr.snapshot();
    const target = workspace(snapshot, selection, options.cwd);
    checkCapacity(snapshot, target.terminal, workflows[mode].length);
    const workflowId = randomUUID();
    const workers = workflows[mode].map(role => {
      const id = randomUUID();
      return { id, workflowId, mode, role, name: `hg-${role}-${id.slice(0, 8)}`, cwd: target.cwd, createdAt: Date.now(),
        parent: { paneId: target.pane, terminalId: target.terminal, workspaceId: target.id, tabId: target.tab },
        ...(options.branch ? { branch: options.branch } : {}), ...(options.keep ? { keep: true } : {}), profile: { ...cfg.profiles[role], ...(options.model ? { model: options.model } : {}) }, status: "planned", request: null };
    });
    const run = async (view, plan) => {
      store.add(workers);
      // Choose one tab for the entire group; never fall back after any prompt.
      const started = [];
      for (const [index, { id }] of workers.entries()) {
        let placement = plan[index];
        if (placement.target.created !== undefined) placement = { ...placement, target: { workerId: workers[placement.target.created].id } };
        const next = plan[index + 1];
        const peer = next?.target.created === index ? next : undefined;
        started.push(await store.control(id, (worker, save) => launch(worker, save, target, { brief, branch: options.branch, base: options.base ?? "HEAD", view, placement, peer })));
      }
      return { ok: started.every(Boolean), workflowId, ...(await refresh(workers.map(w => store.get(w.id)))) };
    };
    return placeWorkflow(snapshot, target, workers.length, workflowId, run, { space: Boolean(options.branch || options.space) });
  }

  // Verified close of one accepted request. `refuse(reason, final, worker)`
  // reports a failed precondition: the parent path throws, the automatic path
  // records it and keeps the pane. Herdr has no atomic compare-and-close; the
  // lease prevents an Agents send racing this, and the report is saved first.
  async function release(worker, save, { by, refuse, guard }) {
    const request = worker.request;
    const latest = await herdr.snapshot();
    if (guard) guard(latest);
    const { worker: current, pane, agent, parentSession } = observe(worker, latest, dirs.state);
    if (!pane) return { gone: true, worker: current };
    if (!sameConversation(request.delivery.session, parentSession)) return refuse(parentSession ? "parent_session" : "parent_gone", Boolean(parentSession), current);
    if (pane.terminal_id === worker.parent.terminalId || pane.focused || pane.pane_id === latest.focused_pane_id) return refuse("pane_focused", false, current);
    if (!ready(agent) || !piSession(agent)) return refuse(agent ? "agent_busy" : "pi_exited", !agent, current);
    if (sequence(agent.state_change_seq) !== request.settledSeq || outcome(dirs.state, worker.id, request.proof)?.kind !== request.result.status) {
      return refuse("request_changed", true, current);
    }
    let closing = { ...current.request, retirement: { phase: "closing", by, at: Date.now() } };
    // Report and transcript are independent of a successful pane close. Do
    // not close if we cannot refresh the checkpoint before the side effect.
    try { save({ ...current, request: closing }, { requireReport: true }); }
    catch { return refuse("report_unavailable", false, current); }
    const finish = (phase, extra = {}) => {
      closing = { ...closing, retirement: { phase, by, at: Date.now() } };
      const value = { ...current, request: closing, ...extra };
      save(value);
      return publicWorker(value, { parentSession });
    };
    try { await herdr.json(["pane", "close", pane.pane_id]); }
    catch (error) { return { ok: false, changed: false, worker: finish("uncertain", { errorStage: "retire", error: diagnostic(error) }) }; }
    return { ok: true, changed: true, worker: finish("closed", { status: "closed" }) };
  }

  async function retire(worker, save, requestId, parentSession) {
    const request = worker.request;
    if (!request || request.id !== requestId) throw new Error("Request ID is not the worker's current request; no pane closed");
    const { delivery, retirement, result } = request;
    const allowedParent = live => worker.parent?.terminalId === scope && scope === selection.terminal
      && sameConversation(delivery?.session, selection.session) && sameConversation(delivery?.session, live);
    if (!allowedParent(parentSession)) throw new Error("Retire needs the original parent Pi conversation; no pane closed");
    if (delivery.phase !== "accepted") throw new Error("The result has not been accepted by the parent Pi; no pane closed");
    const shown = () => publicWorker(worker, { parentSession });
    if (retirement?.phase === "closed") return { ok: true, changed: false, worker: shown() };
    if (retirement) throw new Error("Retirement may already have been attempted; inspect the pane, do not retry");
    if (!request.reportPath || !RETIRABLE.has(result?.status) || !Number.isSafeInteger(request.settledSeq)) {
      throw new Error("No verified completion eligible for retire; inspect the report and use explicit dashboard close if appropriate");
    }
    // A deliberate release by the parent, never a reply to lifecycle state.
    const refuse = reason => {
      throw new Error(["parent_gone", "parent_session"].includes(reason) ? "Retire needs the original parent Pi conversation; no pane closed"
        : reason === "report_unavailable" ? "Could not save the worker report; no pane closed"
        : "The worker is not safely idle with the same request, Pi session and background pane; no pane closed");
    };
    const released = await release(worker, save, { by: "parent", refuse, guard: latest => parentPane(latest, selection) });
    return released.gone ? refuse("pane_gone") : released;
  }

  // Automatic retire: a workflow whose every result the original parent Pi
  // accepted, after a quiet period, with that conversation still live in the
  // parent terminal, an unfocused pane and a verified idle Pi. A refused check
  // keeps the pane: `skipped` is rechecked after a backoff, `stopped` is left
  // to a person. It is requested by the Pi inbox and every lifecycle pass.
  async function autoRetire(worker, save) {
    const info = groupDue(worker, dbRows().map(row => row.worker), config().autoRetireMs);
    if (!dueNow(info, worker)) return { ok: false, changed: false };
    const hold = (reason, final, current = worker) => {
      const request = { ...current.request, autoRetire: { dueAt: info.dueAt, checkedAt: Date.now(), [final ? "stopped" : "skipped"]: reason } };
      save({ ...current, request });
      return { ok: false, changed: false };
    };
    const released = await release(worker, save, { by: "auto", refuse: hold });
    if (!released.gone) return released;
    // Herdr already lost this pane: nothing is left to close or verify.
    const request = { ...released.worker.request, autoRetire: undefined, retirement: { phase: "closed", by: "auto", reason: "pane_gone", at: Date.now() } };
    save({ ...released.worker, request });
    return { ok: true, changed: false };
  }

  async function sweep() {
    const rows = dbRows();
    if (!rows.length) return;
    const { autoRetireMs } = config();
    const workers = rows.map(row => row.worker);
    for (const [index, row] of rows.entries()) {
      if (row.token || !dueNow(groupDue(workers[index], workers, autoRetireMs), workers[index])) continue;
      try { await store.control(row.id, autoRetire); }
      catch { /* A dispatch or dashboard operation holds this worker; the next pass rechecks. */ }
    }
  }

  async function run(command, ref, value, options = {}) {
    const row = resolve(ref);
    if (command === "close" && !options.yes) throw new Error("Closing terminates the owned pane and its process; use close <id> yes to confirm");
    const text = command === "send" ? briefText(value) : null;
    return store.control(row.id, async (worker, save) => {
      const snapshot = await herdr.snapshot();
      if (scope) parentPane(snapshot, selection);
      const { worker: current, pane, agent, parentSession } = observe(worker, snapshot, dirs.state);
      save(current);
      const shown = () => publicWorker(current, { parentSession });
      if (command === "retire") return retire(current, save, value, parentSession);
      if (command === "restore") {
        const ownParent = worker.parent?.terminalId;
        const restore = async () => {
          const latest = await herdr.snapshot();
          if (latest.panes.some(p => p.terminal_id === worker.terminalId)
            || latest.agents.some(a => a.name === worker.name || (a.agent_session && matchingSession(a, worker, dirs.state)))) {
            throw new Error("An old terminal or this conversation is still live; close or inspect it first");
          }
          const target = workspace(latest, selection, worker.cwd);
          checkCapacity(latest, ownParent, 1);
          const session = savedSession(dirs.state, worker.id);
          const restoreWorktree = worker.worktree ?? (worker.branch ? { path: target.cwd, branch: worker.branch } : undefined);
          const originalParent = ownParent === target.terminal;
          if (worker.spaceId && !restoreWorktree && !originalParent) throw new Error("Open the dashboard from the original parent to restore its Agents Space worker");
          return placeWorkflow(latest, target, 1, worker.id, async (view, [placement]) => {
            if (current.request?.retirement) {
              try { writeReport(dirs.state, current); }
              catch { throw new Error("Could not preserve the retired request report; no pane created"); }
              current.lastRequestId = current.request.id;
              current.request = null;
            }
            const ok = await launch(current, save, target, { session, view, placement, restoreWorktree });
            return { ok, worker: publicWorker(current, { parentSession }) };
          }, { allowOverflow: originalParent, space: Boolean(worker.spaceId || restoreWorktree) });
        };
        return store.placeInTab(selection.tab, () => store.placeForParent(ownParent, restore));
      }
      if (!agent || !pane) throw new Error("Owned agent is not live in its recorded terminal; no input sent");
      if (command === "send") {
        const ok = await dispatch(current, save, agent, promptFor(worker.role, text, worker.worktree), options.replace, parentSession);
        return { ok, worker: shown() };
      }
      else if (command === "read") return { worker: shown(), text: plain(await herdr.text(["agent", "read", worker.name, "--source", "visible"])) };
      else if (command === "focus") await herdr.json(["agent", "focus", worker.name]);
      else if (command === "keys" || command === "interrupt") {
        const keys = command === "interrupt" ? ["esc"] : value;
        if (!Array.isArray(keys) || !keys.length || keys.length > 16 || keys.some(key => !/^[a-zA-Z0-9][a-zA-Z0-9+_-]{0,31}$/.test(key))) throw new Error("Specify up to 16 Herdr key names");
        await herdr.json(["agent", "send-keys", worker.name, ...keys]);
        if (command === "interrupt" && current.request && PENDING.has(current.request.phase)) {
          current.request.interruptRequested = true;
          save(current);
        }
      } else if (command === "close") {
        // Herdr has no compare-and-close API. Only perform this explicit,
        // confirmed operation after resolving the currently owned pane above.
        checkpointProgress(current);
        save(current);
        await herdr.json(["pane", "close", pane.pane_id]);
        current.status = "closed";
        current.request = observeRequest(current, "closed", null, dirs.state);
        save(current);
      } else throw new Error("Unknown control command");
      return { ok: true, worker: shown() };
    });
  }

  async function settle(children) {
    if (!children.some(row => !row.token)) return;
    const watch = children.map(row => row.id);
    // A fresh row each pass: the revision advances whenever an observation sticks.
    const pass = async () => {
      const snapshot = await herdr.snapshot();
      let waiting = 0;
      for (const id of watch) {
        const row = store.get(id);
        if (row.token) continue;
        const { worker } = observe(row.worker, snapshot, dirs.state);
        store.observe(row, worker);
        if (unsettled(worker.request)) waiting++;
      }
      return waiting;
    };
    let waiting = await pass();
    // Herdr starts hooks on background threads, so this bounded wait never
    // blocks Herdr. The last pass lies beyond the grace window.
    for (const pause of SETTLE_RETRY_MS) {
      if (!waiting) return;
      await delay(pause);
      waiting = await pass();
    }
  }

  async function reconcile(raw) {
    const data = raw?.data ?? raw;
    const rows = dbRows();
    const ids = [data?.pane_id, data?.previous_pane_id, data?.pane?.pane_id].filter(x => typeof x === "string");
    const matchesPane = (pane, terminal) => ids.includes(pane) || (terminal && data?.pane?.terminal_id === terminal);
    await settle(data ? rows.filter(({ worker }) => matchesPane(worker.paneId, worker.terminalId)) : rows);
    // Any pane's event may be the first after a quiet period ended.
    await sweep();
  }

  return { status: ref => refresh(ref ? [resolve(ref)] : undefined), start, run, report, reconcile };
}
