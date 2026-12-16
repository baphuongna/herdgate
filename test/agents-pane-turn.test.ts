// A turn typed by hand in the worker's pane has no proof taken before it: the plugin never saw that
// prompt leave. `adoptPrompt` (plugin/agents/server/transcript.mjs) builds the same evidence backwards
// from the last user row Pi saved — its offset, its own text, and the identity of the entry before it —
// and refuses anything it cannot use as evidence (a torn tail, a row that is not plain text, a row the
// outcome gate would not admit as the prompt).
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { adoptPrompt, entryGate, sessionDir } from "../plugin/agents/server/transcript.mjs";
import { handoffsOf } from "../plugin/agents/server/handoffs.mjs";
import { reportFile } from "../plugin/agents/server/report.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";

// control.mjs ships no declaration file (the same as every other test that drives it); the import is
// typed at the boundary instead of widening the module.
type RawStore = { get(id: string): { worker: Record<string, any> }; transaction(fn: () => unknown): unknown;
  db: { prepare(sql: string): { run(...args: unknown[]): unknown } } };
const controlModule = "../plugin/agents/server/control.mjs";
const { controller } = await import(controlModule) as unknown as
  { controller: (herdr: unknown, store: unknown, dirs: unknown, selection: unknown) => ControllerShape };

interface ControllerShape {
  status(ref?: string): Promise<{ workers: Record<string, any>[] }>;
  history(ref: string): Promise<unknown>;
  report(ref: string): Promise<unknown>;
  results(options?: { all?: boolean }): Promise<{ waiting: number; workers: Record<string, any>[] }>;
  run(command: string, ref: string, value?: string): Promise<unknown>;
}

const PROMPT = "continue";
const HEADER_EDGE = 8192;
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** A saved Pi conversation v3 with its header written; `write` appends raw text. */
function conversation(t: TestContext) {
  const state = mkdtempSync(join(tmpdir(), "hg-agents-adopt-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const id = randomUUID();
  const dir = sessionDir(state, id);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `2026-08-12T07-35-00_${id}.jsonl`);
  writeFileSync(file, JSON.stringify({ type: "session", version: 3, id }) + "\n");
  return {
    state, id, file,
    write(rows: object[] | string) { appendFileSync(file, typeof rows === "string" ? rows : rows.map(row => JSON.stringify(row)).join("\n") + "\n"); },
  };
}

const stamp = (n: number) => new Date(Date.parse("2026-08-12T07:35:00.000Z") + n * 1_000).toISOString();
const user = (id: string, parentId: string | null, content: unknown, n = 1) => ({ type: "message", id, parentId, timestamp: stamp(n), message: { role: "user", content } });
const assistant = (id: string, parentId: string, text: string, n = 2) => ({ type: "message", id, parentId, timestamp: stamp(n),
  message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text }] } });
/** The bytes a proof must read from: the row's own line, and what `edge` hashes before it. */
function expected(file: string, offset: number) {
  const bytes = readFileSync(file);
  return { bytes, line: bytes.subarray(offset, bytes.indexOf(10, offset)).toString("utf8"), edge: sha256(bytes.subarray(Math.max(0, offset - HEADER_EDGE), offset)) };
}

test("a hand-typed turn makes a proof from the last user row: its text, its offset and the entry before it", t => {
  const c = conversation(t);
  const firstUser = randomUUID();
  c.write([
    user(firstUser, null, "Read only: the earlier brief", 1),
    { type: "message", id: randomUUID(), parentId: firstUser, timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } },
  ]);
  // The brief's own turn is answered; now a person types into the pane.
  const rows = readFileSync(c.file, "utf8").trim().split("\n").map(line => JSON.parse(line));
  const lastId = rows.at(-1).id as string;
  const typed = randomUUID();
  c.write([user(typed, lastId, PROMPT, 90)]);

  const proof = adoptPrompt(c.state, c.id);
  assert.ok(proof, "the new user row is evidence of a turn");
  const offset = proof.offset;
  const want = expected(c.file, offset);
  assert.equal(JSON.parse(want.line).id, typed, "the proof starts at the typed row, not before it");
  assert.equal(proof.text, PROMPT);
  assert.equal(proof.leaf, lastId, "the leaf is the entry the typed row hangs from");
  assert.equal(proof.file, c.file.split("/").at(-1));
  assert.equal(proof.edge, want.edge);
  assert.deepEqual([proof.dev, proof.ino], [statSync(c.file).dev, statSync(c.file).ino]);
  assert.equal(proof.prompt, sha256(Buffer.from(PROMPT, "utf8")));
  // The proof's own gate admits that row as the turn's prompt: what `outcome` will read from.
  const gate = entryGate(proof);
  const verdict = gate.admit(Buffer.from(want.line, "utf8"));
  assert.equal((verdict as { role?: string }).role, "user");
  assert.equal(gate.matched, true);
});

test("a turn that already produced an assistant row still adopts the user row that started it", t => {
  const c = conversation(t);
  const prior = randomUUID();
  const typed = randomUUID();
  const answer = randomUUID();
  c.write([user(prior, null, "the earlier brief", 1)]);
  c.write([assistant(randomUUID(), prior, "old answer", 2)]);
  const leaf = JSON.parse(readFileSync(c.file, "utf8").trim().split("\n").at(-1)!).id as string;
  c.write([user(typed, leaf, PROMPT, 90), assistant(answer, typed, "already answering", 91)]);

  const proof = adoptPrompt(c.state, c.id);
  assert.ok(proof, "the user row is still found behind the assistant row");
  const row = JSON.parse(readFileSync(c.file).subarray(proof.offset).toString("utf8").split("\n")[0]);
  assert.equal(row.id, typed);
  assert.equal(proof.leaf, leaf);
  assert.equal(proof.text, PROMPT);
});

test("a torn last line is not evidence", t => {
  const c = conversation(t);
  c.write([user(randomUUID(), null, PROMPT, 1)]);
  c.write(`{"type":"message","id":"${randomUUID()}","paren`);
  assert.equal(adoptPrompt(c.state, c.id), null);
});

test("a last user row that is not plain text (an image, an attachment) is not evidence", t => {
  const c = conversation(t);
  c.write([user(randomUUID(), null, "the earlier brief", 1)]);
  c.write([user(randomUUID(), null, [{ type: "text", text: "look" }, { type: "image", mimeType: "image/png", data: "iVBORw0KGgo=" }], 90)]);
  assert.equal(adoptPrompt(c.state, c.id), null);
});

