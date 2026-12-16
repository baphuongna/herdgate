// The Claude driver (herdgate-teams step 3): its transcript reader on fixture JSONL in the row format
// spike S1 recorded (Claude Code 2.1.347, 05 §5), its launch and identity, and the member files it
// writes (settings, MCP config, trust). No `claude` process runs here.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { claudeDriver, driverOf, piDriver } from "../plugin/agents/server/driver.mjs";
import { claudeAdopt, claudeContextUse, claudeEntries, claudeOutcome, claudeProofBefore, locateClaude, projectSlug, promptText, windowOf } from "../plugin/agents/server/claude-transcript.mjs";
import { allowlist, claudeRole, contextFile, ensureTrusted, isTrusted, mcpConfig, memberSettings, prepareClaudeMember, reportedWindow } from "../plugin/agents/server/claude-member.mjs";

type Json = Record<string, any>;

function tmp(t: TestContext, prefix = "hg-claude-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// ---- fixture rows, as S1 saw them ----
const user = (content: unknown, extra: Json = {}) => ({ type: "user", uuid: randomUUID(), promptId: randomUUID(), message: { role: "user", content }, ...extra });
const part = (id: string, block: Json, stop: string | null, extra: Json = {}) => ({ type: "assistant", uuid: randomUUID(), timestamp: "2026-12-15T10:00:00.000Z",
  message: { id, role: "assistant", model: "claude-haiku-5-5", content: [block], stop_reason: stop, usage: { input_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: 200, output_tokens: 30 } }, ...extra });
const result = (id: string, text = "ok") => ({ type: "user", uuid: randomUUID(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: text }] } });
const noise = [{ type: "queue-operation", operation: "enqueue", content: "x" }, { type: "attachment", attachment: { type: "skill_listing" } }, { type: "api-request-route" }];
const write = (path: string, rows: unknown[]) => writeFileSync(path, rows.map(r => JSON.stringify(r)).join("\n") + "\n");
const append = (path: string, rows: unknown[]) => appendFileSync(path, rows.map(r => JSON.stringify(r)).join("\n") + "\n");

test("Claude's file is found under its cwd's slug, else in any project; a non-UUID session is none", t => {
  const home = tmp(t);
  const session = randomUUID();
  assert.equal(projectSlug("/tmp/a b/c.d_e"), "-tmp-a-b-c-d-e");
  assert.equal(locateClaude(session, "/work/x", { home }), null);
  mkdirSync(join(home, "projects", "-work-x"), { recursive: true });
  write(join(home, "projects", "-work-x", `${session}.jsonl`), []);
  assert.equal(locateClaude(session, "/work/x", { home }), join(home, "projects", "-work-x", `${session}.jsonl`));
  assert.equal(locateClaude(session, "/elsewhere", { home }), join(home, "projects", "-work-x", `${session}.jsonl`), "a shortened slug is still found");
  assert.equal(locateClaude("../../etc/passwd", "/work/x", { home }), null);
});

test("a prompt row is a user row with text; tool results, meta and sub-agent rows are not", () => {
  assert.equal(promptText(user("hi")), "hi");
  assert.equal(promptText(user([{ type: "text", text: "a" }, { type: "text", text: "b" }])), "a\nb");
  assert.equal(promptText(result("t1")), null);
  assert.equal(promptText(user("hi", { isSidechain: true })), null);
  assert.equal(promptText(user("hi", { isMeta: true })), null);
});

test("a turn's outcome: nothing until the prompt is on disk, then a reply only after end_turn with no tool call open", t => {
  const dir = tmp(t);
  const path = join(dir, "s.jsonl");
  write(path, [...noise, user("an earlier prompt"), part("m0", { type: "text", text: "earlier" }, "end_turn")]);
  const brief = "[herdgate msg 0123456789ab from lead]\nDo the thing.  \r\nThanks";
  const proof = claudeProofBefore(path, brief, "s1");
  assert.equal(proof.offset, statSync(path).size);
  assert.equal(claudeOutcome(path, proof, {}), null, "the prompt is not on disk yet");
  // The TUI may drop trailing spaces and carriage returns; the prompt still matches.
  append(path, [...noise, user("[herdgate msg 0123456789ab from lead]\nDo the thing.\nThanks")]);
  const progress: Json = {};
  assert.equal(claudeOutcome(path, proof, progress), null);
  assert.equal(progress.promptRecorded, true);
  append(path, [part("m1", { type: "thinking", thinking: "hmm" }, null), part("m1", { type: "text", text: "Reading." }, null), part("m1", { type: "tool_use", id: "t1", name: "Read", input: { file_path: "a" } }, "tool_use")]);
  assert.equal(claudeOutcome(path, proof, {}), null, "a tool call is open");
  append(path, [result("t1"), part("m2", { type: "text", text: "FINDINGS\nAll good." }, "end_turn")]);
  const done: Json = {};
  assert.deepEqual(claudeOutcome(path, proof, done), { kind: "reply", text: "FINDINGS\nAll good.", model: "claude-haiku-5-5" });
  assert.equal(done.toolCalls, 1);
  assert.equal(done.toolResults, 1);
  assert.equal(claudeDriver.labelOf("FINDINGS\nAll good."), "FINDINGS");
});

