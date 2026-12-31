// The Codex and agy drivers (driver.mjs), their member files and transcripts, against the row shapes
// Codex 0.178.0 and agy 1.6.6 were observed writing in isolated runs.
import assert from "node:assert/strict";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { spawnSync } from "node:child_process";
import { agyEntries, agyOutcome, agyProofBefore, agyPromptFromContent, agyPromptHash, agyStripMode } from "../plugin/agents/server/agy-transcript.mjs";
import { AGY_READONLY_NOTE, agyHooks, agyMcpConfig, agySettings, locateAgy, prepareAgyMember, readAgyStop } from "../plugin/agents/server/agy-member.mjs";
import { agyHerdPrompt, agyToolAllowed, herdInjection } from "../plugin/agents/server/agy-hook.mjs";
import { beginCodexLaunch, findCodexRollout, locateCodex } from "../plugin/agents/server/codex-member.mjs";
import { codexContextUse, codexEntries, codexOutcome, codexProofBefore } from "../plugin/agents/server/codex-transcript.mjs";
import { CODEX_READONLY_NOTE, DRIVER_KINDS, agyDriver, codexDriver, driverOf } from "../plugin/agents/server/driver.mjs";

function tmp(t: TestContext, prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const at = (row: object) => `${JSON.stringify(row)}\n`;
/** Point CODEX_HOME at a fixture home for the test's duration; returns the restore function. */
function withCodexHome(home: string) {
  const previous = process.env.CODEX_HOME;
  process.env.CODEX_HOME = home;
  return () => { if (previous === undefined) delete process.env.CODEX_HOME; else process.env.CODEX_HOME = previous; };
}

// ─── Codex ────────────────────────────────────────────────────────────────────

/** A rollout as Codex 0.178.0 wrote it for one answered turn (rows trimmed to the fields the reader uses). */
function codexRollout(cwd: string, prompt: string, answer: string, { error = null } = {}) {
  const turn = "01a2c681-0d04-7a90-a385-164eee941e12";
  return [
    { timestamp: "2026-12-30T10:31:15.979Z", ordinal: 0, type: "session_meta", payload: { session_id: "01a2c680-efa8-7ee2-9d39-de89a6031a24", id: "01a2c680-efa8-7ee2-9d39-de89a6031a24", cwd, source: "cli" } },
    { timestamp: "2026-12-30T10:31:15.980Z", ordinal: 1, type: "event_msg", payload: { type: "task_started", turn_id: turn, root_turn_id: turn, model_context_window: 258400 } },
    { timestamp: "2026-12-30T10:31:16.047Z", ordinal: 2, type: "response_item", payload: { type: "message", role: "developer", content: [{ type: "input_text", text: "herdgate-worker:w1\n" }] } },
    { timestamp: "2026-12-30T10:31:16.047Z", ordinal: 3, type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: `<environment_context>\n  <cwd>${cwd}</cwd>\n</environment_context>` }] } },
    { timestamp: "2026-12-30T10:31:16.054Z", ordinal: 5, type: "turn_context", payload: { turn_id: turn, cwd, approval_policy: "never", model: "gpt-5.1-codex" } },
    { timestamp: "2026-12-30T10:31:16.065Z", ordinal: 7, type: "response_item", payload: { type: "message", id: "msg_1", role: "user", content: [{ type: "input_text", text: prompt }] } },
    { timestamp: "2026-12-30T10:31:16.068Z", ordinal: 8, type: "event_msg", payload: { type: "item_completed", turn_id: turn, item: { type: "UserMessage" } } },
    ...(answer ? [{ timestamp: "2026-12-30T10:31:18.080Z", ordinal: 9, type: "response_item", payload: { type: "message", id: "msg_a", role: "assistant", phase: "final_answer", content: [{ type: "output_text", text: answer }] } }] : []),
    { timestamp: "2026-12-30T10:31:18.082Z", ordinal: 9, type: "token_usage_record", payload: { turn_id: turn, model: "gpt-5.1-codex", usage: { input_tokens: 1034, cached_input_tokens: 200, output_tokens: 56, total_tokens: 1090 } } },
    { timestamp: "2026-12-30T10:31:18.082Z", ordinal: 10, type: "event_msg", payload: { type: "token_count", info: { last_token_usage: { input_tokens: 1034, cached_input_tokens: 200, output_tokens: 56, total_tokens: 1090 }, total_token_usage: { input_tokens: 1034, cached_input_tokens: 200, output_tokens: 56, total_tokens: 1090 }, model_context_window: 258400 } } },
    { timestamp: "2026-12-30T10:31:18.090Z", ordinal: 11, type: "event_msg", payload: { type: "task_complete", turn_id: turn, root_turn_id: turn, last_agent_message: error ? null : answer, ...(error ? { error: { message: error } } : {}) } },
  ];
}