test("leaf is null when the typed row hangs straight off the session header", t => {
  const c = conversation(t);
  c.write([user(randomUUID(), null, PROMPT, 1)]);
  const proof = adoptPrompt(c.state, c.id);
  assert.ok(proof);
  assert.equal(proof.leaf, null);
  const header = JSON.stringify({ type: "session", version: 3, id: c.id }) + "\n";
  assert.equal(proof.offset, Buffer.byteLength(header), "the first entry starts right after the header line");
});

test("a conversation with no user row at all, or none saved, has no proof", t => {
  const c = conversation(t);
  c.write([assistant(randomUUID(), randomUUID(), "no prompt here", 1)]);
  assert.equal(adoptPrompt(c.state, c.id), null);
  assert.equal(adoptPrompt(c.state, randomUUID()), null, "no saved conversation to read");
  const empty = conversation(t);
  assert.equal(adoptPrompt(empty.state, empty.id), null, "a header alone is not a turn");
});

test("a user row the outcome gate would refuse is not evidence: no identity, or a parent that is not an entry id", t => {
  const c = conversation(t);
  c.write([user(randomUUID(), null, "the earlier brief", 1)]);
  // A row without a string id cannot be the first row of a turn the gate reads.
  c.write([{ type: "message", id: 42, parentId: null, timestamp: stamp(90), message: { role: "user", content: PROMPT } }]);
  assert.equal(adoptPrompt(c.state, c.id), null, "an id that is not an entry id is not lineage");
  const other = conversation(t);
  other.write([user(randomUUID(), null, "the earlier brief", 1)]);
  other.write([{ type: "message", id: randomUUID(), parentId: 7, timestamp: stamp(90), message: { role: "user", content: PROMPT } }]);
  assert.equal(adoptPrompt(other.state, other.id), null, "a parent that is not an entry id names no row to read from");
});

test("the walk back to the typed row is budgeted: more than 8 MiB of entries after it is `null`, quickly", t => {
  const c = conversation(t);
  c.write([user(randomUUID(), null, "the earlier brief", 1)]);
  // A turn that produced megabytes of assistant entries before anyone looked: the
  // search for the user row must stop at its budget instead of reading it all.
  c.write([user(randomUUID(), null, PROMPT, 90)]);
  const bulk = "x".repeat(1_024);
  const rows: string[] = [];
  for (let i = 0; i < 9_000; i++) rows.push(JSON.stringify({ type: "message", id: `bulk-${i}`, parentId: `bulk-${i - 1}`, timestamp: stamp(91),
    message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: bulk }] } }));
  c.write(rows.join("\n") + "\n");
  const started = performance.now();
  assert.equal(adoptPrompt(c.state, c.id), null, "the budget ended the search before the user row");
  const elapsed = performance.now() - started;
  assert.ok(elapsed < 1_000, `the budget is a bound on work, not a formality: took ${Math.round(elapsed)} ms`);
});

test("the accepted prompt is hashed the way Pi wrote it, with CRLF normalised", t => {
  const c = conversation(t);
  const typed = "line one\r\nline two\r\n";
  c.write([user(randomUUID(), null, "the earlier brief", 1)]);
  c.write([user(randomUUID(), null, typed, 90)]);
  const proof = adoptPrompt(c.state, c.id);
  assert.ok(proof);
  assert.equal(proof.text, typed, "the text is kept as it is on disk");
  assert.equal(proof.prompt, createHash("sha256").update("line one\nline two\n").digest("hex"), "the hash is of the normalised text");
  assert.notEqual(proof.prompt, createHash("sha256").update(typed).digest("hex"));
});

// ---- the controller: a turn typed in the worker's pane becomes a request ----

