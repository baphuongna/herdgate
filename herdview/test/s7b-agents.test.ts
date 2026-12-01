/*
 * Slice S7b, F26 (new session) and F06 (the session pointer).
 *
 * F26's third field is the one the schema refuses: herdr-core's `terminal.run` takes `argv`/`line`/`cwd`/
 * `name`, Herdr's `agent.start` takes `{name, kind, args, pane_id}` — neither has a model field. So a model
 * is an argv flag in the agent's own convention, the wizard shows the exact command line first, and these
 * tests pin both the argv and the sentence that says a model is not a field.
 *
 * F06's source is `AgentInfo.agent_session{source, agent, kind, value}` (`kind` ∈ `id|path`). It is a
 * pointer, and Herdr 0.9.5 has no RPC that reads a transcript — `agent.read` returns `ReadSource` screen
 * text — so the panel has to say that rather than turn a screen into a transcript (U06).
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentManifestInfo } from "../src/lib/model.ts";
import {
  MODEL_NOTE,
  NO_TRANSCRIPT,
  agentChoices,
  agentSessionOf,
  commandLine,
  hcRunParams,
  launchArgv,
  launchRefusal,
  launchTargets,
  modelIsArgv,
  sessionRefText,
  splitArgs,
  tuiAgentStartParams,
} from "../src/lib/client/s7-agents.ts";

const manifests: AgentManifestInfo[] = [
  { agent: "pi", source: "local:/agents/pi.toml", sourceKind: "local", activeVersion: "1.2.3", localOverrideShadowingRemote: true },
  { agent: "claude", source: "remote:/agents/claude.toml", sourceKind: "remote", localOverrideShadowingRemote: false, warning: "remote update failed" },
];

test("F26: a model goes on the command line, because neither backend has a model field", () => {
  assert.deepEqual(launchArgv({ kind: "claude", model: "opus" }), ["claude", "--model", "opus"]);
  assert.deepEqual(launchArgv({ kind: "codex", model: "gpt-5" }), ["codex", "--model", "gpt-5"]);
  assert.deepEqual(launchArgv({ kind: "claude" }), ["claude"], "no model, no flag");
  assert.deepEqual(launchArgv({ kind: "dsh-tui", model: "ignored" }), ["dsh-tui", "--model", "ignored"],
    "a kind with no known flag still passes the person's words through, in the same `--model value` shape");
  assert.deepEqual(launchArgv({ kind: "custom", model: "m", extra: "--plan 'two words'" }), ["custom", "--model", "m", "--plan", "two words"]);
  assert.equal(modelIsArgv("claude"), true);
  assert.equal(modelIsArgv("pi"), true);
  assert.equal(modelIsArgv("dsh-tui"), false, "dsh-tui's effort is a file, so its convention says no model flag");
  assert.match(MODEL_NOTE, /Không có field model/);
});

test("F26: the command line the panel shows is the argv that runs, quoted readably", () => {
  assert.equal(commandLine(["claude", "--model", "opus"]), "claude --model opus");
  assert.equal(commandLine(["pi", "--model", "a b"]), "pi --model 'a b'");
  assert.equal(commandLine(["x", "it's"]), "x 'it'\\''s'");
  assert.deepEqual(splitArgs(`--plan "two words" --mode='x y'`), ["--plan", "two words", "--mode=x y"]);
  assert.deepEqual(splitArgs("--a=$HOME ; rm -rf /"), ["--a=$HOME", ";", "rm", "-rf", "/"], "no expansion and no metacharacter: a field is argv, not a shell line");
  assert.deepEqual(splitArgs("  a   b "), ["a", "b"]);
});

test("F26 on herdr-core: terminal.run gets an argv, the folder and an optional name", () => {
  assert.deepEqual(hcRunParams({ kind: "claude", model: "opus", cwd: "/work/app", name: "reviewer" }),
    { argv: ["claude", "--model", "opus"], keep: true, cwd: "/work/app", name: "reviewer", labels: { name: "reviewer" } });
  assert.deepEqual(hcRunParams({ kind: "pi" }), { argv: ["pi"], keep: true }, "nothing extra is invented");
  // `line` is deliberately never used: the person was shown an argv, so an argv is what runs.
  assert.equal("line" in hcRunParams({ kind: "pi", model: "x" }), false);
});

test("F26 on Herdr TUI: agent.start names the kind and passes the rest as args into an existing pane", () => {
  assert.deepEqual(tuiAgentStartParams({ kind: "claude", model: "opus" }, "w1:p3"),
    { name: "claude", kind: "claude", pane_id: "w1:p3", args: ["--model", "opus"] });
  assert.deepEqual(tuiAgentStartParams({ kind: "pi" }, "w1:p3"), { name: "pi", kind: "pi", pane_id: "w1:p3" },
    "no args key when there is nothing after the command");
});

test("F26: the backend is chosen from what is online, and a read connection is refused before it starts", () => {
  assert.deepEqual(launchTargets({ hcOnline: true, tuiOnline: true, hasPane: true }), ["hc", "tui"]);
  assert.deepEqual(launchTargets({ hcOnline: true, tuiOnline: true, hasPane: false }), ["hc"], "agent.start needs a pane to start into");
  assert.deepEqual(launchTargets({ hcOnline: false, tuiOnline: true, hasPane: true }), ["tui"]);
  assert.deepEqual(launchTargets({ hcOnline: false, tuiOnline: false, hasPane: true }), []);
  assert.match(launchRefusal({ targets: [], scope: "act", canAct: true, argv: ["pi"] })!, /No backend here can start a session/);
  assert.match(launchRefusal({ targets: ["hc"], scope: "read", canAct: true, argv: ["pi"] })!, /read only/);
  assert.match(launchRefusal({ targets: ["hc"], scope: "act", canAct: false, argv: ["pi"] })!, /inventory is current/);
  assert.match(launchRefusal({ targets: ["hc"], scope: "act", canAct: true, argv: [] })!, /Choose an agent/);
  assert.equal(launchRefusal({ targets: ["hc"], scope: "act", canAct: true, argv: ["pi"] }), null);
});

test("F26: the agent list is Herdr's manifests when there are any, and named conventions when there are none", () => {
  const fromManifests = agentChoices(manifests);
  assert.deepEqual(fromManifests.map((row) => row.kind), ["pi", "claude"]);
  assert.equal(fromManifests[0]!.source, "manifest");
  assert.equal(fromManifests[0]!.version, "1.2.3");
  assert.equal(fromManifests[1]!.warning, "remote update failed", "the warning travels with the row, it is never hidden");
  const conventions = agentChoices([]);
  assert.ok(conventions.length >= 3);
  assert.ok(conventions.every((row) => row.source === "convention"), "nothing on an hc-only host confirmed these");
  assert.ok(conventions.some((row) => row.kind === "claude" && row.command === "claude"));
});

test("F06: the session pointer maps from AgentInfo.agent_session, and a partial one is no pointer", () => {
  const ref = agentSessionOf({
    agent: "pi",
    agent_session: { source: "herdr:pi", agent: "pi", kind: "path", value: "/home/demo/.pi/agent/sessions/x.jsonl" },
  });
  assert.deepEqual(ref, { source: "herdr:pi", agent: "pi", kind: "path", value: "/home/demo/.pi/agent/sessions/x.jsonl" });
  assert.equal(sessionRefText(ref!), "path: /home/demo/.pi/agent/sessions/x.jsonl");
  assert.equal(agentSessionOf({ agent: "pi" }), null);
  assert.equal(agentSessionOf({ agent_session: { source: "s", agent: "pi", kind: "id" } }), null, "no value, no pointer");
  assert.equal(agentSessionOf(null), null);
  assert.equal(agentSessionOf("x"), null);
});

test("F06: the panel says there is no transcript, in the words the brief reviewed", () => {
  assert.equal(NO_TRANSCRIPT, "Herdr 0.9.5 chưa có transcript có cấu trúc");
});