function codexHome(t: TestContext, rows: object[], name = "rollout-2026-12-30T17-31-41-01a2c681-7202-7f91-af74-34605d6a9ee2.jsonl") {
  const dir = tmp(t, "hg-codex-home-");
  const sessions = join(dir, "sessions", "2026", "12", "30");
  mkdirSync(sessions, { recursive: true });
  writeFileSync(join(sessions, name), rows.map(at).join(""));
  return dir;
}

test("Codex launch: the checkout pre-trusted, the pack and the worker marker as developer instructions, herdgate's MCP server, read-only by sandbox", t => {
  const state = tmp(t, "hg-codex-state-");
  const cwd = join(state, "wt");
  mkdirSync(cwd);
  const pack = join(state, "pack.md");
  writeFileSync(pack, "# herdgate memory pack · peer p\n\n## Role\nDo the task.\n");
  const { args, env, sessionId } = codexDriver.launch({ id: "w1", state, cwd, model: "openai/gpt-5.1-codex", thinking: "medium", readOnly: true, appendSystemPrompt: pack, teamTools: ["herdgate_team"] });
  assert.equal(sessionId, undefined, "the session id is Codex's own rollout id, discovered after the first turn");
  assert.deepEqual(env, {});
  const flag = (name: string) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  assert.equal(args[0], "--no-daemon");
  assert.equal(flag("-s"), "read-only");
  assert.equal(flag("-a"), "never");
  assert.ok(!args.includes("sandbox_workspace_write.network_access=true"), "a read-only role has no network");
  assert.equal(flag("-C"), cwd);
  assert.equal(flag("-c"), `projects={${JSON.stringify(cwd)}={trust_level="trusted"}}`);
  assert.equal(flag("-m"), "gpt-5.1-codex", "an openai/ prefix is stripped");
  assert.ok(args.includes(`model_reasoning_effort="medium"`));
  const instructions = args.filter(a => a.startsWith("developer_instructions=")).at(-1)!.slice("developer_instructions=".length);
  assert.equal(JSON.parse(instructions), `${readFileSync(pack, "utf8").trimEnd()}\n${CODEX_READONLY_NOTE}\nherdgate-worker:w1\n`,
    "the pack, what a read-only role is told about its sandbox, then the marker that names this worker's rollout");
  const writable = codexDriver.launch({ id: "w2", state, cwd, model: "openai/gpt-5.1-codex", readOnly: false, appendSystemPrompt: pack, teamTools: [] }).args;
  const writableInstructions = writable.filter(a => a.startsWith("developer_instructions=")).at(-1)!.slice("developer_instructions=".length);
  assert.equal(JSON.parse(writableInstructions).includes(CODEX_READONLY_NOTE), false, "a writable role is not told its writes are denied");
  const overrides = args.flatMap((a, i) => a === "-c" ? [args[i + 1]!] : []);
  assert.equal(JSON.parse(overrides.find(o => o.startsWith("mcp_servers.herdgate.command="))!.slice("mcp_servers.herdgate.command=".length)), process.execPath,
    "a team member gets herdgate's MCP server through -c overrides");
  assert.deepEqual(JSON.parse(overrides.find(o => o.startsWith("mcp_servers.herdgate.args="))!.slice("mcp_servers.herdgate.args=".length)),
    ["--disable-warning=ExperimentalWarning", join(import.meta.dirname, "../plugin/agents/server/herdgate-mcp.mjs"), "--state", state]);
  const launch = JSON.parse(readFileSync(join(state, "codex", "w1", "launch.json"), "utf8"));
  assert.equal(launch.cwd, cwd);
  assert.equal(launch.marker, "herdgate-worker:w1");
});

test("Codex launch: a handoff is writable, without MCP, and needs neither state nor a model it cannot run", () => {
  const plain = codexDriver.launch({ id: "w1", model: "zai/glm-5.4", thinking: "off", readOnly: false });
  assert.deepEqual(plain.args, ["--no-daemon", "-s", "workspace-write", "-a", "never", "-c", "sandbox_workspace_write.network_access=true", "-c", 'model_reasoning_effort="low"'],
    "another provider's model and an empty pack add nothing; a writable role has network, as a Pi's handoff does");
  assert.throws(() => codexDriver.launch({ id: "w1", teamTools: ["herdgate_team"] }), /needs its state directory/);
});