/** A registry, a state directory and a snapshot with one worker pane and one parent pane. */
function workspace(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-agents-adopt-ctl-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  const config = join(dir, "config");
  mkdirSync(state, { recursive: true });
  mkdirSync(config, { recursive: true });
  const id = randomUUID();
  const file = join(sessionDir(state, id), `2026-08-12T07-35-00_${id}.jsonl`);
  const header = JSON.stringify({ type: "session", version: 3, id }) + "\n";
  mkdirSync(sessionDir(state, id), { recursive: true });
  writeFileSync(file, JSON.stringify({ type: "session", version: 3, id }) + "\n");
  const parentId = randomUUID();
  const snapshot = {
    workspaces: [{ workspace_id: "w1" }],
    panes: [
      { pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", cwd: dir },
      { pane_id: "w1:p2", terminal_id: "term_worker", workspace_id: "w1", tab_id: "w1:t2", cwd: dir },
    ],
    agents: [
      { pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", name: "parent", agent: "pi", agent_status: "idle",
        agent_session: { agent: "pi", kind: "id", value: parentId } },
      { pane_id: "w1:p2", terminal_id: "term_worker", workspace_id: "w1", tab_id: "w1:t2", name: "worker", agent: "pi", agent_status: "working", state_change_seq: 5 },
    ],
  };
  const store = new Store(databasePath(state));
  t.after(() => store.close());
  const herdr = { snapshot: async () => JSON.parse(JSON.stringify(snapshot)) };
  const control = controller(herdr as never, store, { state, config } as never, {} as never);
  return { state, id, file, store, snapshot, control, parentSession: { kind: "id", value: parentId } };
}

const BRIEF = "the brief the parent sent";
const parentSession = { kind: "id", value: "parent-session" };

/** A worker record whose previous request is over: answered, and its result accepted. */
function settled(ws: ReturnType<typeof workspace>, { phase = "settled", result = { status: "reply", reply: "done" }, delivery = { phase: "accepted" } }: { phase?: string; result?: Record<string, unknown> | null; delivery?: Record<string, unknown> | null } = {}) {
  const requestId = randomUUID();
  const worker = { id: ws.id, workflowId: randomUUID(), name: "worker", role: "handoff", mode: "handoff", createdAt: 1, status: "idle",
    cwd: "/tmp", paneId: "w1:p2", tabId: "w1:t2", workspaceId: "w1", terminalId: "term_worker",
    parent: { paneId: "w1:p1", terminalId: "term_parent", workspaceId: "w1", tabId: "w1:t1" },
    profile: {}, log: [],
    request: { id: requestId, phase, at: 2, startedAt: 2, floor: 1, reportPath: reportFile(ws.state, ws.id, requestId),
      proof: { prompt: createHash("sha256").update(BRIEF).digest("hex"), offset: 0, leaf: null }, brief: BRIEF,
      result, ...(delivery ? { delivery: { session: parentSession, ...delivery } } : {}) } };
  (ws.store as unknown as { add(workers: unknown[]): void }).add([worker]);
  return { worker, requestId };
}

test("a turn typed in the pane is adopted as a request, settled, and queued for the parent", async t => {
  const ws = workspace(t);
  const { worker, requestId } = settled(ws);
  const first = JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n";
  const oldUser = { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } };
  const oldReply = { type: "message", id: randomUUID(), parentId: oldUser.id, timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } };
  const typed = { type: "message", id: randomUUID(), parentId: oldReply.id, timestamp: stamp(90), message: { role: "user", content: "continue" } };
  const answer = { type: "message", id: randomUUID(), parentId: typed.id, timestamp: stamp(91), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "carried on" }] } };
  writeFileSync(ws.file, first + [oldUser, oldReply, typed, answer].map(row => JSON.stringify(row)).join("\n") + "\n");

  // Seen working: the adoption happens here, in this observation.
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.notEqual(seen.request.id, requestId, "a new request took the old one's place");
  assert.equal(seen.request.source, "pane", "the record says the turn was typed in the pane");
  assert.equal((ws.store.get(ws.id).worker.request as Record<string, any>).brief, "continue", "the pane's prompt is the brief, bounded");
  assert.equal(seen.request.phase, "working");
  const adopted = seen.request;
  assert.ok(!("policy" in adopted), "no policy: a failure of this turn is the parent's to handle");
  assert.ok(!("tree" in adopted), "no tree: the prompt left before the tree could be read");
  // The previous request's report was written before the record stopped naming it.
  const kept = JSON.parse(readFileSync(reportFile(ws.state, ws.id, requestId), "utf8")) as Record<string, unknown>;
  assert.equal(kept.requestId, requestId, "the previous request's report was written before the record stopped naming it");
  const log = (ws.store.get(ws.id).worker.log as Record<string, any>[]);
  assert.deepEqual(log.filter(entry => entry.kind === "adopt").map(entry => entry.requestId), [adopted.id]);

  // The turn finishes; the same observation reads its outcome.
  ws.snapshot.agents[1].agent_status = "idle";
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  const [done] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(done.request.id, adopted.id, "the same adopted request settles");
  assert.equal(done.request.outcome, "reply");
  assert.equal(done.request.delivery.phase, "pending");
  // The provider of the callback: the registry holds the queued result, `status` shows its outcome.
  const queued = (ws.store.get(ws.id).worker.request as Record<string, any>).delivery;
  assert.equal(queued.result.reply, "carried on", "the answer waits for the parent's inbox");
  assert.equal(done.request.delivery.waiting ?? null, null, "the parent's own Pi conversation is live in its terminal");
});

test("a last user row carrying the previous request's prompt is that request's turn, not a new one", async t => {
  const ws = workspace(t);
  const { worker, requestId } = settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId, "nothing was adopted");
  assert.ok(!JSON.stringify(worker.log ?? []).includes("adopt"));
});

test("the same words typed again in the pane are a new turn: each one is adopted and queued for the parent", async t => {
  // Measured on 2026-12-10 (worker aa2944f3): "continue" typed five times; only the first got a callback,
  // because a new turn was told from the previous one by its prompt hash alone.
  const ws = workspace(t);
  settled(ws);
  const header = JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n";
  const oldUser = { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } };
  const oldReply = { type: "message", id: randomUUID(), parentId: oldUser.id, timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } };
  const typed1 = { type: "message", id: randomUUID(), parentId: oldReply.id, timestamp: stamp(90), message: { role: "user", content: "continue" } };
  const answer1 = { type: "message", id: randomUUID(), parentId: typed1.id, timestamp: stamp(91), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "first" }] } };
  writeFileSync(ws.file, header + [oldUser, oldReply, typed1, answer1].map(row => JSON.stringify(row)).join("\n") + "\n");

  const [seen1] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  ws.snapshot.agents[1].agent_status = "idle";
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  const [done1] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(done1.request.id, seen1.request.id);
  assert.equal(done1.request.outcome, "reply");
  // The parent's inbox accepts the first answer.
  const raw = ws.store as unknown as RawStore;
  const record = raw.get(ws.id).worker;
  record.request.delivery = { session: record.request.delivery.session, phase: "accepted", outcome: "reply", acceptedAt: Date.now() };
  delete record.request.delivery.result;
  raw.db.prepare("UPDATE workers SET body = ?, rev = rev + 1 WHERE id = ?").run(JSON.stringify(record), ws.id);

  // The same word, typed again.
  const typed2 = { type: "message", id: randomUUID(), parentId: answer1.id, timestamp: stamp(200), message: { role: "user", content: "continue" } };
  const answer2 = { type: "message", id: randomUUID(), parentId: typed2.id, timestamp: stamp(201), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "second" }] } };
  writeFileSync(ws.file, header + [oldUser, oldReply, typed1, answer1, typed2, answer2].map(row => JSON.stringify(row)).join("\n") + "\n");
  ws.snapshot.agents[1].agent_status = "working";
  ws.snapshot.agents[1].state_change_seq = 9;
  const [seen2] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.notEqual(seen2.request.id, seen1.request.id, "the second \"continue\" is a request of its own");
  assert.equal(seen2.request.source, "pane");
  ws.snapshot.agents[1].agent_status = "idle";
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 9;
  const [done2] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(done2.request.id, seen2.request.id);
  assert.equal(done2.request.delivery.phase, "pending", "its answer is queued for the parent");
  assert.equal((raw.get(ws.id).worker.request as Record<string, any>).delivery.result.reply, "second");

  // Observed again with nothing new typed: the same row is not adopted twice.
  const [again] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(again.request.id, seen2.request.id, "one row, one request");
});

