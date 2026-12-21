// The team core's tables (herdgate-teams 02 §2), added beside `workers` in the same registry.
// Additive only: every table is `CREATE TABLE IF NOT EXISTS`, `user_version` stays 1, and no
// existing key of `workers.body` changes meaning. Each accessor is one short statement (or one
// transaction) on the registry's own handle, so a caller can run it inside a larger transaction.
import { createHash, randomBytes, randomUUID } from "node:crypto";

export const SCHEMA = `
  CREATE TABLE IF NOT EXISTS turns (
    id TEXT PRIMARY KEY, member TEXT NOT NULL, seq INTEGER NOT NULL, cause TEXT NOT NULL,
    cause_msgs TEXT NOT NULL DEFAULT '[]', label TEXT, state TEXT NOT NULL, outcome TEXT,
    proof TEXT, reply_ref TEXT, gate TEXT, delivery TEXT, snapshot TEXT,
    started_at INTEGER, ended_at INTEGER, worker_rev INTEGER NOT NULL DEFAULT 0,
    UNIQUE (member, seq)
  );
  CREATE TABLE IF NOT EXISTS messages (
    msg_id TEXT PRIMARY KEY, chain TEXT NOT NULL, hop INTEGER NOT NULL DEFAULT 0,
    from_member TEXT NOT NULL, to_member TEXT NOT NULL, kind TEXT NOT NULL, body_ref TEXT,
    state TEXT NOT NULL DEFAULT 'queued', deadline INTEGER, cause_turn TEXT, priority INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS messages_to ON messages(to_member, state);
  CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY, action TEXT NOT NULL, action_hash TEXT NOT NULL, requested_by TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending', code_hash TEXT, decided_by TEXT, decided_via TEXT,
    created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, decided_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS confirm_failures (at INTEGER NOT NULL, by_member TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, subject TEXT NOT NULL, epoch TEXT NOT NULL DEFAULT '',
    payload TEXT, created_at INTEGER NOT NULL, lease_holder TEXT, lease_until INTEGER,
    attempts INTEGER NOT NULL DEFAULT 0, handled_at INTEGER, result TEXT, error TEXT,
    UNIQUE (kind, subject, epoch)
  );
  CREATE INDEX IF NOT EXISTS events_open ON events(kind) WHERE handled_at IS NULL;
  CREATE TABLE IF NOT EXISTS artifacts (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, ref TEXT NOT NULL, member TEXT,
    retain_until INTEGER, keep INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
    UNIQUE (kind, ref)
  );
  CREATE TABLE IF NOT EXISTS locks (name TEXT PRIMARY KEY, holder TEXT NOT NULL, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL, evidence TEXT NOT NULL, scope TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending', team TEXT, source_member TEXT, source_turn TEXT, approved_by TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS team_decisions (
    id TEXT PRIMARY KEY, team TEXT NOT NULL, text TEXT NOT NULL, by_member TEXT NOT NULL, source TEXT, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS approver_grants (
    id INTEGER PRIMARY KEY AUTOINCREMENT, pid INTEGER NOT NULL, start_time TEXT NOT NULL, comm TEXT,
    granted_at INTEGER NOT NULL, until INTEGER NOT NULL, revoked_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS member_processes (
    member TEXT PRIMARY KEY, role TEXT NOT NULL, pid INTEGER, start_time TEXT, shell_pid INTEGER, shell_start TEXT,
    session TEXT, terminal TEXT, token_hash TEXT, recorded_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS team_members (
    member TEXT PRIMARY KEY, role TEXT NOT NULL, team TEXT NOT NULL, owner TEXT, name TEXT,
    scope TEXT NOT NULL DEFAULT '[]', contracts TEXT NOT NULL DEFAULT '[]', paused INTEGER NOT NULL DEFAULT 0,
    unlabeled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS charters (
    id TEXT PRIMARY KEY, team TEXT NOT NULL, body TEXT NOT NULL, text TEXT, hash TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'active',
    by_member TEXT, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS charters_team ON charters(team, state);
  CREATE TABLE IF NOT EXISTS team_tasks (
    lead TEXT NOT NULL, task TEXT NOT NULL, member TEXT, state TEXT NOT NULL, scope TEXT NOT NULL DEFAULT '[]',
    contracts TEXT NOT NULL DEFAULT '[]', test TEXT, after TEXT NOT NULL DEFAULT '[]', inputs TEXT NOT NULL DEFAULT '[]', brief TEXT, start TEXT, branch TEXT,
    gate TEXT, gate_fails INTEGER NOT NULL DEFAULT 0, merged TEXT, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (lead, task)
  );
  CREATE TABLE IF NOT EXISTS memory_stores (
    store TEXT PRIMARY KEY, hash TEXT NOT NULL, body TEXT NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS memory_packs (
    id TEXT PRIMARY KEY, member TEXT NOT NULL, hash TEXT NOT NULL, path TEXT, chars INTEGER NOT NULL, tokens INTEGER NOT NULL,
    base TEXT, sections TEXT NOT NULL, quarantined TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS session_handoffs (
    id TEXT PRIMARY KEY, member TEXT NOT NULL, generation INTEGER NOT NULL, state TEXT NOT NULL, trigger TEXT,
    started_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, interrupted_at INTEGER, fill_asked_at INTEGER, next_steps TEXT, filled_at INTEGER,
    package_path TEXT, package_hash TEXT, launched_at INTEGER, prompt_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0, proven_at INTEGER, note TEXT
  );
  CREATE INDEX IF NOT EXISTS session_handoffs_member ON session_handoffs(member, state);
  CREATE TABLE IF NOT EXISTS member_generations (
    member TEXT NOT NULL, generation INTEGER NOT NULL, kind TEXT NOT NULL, session TEXT, transcript TEXT, package_hash TEXT,
    started_at INTEGER NOT NULL, ended_at INTEGER, PRIMARY KEY (member, generation)
  );
  CREATE TABLE IF NOT EXISTS member_usage (
    member TEXT PRIMARY KEY, tokens INTEGER NOT NULL DEFAULT 0, carried INTEGER NOT NULL DEFAULT 0, estimated INTEGER NOT NULL DEFAULT 0, source TEXT, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS team_config (
    id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL, hash TEXT NOT NULL, approved_by TEXT, approved_at INTEGER NOT NULL
  );
`;