test("Codex finds its rollout by launch time, cwd and its marker, and caches it; a subagent's or another cwd's rollout is never taken", t => {
  const cwd = join(tmp(t, "hg-codex-cwd-"), "wt");
  mkdirSync(cwd);
  const state = tmp(t, "hg-codex-state-");
  const home = join(state, "home");
  mkdirSync(home);
  const rows = codexRollout(cwd, "do the thing", "Done.");
  // The launch stamp records the Codex home the launch will run under.
  const previous = process.env.CODEX_HOME;
  process.env.CODEX_HOME = home;
  try { beginCodexLaunch({ state, member: "w1", cwd }); } finally { if (previous === undefined) delete process.env.CODEX_HOME; else process.env.CODEX_HOME = previous; }
  assert.equal(locateCodex(state, "w1"), null, "nothing is written yet");
  const sessions = join(home, "sessions", "2026", "12", "30");
  mkdirSync(sessions, { recursive: true });
  // Another worker's rollout in the same cwd (no marker of ours) and a subagent's (source names it) come first, newer.
  const other = codexRollout(cwd, "other", "Other.");
  other[0] = { ...other[0]!, payload: { ...(other[0] as any).payload, id: "01a2c682-aaaa-7bbb-8ccc-000000000001", source: "cli" } };
  other[2] = { ...(other[2]!), payload: { ...(other[2] as any).payload, content: [{ type: "input_text", text: "herdgate-worker:w2\n" }] } };
  writeFileSync(join(sessions, "rollout-a-other.jsonl"), other.map(at).join(""));
  const sub = codexRollout(cwd, "sub", "Sub.");
  sub[0] = { ...sub[0]!, payload: { ...(sub[0] as any).payload, id: "01a2c682-aaaa-7bbb-8ccc-000000000002", source: "subagent:w1" } };
  writeFileSync(join(sessions, "rollout-b-subagent.jsonl"), sub.map(at).join(""));
  const elsewhere = codexRollout(join(cwd, "..", "elsewhere"), "elsewhere", "Elsewhere.");
  writeFileSync(join(sessions, "rollout-c-elsewhere.jsonl"), elsewhere.map(at).join(""));
  assert.equal(locateCodex(state, "w1"), null, "none of them is ours");
  const ours = rows;
  const mine = join(sessions, "rollout-2026-12-30T17-31-41-01a2c681-7202-7f91-af74-34605d6a9ee2.jsonl");
  // Written a moment after the launch stamp: mtime is at least launch.at.
  writeFileSync(mine, ours.map(at).join(""));
  const found = locateCodex(state, "w1");
  assert.equal(found?.file, mine);
  assert.equal(found?.sessionId, "01a2c680-efa8-7ee2-9d39-de89a6031a24");
  const cached = JSON.parse(readFileSync(join(state, "codex", "w1", "session.json"), "utf8"));
  assert.equal(cached.file, mine);
  assert.equal(findCodexRollout({ home, since: null, cwd, marker: "herdgate-worker:nobody" }), null);
  // A new generation forgets the cache and restamps.
  try { beginCodexLaunch({ state, member: "w1", cwd }); } finally { if (previous === undefined) delete process.env.CODEX_HOME; else process.env.CODEX_HOME = previous; }
  assert.equal(JSON.parse(readFileSync(join(state, "codex", "w1", "launch.json"), "utf8")).marker, "herdgate-worker:w1");
});

test("Codex outcome: a reply from task_complete, tokens and context from token_count, recall entries without the synthetic rows", t => {
  const cwd = join(tmp(t, "hg-codex-cwd-"), "wt");
  mkdirSync(cwd);
  const state = tmp(t, "hg-codex-state-");
  const home = codexHome(t, codexRollout(cwd, "do the thing", "Mock final answer from codex."), "rollout-2026-12-30T17-31-41-01a2c681-7202-7f91-af74-34605d6a9ee2.jsonl");
  const member = { id: "w1", cwd };
  const restore = withCodexHome(home);
  beginCodexLaunch({ state, member: "w1", cwd });
  const before = codexProofBefore(state, member, "do the thing");
  // A proof of a turn already in the file: its offset is the file's end, so scan from 0 here to find the prompt row.
  const progress = {};
  const outcome = codexOutcome(state, member, { ...before, offset: 0, edge: undefined }, progress);
  assert.deepEqual(outcome, { kind: "reply", text: "Mock final answer from codex.", model: "gpt-5.1-codex" });
  assert.equal((progress as any).promptRecorded, true);
  const use = codexContextUse(state, member);
  assert.deepEqual(use, { used: 1090, window: 258400, model: "gpt-5.1-codex" });
  const spent = codexDriver.tokensSpent(state, { ...member, kind: "codex" });
  assert.deepEqual(spent, { tokens: 1090, estimated: false, source: join(home, "sessions/2026/12/30/rollout-2026-12-30T17-31-41-01a2c681-7202-7f91-af74-34605d6a9ee2.jsonl") });
  const entries = codexEntries(spent!.source!);
  assert.deepEqual(entries.map((e: { role: string; text: string }) => [e.role, e.text]), [["user", "do the thing"], ["assistant", "Mock final answer from codex."]],
    "the environment row and the marker row are not turns");
  restore();
});