test("a live request is not replaced by a turn typed in the pane", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws, { phase: "working", result: null, delivery: { phase: "pending" } });
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId, "the live request keeps its place");
  assert.equal(seen.request.source ?? null, null);
});

test("a pane that works with no evidence to build a request from says so instead of staying silent", async t => {
  const ws = workspace(t);
  settled(ws);
  // The worker's Pi is working, but nothing on disk names a turn to adopt: no saved conversation.
  rmSync(sessionDir(ws.state, ws.id), { recursive: true, force: true });
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.warning, "pane_turn_untracked");
  assert.equal(seen.request.source ?? null, null, "no request was invented");
});

test("an idle pane with a stale new user row adopts nothing: no observation ever saw it work", async t => {
  const ws = workspace(t);
  settled(ws);
  ws.snapshot.agents[1].agent_status = "idle";
  delete (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq;
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: randomUUID(), timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source ?? null, null, "a turn nobody saw work is not adopted");
  assert.equal(seen.warning ?? null, null, "and no worker warning: it is idle, not working untracked");
});

test("the adopted request is labelled in `status --json` and in `history`: the parent sees a turn it did not send", async t => {
  const ws = workspace(t);
  settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "carry on with the fix" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane");
  const history = await ws.control.history(ws.id) as { events: Record<string, any>[] };
  const request = history.events.filter(event => event.kind === "request").at(-1)!;
  assert.equal(request.requestId, seen.request.id);
  assert.equal(request.source, "pane");
  // And the report of that request carries it, so `report --json` says the same after the record moves on.
  const entry = await ws.control.report(ws.id) as Record<string, any>;
  assert.equal(entry.source, "pane");
});

test("the brief recorded for an adopted turn is the prompt, bounded to 4 000 characters", async t => {
  const ws = workspace(t);
  settled(ws);
  const long = "y".repeat(5_000);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: long } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane");
  const stored = (ws.store.get(ws.id).worker.request as Record<string, any>).brief as string;
  assert.equal(stored.length, 4_000, "the pane's prompt is the brief, cut to 4 000 characters");
});

test("a previous request with no prompt proof is not told apart from a new turn, so nothing is adopted", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  // The record of the previous request has no file proof (its transcript could not be read at dispatch).
  const probe = ws.store.get(ws.id).worker;
  (ws.store as unknown as RawStore).transaction(() => (ws.store as unknown as RawStore).db.prepare("UPDATE workers SET body=? WHERE id=?")
    .run(JSON.stringify({ ...probe, request: { ...probe.request, proof: null } }), ws.id));
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId, "the previous request was not replaced");
  assert.equal(seen.warning, "pane_turn_untracked", "and the parent is told the pane works untracked");
});

test("a turn that ended between two observations was still seen working, so it is adopted and settled at once", async t => {
  const ws = workspace(t);
  settled(ws);
  // Observation 1: working, but the transcript does not exist yet — nothing to build a request from.
  rmSync(sessionDir(ws.state, ws.id), { recursive: true, force: true });
  const [first] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(first.warning, "pane_turn_untracked", "seen working with no evidence");
  assert.equal(first.request.source ?? null, null);
  // Observation 2: Herdr says the turn is over, and only now is its transcript readable.
  mkdirSync(sessionDir(ws.state, ws.id), { recursive: true });
  const brief = randomUUID();
  const typed = randomUUID();
  const rows = [{ type: "message", id: brief, parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: typed, parentId: brief, timestamp: stamp(90), message: { role: "user", content: "quick one" } },
    { type: "message", id: randomUUID(), parentId: typed, timestamp: stamp(91), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "quick answer" }] } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  ws.snapshot.agents[1].agent_status = "idle";
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  const [second] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(second.request.source, "pane", "the status saved by the observation before is the witness that it worked");
  assert.equal(second.request.outcome, "reply", "and the same observation settles it");
  assert.equal(second.request.delivery.phase, "pending");
  assert.equal(second.warning ?? null, null);
});

test("a Herdr that numbers state changes from zero places no turn: warn, never adopt", async t => {
  const ws = workspace(t);
  settled(ws);
  ws.snapshot.agents[1].state_change_seq = 0;
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source ?? null, null, "no floor can place a turn at sequence 0");
  assert.equal(seen.warning, "pane_turn_untracked");
});

test("a parent pane with no Pi still gets the turn adopted: the request carries no delivery and `results` lists it", async t => {
  const ws = workspace(t);
  settled(ws);
  // The parent terminal shows no Pi session (a shell, or a Pi that was closed).
  ws.snapshot.agents = ws.snapshot.agents.filter(a => a.terminal_id !== "term_parent");
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(91), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "carried on" }] } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane");
  const stored = (ws.store.get(ws.id).worker.request as Record<string, any>);
  assert.equal(stored.delivery, undefined, "no Pi conversation to address a result to: no delivery at all");
  assert.equal("delivery" in seen.request, false, "and nothing is shown as queued to a session that does not exist");
  // The turn ends; the request settles on its report, with nobody to deliver to.
  ws.snapshot.agents[0].agent_status = "idle";
  (ws.snapshot.agents[0] as Record<string, unknown>).completion_seq = 5;
  await ws.control.status(ws.id);
  const listed = await ws.control.results() as { waiting: number; workers: Record<string, any>[] };
  assert.equal(listed.waiting, 1, "the answer is still listed for the parent to read");
  assert.equal(listed.workers[0]!.request.requestId, stored.id);
});

test("a Pi in the worker's pane that is not this worker's conversation is not this worker working", async t => {
  const ws = workspace(t);
  settled(ws);
  // Herdr reports a Pi in the recorded pane and terminal, but its saved conversation is another one.
  // Named through `savedSession`'s own shape: a file called `<anything>_<worker id>.jsonl` in another worker's directory.
  const foreign = sessionDir(ws.state, randomUUID());
  const owner = `other_${randomUUID()}`;
  (ws.snapshot.agents[1] as Record<string, any>).agent_session = { agent: "pi", kind: "path", value: join(foreign, `${owner}.jsonl`) };
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source ?? null, null, "a foreign conversation's turn is not this worker's");
  assert.equal(seen.warning ?? null, null, "and its status is not this worker's either: 'unknown', never a seen turn");
});