// Columns added to a table an earlier build of this branch created: checked by name, added once.
const COLUMNS = {
  team_members: [["state", "TEXT NOT NULL DEFAULT 'active'"], ["repo", "TEXT"], ["branch", "TEXT"], ["task", "TEXT"], ["retired_at", "INTEGER"],
    // part (c): a relaunched Lead names its successor; a member's state moves active → gone | orphaned → active | retired.
    ["successor", "TEXT"], ["state_at", "INTEGER"],
    // step 4: the member's session generation (04 §5), moved on by each proven handoff.
    ["generation", "INTEGER NOT NULL DEFAULT 0"],
    // step 5: a Supervisor's Lead quota (--quota) and the owner's goal it was started with.
    ["quota", "INTEGER"], ["goal", "TEXT"]],
  // part (c), 04 §6–§7: a lesson's resolved evidence (blob id and line hash), confidence, and who contradicted it.
  lessons: [["proof", "TEXT"], ["confidence", "REAL"], ["triaged_by", "TEXT"], ["contradicted", "TEXT"], ["note", "TEXT"]],
  // step 3: a confirmation code's lifetime (its hash is code_hash, bound to the action hash).
  approvals: [["code_expires_at", "INTEGER"], ["result", "TEXT"]],
  messages: [["body", "TEXT"], ["meta", "TEXT"], ["sent_at", "INTEGER"], ["due_at", "INTEGER"], ["blocking_until", "INTEGER"], ["answer_to", "TEXT"]],
  // 03 §4.2 (brief inputs): the files a Lead names for its Peer to read first; code lists them in the brief.
  team_tasks: [["inputs", "TEXT NOT NULL DEFAULT '[]'"]],
};

export function ensureTables(db) {
  db.exec(SCHEMA);
  for (const [table, columns] of Object.entries(COLUMNS)) {
    const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name));
    for (const [name, type] of columns) if (!have.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  }
}

const json = value => value === undefined || value === null ? null : JSON.stringify(value);
const parse = text => text === null || text === undefined ? null : JSON.parse(text);
const sha256 = text => createHash("sha256").update(text).digest("hex");
// A stable JSON form (keys sorted at every depth), so the same action always pins the same hash.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value ?? null);
}

// ---- turns: one row per worker turn, dual-written from the legacy `request` (03 §3.1) ----

const LABELS = ["CANDIDATE", "FINDINGS", "QUESTION", "BLOCKED", "DEPENDENCY_REQUEST", "REOPEN_REQUEST"];
const LABEL = new RegExp(`^[\\s*_#>\`]*(${LABELS.join("|")})\\b`);
const OPEN = new Set(["dispatching", "submitted", "working", "blocked", "settled", "response_observed"]);

/** The label a reply starts with (03 §3.1), or `null` for an unlabelled one. */
export function labelOf(text) {
  return typeof text === "string" ? LABEL.exec(text)?.[1] ?? null : null;
}

/** The `turns` row the legacy `worker.request` describes, or `null` without a request. Pure. */
export function turnOf(worker) {
  const request = worker?.request;
  if (!request?.id || !worker.id) return null;
  const result = request.result ?? request.delivery?.result ?? null;
  const status = result?.status;
  const state = status === "reply" || status === "response_limit" ? "settled"
    : status === "interrupted" || status === "provider_error" ? status
    : status === "dispatch_rejected" || request.phase === "rejected" ? "rejected"
    : status ? "uncertain"
    : request.phase === "unverified" ? "uncertain"
    : OPEN.has(request.phase) ? "open" : "uncertain";
  const cause = request.retry?.phase === "attempt" ? "retry" : request.source === "pane" ? "owner" : "assign";
  const { text: _text, ...proof } = request.proof ?? {};
  // A turn the Bus started carries the envelopes code wrote into its prompt (03 §3.2); `syncTurn`
  // keeps only the ids of messages really addressed to this member, so a forged envelope names none.
  const causeMsgs = envelopeIds(request.brief);
  return {
    id: request.id, member: worker.id, cause, causeMsgs, state, outcome: status ?? null,
    label: state === "settled" ? labelOf(result?.reply) : null,
    proof: request.proof ? proof : null, replyRef: request.reportPath ?? null,
    delivery: request.delivery ? { phase: request.delivery.phase, outcome: request.delivery.outcome ?? null } : null,
    snapshot: request.snapshot ?? null, startedAt: request.startedAt ?? null, endedAt: state === "open" ? null : request.at ?? null,
  };
}