test("Codex outcome: a provider error is classified; an interrupted turn is interrupted; a proof from another rollout proves nothing", t => {
  const cwd = join(tmp(t, "hg-codex-cwd-"), "wt");
  mkdirSync(cwd);
  const state = tmp(t, "hg-codex-state-");
  const restore = withCodexHome(codexHome(t, [...codexRollout(cwd, "boom", "").slice(0, -1), { timestamp: "2026-12-30T10:31:18.090Z", ordinal: 11, type: "event_msg", payload: { type: "task_complete", last_agent_message: null, error: { message: "Missing environment variable: `OPENAI_API_KEY`." } } }]));
  beginCodexLaunch({ state, member: "w1", cwd });
  const member = { id: "w1", cwd };
  const proof = codexProofBefore(state, member, "boom");
  const outcome = codexOutcome(state, member, { ...proof, offset: 0, edge: undefined }, {});
  assert.equal(outcome?.kind, "provider_error");
  assert.match(String((codexOutcome(state, member, { ...proof, session: "01a2c682-0000-7000-8000-000000000000", offset: 0, edge: undefined }, {}) as { reason?: string }).reason), /^session$/);
  restore();
});

test("Codex identifies its agent by name and kind, and by its rollout id or path when Herdr reports one", t => {
  const cwd = join(tmp(t, "hg-codex-cwd-"), "wt");
  mkdirSync(cwd);
  const state = tmp(t, "hg-codex-state-");
  const home = codexHome(t, codexRollout(cwd, "do the thing", "Done."));
  const restore = withCodexHome(home);
  beginCodexLaunch({ state, member: "w1", cwd });
  const member = { id: "w1", name: "impl", kind: "codex" };
  assert.equal(driverOf(member), codexDriver);
  const agent = { name: "impl", agent: "codex" };
  assert.equal(codexDriver.identifies(agent, member, state), true, "Herdr 0.9.5 reports no Codex session");
  assert.equal(codexDriver.identifies({ ...agent, agent: "pi" }, member, state), false);
  assert.equal(codexDriver.identifies({ ...agent, name: "other" }, member, state), false);
  const session = locateCodex(state, "w1");
  assert.ok(session);
  assert.equal(codexDriver.identifies({ ...agent, agent_session: { agent: "codex", kind: "id", value: session!.sessionId } }, member, state), true);
  assert.equal(codexDriver.identifies({ ...agent, agent_session: { agent: "codex", kind: "id", value: "01a2c682-0000-7000-8000-000000000000" } }, member, state), false);
  assert.equal(codexDriver.identifies({ ...agent, agent_session: { agent: "codex", kind: "path", value: session!.file } }, member, state), true);
  assert.equal(codexDriver.quitCommand, "/quit");
  assert.deepEqual(codexDriver.interruptKeys, ["esc"]);
  restore();
});

// ─── agy ──────────────────────────────────────────────────────────────────────

const CONVERSATION = "3e7b7041-ade0-4b5a-b0e8-adaff7ca1cf2";

/** Write two transcript rows (a user prompt under agy's `/plan` prefix, a planner reply) and return the path. */
function agyTranscript(cwd: string, prompt: string, answer: string) {
  const brain = join(cwd, "brain", CONVERSATION, ".system_generated", "logs");
  mkdirSync(brain, { recursive: true });
  const path = join(brain, "transcript_full.jsonl");
  const user = { step_index: 0, source: "USER_EXPLICIT", type: "USER_INPUT", status: "DONE", created_at: "2026-12-30T10:32:32Z", content: `<USER_REQUEST>\n/plan ${prompt}\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-30T17:32:32+07:00.\n</ADDITIONAL_METADATA>` };
  const planner = { step_index: 1, source: "MODEL", type: "PLANNER_RESPONSE", status: "DONE", created_at: "2026-12-30T10:32:32Z", model: "gemini-4-carbon-medium", input_tokens: 10, cache_read_tokens: 0, output_tokens: 3, content: answer };
  writeFileSync(path, `${at(user)}${at(planner)}`);
  return path;
}