test("a record Herdr cannot place in a pane is never adopted on its saved status alone", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  // Herdr holds no terminal for this record any more; the last status it saved was "working".
  const probe = ws.store.get(ws.id).worker as Record<string, any>;
  const { terminalId: _terminal, ...rest } = probe;
  (ws.store as unknown as RawStore).transaction(() => (ws.store as unknown as RawStore).db.prepare("UPDATE workers SET body=? WHERE id=?")
    .run(JSON.stringify({ ...rest, status: "working" }), ws.id));
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId, "no agent matched this worker's conversation, so nothing was adopted");
  assert.equal(seen.warning ?? null, null, "a stale status is not a seen turn");
});

// ---- the remaining cases of the brief, one test each ----

test("(c) an idle worker with no new user row adopts nothing", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  ws.snapshot.agents[1].agent_status = "idle";
  delete (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq;
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId);
  assert.equal(seen.request.source ?? null, null);
});

test("(f) a turn whose transcript only added bookkeeping (`/model`) is not a prompt", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(2), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "done" }] } },
    { type: "model_change", id: randomUUID(), parentId: null, timestamp: stamp(90), provider: "anthropic", modelId: "claude-sonnet-4-5" }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId, "a model change is bookkeeping, not a turn typed by a person");
  // The nearest user row is the previous request's own, already answered: evidence
  // that exists and says "nothing new", not evidence that is missing.
  assert.equal(seen.warning ?? null, null);
});

test("(h) a torn last line leaves no evidence, so the working pane is reported untracked", async t => {
  const ws = workspace(t);
  settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n" + '{"type":"message","id":"half');
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source ?? null, null);
  assert.equal(seen.warning, "pane_turn_untracked");
});

test("(j) a send while the adopted request is still live is refused: the previous submission is not settled", async t => {
  const ws = workspace(t);
  settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane");
  // The agent looks idle again (Herdr reported no completion sequence), so the pane is
  // ready for a prompt while the adopted request is not settled: that is the case the
  // rule exists for — this is not the moment to send another brief.
  ws.snapshot.agents[1].agent_status = "idle";
  delete (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq;
  const [live] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(live.request.phase, "submitted", "the adopted request is still pending its outcome");
  await assert.rejects(() => ws.control.run("send", ws.id, "another brief"), /Previous submission is not settled/);
});

test("(k) a hand-typed turn that ends on a provider error is recorded as one, with no retry scheduled", async t => {
  const ws = workspace(t);
  settled(ws);
  const brief = randomUUID();
  const typed = randomUUID();
  const rows = [{ type: "message", id: brief, parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: typed, parentId: brief, timestamp: stamp(90), message: { role: "user", content: "continue" } },
    { type: "message", id: randomUUID(), parentId: typed, timestamp: stamp(91),
      message: { role: "assistant", stopReason: "error", errorMessage: "429 Too Many Requests", content: [] } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [adopted] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(adopted.request.source, "pane", "seen working while its transcript names a new prompt");
  ws.snapshot.agents[1].agent_status = "idle";
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.outcome, "provider_error");
  assert.equal((seen.request.error as Record<string, any>).class, "rate_limit");
  assert.equal(seen.request.delivery.phase, "pending", "the class travels to the parent, which decides what to do");
  const stored = ws.store.get(ws.id).worker.request as Record<string, any>;
  assert.equal(stored.policy, undefined, "no policy was given to this turn");
  assert.equal(stored.retry, undefined, "so no retry chain exists for it");
});

test("the line for a worker says the request was typed in the pane, and `--json` keeps the field it reads", async t => {
  const ws = workspace(t);
  settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane");
  // The text renderer of the CLI is a pure function over that record: it reads `source` and nothing else.
  const source = readFileSync(new URL("../plugin/agents/server/delegate.mjs", import.meta.url), "utf8");
  const label = "e.source === \"pane\" ? \" (typed in the pane)\" : \"\"";
  assert.equal(source.split(label).length - 1, 1, "the `request` line of `history` names a turn typed in the pane, on the event's own `source`");
  assert.ok(source.includes("source === \"pane\" ? \" (typed in the pane)\" : \"\""), "and `ls`/`status` name it on the request record, in the same words");
  assert.ok(source.includes("` · request ${x.request.id}${x.request.source === \"pane\" ? \" (typed in the pane)\" : \"\"}"), "the status line names the request it labels");
});

// ---- A4 §0: what is on disk and in `history`/`handoffs` says the same as `status` ----
// `status`/`ls` name a turn typed in the pane (A2). Three places did not: the report file, the `request`
// line of `history`, and the handoff edge of the request. One more had no reason at all: an error that
// came from the terminal transport was recorded as the bare code `control_failed`.

/** The report files of one worker, read from its reports directory (`reportFile` names one; this lists them). */
function reportsIn(state: string, id: string): Record<string, any>[] {
  const dir = join(state, "reports", id);
  let names: string[] = [];
  try { names = readdirSync(dir).filter(name => name.endsWith(".json")); } catch { return []; }
  return names.map(name => JSON.parse(readFileSync(join(dir, name), "utf8")) as Record<string, any>);
}

test("(a) the report file of an adopted request says `source: \"pane\"` and the floor it was placed at", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane", "the record names the pane (A2, already green)");
  const adopted = reportsIn(ws.state, ws.id).find(report => report.requestId === seen.request.id);
  assert.ok(adopted, "the adopted request has a report file of its own");
  assert.equal(adopted.source, "pane", "the file on disk names the pane, not the CLI");
  assert.equal(adopted.floor, seen.request.floor, "and the floor the request was placed at");
  assert.ok(Number.isInteger(seen.request.floor) && seen.request.floor >= 0, `the floor is a floor: ${seen.request.floor}`);
  // The earlier request was sent through the CLI: its file says so, and has no floor to place.
  const kept = JSON.parse(readFileSync(reportFile(ws.state, ws.id, requestId), "utf8")) as Record<string, any>;
  assert.equal(kept.source, "cli");
  assert.equal("floor" in kept, false, "a CLI request has no floor: the key is absent, not null");
});

test("(b) a request the CLI sent says `source: \"cli\"` and carries no `floor`, in the file and in `report`", async t => {
  const ws = workspace(t);
  // The worker answers its brief and is idle: `send` is the CLI's own way of placing a request.
  const { requestId } = settled(ws);
  ws.snapshot.agents[1].agent_status = "idle";
  delete (ws.snapshot.agents[1] as Record<string, unknown>).state_change_seq;
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  await ws.control.status(ws.id);
  const sent = (await ws.control.run("send", ws.id, "a brief from the CLI")) as { worker?: Record<string, any> };
  const cliRequest = sent.worker?.request as Record<string, any> | undefined;
  assert.ok(cliRequest && cliRequest.id !== requestId, "the CLI placed a new request");
  const file = JSON.parse(readFileSync(reportFile(ws.state, ws.id, cliRequest!.id), "utf8")) as Record<string, any>;
  assert.equal(file.source, "cli", "a request the plugin sent itself is a CLI request");
  assert.equal("floor" in file, false, "and has no floor: the key is absent, not null");
  const entry = (await ws.control.report(ws.id)) as Record<string, any>;
  assert.equal(entry.requestId, cliRequest!.id);
  assert.equal(entry.source, "cli", "the served report says the same as the file");
  assert.equal("floor" in entry, false);
});

test("(c) the handoff edge of an adopted request is `adopted`/`pane`; no `dispatched` edge is made for it", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  const adoptedId = seen.request.id as string;
  assert.notEqual(adoptedId, requestId, "the pane's turn took the earlier request's place");
  const history = (await ws.control.history(ws.id)) as { events: Record<string, any>[] };
  // `handoffsOf` reads the source of a request from the report shape `history` gathers. The event carries
  // how the request started; the file is where an earlier request keeps it.
  const asked = history.events.filter(event => event.kind === "request")
    .map(event => ({ current: event.current === true, report: { requestId: event.requestId, startedAt: event.at, phaseAt: event.at,
      phase: event.phase, source: event.source, result: event.outcome ? { status: event.outcome } : null } }));
  const edges = handoffsOf({ worker: ws.store.get(ws.id).worker, requests: asked, liveWaiting: null });
  const mine = edges.filter(edge => edge.requestId === adoptedId);
  assert.deepEqual(mine.filter(edge => edge.phase === "dispatched"), [], "the parent did not dispatch this turn");
  const adopted = mine.filter(edge => edge.phase === "adopted");
  assert.equal(adopted.length, 1, "exactly one `adopted` edge for the request, not two");
  assert.equal(adopted[0]!.origin, "pane", "the person in the pane is the origin, not the CLI");
  assert.equal(adopted[0]!.fromId, `parent:term_parent`, "the edge still runs from the parent's pane");
  assert.equal(adopted[0]!.toId, `worker:${ws.id}`);
  assert.equal(typeof adopted[0]!.at, "string", "and it is dated by the moment the request was placed");
  const earlier = edges.filter(edge => edge.requestId === requestId);
  assert.equal(earlier.filter(edge => edge.phase === "dispatched").length, 1, "a normal request keeps its `dispatched` edge");
  assert.equal(earlier.find(edge => edge.phase === "dispatched")!.origin, "cli");
});