/** The message ids of the Bus envelopes in a prompt, in order, each once. */
export const ENVELOPE_MARK = /\[herdgate msg ([0-9a-f]{12}) /g;
export function envelopeIds(text) {
  if (typeof text !== "string") return [];
  return [...new Set([...text.matchAll(ENVELOPE_MARK)].map(match => match[1]))];
}

// The cause of a turn the Bus started, from the messages its prompt delivered: one question,
// answer, steer or assign is that cause; several messages are a batch.
const SINGLE_CAUSES = new Set(["question", "answer", "steer", "assign"]);
function busCause(db, turn) {
  if (!turn.causeMsgs.length) return turn;
  const rows = db.prepare(`SELECT msg_id, kind FROM messages WHERE to_member = ? AND msg_id IN (${turn.causeMsgs.map(() => "?").join(",")})`)
    .all(turn.member, ...turn.causeMsgs);
  const known = new Map(rows.map(row => [row.msg_id, row.kind]));
  const causeMsgs = turn.causeMsgs.filter(id => known.has(id));
  if (!causeMsgs.length) return { ...turn, causeMsgs };
  const kind = causeMsgs.length === 1 ? known.get(causeMsgs[0]) : null;
  return { ...turn, causeMsgs, cause: SINGLE_CAUSES.has(kind) ? kind : "batch" };
}

/** Upsert the turn of a worker body at revision `rev`; an older revision never overwrites a newer one. */
export function syncTurn(db, worker, rev) {
  const base = turnOf(worker);
  if (!base) return false;
  const turn = busCause(db, base);
  const { changes } = db.prepare(`INSERT INTO turns (id, member, seq, cause, cause_msgs, label, state, outcome, proof, reply_ref, delivery, snapshot, started_at, ended_at, worker_rev)
    VALUES (?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM turns WHERE member = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET cause = excluded.cause, cause_msgs = excluded.cause_msgs, label = excluded.label, state = excluded.state, outcome = excluded.outcome, proof = excluded.proof,
      reply_ref = excluded.reply_ref, delivery = excluded.delivery, snapshot = excluded.snapshot, ended_at = excluded.ended_at,
      worker_rev = excluded.worker_rev
    WHERE excluded.worker_rev >= turns.worker_rev AND turns.member = excluded.member`)
    .run(turn.id, turn.member, turn.member, turn.cause, json(turn.causeMsgs), turn.label, turn.state, turn.outcome, json(turn.proof),
      turn.replyRef, json(turn.delivery), json(turn.snapshot), turn.startedAt, turn.endedAt, rev);
  return changes > 0;
}

const decodeTurn = row => row && ({ id: row.id, member: row.member, seq: row.seq, cause: row.cause, causeMsgs: parse(row.cause_msgs),
  label: row.label, state: row.state, outcome: row.outcome, proof: parse(row.proof), replyRef: row.reply_ref, gate: parse(row.gate),
  delivery: parse(row.delivery), snapshot: parse(row.snapshot), startedAt: row.started_at, endedAt: row.ended_at });

export function getTurn(db, id) { return decodeTurn(db.prepare("SELECT * FROM turns WHERE id = ?").get(id)); }
export function turnsOf(db, member) { return db.prepare("SELECT * FROM turns WHERE member = ? ORDER BY seq").all(member).map(decodeTurn); }

// ---- messages: the outbox (02 §2.1). A `sent` message is never sent again. ----

const MESSAGE_STATES = ["queued", "sent", "proven", "answered", "rejected", "expired", "superseded", "cancelled", "delivered_unproven"];
const TERMINAL = ["rejected", "expired", "superseded", "cancelled", "delivered_unproven", "answered"];
// An expired question keeps its recipient (03 §3.3): an answer that comes late still answers it.
const MOVES = { queued: ["sent", "rejected", "expired", "cancelled"], sent: ["proven", "delivered_unproven", "expired", "cancelled"],
  proven: ["answered", "expired", "superseded", "cancelled"], expired: ["superseded", "answered"] };
// `result`: a finished turn routed by its label to the member's owner (03 §3.1); written by code only.
export const MESSAGE_KINDS = ["assign", "steer", "control", "question", "answer", "inform", "decision", "alert", "result"];

export function putMessage(db, { msgId = randomUUID(), chain, hop = 0, from, to, kind, bodyRef = null, deadline = null, causeTurn = null, priority = 0,
  body = null, meta = null, dueAt = null, answerTo = null, state = "queued", now = Date.now() }) {
  if (!MESSAGE_KINDS.includes(kind)) throw new Error(`Unknown message kind ${kind}`);
  if (!from || !to) throw new Error("A message needs a sender and a receiver");
  // A message is born queued, or already refused (`rejected`: the sender learns why at once, 03 §3.4).
  if (state !== "queued" && state !== "rejected") throw new Error("A message starts queued or rejected");
  db.prepare(`INSERT INTO messages (msg_id, chain, hop, from_member, to_member, kind, body_ref, state, deadline, cause_turn, priority, created_at, updated_at,
    body, meta, due_at, answer_to)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(msgId, chain ?? msgId, hop, from, to, kind, bodyRef, state, deadline, causeTurn, priority, now, now,
    body, json(meta), dueAt, answerTo);
  return msgId;
}

export const decodeMessage = row => row && ({ msgId: row.msg_id, chain: row.chain, hop: row.hop, from: row.from_member, to: row.to_member, kind: row.kind,
  bodyRef: row.body_ref, state: row.state, deadline: row.deadline, causeTurn: row.cause_turn, priority: row.priority, createdAt: row.created_at, updatedAt: row.updated_at,
  body: row.body ?? null, meta: parse(row.meta ?? null) ?? {}, sentAt: row.sent_at ?? null, dueAt: row.due_at ?? null, blockingUntil: row.blocking_until ?? null,
  answerTo: row.answer_to ?? null });
export function getMessage(db, msgId) { return decodeMessage(db.prepare("SELECT * FROM messages WHERE msg_id = ?").get(msgId)); }

/** Compare-and-set one state move along 02 §2.1; `false` when the row is no longer in `from`. */
export function moveMessage(db, msgId, from, to, now = Date.now()) {
  if (!MESSAGE_STATES.includes(to) || !(MOVES[from] ?? []).includes(to)) throw new Error(`A message cannot move from ${from} to ${to}`);
  return db.prepare("UPDATE messages SET state = ?, updated_at = ? WHERE msg_id = ? AND state = ?").run(to, now, msgId, from).changes > 0;
}
export const terminalMessage = state => TERMINAL.includes(state);

// ---- approvals: pinned to the hash of the action; a changed action voids the approval (02 §3) ----

export const APPROVAL_TTL_MS = 24 * 60 * 60_000;

export function requestApproval(db, { action, requestedBy, code = null, now = Date.now(), ttlMs = APPROVAL_TTL_MS }) {
  if (!requestedBy) throw new Error("An approval needs the identity that requested it");
  const id = randomUUID();
  const text = canonical(action);
  db.prepare(`INSERT INTO approvals (id, action, action_hash, requested_by, state, code_hash, created_at, expires_at)
    VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)`).run(id, text, sha256(text), requestedBy, code === null ? null : sha256(code), now, now + ttlMs);
  return id;
}

const decodeApproval = row => row && ({ id: row.id, action: parse(row.action), actionHash: row.action_hash, requestedBy: row.requested_by, state: row.state,
  codeHash: row.code_hash, decidedBy: row.decided_by, decidedVia: row.decided_via, createdAt: row.created_at, expiresAt: row.expires_at, decidedAt: row.decided_at });
export function getApproval(db, id) { return decodeApproval(db.prepare("SELECT * FROM approvals WHERE id = ?").get(id)); }

/** `approved` only for the very action that was pinned, before it expires; returns the state it ended in. */
export function decideApproval(db, id, { approve, action, by, via, now = Date.now() }) {
  const row = getApproval(db, id);
  if (!row) throw new Error("Unknown approval");
  if (row.state !== "pending") return row.state;
  if (row.expiresAt <= now) {
    db.prepare("UPDATE approvals SET state = 'expired', decided_at = ? WHERE id = ? AND state = 'pending'").run(now, id);
    return "expired";
  }
  if (approve && sha256(canonical(action)) !== row.actionHash) throw new Error("The action changed since it was requested; this approval does not cover it");
  const state = approve ? "approved" : "rejected";
  const { changes } = db.prepare("UPDATE approvals SET state = ?, decided_by = ?, decided_via = ?, decided_at = ? WHERE id = ? AND state = 'pending'")
    .run(state, by, via, now, id);
  return changes ? state : getApproval(db, id).state;
}

/** An approval requested with its own code (stored hashed): whether `code` is it. */
export function codeMatches(db, id, code) {
  const row = getApproval(db, id);
  return Boolean(row?.codeHash && typeof code === "string" && sha256(code) === row.codeHash);
}

// ---- the confirmation code (02 §3, channel 3): shown only on the owner's channel, typed back with /herd confirm ----

export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I: read off a screen, typed by hand
export const CODE_TTL_MS = 10 * 60_000;
const normalCode = code => String(code ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
// Bound to the action it confirms: a code for one approval never matches another's hash.
const codeHash = (code, actionHash) => sha256(`${normalCode(code)}:${actionHash}`);

/** Mark every pending approval past its time `expired` (24 h by default); how many. */
export function expireApprovals(db, now = Date.now()) {
  return db.prepare("UPDATE approvals SET state = 'expired', decided_at = ? WHERE state = 'pending' AND expires_at <= ?").run(now, now).changes;
}

/**
 * A fresh one-time 6-character code for a pending approval; only its hash (with the action's) is kept,
 * and a new code replaces the previous one. The caller is the owner's channel: the code is never
 * written to the registry, a log or an agent's pane.
 */
export function issueCode(db, id, { now = Date.now(), ttlMs = CODE_TTL_MS, random = randomBytes } = {}) {
  expireApprovals(db, now);
  const row = getApproval(db, id);
  if (!row) throw new Error("Unknown approval");
  if (row.state !== "pending") throw new Error(`Approval ${id} is ${row.state}`);
  const bytes = random(6);
  const code = [...bytes].map(b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  const expiresAt = Math.min(row.expiresAt, now + ttlMs);
  db.prepare("UPDATE approvals SET code_hash = ?, code_expires_at = ? WHERE id = ? AND state = 'pending'").run(codeHash(code, row.actionHash), expiresAt, id);
  return { id, code, expiresAt };
}

/** The pending approval a code confirms (its hash checked against each pending action's), or `null`. */
export function approvalByCode(db, code, now = Date.now()) {
  const typed = normalCode(code);
  if (!/^[A-Z0-9]{6}$/.test(typed)) return null;
  expireApprovals(db, now);
  const rows = db.prepare("SELECT id, action_hash, code_hash FROM approvals WHERE state = 'pending' AND code_hash IS NOT NULL AND code_expires_at > ?").all(now);
  const hit = rows.find(row => row.code_hash === codeHash(typed, row.action_hash));
  return hit ? getApproval(db, hit.id) : null;
}

/** A code is used once: cleared when it confirms, whatever the action then does. */
export function consumeCode(db, id) { db.prepare("UPDATE approvals SET code_hash = NULL, code_expires_at = NULL WHERE id = ?").run(id); }

/** Wrong codes are counted; past `max` in the last hour, every confirmation by code is refused for that hour. */
export const CONFIRM_FAILURES_MAX = 5;
export function confirmLocked(db, now = Date.now(), max = CONFIRM_FAILURES_MAX) {
  db.prepare("DELETE FROM confirm_failures WHERE at <= ?").run(now - 3_600_000);
  return db.prepare("SELECT COUNT(*) AS n FROM confirm_failures WHERE at > ?").get(now - 3_600_000).n >= max;
}
export function recordConfirmFailure(db, by, now = Date.now()) { db.prepare("INSERT INTO confirm_failures (at, by_member) VALUES (?, ?)").run(now, String(by)); }

/** The approvals for the owner's channel: pending ones (and, with `all`, the latest decided), newest first. No code, ever. */
export function listApprovals(db, { all = false, now = Date.now(), limit = 50 } = {}) {
  expireApprovals(db, now);
  const rows = all ? db.prepare("SELECT id FROM approvals ORDER BY created_at DESC LIMIT ?").all(limit)
    : db.prepare("SELECT id FROM approvals WHERE state = 'pending' ORDER BY created_at DESC").all();
  return rows.map(row => {
    const a = getApproval(db, row.id);
    const raw = db.prepare("SELECT code_expires_at, result FROM approvals WHERE id = ?").get(row.id);
    return { ...a, codeHash: undefined, codeActive: Boolean(a.codeHash && raw.code_expires_at > now), codeExpiresAt: a.codeHash ? raw.code_expires_at : null, result: raw.result ? parse(raw.result) : null };
  });
}
export function recordApprovalResult(db, id, result) {
  db.prepare("UPDATE approvals SET result = ? WHERE id = ?").run(JSON.stringify(result), id);
}

export function markExecuted(db, id, now = Date.now()) {
  return db.prepare("UPDATE approvals SET state = 'executed', decided_at = COALESCE(decided_at, ?) WHERE id = ? AND state = 'approved'").run(now, id).changes > 0;
}

// ---- events: idempotent on (kind, subject, epoch), taken by lease (02 §5, M7) ----

/** `true` when this call created the event; a second scanner raising the same one gets `false`. */
export function raiseEvent(db, { kind, subject, epoch = "", payload = null, now = Date.now() }) {
  return db.prepare("INSERT OR IGNORE INTO events (kind, subject, epoch, payload, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(kind, subject, String(epoch), json(payload), now).changes > 0;
}

const decodeEvent = row => row && ({ id: row.id, kind: row.kind, subject: row.subject, epoch: row.epoch, payload: parse(row.payload), createdAt: row.created_at,
  leaseHolder: row.lease_holder, leaseUntil: row.lease_until, attempts: row.attempts, handledAt: row.handled_at, result: parse(row.result), error: row.error });
export const decodeEventRow = decodeEvent;
export function getEvent(db, id) { return decodeEvent(db.prepare("SELECT * FROM events WHERE id = ?").get(id)); }

/** Lease the oldest open event of `kinds` whose lease is free or lapsed; one statement, so two runners never share one. */
export function leaseEvent(db, { holder, kinds, leaseMs = 60_000, now = Date.now() }) {
  if (!holder || !kinds?.length) throw new Error("A lease needs a holder and the kinds it handles");
  const row = db.prepare(`UPDATE events SET lease_holder = ?, lease_until = ?, attempts = attempts + 1
    WHERE id = (SELECT id FROM events WHERE handled_at IS NULL AND kind IN (${kinds.map(() => "?").join(",")})
      AND (lease_until IS NULL OR lease_until <= ?) ORDER BY id LIMIT 1)
    AND handled_at IS NULL AND (lease_until IS NULL OR lease_until <= ?) RETURNING *`)
    .get(holder, now + leaseMs, ...kinds, now, now);
  return decodeEvent(row) ?? null;
}

/** Record the outcome of a leased event; only its current holder can. */
export function finishEvent(db, id, holder, { result = null, error = null, now = Date.now() } = {}) {
  return db.prepare(`UPDATE events SET handled_at = ?, result = ?, error = ?, lease_holder = NULL, lease_until = NULL
    WHERE id = ? AND lease_holder = ? AND handled_at IS NULL`).run(now, json(result), error, id, holder).changes > 0;
}

/** Give a leased event back after a failed attempt, so another run takes it after `retryMs`. */
export function releaseEvent(db, id, holder, { error = null, retryMs = 0, now = Date.now() } = {}) {
  return db.prepare("UPDATE events SET lease_holder = NULL, lease_until = ?, error = ? WHERE id = ? AND lease_holder = ? AND handled_at IS NULL")
    .run(retryMs ? now + retryMs : null, error, id, holder).changes > 0;
}

// ---- artifacts: what garbage collection may ever touch (02 §8) ----

export const ARTIFACT_KINDS = ["worktree", "branch", "remote_branch", "snap_ref", "patch", "cache", "report"];

export function recordArtifact(db, { kind, ref, member = null, retainUntil = null, keep = false, now = Date.now() }) {
  if (!ARTIFACT_KINDS.includes(kind)) throw new Error(`Unknown artifact kind ${kind}`);
  const id = randomUUID();
  db.prepare(`INSERT INTO artifacts (id, kind, ref, member, retain_until, keep, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(kind, ref) DO UPDATE SET member = excluded.member, retain_until = excluded.retain_until, keep = MAX(artifacts.keep, excluded.keep)`)
    .run(id, kind, ref, member, retainUntil, keep ? 1 : 0, now);
  return db.prepare("SELECT id FROM artifacts WHERE kind = ? AND ref = ?").get(kind, ref).id;
}

const decodeArtifact = row => ({ id: row.id, kind: row.kind, ref: row.ref, member: row.member, retainUntil: row.retain_until, keep: row.keep === 1, createdAt: row.created_at });
export function artifactsOf(db, member) { return db.prepare("SELECT * FROM artifacts WHERE member = ? ORDER BY created_at, ref").all(member).map(decodeArtifact); }
/** Artifacts past their retention and not kept: the only candidates collection may remove. */
export function expiredArtifacts(db, now = Date.now()) {
  return db.prepare("SELECT * FROM artifacts WHERE keep = 0 AND retain_until IS NOT NULL AND retain_until <= ? ORDER BY retain_until").all(now).map(decodeArtifact);
}

// ---- locks: named, expiring, re-entrant for the same holder ----

/** Whether a process exists: signal 0 only; `EPERM` is a process that is not ours to signal, which still exists. */
export function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error?.code === "EPERM"; }
}

/** A holder written `kind:pid:…` is a process. One that is gone protects nothing, whatever its expiry says (found live on 2026-12-21: a killed watcher's lock kept its successor out for eleven minutes). */
const holderGone = (holder, alive) => { const pid = /^[a-z-]+:(\d+):/.exec(holder)?.[1]; return pid !== undefined && !alive(Number(pid)); };

export function takeLock(db, name, holder, { ttlMs = 60_000, now = Date.now(), alive = pidAlive } = {}) {
  lockHolder(db, name, now, alive); // a gone holder's row goes first, so the conflict below is only a live one's
  return db.prepare(`INSERT INTO locks (name, holder, expires) VALUES (?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET holder = excluded.holder, expires = excluded.expires
    WHERE locks.expires <= ? OR locks.holder = excluded.holder`).run(name, holder, now + ttlMs, now).changes > 0;
}
export function releaseLock(db, name, holder) { return db.prepare("DELETE FROM locks WHERE name = ? AND holder = ?").run(name, holder).changes > 0; }
/** The live holder of `name` at `now`, or null: none, expired, or a process that is gone (its row is removed then). */
export function lockHolder(db, name, now = Date.now(), alive = pidAlive) {
  const row = db.prepare("SELECT holder FROM locks WHERE name = ? AND expires > ?").get(name, now);
  if (!row) return null;
  if (!holderGone(row.holder, alive)) return row.holder;
  db.prepare("DELETE FROM locks WHERE name = ? AND holder = ?").run(name, row.holder);
  return null;
}

// ---- memory (04): lessons, team decisions, Lead notes. Over the cap is refused, never cut. ----

export const LESSON_MAX = 400;
export const NOTE_MAX = 3_000;
const LESSON_KINDS = ["W", "B", "O"];
const LESSON_SCOPES = ["task", "team", "project"];
// pending (the Lead triages it) → team (T) | proposed (P1, waiting for the owner) → promoted (P1) | retired; quarantined: its evidence no longer holds.
export const LESSON_STATES = ["pending", "team", "proposed", "promoted", "retired", "quarantined"];

export function proposeLesson(db, { kind, text, evidence, scope, team = null, sourceMember = null, sourceTurn = null, proof = null, confidence = null, now = Date.now() }) {
  if (!LESSON_KINDS.includes(kind)) throw new Error("A lesson is W, B or O");
  if (!LESSON_SCOPES.includes(scope)) throw new Error("A lesson's scope is task, team or project");
  if (typeof text !== "string" || !text.trim() || text.length > LESSON_MAX) throw new Error(`A lesson is 1-${LESSON_MAX} characters`);
  if (typeof evidence !== "string" || !evidence.trim()) throw new Error("A lesson needs evidence (file:line, commit or turn)");
  const id = randomUUID();
  db.prepare(`INSERT INTO lessons (id, kind, text, evidence, scope, state, team, source_member, source_turn, created_at, updated_at, proof, confidence)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`).run(id, kind, text, evidence, scope, team, sourceMember, sourceTurn, now, now, json(proof), confidence);
  return id;
}

export function setLessonState(db, id, state, { by = null, now = Date.now() } = {}) {
  if (!LESSON_STATES.includes(state)) throw new Error(`Unknown lesson state ${state}`);
  return db.prepare("UPDATE lessons SET state = ?, approved_by = COALESCE(?, approved_by), updated_at = ? WHERE id = ?").run(state, by, now, id).changes > 0;
}

const decodeLesson = row => row && ({ id: row.id, kind: row.kind, text: row.text, evidence: row.evidence, scope: row.scope, state: row.state, team: row.team,
  sourceMember: row.source_member, sourceTurn: row.source_turn, approvedBy: row.approved_by, createdAt: row.created_at, updatedAt: row.updated_at,
  proof: parse(row.proof ?? null), confidence: row.confidence ?? null, triagedBy: row.triaged_by ?? null, contradicted: parse(row.contradicted ?? null) ?? [], note: row.note ?? null });
export function lessons(db, { state = null, team, turn = null } = {}) {
  const where = [], args = [];
  if (state) { const states = [].concat(state); where.push(`state IN (${states.map(() => "?").join(",")})`); args.push(...states); }
  if (team !== undefined) { where.push("team = ?"); args.push(team); }
  if (turn) { where.push("source_turn = ?"); args.push(turn); }
  return db.prepare(`SELECT * FROM lessons ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at, rowid`).all(...args).map(decodeLesson);
}
export function getLesson(db, id) { return decodeLesson(db.prepare("SELECT * FROM lessons WHERE id = ?").get(id)); }
/** A lesson by id or a unique id prefix (4+ characters). */
export function findLesson(db, ref) {
  if (!/^[0-9a-f-]{4,36}$/.test(ref ?? "")) return undefined;
  const rows = db.prepare("SELECT * FROM lessons WHERE id LIKE ? LIMIT 2").all(`${ref}%`);
  return rows.length === 1 ? decodeLesson(rows[0]) : undefined;
}
/** Change a lesson's state (a compare-and-set with `from`) and record why. */
export function moveLesson(db, id, state, { from = null, by = null, note = null, contradicted = null, triagedBy = null, now = Date.now() } = {}) {
  if (!LESSON_STATES.includes(state)) throw new Error(`Unknown lesson state ${state}`);
  const states = from === null ? null : [].concat(from);
  return db.prepare(`UPDATE lessons SET state = ?, approved_by = COALESCE(?, approved_by), note = COALESCE(?, note), contradicted = COALESCE(?, contradicted),
    triaged_by = COALESCE(?, triaged_by), updated_at = ? WHERE id = ?${states ? ` AND state IN (${states.map(() => "?").join(",")})` : ""}`)
    .run(state, by, note, json(contradicted), triagedBy, now, id, ...(states ?? [])).changes > 0;
}

export function recordDecision(db, { team, text, by, source = null, now = Date.now() }) {
  if (!team || !by || typeof text !== "string" || !text.trim()) throw new Error("A decision needs a team, its text and who made it");
  const id = randomUUID();
  db.prepare("INSERT INTO team_decisions (id, team, text, by_member, source, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, team, text, by, source, now);
  return id;
}

/** The latest `limit` decisions of a team, oldest first. */
export function decisionsOf(db, team, limit = 25) {
  return db.prepare("SELECT * FROM (SELECT rowid AS n, * FROM team_decisions WHERE team = ? ORDER BY created_at DESC, rowid DESC LIMIT ?) ORDER BY created_at, n")
    .all(team, limit).map(row => ({ id: row.id, team: row.team, text: row.text, by: row.by_member, source: row.source, createdAt: row.created_at }));
}

export function writeNote(db, { owner, text, expiresAt = null, now = Date.now() }) {
  if (!owner || typeof text !== "string" || !text.trim()) throw new Error("A note needs its owner and text");
  if (text.length > NOTE_MAX) throw new Error(`A note is at most ${NOTE_MAX} characters; merge or shorten the existing notes`);
  const id = randomUUID();
  db.prepare("INSERT INTO notes (id, owner, text, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").run(id, owner, text, now, expiresAt);
  return id;
}

export function notesOf(db, owner, now = Date.now()) {
  return db.prepare("SELECT * FROM notes WHERE owner = ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY created_at, rowid")
    .all(owner, now).map(row => ({ id: row.id, owner: row.owner, text: row.text, createdAt: row.created_at, expiresAt: row.expires_at }));
}

// ---- member processes: the pid each member runs as, for identity by ancestry (02 §3) ----

export function recordProcess(db, { member, role, pid = null, startTime = null, shellPid = null, shellStart = null, session = null, terminal = null, tokenHash = null, now = Date.now() }) {
  if (!member || !role) throw new Error("A process record needs its member and role");
  db.prepare(`INSERT INTO member_processes (member, role, pid, start_time, shell_pid, shell_start, session, terminal, token_hash, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(member) DO UPDATE SET role = excluded.role,
      pid = COALESCE(excluded.pid, member_processes.pid),
      start_time = CASE WHEN excluded.pid IS NULL THEN member_processes.start_time ELSE excluded.start_time END,
      shell_pid = COALESCE(excluded.shell_pid, member_processes.shell_pid), shell_start = COALESCE(excluded.shell_start, member_processes.shell_start),
      session = COALESCE(excluded.session, member_processes.session), terminal = COALESCE(excluded.terminal, member_processes.terminal),
      token_hash = COALESCE(excluded.token_hash, member_processes.token_hash), recorded_at = excluded.recorded_at`)
    .run(member, role, pid, startTime, shellPid, shellStart, session, terminal, tokenHash, now);
}

// ---- approvers: the owner lends approve/reject to one process, for a while or until revoked (owner's shell only; team-cli) ----
/** `until` of a grant with no end: `approver revoke` ends it, nothing else does. A sentinel, so the column stays NOT NULL. */
export const APPROVER_FOREVER = Number.MAX_SAFE_INTEGER;
export function grantApprover(db, { pid, startTime, comm = null, until, now = Date.now() }) {
  return Number(db.prepare("INSERT INTO approver_grants (pid, start_time, comm, granted_at, until) VALUES (?, ?, ?, ?, ?)").run(pid, String(startTime), comm, now, until).lastInsertRowid);
}
/** The grants in force at `now`: not revoked, not ended. `forever`: one lent with `--always`. */
export function activeApprovers(db, now = Date.now()) {
  return db.prepare("SELECT * FROM approver_grants WHERE revoked_at IS NULL AND until > ? ORDER BY id").all(now)
    .map(row => ({ id: row.id, pid: row.pid, startTime: row.start_time, comm: row.comm, grantedAt: row.granted_at, until: row.until, forever: row.until >= APPROVER_FOREVER }));
}
export function revokeApprovers(db, { pid = null, now = Date.now() } = {}) {
  return db.prepare(`UPDATE approver_grants SET revoked_at = ? WHERE revoked_at IS NULL AND until > ?${pid ? " AND pid = ?" : ""}`).run(now, now, ...(pid ? [pid] : [])).changes;
}

export function memberProcesses(db) {
  return db.prepare("SELECT * FROM member_processes ORDER BY recorded_at").all().map(row => ({ member: row.member, role: row.role, pid: row.pid,
    startTime: row.start_time, shellPid: row.shell_pid, shellStart: row.shell_start, session: row.session, terminal: row.terminal, tokenHash: row.token_hash }));
}

// ---- team members: the role of each Lead and Peer (herdgate-teams 03 §2) ----
// Kept beside `workers`, not in its body, for the reason `member_processes` is: `ls`, `status` and
// `--json` print the whole body, and the flag-off output must not change.

// step 5: a Supervisor (02 §3, §9) is a member too: read-only, its own row, its Leads name it as their owner.
export const TEAM_ROLES = ["lead", "peer", "supervisor"];

export function putMember(db, { member, role, team, owner = null, name = null, scope = [], contracts = [], quota = null, goal = null, now = Date.now() }) {
  if (!member || !TEAM_ROLES.includes(role) || !team) throw new Error("A team member needs its id, a role (lead, peer or supervisor) and a team");
  db.prepare(`INSERT INTO team_members (member, role, team, owner, name, scope, contracts, quota, goal, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(member, role, team, owner, name, JSON.stringify(scope), JSON.stringify(contracts), quota, goal, now);
}

const decodeMember = row => row && ({ member: row.member, role: row.role, team: row.team, owner: row.owner, name: row.name, scope: parse(row.scope),
  contracts: parse(row.contracts), paused: row.paused === 1, unlabeled: row.unlabeled, createdAt: row.created_at,
  state: row.state ?? "active", repo: row.repo ?? null, branch: row.branch ?? null, task: row.task ?? null, retiredAt: row.retired_at ?? null,
  successor: row.successor ?? null, stateAt: row.state_at ?? null, generation: row.generation ?? 0, quota: row.quota ?? null, goal: row.goal ?? null });
export function getMember(db, member) { return decodeMember(db.prepare("SELECT * FROM team_members WHERE member = ?").get(member)); }
export function membersOf(db, { team = null, owner, role = null } = {}) {
  const where = [], args = [];
  if (team) { where.push("team = ?"); args.push(team); }
  if (owner !== undefined) { where.push(owner === null ? "owner IS NULL" : "owner = ?"); if (owner !== null) args.push(owner); }
  if (role) { where.push("role = ?"); args.push(role); }
  return db.prepare(`SELECT * FROM team_members ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at, member`).all(...args).map(decodeMember);
}
/** The member of that name; a relaunched Lead's live row before its retired predecessor. */
export function memberByName(db, name) {
  return decodeMember(db.prepare("SELECT * FROM team_members WHERE name = ? ORDER BY state = 'retired', created_at DESC, rowid DESC LIMIT 1").get(name));
}
export const MEMBER_STATES = ["active", "gone", "orphaned", "retired"];
/** Move a member's state (compare-and-set with `from`); `retired` also stamps `retired_at`. */
export function setMemberState(db, member, state, { from = null, now = Date.now() } = {}) {
  if (!MEMBER_STATES.includes(state)) throw new Error(`Unknown member state ${state}`);
  const states = from === null ? null : [].concat(from);
  return db.prepare(`UPDATE team_members SET state = ?, state_at = ?, retired_at = CASE WHEN ? = 'retired' THEN COALESCE(retired_at, ?) ELSE retired_at END
    WHERE member = ?${states ? ` AND state IN (${states.map(() => "?").join(",")})` : ""}`).run(state, now, state, now, member, ...(states ?? [])).changes > 0;
}
/** The git side of a member (herdgate-teams 02 §7.1): its repository, branch and (a Peer) task. */
export function setMemberGit(db, member, { repo = null, branch = null, task = null } = {}) {
  return db.prepare("UPDATE team_members SET repo = COALESCE(?, repo), branch = COALESCE(?, branch), task = COALESCE(?, task) WHERE member = ?").run(repo, branch, task, member).changes > 0;
}
/** A member leaves the team's live set (accepted, rejected, closed): its row stays, for history and gc. */
export function retireMember(db, member, now = Date.now()) {
  return db.prepare("UPDATE team_members SET state = 'retired', retired_at = COALESCE(retired_at, ?) WHERE member = ?").run(now, member).changes > 0;
}
export function setPaused(db, member, paused) { return db.prepare("UPDATE team_members SET paused = ? WHERE member = ?").run(paused ? 1 : 0, member).changes > 0; }
/** Count one more unlabelled turn in a row (or reset to 0); returns the new count. */
export function countUnlabeled(db, member, unlabeled) {
  const row = db.prepare(`UPDATE team_members SET unlabeled = ${unlabeled ? "unlabeled + 1" : "0"} WHERE member = ? RETURNING unlabeled`).get(member);
  return row?.unlabeled ?? 0;
}

// ---- team config: the last approved copy of <state>/teams.json and its hash (02 §10) ----

export function approvedConfig(db) {
  const row = db.prepare("SELECT * FROM team_config WHERE id = 1").get();
  return row ? { body: row.body, hash: row.hash, approvedBy: row.approved_by, approvedAt: row.approved_at } : null;
}
export function storeApprovedConfig(db, { body, hash, by = null, now = Date.now() }) {
  db.prepare(`INSERT INTO team_config (id, body, hash, approved_by, approved_at) VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET body = excluded.body, hash = excluded.hash, approved_by = excluded.approved_by, approved_at = excluded.approved_at`)
    .run(body, hash, by, now);
}

// ---- charters (03 §4.1): one active charter per team; the Lead's scope, test and order ----

const decodeCharter = row => row && ({ id: row.id, team: row.team, charter: parse(row.body), text: row.text ?? "", hash: row.hash, state: row.state,
  by: row.by_member, note: row.note ?? null, createdAt: row.created_at, updatedAt: row.updated_at });
export function putCharter(db, { id, team, charter, text = "", hash, by = null, now = Date.now() }) {
  db.prepare(`INSERT INTO charters (id, team, body, text, hash, state, by_member, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`)
    .run(id, team, JSON.stringify(charter), text, hash, by, now, now);
  return id;
}
export function getCharter(db, id) { return decodeCharter(db.prepare("SELECT * FROM charters WHERE id = ?").get(id)); }
/** The team's newest charter that is not closed (active, accepted or merged), or `undefined`. */
export function charterOfTeam(db, team) {
  return decodeCharter(db.prepare("SELECT * FROM charters WHERE team = ? AND state <> 'closed' ORDER BY created_at DESC, rowid DESC LIMIT 1").get(team));
}
/**
 * A workstream with nothing left to resume — its Lead gone or retired, no live or orphaned Peer, no open task —
 * gets its charter closed (22/12/2026: closed test Leads left their charters active, and one refused the next
 * charter's scope). Who ended the Lead is the caller's to say (see `ended` in team-watch). Returns the charter id, or null.
 */
export function closeCharterIfAbandoned(db, lead, now = Date.now()) {
  const charter = charterToEnd(db, lead);
  if (!charter) return null;
  return setCharterState(db, charter.id, "closed", { note: "Lead closed; no Peer and no open task left", now }) ? charter.id : null;
}

/**
 * The charter a gone or retired `lead` ran under, when the owner ended it and nothing is left to resume — or null.
 * A charter made (or reopened) after the Lead went is a new run, not its remains: not touched.
 */
export function charterToEnd(db, lead) {
  const charter = charterOfTeam(db, lead.team);
  const endedAt = lead.retiredAt ?? lead.stateAt;
  if (!charter || endedAt === null || charter.createdAt > endedAt) return null;
  return workstreamAbandoned(db, lead.team) ? charter : null;
}

/** Nothing left to resume in `team`: no active Lead, no live or orphaned Peer, no open task. */
export function workstreamAbandoned(db, team) {
  const live = (role, states) => db.prepare(`SELECT COUNT(*) AS n FROM team_members WHERE team = ? AND role = ? AND state IN (${states.map(() => "?").join(",")})`).get(team, role, ...states).n;
  const open = db.prepare("SELECT COUNT(*) AS n FROM team_tasks t JOIN team_members m ON m.member = t.lead WHERE m.team = ? AND t.state NOT IN ('accepted','rejected','merged')").get(team).n;
  return !(live("lead", ["active"]) || live("peer", ["active", "orphaned"]) || open);
}

/** Whether the owner ended the member's worker: closed by a command (`close`, `retire`, a verdict) — not auto-retired, not crashed. */
export function endedByOwner(db, member) {
  const row = db.prepare("SELECT body FROM workers WHERE id = ?").get(member);
  if (!row) return false;
  try { const worker = JSON.parse(row.body); return worker.status === "closed" && worker.request?.retirement?.by !== "auto" && (worker.log ?? []).some(entry => entry.kind === "close"); }
  catch { return false; }
}

export function chartersIn(db, states = ["active", "accepted"]) {
  return db.prepare(`SELECT * FROM charters WHERE state IN (${states.map(() => "?").join(",")}) ORDER BY created_at, id`).all(...states).map(decodeCharter);
}
export function setCharterState(db, id, state, { note = null, now = Date.now() } = {}) {
  if (!["active", "accepted", "merged", "closed"].includes(state)) throw new Error(`Unknown charter state ${state}`);
  return db.prepare("UPDATE charters SET state = ?, note = COALESCE(?, note), updated_at = ? WHERE id = ?").run(state, note, now, id).changes > 0;
}

// ---- team tasks (03 §4.2–§4.3): one Peer task of a Lead, from its brief to its verdict ----
// waiting (its --after tasks are not merged yet) → running → passed (the gate) → accepted | rejected | closed.

export const TASK_STATES = ["waiting", "running", "passed", "accepted", "rejected", "closed"];
const decodeTask = row => row && ({ lead: row.lead, task: row.task, member: row.member, state: row.state, scope: parse(row.scope), contracts: parse(row.contracts),
  test: row.test, after: parse(row.after), inputs: parse(row.inputs) ?? [], brief: row.brief, start: parse(row.start), branch: row.branch, gate: parse(row.gate), gateFails: row.gate_fails,
  merged: row.merged, note: row.note, createdAt: row.created_at, updatedAt: row.updated_at });
export function putTask(db, { lead, task, member = null, state, scope = [], contracts = [], test = null, after = [], inputs = [], brief = null, start = null, branch = null, now = Date.now() }) {
  if (!TASK_STATES.includes(state)) throw new Error(`Unknown task state ${state}`);
  db.prepare(`INSERT INTO team_tasks (lead, task, member, state, scope, contracts, test, after, inputs, brief, start, branch, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(lead, task, member, state, JSON.stringify(scope), JSON.stringify(contracts), test, JSON.stringify(after), JSON.stringify(inputs), brief, json(start), branch, now, now);
}
export function getTask(db, lead, task) { return decodeTask(db.prepare("SELECT * FROM team_tasks WHERE lead = ? AND task = ?").get(lead, task)); }
export function taskOfMember(db, member) { return decodeTask(db.prepare("SELECT * FROM team_tasks WHERE member = ?").get(member)); }
export function tasksOf(db, lead) { return db.prepare("SELECT * FROM team_tasks WHERE lead = ? ORDER BY created_at, task").all(lead).map(decodeTask); }
/** Change a task's fields; `from` (a state or list) makes it a compare-and-set. Returns whether a row changed. */
export function updateTask(db, lead, task, fields, { from = null, now = Date.now() } = {}) {
  const columns = { member: "member", state: "state", branch: "branch", gate: "gate", gateFails: "gate_fails", merged: "merged", note: "note" };
  const sets = [], args = [];
  for (const [key, value] of Object.entries(fields)) {
    if (!columns[key]) throw new Error(`Unknown task field ${key}`);
    if (key === "state" && !TASK_STATES.includes(value)) throw new Error(`Unknown task state ${value}`);
    sets.push(`${columns[key]} = ?`);
    args.push(key === "gate" ? json(value) : value);
  }
  const states = from === null ? null : [].concat(from);
  return db.prepare(`UPDATE team_tasks SET ${sets.join(", ")}, updated_at = ? WHERE lead = ? AND task = ?${states ? ` AND state IN (${states.map(() => "?").join(",")})` : ""}`)
    .run(...args, now, lead, task, ...(states ?? [])).changes > 0;
}