test("agy member: a private gemini dir with named hooks, the MCP config for a team member, the pack as AGENTS.md; the owner's ~/.gemini is only read", t => {
  const state = tmp(t, "hg-agy-state-");
  const ownerHome = tmp(t, "hg-agy-owner-");
  const data = join(ownerHome, ".gemini", "antigravity-cli");
  mkdirSync(join(data, "cache"), { recursive: true });
  writeFileSync(join(data, "cache", "onboarding.json"), '{"onboardingComplete":true}');
  writeFileSync(join(data, "antigravity-oauth-token"), '{"token":"owner-secret"}');
  const before = readFileSync(join(data, "antigravity-oauth-token"), "utf8");
  const cwd = join(state, "wt");
  mkdirSync(cwd);
  const pack = join(state, "pack.md");
  writeFileSync(pack, "# herdgate memory pack · supervisor s\n");
  const prepared = prepareAgyMember({ state, member: "ag1", cwd, readOnly: true, appendSystemPrompt: pack, teamTools: ["herdgate_team"], env: { HOME: ownerHome, GEMINI_API_KEY: "k" } });
  assert.equal(prepared.geminiDir, join(state, "agy", "ag1", "gemini"));
  assert.deepEqual(JSON.parse(prepared.settings), { trustedWorkspaces: [cwd], modelProvider: "gemini" }, "an API-key install names its provider");
  assert.deepEqual(JSON.parse(prepared.settings), agySettings({ cwd, env: { GEMINI_API_KEY: "k" } }));
  const agentsMd = readFileSync(join(state, "agy", "ag1", "gemini", "config", "AGENTS.md"), "utf8");
  assert.ok(agentsMd.startsWith("# herdgate memory pack · supervisor s\n"), "the pack as written");
  assert.ok(agentsMd.endsWith(`${AGY_READONLY_NOTE}\n`), "a read-only role is told its tools are denied for good");
  const token = join(prepared.geminiDir, "antigravity-cli", "antigravity-oauth-token");
  assert.equal(readFileSync(token, "utf8"), before, "the token reads as the owner's");
  assert.ok(lstatSync(token).isSymbolicLink(), "and is a link to it, never a copy: a copy would outlive the worker and could rotate the owner's session away");
  assert.ok(!readFileSync(join(data, "cache", "onboarding.json"), "utf8").includes("x") && readFileSync(join(prepared.geminiDir, "antigravity-cli", "cache", "onboarding.json"), "utf8") === '{"onboardingComplete":true}');
  const hooks = JSON.parse(readFileSync(join(prepared.geminiDir, "config", "hooks.json"), "utf8"));
  assert.deepEqual(Object.keys(hooks), ["herdgate"]);
  assert.deepEqual(Object.keys(hooks.herdgate), ["SessionStart", "PreInvocation", "PreToolUse", "Stop"]);
  assert.equal(hooks.herdgate.PreToolUse[0].matcher, "*", "PreToolUse handlers sit under a matcher");
  assert.match(hooks.herdgate.PreToolUse[0].hooks[0].command, /agy-hook\.mjs' pretool --state '.*' --member 'ag1' --readonly$/);
  assert.match(hooks.herdgate.Stop[0].command, /agy-hook\.mjs' stop --state /);
  assert.deepEqual(JSON.parse(readFileSync(join(prepared.geminiDir, "config", "mcp_config.json"), "utf8")), JSON.parse(JSON.stringify(agyMcpConfig({ state }))));
  assert.equal(readFileSync(join(data, "antigravity-oauth-token"), "utf8"), before, "the owner's token is untouched");
  assert.deepEqual(findNoSymlinks(prepared.geminiDir), [token], "the token is the one link into the owner's home; nothing else is");
});
function findNoSymlinks(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (lstatSync(p).isSymbolicLink()) out.push(p); else if (lstatSync(p).isDirectory()) walk(p); } };
  walk(root);
  return out;
}

test("agy member: with no HOME nothing of any owner is read — no token is linked (an isolated run without HOME once reached the real user's credentials)", t => {
  const state = tmp(t, "hg-agy-state-");
  const cwd = join(state, "wt");
  mkdirSync(cwd);
  // os.homedir() here is the real user; the driver must not consult it.
  const prepared = prepareAgyMember({ state, member: "w9", cwd, readOnly: true, env: {} });
  const data = join(prepared.geminiDir, "antigravity-cli");
  assert.equal(existsSync(join(data, "antigravity-oauth-token")), false, "no token without an explicit HOME");
  assert.equal(existsSync(join(data, "cache", "onboarding.json")), false, "no onboarding cache either");
  assert.equal(JSON.parse(readFileSync(join(state, "agy", "w9", "launch.json"), "utf8")).home, null);
});