test("(d) the `request` line of `history` for an adopted turn says it was typed in the pane", async t => {
  const ws = workspace(t);
  settled(ws);
  const rows = [{ type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } },
    { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(90), message: { role: "user", content: "continue" } }];
  writeFileSync(ws.file, JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n" + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.source, "pane");
  const history = (await ws.control.history(ws.id)) as { events: Record<string, any>[] };
  const mine = history.events.filter(event => event.kind === "request").at(-1)!;
  assert.equal(mine.requestId, seen.request.id);
  assert.equal(mine.source, "pane", "the event carries the source the line is built from");
  // The renderer of `history` is a pure function over those events; the label is the one `status` uses.
  const source = readFileSync(new URL("../plugin/agents/server/delegate.mjs", import.meta.url), "utf8");
  const label = "${e.source === \"pane\" ? \" (typed in the pane)\" : \"\"}";
  assert.ok(source.includes(label), "the `request` line of `history` names a turn typed in the pane");
  const line = source.slice(source.indexOf("const what = e.kind === \"spawn\""));
  const request = line.slice(line.indexOf(": e.kind === \"request\""), line.indexOf(": e.kind === \"model\""));
  assert.ok(request.indexOf(label) > request.indexOf("${e.phase}"), "the label sits right after the phase, as on the `status` line");
  // The same word `status` prints, so a parent reading either sees one label, not two.
  assert.ok(source.includes("source === \"pane\" ? \" (typed in the pane)\" : \"\""), "`ls`/`status` already use this word");
});

test("(e) a transport error is recorded as `control_failed` with its reason, and a reason that is a secret is redacted", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws);
  ws.snapshot.agents[1].agent_status = "idle";
  delete (ws.snapshot.agents[1] as Record<string, unknown>).state_change_seq;
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  await ws.control.status(ws.id);
  // The transport fails with a reason the parent cannot infer from the code. The controller is built on
  // what it is given, so the failure is put where it happens: a Herdr call that throws.
  const boom = new Error("boom token=zqxsecretzqx");
  let armed = false;
  const herdr = { snapshot: async () => JSON.parse(JSON.stringify(ws.snapshot)), key: "a4" };
  const failing = new Proxy(herdr as Record<string, unknown>, {
    get(target, property) {
      if (property in target) return target[property as string];
      return () => { if (armed) throw boom; return { ok: true }; };
    },
  });
  const control = (await import(controlModule)).controller(failing as never, ws.store, { state: ws.state, config: join(ws.state, "..", "config") } as never, {} as never) as { run(command: string, ref: string, value?: string): Promise<Record<string, any>> };
  armed = true;
  const reply = await control.run("send", ws.id, "another brief");
  assert.equal(reply.ok, false, "the failure is answered, not thrown at the caller");
  assert.equal(reply.worker?.error, "control_failed", "the code the parent already reads is unchanged");
  assert.equal(typeof reply.worker?.errorDetail, "string", "the answer carries the reason beside the code");
  assert.equal(reply.worker?.errorDetail, "(redacted)", "a message that names a token is not kept");
  const recorded = ws.store.get(ws.id).worker as Record<string, any>;
  assert.equal(recorded.errorStage, "prompt", "the stage that failed is still recorded");
  assert.equal(recorded.error, "control_failed", "the record keeps the code");
  assert.equal(recorded.errorDetail, "(redacted)", "and the reason, redacted, never the secret itself");
  assert.ok(!JSON.stringify(recorded).includes("zqxsecretzqx"), "the secret is gone from the record");
});

