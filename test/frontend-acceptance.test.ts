import assert from "node:assert/strict";
import test from "node:test";

const gates = "../scripts/frontend/acceptance-gates.mjs";
test("acceptance cannot pass incomplete rows or missing health/cleanup", async () => {
  const { matrix, passed, gridMatches, watchVerdict } = await import(gates);
  const table = matrix({ 1: { status: "pass" } });
  assert.equal(table.length, 17);
  assert.equal(table[1].status, "not-run");
  assert.equal(table[16].status, "deferred");
  assert.equal(passed(table, true, true), false);
  const all = table.map((row: { row: number; status: string }) => ({ ...row, status: row.status === "not-run" ? "pass" : row.status }));
  assert.equal(passed(all, true, true), true);
  assert.equal(passed(all, false, true), false);
  assert.equal(passed(all, true, false), false);
  assert.equal(gridMatches([" A ", "   ", "B  "], [" A", "", "B"], 3, 3, 3, 3), true);
  assert.equal(gridMatches([" A ", "   ", "B  "], ["A", "", "B"], 3, 3, 3, 3), false);
  assert.equal(gridMatches([" A ", "   ", "B  "], [" A", "B"], 3, 3, 3, 3), false);
  assert.equal(gridMatches([" A ", "   ", "B  "], [" A", "", "B"], 2, 3, 3, 3), false);
  const keyError = { type: "error", code: "read_only" };
  const receipt = { type: "input-result", id: 41, pane_id: "w1:p1", ok: false, code: "read_only" };
  assert.equal(watchVerdict({ mode: "observe" }, keyError, { ...keyError }, receipt, 41, "w1:p1"), true);
  assert.equal(watchVerdict({ mode: "observe" }, keyError, undefined, receipt, 41, "w1:p1"), false);
  assert.equal(watchVerdict({ mode: "observe" }, keyError, { ...keyError }, { ...receipt, id: 42 }, 41, "w1:p1"), false);
});

test("private Herdr ignores inherited canary routing and rolls back a startup fault", { skip: process.platform !== "linux", timeout: 40_000 }, async () => {
  const module = "../scripts/frontend/fixture-runtime.mjs";
  const { fixtureHerdr, scope } = await import(module);
  const run = scope();
  const previous = process.env.HERDR_SOCKET_PATH;
  try {
    const canary = await fixtureHerdr(run, { name: "canary" });
    process.env.HERDR_SOCKET_PATH = canary.socket;
    const before = canary.snapshot();
    const fixture = await fixtureHerdr(run, { name: "target" });
    assert.notEqual(fixture.socket, canary.socket);
    assert.throws(() => fixture.write(["workspace", "create", "--cwd", canary.root, "--no-focus"]), /fixture/);
    fixture.write(["workspace", "create", "--cwd", fixture.root, "--no-focus"]);
    assert.deepEqual(canary.snapshot().workspaces, before.workspaces);
    await assert.rejects(fixtureHerdr(run, { name: "fault", afterSpawn: () => { throw new Error("fixture fault"); } }), /fixture fault/);
  } finally {
    if (previous === undefined) delete process.env.HERDR_SOCKET_PATH;
    else process.env.HERDR_SOCKET_PATH = previous;
    assert.equal(await run.close(), true);
  }
});