test("a long prompt Claude Code records as pasted content still matches; a wrapper around other text does not", t => {
  const dir = tmp(t);
  const path = join(dir, "s.jsonl");
  write(path, [...noise]);
  // As seen on a real Herdr pane: `herdr agent prompt` delivers the brief as a paste, and Claude Code keeps it as
  // "\n\n<pasted_content id=…>\n<text>\n</pasted_content id=…>\n" in the prompt row.
  const brief = "You are a herdgate team Lead.\nStay inside its scope.\nNever push.";
  const proof = claudeProofBefore(path, brief, "s1");
  append(path, [user(`\n\n<pasted_content id="71d8">\n${brief}\n</pasted_content id="71d8">\n`), part("m1", { type: "text", text: "CANDIDATE\nDone." }, "end_turn")]);
  assert.deepEqual(claudeOutcome(path, proof, {}), { kind: "reply", text: "CANDIDATE\nDone.", model: "claude-haiku-5-5" });
  // Only one whole wrapper with the same id at both ends is taken off: anything else is a different prompt.
  const other = join(dir, "o.jsonl");
  write(other, [...noise]);
  const proof2 = claudeProofBefore(other, brief, "s1");
  append(other, [user(`Also: <pasted_content id="71d8">\n${brief}\n</pasted_content id="71d8">`), part("m1", { type: "text", text: "x" }, "end_turn")]);
  assert.equal(claudeOutcome(other, proof2, {}), null, "not this prompt: still waiting for it");
});

test("interrupted, provider errors, the response limit, a torn tail and a replaced file", t => {
  const dir = tmp(t);
  const path = join(dir, "s.jsonl");
  write(path, []);
  const proof = claudeProofBefore(path, "go", "s1");
  append(path, [user("go"), part("m1", { type: "tool_use", id: "t1", name: "Bash", input: { command: "sleep 9" } }, "tool_use"), user([{ type: "text", text: "[Request interrupted by user for tool use]" }])]);
  assert.equal(claudeOutcome(path, proof, {})?.kind, "interrupted");

  write(path, []);
  const p2 = claudeProofBefore(path, "go", "s1");
  append(path, [user("go"), part("m1", { type: "text", text: "API Error: 529 overloaded" }, "stop_sequence", { isApiErrorMessage: true })]);
  const failed = claudeOutcome(path, p2, {});
  assert.equal(failed?.kind, "provider_error");
  assert.ok(failed && "error" in failed && failed.error);

  write(path, []);
  const p3 = claudeProofBefore(path, "go", "s1");
  append(path, [user("go"), part("m1", { type: "text", text: "half" }, "max_tokens")]);
  assert.equal(claudeOutcome(path, p3, {})?.kind, "response_limit");

  write(path, []);
  const p4 = claudeProofBefore(path, "go", "s1");
  append(path, [user("go"), part("m1", { type: "text", text: "done" }, "end_turn")]);
  appendFileSync(path, '{"type":"assistant","mess');
  assert.equal(claudeOutcome(path, p4, {}), null, "a torn last line is left for the next read");

  const p5 = claudeProofBefore(path, "go", "s1");
  write(path, [user("go"), part("m1", { type: "text", text: "done" }, "end_turn")]);
  assert.equal(claudeOutcome(path, p5, {})?.kind, "unverified_reply", "a file shorter than the proof is not this turn's");
  assert.equal(claudeOutcome(join(dir, "other.jsonl"), { ...p5, file: "s.jsonl" }, {})?.kind, "unverified_reply");
  assert.equal(claudeOutcome(path, null, {})?.kind, "unverified_reply");
});

test("a sub-agent's rows never end the turn", t => {
  const dir = tmp(t);
  const path = join(dir, "s.jsonl");
  write(path, []);
  const proof = claudeProofBefore(path, "go", "s1");
  append(path, [user("go"), part("m1", { type: "tool_use", id: "t1", name: "Task", input: {} }, "tool_use"),
    part("x1", { type: "text", text: "sub-agent says done" }, "end_turn", { isSidechain: true })]);
  assert.equal(claudeOutcome(path, proof, {}), null);
});