// ---- A4 §4: the code says a call failed; the detail says why, in one bounded line ----

test("(e2) the detail is one line, cut to 200 characters, and null when there is no message to give", async () => {
  const { errorDetailOf } = await import(controlModule) as unknown as { errorDetailOf(error: unknown): string | null };
  assert.equal(errorDetailOf(new Error("a\nb\tc\r\nd")), "a b c d", "the newlines and the tab become spaces: a log line, not a paragraph");
  assert.equal(errorDetailOf(new Error("  spaced   out  ")), "spaced out", "trimmed, and runs of spaces collapsed");
  assert.equal(errorDetailOf(new Error("   \n\t  ")), null, "whitespace alone is no reason to give");
  assert.equal(errorDetailOf(undefined), null);
  assert.equal(errorDetailOf({}), null, "an object with no message has no detail");
  assert.equal(errorDetailOf(Object.assign(new Error("x"), { message: 42 })), null, "a message that is not text is no detail");
  const long = errorDetailOf(new Error("z".repeat(500)));
  assert.equal(long?.length, 200, "the detail is bounded");
  assert.equal(long, "z".repeat(200));
  // A message may name a credential: it is replaced whole, before or after the cut.
  for (const secret of ["token=abc", "Authorization: Bearer x", "password=hunter2", "api_key=1", "api-key=1", "the SECRET is 1",
    `prefix ${"y".repeat(300)} token=abc`]) {
    assert.equal(errorDetailOf(new Error(secret)), "(redacted)", `${secret.slice(0, 20)} is redacted, not trimmed`);
  }
  assert.equal(errorDetailOf(new Error("Tokenize the input")), "(redacted)", "the match is case-insensitive, and says nothing about what matched");
});

test("(e3) `status` prints the reason under the line, `report` carries it, and only while there is an error", async t => {
  const ws = workspace(t);
  // A worker with a code and a reason on its record, as a failed call leaves it.
  const { worker } = settled(ws);
  (ws.store as unknown as RawStore).transaction(() => (ws.store as unknown as RawStore).db.prepare("UPDATE workers SET body=? WHERE id=?")
    .run(JSON.stringify({ ...ws.store.get(ws.id).worker, status: "starting", error: "control_failed", errorStage: "placement",
      errorDetail: "the Herdr socket was closed mid-call" }), ws.id));
  const [shown] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(shown.errorDetail, "the Herdr socket was closed mid-call", "the record is shown with its reason");
  const source = readFileSync(new URL("../plugin/agents/server/delegate.mjs", import.meta.url), "utf8");
  assert.ok(source.includes("${x.errorDetail ? `\\n   why: ${x.errorDetail}` : \"\"}"), "`status` prints the reason as its own line");
  assert.ok(!source.slice(source.indexOf("case \"ls\": {"), source.indexOf("case \"status\":")).includes("why:"), "`ls` is one line per worker and stays that way");
  // The report keeps it beside the code, and says null when there is nothing to explain.
  const entry = (await ws.control.report(ws.id)) as Record<string, any>;
  assert.equal(entry.errorDetail, "the Herdr socket was closed mid-call");
  assert.equal(entry.error, "control_failed");
  // A worker whose last call succeeded carries no reason at all.
  const clean = workspace(t);
  const ok = settled(clean);
  const body = clean.store.get(clean.id).worker;
  (clean.store as unknown as RawStore).transaction(() => (clean.store as unknown as RawStore).db.prepare("UPDATE workers SET body=? WHERE id=?")
    .run(JSON.stringify({ ...body, error: undefined, errorStage: undefined, errorDetail: undefined }), clean.id));
  const entry2 = (await clean.control.report(clean.id)) as Record<string, any>;
  assert.equal(entry2.errorDetail, null, "no error, no reason to show: null, not a stale line");
  assert.equal(ok.requestId.length > 0, true);
});

test("(e4) every place that sets the code sets the reason, and every place that clears the code clears the reason", async () => {
  // The pair is written and cleared together or it drifts: a worker that failed once and was then
  // launched cleanly would keep showing a `why:` for an error that is over. `control.mjs` ships no
  // declaration file, so the sites are read, not driven: a successful re-dispatch needs a whole
  // Herdr (the CLI fixture), which this file does not build.
  const source = readFileSync(new URL(controlModule, import.meta.url), "utf8");
  const sets = source.split("worker.errorDetail = errorDetailOf(error)").length - 1;
  assert.equal(sets, 2, "the two places that assign `worker.error` (the prompt, the launch) carry their reason");
  assert.equal(source.split("error: diagnostic(error), errorDetail: errorDetailOf(error)").length - 1, 1,
    "and `retire` carries it on the worker it returns");
  assert.equal(source.split("worker.error = diagnostic(error)").length - 1, 2, "two assignments, two reasons: the counts move together");
  assert.ok(source.includes("error: undefined, errorStage: undefined, errorDetail: undefined"),
    "a dispatch that goes out clears the code and the reason together");
  assert.ok(source.includes('for (const field of ["error", "errorDetail", "errorStage", "cleanup"]) delete worker[field]'),
    "a fresh launch clears them too");
  assert.ok(source.includes("delete worker.errorDetail"), "and an observation that sees the prompt land does the same");
});