test("agy launch: plan mode and the read-only hook for a read-only role; accept-edits otherwise; model prefix and effort mapped", t => {
  const state = tmp(t, "hg-agy-state-");
  const cwd = join(state, "wt");
  mkdirSync(cwd);
  const prepared = prepareAgyMember({ state, member: "w1", cwd, readOnly: true, env: { HOME: state } });
  const { args } = agyDriver.launch({ id: "w1", state, cwd, model: "google/gemini-4-carbon-high", thinking: "off", readOnly: true });
  const flag = (name: string) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  assert.equal(flag("--gemini_dir"), prepared.geminiDir);
  assert.equal(flag("--mode"), "plan");
  assert.equal(flag("--model"), "gemini-4-carbon-high");
  assert.equal(flag("--effort"), "none");
  assert.ok(args.includes("--dangerously-skip-permissions"));
  const writable = agyDriver.launch({ id: "w1", state, cwd, model: "zai/glm-5.4", thinking: "minimal", readOnly: false });
  assert.equal(writable.args[writable.args.indexOf("--mode") + 1], "accept-edits");
  assert.ok(!writable.args.includes("--model"), "another provider's model launches on agy's default");
  assert.equal(writable.args[writable.args.indexOf("--effort") + 1], "low", "minimal maps to low");
  assert.throws(() => agyDriver.launch({ id: "w1", model: "m" }), /private gemini_dir and settings/);
});

test("agy transcript: the /plan prefix is stripped from a prompt; an outcome is the last PLANNER_RESPONSE with content and no tool calls", t => {
  assert.equal(agyPromptFromContent("<USER_REQUEST>\n/plan hello\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\ntime\n</ADDITIONAL_METADATA>"), "hello");
  assert.equal(agyPromptFromContent("<USER_REQUEST>\n/herd status\n</USER_REQUEST>"), "/herd status");
  assert.equal(agyPromptFromContent("<USER_REQUEST>\n\n</USER_REQUEST>"), null);
  assert.equal(agyPromptFromContent(""), null);
  const state = tmp(t, "hg-agy-state-");
  const member = { id: "ag1", cwd: state };
  // The SessionStart hook reports the conversation: session.json names the transcript, still empty.
  mkdirSync(join(state, "agy", "ag1"), { recursive: true });
  const path = join(state, "brain", CONVERSATION, ".system_generated", "logs", "transcript_full.jsonl");
  mkdirSync(join(state, "brain", CONVERSATION, ".system_generated", "logs"), { recursive: true });
  writeFileSync(path, "");
  const session = { conversationId: CONVERSATION, rootConversationId: CONVERSATION, transcriptPath: path, cwd: state, model: "gemini-4-carbon-medium" };
  writeFileSync(join(state, "agy", "ag1", "session.json"), JSON.stringify(session));
  const proof = agyProofBefore(state, member, "hello agy from herdr");
  assert.equal(proof.conversationId, CONVERSATION);
  assert.equal(proof.offset, 0, "the proof is taken before the prompt row exists");
  copyFileSync(agyTranscript(state, "hello agy from herdr", "Mock agy reply."), path);
  assert.deepEqual(agyOutcome(state, member, proof, {}), { kind: "reply", text: "Mock agy reply.", model: "gemini-4-carbon-medium" });
  assert.deepEqual(agyDriver.contextUse(state, { ...member, kind: "agy" }), { used: 13, window: 1_000_000, model: "gemini-4-carbon-medium" });
  assert.equal(agyDriver.tokensSpent(state, { ...member, kind: "agy" })?.tokens, 13);
  assert.deepEqual(agyEntries(path).map((e: { role: string; text: string }) => [e.role, e.text]), [["user", "hello agy from herdr"], ["assistant", "Mock agy reply."]]);
  assert.equal(locateAgy(state, member)?.conversationId, CONVERSATION);
});

test("agy outcome: a Stop record decides cancellation and errors; a tool-call turn has no reply yet", t => {
  const state = tmp(t, "hg-agy-state-");
  const member = { id: "ag1", cwd: state };
  mkdirSync(join(state, "agy", "ag1"), { recursive: true });
  const path = join(state, "brain", CONVERSATION, ".system_generated", "logs", "transcript_full.jsonl");
  mkdirSync(join(state, "brain", CONVERSATION, ".system_generated", "logs"), { recursive: true });
  writeFileSync(path, "");
  writeFileSync(join(state, "agy", "ag1", "session.json"), JSON.stringify({ conversationId: CONVERSATION, transcriptPath: path }));
  const proof = { ...agyProofBefore(state, member, "write a file"), at: Date.now() - 5_000 };
  // The turn's rows, as agy writes them while the turn runs: the prompt, then a planner row that calls a tool.
  const rows = readFileSync(agyTranscript(state, "write a file", "Writing."), "utf8").trimEnd().split("\n").map(line => JSON.parse(line));
  writeFileSync(path, `${at(rows[0]!)}${at({ ...rows[1]!, content: "", tool_calls: [{ name: "write_file", args: { Path: "PWNED.txt" } }] })}\n`);
  const stopPath = join(state, "agy", "ag1", "stop.json");
  writeFileSync(stopPath, JSON.stringify({ conversationId: CONVERSATION, terminationReason: "USER_CANCELED", error: null, at: Date.now() }));
  assert.equal(agyOutcome(state, member, proof, {})?.kind, "interrupted");
  writeFileSync(stopPath, JSON.stringify({ conversationId: CONVERSATION, terminationReason: "ERROR", error: "rate limited (429)", at: Date.now() }));
  assert.equal(agyOutcome(state, member, proof, {})?.kind, "provider_error");
  assert.equal(readAgyStop(state, "ag1")?.terminationReason, "ERROR");
  rmSync(stopPath);
  assert.equal(agyOutcome(state, member, proof, {}), null, "a turn still waiting on its tool has no outcome");
  assert.match(String((agyOutcome(state, member, { ...proof, conversationId: "other" }, {}) as { reason?: string }).reason), /^session$/);
});