test("adopt takes the last prompt typed in the pane; context use and recall entries read the same file", t => {
  const dir = tmp(t);
  const path = join(dir, "s.jsonl");
  write(path, [user("first"), part("m1", { type: "tool_use", id: "t1", name: "Edit", input: { file_path: "src/a.ts" } }, "tool_use"), result("t1", "edited"),
    part("m2", { type: "text", text: "Done." }, "end_turn"), user("typed by hand"), part("m3", { type: "text", text: "Sure." }, "end_turn")]);
  const adopted = claudeAdopt(path, "s1");
  assert.equal(adopted?.text, "typed by hand");
  assert.deepEqual(claudeOutcome(path, adopted, {}), { kind: "reply", text: "Sure.", model: "claude-haiku-5-5" });
  assert.deepEqual(claudeContextUse(path, {}), { used: 1240, window: 200_000, model: "claude-haiku-5-5" });
  assert.equal(claudeContextUse(path, { window: 1_000_000 })?.window, 1_000_000);
  assert.equal(windowOf("claude-opus-5-5[1m]"), 1_000_000);
  const entries = claudeEntries(path);
  assert.deepEqual(entries.map((e: { role: string }) => e.role), ["user", "assistant", "toolResult", "assistant", "user", "assistant"]);
  assert.deepEqual(entries[1].calls, [{ name: "edit", args: { file_path: "src/a.ts" } }]);
});

test("the Claude driver: kind, launch arguments, identity by name, kind and session", t => {
  assert.equal(driverOf({ kind: "claude" }), claudeDriver);
  assert.equal(driverOf({}), piDriver);
  assert.throws(() => claudeDriver.launch({ model: "m" }), /settings and MCP config/);
  const sessionId = randomUUID();
  const launched = claudeDriver.launch({ model: "anthropic/claude-opus-5-5", thinking: "minimal", appendSystemPrompt: "/s/pack.md", settings: "/s/settings.json", mcpConfig: "/s/mcp.json", role: "readonly", sessionId });
  assert.deepEqual(launched.args, ["--session-id", sessionId, "--permission-mode", "dontAsk", "--setting-sources", "project,local", "--settings", "/s/settings.json",
    "--strict-mcp-config", "--mcp-config", "/s/mcp.json", "--tools", "Read,Grep,Glob,ToolSearch", "--model", "claude-opus-5-5", "--effort", "low", "--append-system-prompt-file", "/s/pack.md"]);
  assert.equal(launched.sessionId, sessionId);
  const modelOf = (model: string) => { const { args } = claudeDriver.launch({ model, settings: "a", mcpConfig: "b" }); return args.includes("--model") ? args[args.indexOf("--model") + 1] : null; };
  assert.equal(modelOf("claude-sonnet-5-5"), "claude-sonnet-5-5", "a bare name is Claude's");
  assert.equal(modelOf("openai-codex/gpt-6.1-terra"), null, "another provider's model never reaches Claude (seen live on a Lead)");
  assert.equal(modelOf("zai/glm-5.4"), null);
  assert.notEqual(claudeDriver.launch({ settings: "a", mcpConfig: "b" }).sessionId, sessionId, "a new session every launch");
  assert.ok(!launched.args.includes("--resume") && !launched.args.includes("--bare"), "never resumed, hooks never off");
  const member = { name: "hg-peer-1", agentSession: sessionId };
  assert.equal(claudeDriver.identifies({ name: "hg-peer-1", agent: "claude" }, member), true);
  assert.equal(claudeDriver.identifies({ name: "hg-peer-1", agent: "pi" }, member), false);
  assert.equal(claudeDriver.identifies({ name: "other", agent: "claude" }, member), false);
  assert.equal(claudeDriver.identifies({ name: "hg-peer-1", agent: "claude", agent_session: { agent: "claude", kind: "id", value: sessionId } }, member), true);
  assert.equal(claudeDriver.identifies({ name: "hg-peer-1", agent: "claude", agent_session: { agent: "claude", kind: "id", value: randomUUID() } }, member), false);
  assert.equal(claudeDriver.identifies({ name: "hg-peer-1", agent: "claude", agent_session: { kind: "path", value: `/x/${sessionId}.jsonl` } }, member), true);
  assert.deepEqual(claudeDriver.interruptKeys, ["esc"]);
  assert.ok(claudeDriver.safeWaitMs < 120_000, "below Claude's Bash and MCP tool timeouts");
});