test("(e5) a Herdr that cannot be read says so with a reason: the observation's own answer carries it", async t => {
  // `status`/`ls` when Herdr is down is the one answer a parent reads to decide whether to retry: an
  // `online: false` with `control_failed` alone cannot tell a closed socket from a refused prompt. The
  // observation returns the reason beside the code, and it is the same bounded, redacted line a worker's
  // `errorDetail` is — the snapshot is where the transport fails.
  const snapshotError = (ws: ReturnType<typeof workspace>, error: Error) => {
    const herdr = { snapshot: async () => { throw error; } };
    return (controller)(herdr as never, ws.store, { state: ws.state, config: join(ws.state, "..", "config") } as never, {} as never) as ControllerShape;
  };
  const ws = workspace(t);
  settled(ws);
  const secret = "socket gone\ntoken=zz";
  const down = await snapshotError(ws, new Error(secret)).status(ws.id) as Record<string, any>;
  assert.equal(down.online, false, "the answer says Herdr could not be read");
  assert.equal(down.reason, "control_failed", "and the code is the one it already used");
  assert.equal(down.errorDetail, "(redacted)", "the reason names a token, so it is replaced whole — never printed");
  assert.ok(!JSON.stringify(down).includes("zz"), "the secret reached nothing in the answer");

  // A plain failure: one line, cut to the bound, so a stale banner stays a banner.
  const long = `first\nsecond\t${"z".repeat(400)}`;
  const plain = await snapshotError(ws, new Error(long)).status(ws.id) as Record<string, any>;
  assert.equal(plain.online, false);
  assert.equal(typeof plain.errorDetail, "string");
  assert.equal(plain.errorDetail.length, 200, "the detail is bounded at 200 characters");
  assert.ok(!/[\r\n\t]/.test(plain.errorDetail), "and it is one line: a newline would break the `why:` line that prints it");
  assert.ok(plain.errorDetail.startsWith("first second zzz"), `the line is the message, normalised: ${plain.errorDetail.slice(0, 30)}`);

  // The records are still shown, stale, beside the reason: an offline read is never an empty answer.
  assert.equal(plain.workers.length, 1);
  assert.equal(plain.workers[0].stale, true);

  // `results` — the poll a parent runs between turns — keeps the same reason beside its `online: false`; it used to drop it.
  const polled = await snapshotError(ws, new Error(secret)).results({ all: true }) as Record<string, any>;
  assert.equal(polled.online, false);
  assert.equal(polled.reason, "control_failed");
  assert.equal(polled.errorDetail, "(redacted)");
  assert.ok(!JSON.stringify(polled).includes("zz"), "the secret reached nothing in the poll either");
});

test("a user row that straddles a read chunk is still found: the backward read keeps the line that crosses the boundary", t => {
  const c = conversation(t);
  const prior = randomUUID();
  c.write([user(prior, null, "the earlier brief", 1)]);
  const typed = randomUUID();
  const text = `continue ${"x".repeat(4_000)}`;
  c.write([user(typed, prior, text, 90)]);
  const userEnd = statSync(c.file).size;
  const userLength = Buffer.byteLength(JSON.stringify(user(typed, prior, text, 90))) + 1;
  // One assistant row after it, sized so the 1 MiB chunk read from the end starts inside the user row.
  const CHUNK = 1024 * 1024;
  const tail = CHUNK - Math.floor(userLength / 2);
  const answer = assistant(randomUUID(), typed, "", 91);
  const bare = Buffer.byteLength(JSON.stringify(answer)) + 1;
  (answer.message.content[0] as { text: string }).text = "y".repeat(tail - bare);
  c.write([answer]);
  const size = statSync(c.file).size;
  assert.equal(size - userEnd, tail, "the tail is the planned size");
  assert.ok(size - CHUNK > userEnd - userLength && size - CHUNK < userEnd, "the chunk boundary falls inside the user row");

  const proof = adoptPrompt(c.state, c.id);
  assert.ok(proof, "the user row across the chunk boundary is evidence of the turn");
  assert.equal(proof.text, text);
  assert.equal(proof.offset, userEnd - userLength, "its own first byte, not the boundary");
  assert.equal(proof.leaf, prior);
});

test("a turn typed after an interrupted one waits until the interrupted result reached the parent: neither result is left pending (T13)", async t => {
  const ws = workspace(t);
  const { requestId } = settled(ws, { result: { status: "interrupted" }, delivery: { phase: "pending", outcome: "interrupted", result: { status: "interrupted" } } });
  const header = JSON.stringify({ type: "session", version: 3, id: ws.id }) + "\n";
  const oldUser = { type: "message", id: randomUUID(), parentId: null, timestamp: stamp(1), message: { role: "user", content: BRIEF } };
  const aborted = { type: "message", id: randomUUID(), parentId: oldUser.id, timestamp: stamp(2), message: { role: "assistant", stopReason: "aborted", content: [] } };
  const typed = { type: "message", id: randomUUID(), parentId: aborted.id, timestamp: stamp(90), message: { role: "user", content: "continue" } };
  const answer = { type: "message", id: randomUUID(), parentId: typed.id, timestamp: stamp(91), message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "carried on" }] } };
  writeFileSync(ws.file, header + [oldUser, aborted, typed].map(row => JSON.stringify(row)).join("\n") + "\n");
  // The parent's Pi conversation is live in its terminal, so the interrupted result is about to reach it.
  (ws.snapshot.agents[0] as Record<string, unknown>).agent_session = { agent: "pi", ...parentSession };

  // The person typed "continue" before the parent took the interrupted result: it is not replaced.
  const [seen] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.equal(seen.request.id, requestId, "the interrupted request keeps its place while its result is queued");
  const raw = ws.store as unknown as RawStore;
  assert.equal((raw.get(ws.id).worker.request as Record<string, any>).delivery.result.status, "interrupted", "its result still waits for the parent's inbox");

  // The continuation ends before the next observation; meanwhile the parent's inbox took the interrupted result.
  appendFileSync(ws.file, JSON.stringify(answer) + "\n");
  const record = raw.get(ws.id).worker;
  record.request.delivery = { session: record.request.delivery.session, phase: "accepted", outcome: "interrupted", acceptedAt: Date.now() };
  raw.db.prepare("UPDATE workers SET body = ?, rev = rev + 1 WHERE id = ?").run(JSON.stringify(record), ws.id);
  ws.snapshot.agents[1].agent_status = "idle";
  (ws.snapshot.agents[1] as Record<string, unknown>).completion_seq = 5;
  const [done] = (await ws.control.status(ws.id)).workers as Record<string, any>[];
  assert.notEqual(done.request.id, requestId, "the continuation is adopted once the interrupted result was delivered");
  assert.equal(done.request.source, "pane");
  assert.equal(done.request.outcome, "reply");
  assert.equal((raw.get(ws.id).worker.request as Record<string, any>).delivery.result.reply, "carried on", "and its own answer is queued for the parent");
  const kept = JSON.parse(readFileSync(reportFile(ws.state, ws.id, requestId), "utf8")) as Record<string, any>;
  assert.equal(kept.delivery.phase, "accepted", "the interrupted request's report says the parent took it");
  assert.equal("paneTurnSeen" in done, false, "the witness is internal");
});
