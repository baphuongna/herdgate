// The `AgentDriver` seam (plugin/agents/server/driver.mjs; herdgate-teams 02 §4): what depends on
// the agent kind is asked of the record's driver. Pi's launches, identifies,
// delivers and interrupts exactly as the controller did before the seam.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { DRIVER_KINDS, driverOf, piDriver } from "../plugin/agents/server/driver.mjs";
import { sessionDir } from "../plugin/agents/server/transcript.mjs";

function state(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-driver-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a record without a kind is a Pi; Codex and agy have drivers; an unknown kind has none", () => {
  assert.equal(driverOf({}), piDriver);
  assert.equal(driverOf({ kind: "pi" }), piDriver);
  assert.equal(driverOf(undefined), piDriver);
  assert.equal(driverOf({ kind: "codex" }).kind, "codex");
  assert.equal(driverOf({ kind: "agy" }).kind, "agy");
  assert.deepEqual(DRIVER_KINDS, ["pi", "claude", "codex", "agy"]);
  assert.throws(() => driverOf({ kind: "opencode" }), /No agent driver for opencode/);
});

test("Pi's launch arguments are the controller's former ones: a handoff as always, a read-only role without MCP", () => {
  assert.deepEqual(piDriver.launch({ id: "w1", sessionDir: "/s", model: "m", thinking: "high", readOnly: false }),
    { args: ["--session-dir", "/s", "--session-id", "w1", "--model", "m", "--thinking", "high"], env: {}, sessionId: "w1" });
  assert.deepEqual(piDriver.launch({ id: "w1", sessionDir: "/s", session: "/s/old.jsonl", readOnly: true }).args,
    ["--session-dir", "/s", "--session", "/s/old.jsonl", "--no-mcp", "--tools", "read,grep,find,ls"]);
});

test("Pi identifies its own agent by name, kind and conversation", t => {
  const dir = state(t);
  const id = randomUUID();
  const member = { id, name: "impl" };
  const agent = { name: "impl", agent: "pi", agent_session: { agent: "pi", kind: "id", value: id } };
  assert.equal(piDriver.identifies(agent, member, dir), true);
  assert.equal(piDriver.identifies({ ...agent, name: "other" }, member, dir), false);
  assert.equal(piDriver.identifies({ ...agent, agent: "claude" }, member, dir), false);
  assert.equal(piDriver.identifies({ ...agent, agent_session: { agent: "pi", kind: "id", value: randomUUID() } }, member, dir), false);
  assert.equal(piDriver.identifies(null, member, dir), false);
});

test("Pi delivers through `agent prompt` and refuses an unconfirmed target; it interrupts with esc", async t => {
  const dir = state(t);
  const id = randomUUID();
  const member = { id, name: "impl", terminalId: "term_1" };
  const calls: string[][] = [];
  let reply: Record<string, unknown> = { agent: { name: "impl", agent: "pi", terminal_id: "term_1", agent_session: { agent: "pi", kind: "id", value: id } } };
  const herdr = { json: async (args: string[]) => { calls.push(args); return reply; } };
  const agent = await piDriver.deliver(herdr, member, "do it", dir);
  assert.equal(agent.terminal_id, "term_1");
  assert.deepEqual(calls[0], ["agent", "prompt", "impl", "do it"]);
  reply = { agent: { name: "impl", agent: "pi", terminal_id: "term_2", agent_session: { agent: "pi", kind: "id", value: id } } };
  await assert.rejects(piDriver.deliver(herdr, member, "again", dir), /did not confirm the prompt target/);
  await piDriver.interrupt(herdr, member);
  assert.deepEqual(calls.at(-1), ["agent", "send-keys", "impl", "esc"]);
});

test("Pi finds the member's saved conversation, or null while there is none", t => {
  const dir = state(t);
  const id = randomUUID();
  assert.equal(piDriver.locateTranscript(dir, { id }), null);
  mkdirSync(sessionDir(dir, id), { recursive: true });
  const file = join(sessionDir(dir, id), `2026-08-12T07-35-00_${id}.jsonl`);
  writeFileSync(file, JSON.stringify({ type: "session", version: 3, id }) + "\n");
  assert.equal(piDriver.locateTranscript(dir, { id }), file);
});
