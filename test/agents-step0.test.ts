// herdgate-teams ticket 01 (step 0): fixes that need the controller in-process — a real Store in a temp
// state directory and a hand-made Herdr snapshot, the way agents-review-index.test.ts drives it — so a
// write by "another process" can be placed exactly between two steps of one command.
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";

// control.mjs ships no declaration file; the import is typed at the boundary.
const controlModule = "../plugin/agents/server/control.mjs";
const { controller } = await import(controlModule) as unknown as {
  controller: (herdr: unknown, store: unknown, dirs: unknown, selection: unknown, options?: { scope?: string }) => {
    forgetDead(options?: { note?: string; dryRun?: boolean }): Promise<{ ok: boolean; forgotten: { workerId: string }[]; kept: { workerId: string; reason: string }[] }>;
  };
};

const W1 = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
const W2 = "0f6d3f4e-6b1e-4a7e-9d5e-2f1f6f8e9a1b";
const R1 = "3711595e-c865-431a-94aa-e63acde63758";
const R2 = "4e691948-0000-4000-8000-000000000002";
const SESSION = { kind: "id", value: "parent-session" };
const PARENT = { pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", cwd: "/" };
const selection = { pane: PARENT.pane_id, workspace: PARENT.workspace_id, terminal: PARENT.terminal_id, tab: PARENT.tab_id, session: SESSION };
// Herdr as it is now: only the parent's pane, with its Pi conversation. Every worker's pane is gone.
const herdr = { snapshot: async () => ({ workspaces: [{ workspace_id: "w1" }], panes: [PARENT],
  agents: [{ ...PARENT, name: "parent", agent: "pi", agent_status: "idle", agent_session: { ...SESSION, agent: "pi", source: "herdr:pi" } }] }) };

function deadWorker(id: string, requestId: string, createdAt: number) {
  return { id, workflowId: id, mode: "advisor", role: "advisor", name: `hg-advisor-${id.slice(0, 8)}`, status: "idle", createdAt,
    terminalId: `term_${id.slice(0, 4)}`, paneId: `w1:p${createdAt}`, workspaceId: "w1", tabId: "w1:t2", cwd: "/",
    parent: { paneId: PARENT.pane_id, terminalId: PARENT.terminal_id, workspaceId: "w1", tabId: PARENT.tab_id }, log: [],
    request: { id: requestId, phase: "settled", at: createdAt, startedAt: createdAt, result: { status: "reply", reply: "done" },
      delivery: { session: SESSION, phase: "accepted", outcome: "reply", acceptedAt: createdAt + 1 } } };
}

function registryWith(t: TestContext, workers: object[]) {
  const dir = mkdtempSync(join(tmpdir(), "hg-step0-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  const store = new Store(databasePath(state));
  t.after(() => store.close());
  (store as unknown as { add(rows: unknown[]): void }).add(workers);
  return { store, dirs: { state, config: join(dir, "config") } };
}

test("forget --dead writes each row as it is when its lock is taken: a verdict recorded meanwhile by another process survives", async t => {
  const { store, dirs } = registryWith(t, [deadWorker(W1, R1, 2000), deadWorker(W2, R2, 1000)]);
  // Another process gives W2's answer its verdict while forget --dead is busy with W1 (the newer row goes first).
  const control = (store as unknown as { control: (id: string, fn: (worker: Record<string, any>, save: (value: unknown) => void) => unknown) => Promise<unknown> }).control.bind(store);
  let raced = false;
  (store as unknown as { control: typeof control }).control = async (id: string, fn: Parameters<typeof control>[1]) => {
    const result = await control(id, fn);
    if (id === W1 && !raced) {
      raced = true;
      await control(W2, (worker: Record<string, any>, save: (value: unknown) => void) => {
        save({ ...worker, request: { ...worker.request, verdict: { decision: "accept", note: "checked", at: 5000, by: "parent" } } });
      });
    }
    return result;
  };
  const result = await controller(herdr, store, dirs, selection, { scope: PARENT.terminal_id }).forgetDead({ note: "panes are gone" });
  assert.ok(raced, "the other process wrote between the two rows");
  assert.deepEqual(result.forgotten.map(entry => entry.workerId).sort(), [W1, W2].sort(), JSON.stringify(result.kept));
  const request = store.get(W2).worker.request as Record<string, any>;
  assert.equal(request.retirement?.reason, "forgotten", "W2 is forgotten");
  assert.deepEqual(request.verdict, { decision: "accept", note: "checked", at: 5000, by: "parent" }, "the verdict written meanwhile is not overwritten by the stale row");
});

test("forget --dead keeps, and names, a row whose request changed after the pass read it", async t => {
  const { store, dirs } = registryWith(t, [deadWorker(W1, R1, 2000), deadWorker(W2, R2, 1000)]);
  const control = (store as unknown as { control: (id: string, fn: (worker: Record<string, any>, save: (value: unknown) => void) => unknown) => Promise<unknown> }).control.bind(store);
  let raced = false;
  (store as unknown as { control: typeof control }).control = async (id: string, fn: Parameters<typeof control>[1]) => {
    const result = await control(id, fn);
    if (id === W1 && !raced) {
      raced = true;
      // The parent sent W2 a new request in the meantime: the answer the pass saw is no longer W2's current one.
      await control(W2, (worker: Record<string, any>, save: (value: unknown) => void) => {
        save({ ...worker, lastRequestId: worker.request.id, request: { id: "51d3f2a6-0000-4000-8000-000000000003", phase: "working", at: 6000, startedAt: 6000, delivery: { session: SESSION, phase: "pending" } } });
      });
    }
    return result;
  };
  const result = await controller(herdr, store, dirs, selection, { scope: PARENT.terminal_id }).forgetDead();
  assert.deepEqual(result.forgotten.map(entry => entry.workerId), [W1]);
  assert.match(result.kept.find(entry => entry.workerId === W2)?.reason ?? "", /another request/, JSON.stringify(result.kept));
  const request = store.get(W2).worker.request as Record<string, any>;
  assert.equal(request.id, "51d3f2a6-0000-4000-8000-000000000003", "the new request is untouched");
  assert.equal(request.retirement, undefined);
  assert.equal(request.phase, "working");
});