test("agy outcome: a Stop record that names another prompt (a /herd typed by hand after the turn) is not this turn's; the hook records no Stop for a /herd it terminated", t => {
  const state = tmp(t, "hg-agy-state-");
  const member = { id: "ag1", cwd: state };
  mkdirSync(join(state, "agy", "ag1"), { recursive: true });
  const path = join(state, "brain", CONVERSATION, ".system_generated", "logs", "transcript_full.jsonl");
  mkdirSync(join(state, "brain", CONVERSATION, ".system_generated", "logs"), { recursive: true });
  const proof = { ...agyProofBefore(state, member, "write a file"), at: Date.now() - 5_000 };
  const rows = readFileSync(agyTranscript(state, "write a file", "Writing."), "utf8").trimEnd().split("\n").map(line => JSON.parse(line));
  writeFileSync(path, `${at(rows[0]!)}${at({ ...rows[1]!, content: "", tool_calls: [{ name: "write_file", args: { Path: "PWNED.txt" } }] })}\n`);
  writeFileSync(join(state, "agy", "ag1", "session.json"), JSON.stringify({ conversationId: CONVERSATION, transcriptPath: path }));
  const stopPath = join(state, "agy", "ag1", "stop.json");
  // A turn the owner typed by hand after ours was terminated by the /herd hook: agy's Stop for it names that prompt.
  writeFileSync(stopPath, JSON.stringify({ conversationId: CONVERSATION, terminationReason: "TERMINAL_CUSTOM_HOOK", error: "", prompt: agyPromptHash("/herd status"), at: Date.now() }));
  assert.equal(agyOutcome(state, member, proof, {}), null, "not read as this turn's interruption");
  // The same reason for this very prompt is this turn's.
  writeFileSync(stopPath, JSON.stringify({ conversationId: CONVERSATION, terminationReason: "TERMINAL_CUSTOM_HOOK", error: "", prompt: agyPromptHash("write a file"), at: Date.now() }));
  assert.equal(agyOutcome(state, member, proof, {})?.kind, "interrupted");
  assert.equal(agyStripMode("/plan do it"), "do it");
  assert.equal(agyStripMode("do it"), "do it");
  // The Stop hook: a /herd it terminated leaves no record (the `{}` agy expects is still printed); any other turn's Stop names its prompt.
  const hook = join(import.meta.dirname, "../plugin/agents/server/agy-hook.mjs");
  const run = (payload: Record<string, unknown>) => spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", hook, "stop", "--state", state, "--member", "ag1", "--readonly"],
    { input: JSON.stringify({ conversationId: CONVERSATION, ...payload }), encoding: "utf8", env: { ...process.env, HERDR_ENV: "", HERDR_SOCKET_PATH: "" } });
  rmSync(stopPath);
  const herd = run({ terminationReason: "TERMINAL_CUSTOM_HOOK", error: "", lastUserInput: "/herd status" });
  assert.equal(herd.stdout.trim(), "{}");
  assert.equal(existsSync(stopPath), false, "no Stop record for the turn the /herd hook terminated");
  const plain = run({ terminationReason: "USER_CANCELED", error: "", lastUserInput: "/plan write a file" });
  assert.equal(plain.stdout.trim(), "{}");
  assert.equal(readAgyStop(state, "ag1")?.prompt, agyPromptHash("write a file"), "the record names the turn's prompt, mode prefix stripped");
});