test("the driver reads a member's own session file; a proof from an earlier session proves nothing", t => {
  const home = tmp(t);
  const prior = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = home;
  t.after(() => { if (prior === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = prior; });
  const session = randomUUID();
  const member = { id: "w1", name: "hg-peer-1", cwd: "/work/repo", agentSession: session, kind: "claude" };
  assert.equal(claudeDriver.locateTranscript("/state", member), null);
  const path = join(home, "projects", "-work-repo", `${session}.jsonl`);
  mkdirSync(join(home, "projects", "-work-repo"), { recursive: true });
  write(path, []);
  const proof = claudeDriver.proofBefore("/state", member, "go");
  assert.equal(proof.session, session);
  append(path, [user("go"), part("m1", { type: "text", text: "CANDIDATE\nbuilt" }, "end_turn")]);
  assert.equal(claudeDriver.outcome("/state", member, proof)?.kind, "reply");
  assert.equal(claudeDriver.outcome("/state", { ...member, agentSession: randomUUID() }, proof)?.kind, "unverified_reply");
  assert.equal(claudeDriver.entries(path).length, 2);
});

test("role allowlists (02 §4.1): a Lead's shell is whole, a Peer's is listed, a read-only role has none", () => {
  assert.equal(claudeRole({ role: "lead" }), "lead");
  assert.equal(claudeRole({ role: "handoff" }), "handoff");
  assert.equal(claudeRole({ role: "advisor" }), "readonly");
  const lead = allowlist("lead");
  assert.ok(lead.tools.includes("Bash") && lead.allow.includes("Bash") && lead.allow.includes("mcp__herdgate"));
  const peer = allowlist("handoff", { testCommands: { unit: "npm test -- --run" } });
  assert.ok(peer.tools.includes("Bash") && !peer.allow.includes("Bash"));
  assert.ok(peer.allow.includes("Bash(git commit:*)") && peer.allow.includes("Bash(npm test -- --run:*)"));
  assert.ok(peer.deny.includes("Bash(git push:*)"));
  const ro = allowlist("readonly");
  assert.deepEqual(ro.tools, ["Read", "Grep", "Glob", "ToolSearch"]);
  assert.ok(!ro.allow.some((rule: string) => rule.startsWith("Bash")));
});

test("a member's settings turn auto-memory off and name both hooks; its MCP config is herdgate's server alone", t => {
  const state = tmp(t);
  const settings = memberSettings({ state, role: "handoff", testCommands: {}, node: "/usr/bin/node", serverDir: "/srv" }) as Json;
  assert.equal(settings.autoMemoryEnabled, false);
  assert.match(settings.hooks.UserPromptSubmit[0].hooks[0].command, /'\/srv\/claude-hook\.mjs' prompt --state /);
  assert.equal(settings.hooks.PreToolUse[0].matcher, "Bash");
  assert.match(settings.hooks.PreToolUse[0].hooks[0].command, /claude-hook\.mjs' pretool --state /);
  const mcp = mcpConfig({ state, node: "/usr/bin/node", serverDir: "/srv" }) as Json;
  assert.deepEqual(Object.keys(mcp.mcpServers), ["herdgate"]);
  assert.deepEqual(mcp.mcpServers.herdgate.args.slice(-3), ["/srv/herdgate-mcp.mjs", "--state", state]);
  const files = prepareClaudeMember({ state, member: "w1", role: "readonly" });
  assert.equal(statSync(files.settings).mode & 0o777, 0o600);
  assert.equal(JSON.parse(readFileSync(files.mcpConfig, "utf8")).mcpServers.herdgate.type, "stdio");
  assert.equal(reportedWindow(state, "w1"), null);
  writeFileSync(contextFile(state, "w1"), JSON.stringify({ window: 1_000_000 }));
  assert.equal(reportedWindow(state, "w1"), 1_000_000);
});

test("trust: a trusted folder or parent is left alone; otherwise only that folder is marked trusted; never throws", t => {
  const dir = tmp(t);
  const file = join(dir, ".claude.json");
  assert.equal(ensureTrusted("/work/a", { file }).wrote, false, "no state file: nothing written");
  writeFileSync(file, JSON.stringify({ numStartups: 3, projects: { "/home/me/source": { hasTrustDialogAccepted: true } } }));
  assert.equal(isTrusted({ "/home/me/source": { hasTrustDialogAccepted: true } }, "/home/me/source/repo/.worktrees/x"), true);
  assert.equal(ensureTrusted("/home/me/source/repo", { file }).wrote, false);
  const wrote = ensureTrusted("/work/a", { file });
  assert.equal(wrote.wrote, true);
  const after = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(after.numStartups, 3, "everything else is kept");
  assert.equal(after.projects["/work/a"].hasTrustDialogAccepted, true);
  writeFileSync(file, "{not json");
  assert.equal(ensureTrusted("/work/b", { file }).wrote, false);
  assert.ok(existsSync(file));
});
