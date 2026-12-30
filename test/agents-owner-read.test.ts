// `herdgate agents <read> --owner` (plugin/agents/server/owner.mjs): the fleet on this machine,
// read by a caller with no Herdr pane — the herdr-app mod, a shell, a script.
//
// What this file pins, and why it is not the pane's own test:
//   • the set of commands that arrive here is the read-only one. A write (`close`, `send`, `keys`)
//     is refused with a sentence, not silently run against the machine's whole fleet.
//   • the mapping from a command and its flags to what the controller is asked is a pure function,
//     so every refusal (`--limit` on anything but trace, a missing id, an out-of-range limit) is
//     tested by calling it, with no Herdr session and no store.
//   • the one thing only the wire could tell us: with no scope, `ownedBy` answers true for every
//     record, which is what makes the read machine-wide instead of a pane's. That is pinned
//     against the real controller, in a temp state directory, in the second half.
import assert from "node:assert/strict";
import test from "node:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OWNER_READS, open, read } from "../plugin/agents/server/owner.mjs";
import { herdrCli } from "../plugin/agents/server/herdr.mjs";
import { controller } from "../plugin/agents/server/control.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";

const ID = "9f787507-4345-4bdc-a4a9-15cee95eae47";
const REQUEST = "beeeefd9-cf5c-467d-8142-540928ce6162";
const PARENT = { pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", cwd: "/" };

test("the owner's channel serves reads only", () => {
  assert.deepEqual([...OWNER_READS].sort(), ["ls", "report", "results", "status", "trace"]);
  // A write is not a read someone can ask for by adding a flag.
  for (const write of ["close", "send", "keys", "start", "advisor", "retire", "forget"]) {
    assert.equal(OWNER_READS.has(write), false, `${write} must stay out of the owner's channel`);
  }
});

test("each read says what the controller is asked, and how the text is drawn", () => {
  assert.deepEqual(read("ls", {}, undefined), { at: "status", args: [undefined], render: { all: false, verify: false, worker: undefined, request: undefined } });
  assert.deepEqual(read("status", {}, ID), { at: "status", args: [ID], render: { all: false, verify: false, worker: undefined, request: undefined } });
  assert.deepEqual(read("status", {}, undefined).at, "status", "status with no id is the whole fleet, as ls is");
  assert.deepEqual(read("report", { request: REQUEST }, ID), { at: "report", args: [ID, REQUEST], render: { all: false, request: REQUEST } });
  assert.deepEqual(read("trace", { request: REQUEST, cursor: "c1", limit: "10" }, ID),
    { at: "trace", args: [ID, { requestId: REQUEST, cursor: "c1", limit: 10 }], render: { all: false } });
  // `-a` and `--all` are the same flag, and `results` passes the narrowings it was given.
  assert.deepEqual(read("results", { a: true, verify: true, worker: ID }, undefined),
    { at: "results", args: [{ all: true, verify: true, worker: ID, request: undefined }],
      render: { all: true, verify: true, worker: ID, request: undefined } });
  assert.equal(read("ls", { all: true }, undefined).render.all, true);
});

test("a flag on the wrong read is a sentence, not a silent no-op", () => {
  assert.throws(() => read("ls", { limit: "5" }, undefined), /--limit is for trace/);
  assert.throws(() => read("status", { limit: "5" }, ID), /--limit is for trace/);
  assert.throws(() => read("trace", { limit: "0" }, ID), /--limit from 1 to 200/, "zero events is not a page");
  assert.throws(() => read("trace", { limit: "201" }, ID), /--limit from 1 to 200/);
  assert.throws(() => read("trace", { limit: "ten" }, ID), /--limit from 1 to 200/, "a word is not a count");
  assert.throws(() => read("report", {}, undefined), /Use report <id>/);
  assert.throws(() => read("trace", {}, undefined), /Use trace <id>/);
  // A request ID is passed through as typed: the controller refuses a malformed one, so the
  // sentence names the shape rather than saying nothing matched.
  assert.equal(read("report", { request: "not-a-uuid" }, ID).args[1], "not-a-uuid");
});

// The second half: the machine-wide read, against the real controller.
const WORKERS = [
  // One worker per parent terminal, as a machine with several panes has them.
  { id: "aaaa0001-0000-4000-8000-000000000001", terminal: "term_one" },
  { id: "aaaa0002-0000-4000-8000-000000000002", terminal: "term_two" },
  { id: "aaaa0003-0000-4000-8000-000000000003", terminal: "term_parent" },
].map(({ id, terminal }, at) => ({
  id, workflowId: id, mode: "advisor", role: "advisor", name: `hg-advisor-${id.slice(0, 8)}`,
  status: "closed", createdAt: 1_700_000_000_000 + at, terminalId: `term_${id.slice(0, 4)}`,
  paneId: `w1:p${at}`, workspaceId: "w1", tabId: "w1:t2", cwd: "/", log: [],
  parent: { paneId: `w1:p${at + 1}`, terminalId: terminal, workspaceId: "w1", tabId: "w1:t1" },
  request: { id: `beeeefd9-0000-4000-8000-00000000000${at}`, phase: "settled", at: 1_700_000_000_000 + at,
    startedAt: 1_700_000_000_000 + at, result: { status: "reply", reply: "done" },
    delivery: { phase: "accepted", outcome: "reply", acceptedAt: 1_700_000_000_000 + at + 1 } },
}));

// Herdr as it is now: the parent's pane is live, the other panes are gone. A pane's own read
// would show one of these workers; the owner's read must show all three.
const herdr = { snapshot: async () => ({ workspaces: [{ workspace_id: "w1" }], panes: [PARENT],
  agents: [{ ...PARENT, name: "parent", agent: "pi", agent_status: "idle" }] }) };

function registry(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-owner-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  const store = new Store(databasePath(state));
  t.after(() => store.close());
  (store as unknown as { add(rows: unknown[]): void }).add(WORKERS);
  return { store, dirs: { state, config: join(dir, "config") } };
}

test("`ls` without `-a` names the open workers, in JSON as in text", () => {
  // Every fixture worker is closed, so the open list is what `-a` widens: the caller asks for one
  // shape and gets what the command says it lists, not the machine's whole history.
  assert.equal(open(WORKERS[0]), false);
  assert.equal(open({ status: "working" }), true);
  assert.equal(open({ status: "gone" }), false);
  assert.equal(open({ status: "closed", worktree: { state: "kept" } }), true, "a closed worker whose checkout could not be removed is still listed");
  assert.equal(open({}), true, "nothing on the record is not a reason to hide it");
});

test("with no pane to scope to, every worker on the machine is read", async (t) => {
  const { store, dirs } = registry(t);
  const owner = controller(herdr as never, store, dirs as never, {} as never, {} as never);
  const all = await owner.status();
  assert.equal(all.online, true);
  assert.deepEqual(all.workers.map((w: { id: string }) => w.id).sort(), WORKERS.map((w) => w.id).sort(),
    "the owner's read is the machine's fleet, not one pane's");
  // The same registry, read the way a pane reads it: only the worker whose parent is that pane.
  const pane = controller(herdr as never, store, dirs as never, { pane: PARENT.pane_id, workspace: "w1", tab: "w1:t1", terminal: "term_parent" } as never, { scope: "term_parent" } as never);
  const mine = await pane.status();
  assert.deepEqual(mine.workers.map((w: { id: string }) => w.id), [WORKERS[2].id],
    "a pane still sees its own workers, which is why the mod needs --owner");
});

test("a thin PATH still finds herdr where its installer puts it", async (t) => {
  // Measured in a herdr-app pane: the terminal's PATH was /usr/local/sbin:…:/snap/bin and had no
  // ~/.local/bin, where Herdr's installer puts `herdr`; `herdr plugin config-dir` then failed as
  // "command_failed" and a report could not be read there. With no HERDR_BIN_PATH, the folders are
  // tried after the PATH; an explicit HERDR_BIN_PATH is still the caller's decision and no fallback.
  const home = mkdtempSync(join(tmpdir(), "hg-herdr-bin-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, ".local", "bin"), { recursive: true });
  const empty = join(home, "empty");
  mkdirSync(empty);
  const bin = join(home, ".local", "bin", "herdr");
  writeFileSync(bin, "#!/bin/sh\necho '{\"result\":{\"found\":true}}'\n");
  chmodSync(bin, 0o755);
  const out = await herdrCli({ HOME: home, PATH: empty } as never).text(["status", "--json"]);
  assert.equal(out.trim(), '{"result":{"found":true}}');
  await assert.rejects(
    () => herdrCli({ HOME: home, PATH: empty, HERDR_BIN_PATH: join(home, "nope") } as never).text(["status", "--json"]),
    /Herdr status --json: command_failed/, "an explicit HERDR_BIN_PATH is not second-guessed");
});

test('owner projections show live panes without recovering leases or writing worker history', async t => {
  const { store, dirs } = registry(t);
  const id = WORKERS[0].id;
  store.db.prepare(`UPDATE workers SET body=json_set(body,'$.status','working'), token='abandoned', holder=2147483647 WHERE id=?`).run(id);
  const raw = () => store.db.prepare('SELECT * FROM workers ORDER BY id').all();
  const before = raw();
  const view = Store.snapshot(databasePath(dirs.state));
  const owner = controller(herdr as never, view as never, dirs, {}, {});
  assert.equal((await owner.status(id)).workers[0].status, 'gone');
  assert.equal((await owner.results({ all: true })).waiting, 3);
  assert.deepEqual(raw(), before);
  assert.equal(view.get(id).worker.status, 'working');
  assert.deepEqual(Store.snapshot(join(dirs.state, 'missing.sqlite')).rows(), []);
  assert.equal(existsSync(join(dirs.state, 'missing.sqlite')), false);
});