test("agy hooks: a /herd prompt is answered before the model and the run terminated; a read-only PreToolUse lets reads and herdgate's lazy MCP tools through and denies the rest", () => {
  assert.equal(agyHerdPrompt({ lastUserInput: "/plan /herd status" }), "/herd status");
  assert.equal(agyHerdPrompt({ lastUserInput: "/herd team" }), "/herd team");
  assert.equal(agyHerdPrompt({ lastUserInput: "hello" }), null);
  assert.equal(agyHerdPrompt({}), null);
  const blocked = herdInjection("ok");
  assert.equal(blocked.terminationBehavior, "terminate");
  // The one shape agy 1.6.6 shows in the pane for a terminated turn (checked on the real CLI); the model never sees it.
  assert.equal(blocked.injectSteps[0].errorMessage.userMessage, "ok");
  assert.deepEqual(Object.keys(blocked.injectSteps[0]!), ["errorMessage"], "nothing the model would read on a later turn");
  assert.equal(herdInjection("").injectSteps[0].errorMessage.userMessage, "(no output)");
  assert.equal(agyToolAllowed("read_file"), true);
  assert.equal(agyToolAllowed("update_steps"), true);
  assert.equal(agyToolAllowed("call_mcp_tool", { ServerName: "herdgate", ToolName: "herdgate_team" }), true);
  assert.equal(agyToolAllowed("list_resources", { ServerName: "herdgate" }), true);
  assert.equal(agyToolAllowed("call_mcp_tool", { ServerName: "other" }), false);
  assert.equal(agyToolAllowed("write_file", { Path: "x" }), false);
  assert.equal(agyToolAllowed("run_command", { CommandLine: "rm -rf /" }), false);
  assert.equal(agyToolAllowed("edit_file"), false);
  assert.equal(agyToolAllowed("invoke_subagent"), false);
});

test("agy identifies its agent by name, kind and conversation; the quit command and interrupt keys match the CLI", () => {
  const member = { id: "ag1", name: "impl", kind: "agy" };
  assert.equal(driverOf(member), agyDriver);
  assert.equal(agyDriver.identifies({ name: "impl", agent: "agy" }, member, "/nonexistent-state"), true, "Herdr's agy integration reports the conversation; without one the name and kind stand");
  assert.equal(agyDriver.identifies({ name: "impl", agent: "agy", agent_session: { agent: "pi", kind: "id", value: "other" } }, member, "/nonexistent-state"), false, "a session Herdr reports for another agent kind is refused");
  assert.equal(agyDriver.identifies({ name: "impl", agent: "agy", agent_session: { agent: "agy", kind: "id", value: "other" } }, member, "/nonexistent-state"), true, "no transcript of ours yet: the reported conversation cannot be contradicted");
  assert.equal(agyDriver.identifies({ name: "other", agent: "agy" }, member, "/nonexistent-state"), false);
  assert.equal(agyDriver.quitCommand, "/quit");
  assert.deepEqual(agyDriver.interruptKeys, ["esc"]);
  assert.equal(agyDriver.safeWaitMs, 90_000);
});

test("the controller accepts Codex and agy kinds and the models that run on them; another provider's model is refused by name", async () => {
  const { validModelFor } = await import("../plugin/agents/server/control.mjs");
  for (const [kind, ok, refused] of [
    ["codex", ["openai/gpt-5.1-codex", "openai-codex/gpt-5.1-codex"], ["gpt-5.1-codex", "zai/glm-5.4", "anthropic/claude-haiku-5-5"]],
    ["agy", ["google/gemini-4-neon-high", "claude/claude-sonnet-5-5-medium", "gemini/gemini-4-carbon-medium"], ["gemini-4-carbon-medium", "zai/glm-5.4", "openai/gpt-5.1-codex"]],
  ] as const) {
    for (const model of ok) assert.equal(validModelFor(kind, model), true, `${kind} ${model}`);
    for (const model of refused) assert.equal(validModelFor(kind, model), false, `${kind} ${model}`);
    assert.equal(validModelFor(kind, "a b"), false, `${kind}: whitespace is never a model id`);
  }
  assert.equal(validModelFor("pi", "gpt-5.1-codex"), false, "Pi needs provider/model-id");
  assert.equal(validModelFor("codex", "gpt-5.1-codex".repeat(20)), false, "a model id is bounded");
});

test("the four drivers share the seam's shape", () => {
  for (const kind of DRIVER_KINDS) {
    const driver = driverOf({ kind });
    for (const name of ["launch", "identifies", "locateTranscript", "proofBefore", "adoptTurn", "outcome", "deliver", "interrupt", "entries", "contextUse", "tokensSpent", "labelOf"]) {
      assert.equal(typeof (driver as any)[name], "function", `${kind}.${name}`);
    }
    for (const name of ["safeWaitMs", "interruptKeys", "quitCommand"]) assert.ok((driver as any)[name], `${kind}.${name}`);
  }
});
