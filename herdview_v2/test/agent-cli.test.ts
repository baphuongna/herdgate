/*
 * learn-orca-paseo-4 ticket 06 — `agent.cli` / `agent.cliLatest`: version parsing out of the three tools' real
 * `--version` shapes, the fixed updater table, the version comparison (no downgrade offers), the adapter's 24 h
 * slot per agent (success and failure both consume it; a failure keeps the previous good version and success time
 * and records `lastAttemptAt`), concurrent callers sharing one in-flight request, the cache surviving a restart
 * (new adapter on the same dir), a missing CLI as `missing: true`, the RPC classified as a read and answered with
 * no Herdr socket. Every runner, clock and state dir is injected: nothing runs an updater or the live npm.
 */
import { TuiBackend } from "../adapter/tui-backend.ts";
import assert from "node:assert/strict";
import { AGENT_CLI_DAY_MS, createAgentCli, parseCache, type AgentCliOptions, type CliRunner } from "../adapter/agent-cli.ts";
import {
  AGENT_CLI_METHOD, AGENT_CLI_LATEST_METHOD, AGENT_NAMES, AGENT_TABLE, compareVersions, isNewer, toAgentCliLatestReply,
  toAgentCliReply, updaterLine, versionOf,
} from "../src/lib/protocol/agent-cli.ts";
import { classify, TUI_READ_METHODS } from "../src/lib/protocol/hv.ts";
import { test } from "node:test";
import { mkdtempSync } from "node:fs";
import { join as joinOf } from "node:path";
import { tmpdir as tempRoot } from "node:os";
import fs from "node:fs";

const VERSION_OUT: Record<string, string> = {
  claude: "2.1.348 (Claude Code)\n",
  codex: "codex-cli 0.178.0\n",
  pi: "1.10.0\n",
};
const NPM_OUT: Record<string, string> = {
  "@anthropic-ai/claude-code": "2.1.351\n",
  "@openai/codex": "0.178.0\n",
  "@earendil-works/pi-coding-agent": "1.10.0\n",
};

interface Call { cmd: string; args: readonly string[]; timeoutMs: number }
function runner(over: { version?: Record<string, string | null>; npm?: Record<string, string | null>; calls?: Call[]; hang?: boolean } = {}): CliRunner {
  return async (cmd, args, timeoutMs) => {
    over.calls?.push({ cmd, args, timeoutMs });
    if (cmd === "npm" && args[0] === "view") {
      const pkg = args[1] ?? "";
      const value = over.npm && pkg in over.npm ? over.npm[pkg] ?? null : NPM_OUT[pkg] ?? null;
      if (value === null) throw new Error("npm error 503");
      return value;
    }
    if (args[0] === "--version") {
      const value = over.version && cmd in over.version ? over.version[cmd] ?? null : VERSION_OUT[cmd] ?? null;
      if (value === null) throw new Error("ENOENT");
      return value;
    }
    throw new Error(`unexpected ${cmd} ${args.join(" ")}`);
  };
}

test("versionOf reads the three real --version shapes and refuses anything else", () => {
  assert.equal(versionOf("2.1.348 (Claude Code)\n"), "2.1.348");
  assert.equal(versionOf("codex-cli 0.178.0\n"), "0.178.0");
  assert.equal(versionOf("1.10.0"), "1.10.0");
  assert.equal(versionOf("2.0.0-beta.1"), "2.0.0-beta.1");
  assert.equal(versionOf("no version here"), null);
  assert.equal(versionOf(""), null);
  assert.equal(versionOf(undefined), null);
});

test("the updater table is fixed and measured: claude update, npm i -g codex, pi update self; nothing else", () => {
  assert.deepEqual(AGENT_NAMES, ["claude", "codex", "pi"]);
  assert.equal(updaterLine("claude"), "claude update");
  assert.equal(updaterLine("codex"), "npm i -g @openai/codex@latest");
  assert.equal(updaterLine("pi"), "pi update self", "pi 1.10.0 has `update [source|self|pi]`, no `sync` and no `update --self` on this table");
  assert.equal(updaterLine("other"), null);
  assert.equal(updaterLine("claude; rm -rf /"), null);
  for (const name of AGENT_NAMES) assert.equal(AGENT_TABLE[name].update.includes("\n"), false);
  assert.deepEqual(AGENT_TABLE.codex.pkg, "@openai/codex");
});

test("isNewer offers only a strictly newer version — never the same, never a downgrade, never without either side", () => {
  assert.equal(isNewer("2.1.351", "2.1.348"), true);
  assert.equal(isNewer("0.178.0", "0.178.0"), false);
  assert.equal(isNewer("0.177.9", "0.178.0"), false, "registry behind the machine is not an update offer");
  assert.equal(isNewer("1.10.0", null), false);
  assert.equal(isNewer(null, "1.0.0"), false);
  assert.equal(compareVersions("1.10.0", "1.9.9"), 1);
  assert.equal(compareVersions("2.0.0-beta.1", "2.0.0"), -1);
});

test("semver order: numeric pre-release identifiers compare as numbers, stable beats pre-release, build metadata is ignored", () => {
  assert.equal(isNewer("1.0.0-beta.2", "1.0.0-beta.10"), false, "beta.2 is older than beta.10");
  assert.equal(isNewer("1.0.0-beta.10", "1.0.0-beta.2"), true);
  assert.equal(compareVersions("1.0.0-beta.2", "1.0.0-beta.10"), -1);
  assert.equal(compareVersions("1.0.0-beta.10", "1.0.0-beta.2"), 1);
  assert.equal(compareVersions("1.0.0-beta.2", "1.0.0-beta.2"), 0);
  assert.equal(isNewer("1.0.0", "1.0.0+build.1"), false, "build metadata is not an update");
  assert.equal(isNewer("1.0.0+build.1", "1.0.0"), false);
  assert.equal(compareVersions("1.0.0+build.1", "1.0.0"), 0);
  assert.equal(compareVersions("1.0.0+a", "1.0.0+b"), 0, "build metadata ignored both ways");
  assert.equal(isNewer("1.0.0", "1.0.0-rc.1"), true, "stable is newer than its pre-release");
  assert.equal(isNewer("1.0.0-rc.1", "1.0.0"), false);
  assert.equal(compareVersions("1.0.0-alpha", "1.0.0-alpha.1"), -1, "a shorter pre-release list is older");
  assert.equal(compareVersions("1.0.0-alpha.1", "1.0.0-alpha.beta"), -1, "numeric below alphanumeric");
  assert.equal(compareVersions("1.0.0-1", "1.0.0-alpha"), -1);
  assert.equal(isNewer("1.0.0-2", "1.0.0-10"), false);
  assert.equal(isNewer("1.0.0-10", "1.0.0-2"), true);
});

test("malformed versions are refused, never compared: isNewer is false and compareVersions is null", () => {
  const badVersions = ["", "1", "1.2", "1.2.x", "v4.5.6", "4.5.6.7", "4.5.6+", "4.5.6-", "4.5.6-01", "4.5.6-a..b", "01.4.5", "4.5.6-beta+x+y", " 4.5.6"];
  for (const bad of badVersions) {
    assert.equal(isNewer(bad, "1.0.0"), false, `malformed latest: ${JSON.stringify(bad)}`);
    assert.equal(isNewer("2.0.0", bad), false, `malformed installed: ${JSON.stringify(bad)}`);
    assert.equal(compareVersions(bad, "1.0.0"), null, `compare refuses ${JSON.stringify(bad)}`);
  }
  assert.equal(compareVersions("1.2.3", "1.2"), null);
});

test("replies through the door: strict top level, rows checked, unknown → null", () => {
  assert.equal(toAgentCliReply(null), null);
  assert.equal(toAgentCliReply({ versions: [] }), null, "two rows is not the three agents");
  assert.equal(toAgentCliReply({ versions: [{ agent: "claude", installed: "2.1.348", missing: false }] }), null);
  const good = { versions: [{ agent: "claude", installed: "2.1.348", missing: false }, { agent: "codex", installed: null, missing: true }, { agent: "pi", installed: "1.10.0", missing: false }], readAt: 12 };
  assert.deepEqual(toAgentCliReply(good), good);
  assert.equal(toAgentCliReply({ ...good, versions: [...good.versions.slice(0, 2), { agent: "pi", installed: "not a version", missing: false }] }), null);
  const latest = { latest: [{ agent: "claude", latest: "2.1.351", at: 10, lastAttemptAt: 10 }, { agent: "codex", latest: null, at: 0, lastAttemptAt: 5 }, { agent: "pi", latest: "1.10.0", at: 10, lastAttemptAt: 10 }], checked: true };
  assert.deepEqual(toAgentCliLatestReply(latest), latest);
  assert.equal(toAgentCliLatestReply({ latest: [], checked: false }), null);
  assert.equal(toAgentCliLatestReply({ ...latest, latest: [...latest.latest.slice(0, 2), { agent: "pi", latest: "../../etc/passwd", at: 1, lastAttemptAt: 1 }] }), null);
});

test("agent.cli runs the three --version in parallel, answers missing for absent binaries, and is a TUI read", async () => {
  let inFlight = 0;
  let peak = 0;
  const seen: Call[] = [];
  const base = runner({ calls: seen });
  const cli = createAgentCli({
    now: () => 1_000,
    stateDir: "/tmp/hv-agent-cli-never-written",
    run: async (cmd, args, timeout) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setImmediate(resolve));
      inFlight -= 1;
      return base(cmd, args, timeout);
    },
  });
  const reply = toAgentCliReply(await cli.call(AGENT_CLI_METHOD, {}));
  assert.deepEqual(reply, {
    readAt: 1_000,
    versions: [
      { agent: "claude", installed: "2.1.348", missing: false },
      { agent: "codex", installed: "0.178.0", missing: false },
      { agent: "pi", installed: "1.10.0", missing: false },
    ],
  });
  assert.equal(peak, 3, "the three --version calls run at once");
  assert.deepEqual(seen.map((c) => [c.cmd, c.args, c.timeoutMs]), [
    ["claude", ["--version"], 2_000], ["codex", ["--version"], 2_000], ["pi", ["--version"], 2_000],
  ]);
  const absent = createAgentCli({ stateDir: "/tmp/hv-agent-cli-never-written", run: runner({ version: { codex: null, pi: "no version" } }) });
  const partial = toAgentCliReply(await absent.call(AGENT_CLI_METHOD, {}));
  assert.deepEqual(partial?.versions.map((r) => [r.agent, r.installed, r.missing]), [
    ["claude", "2.1.348", false], ["codex", null, true], ["pi", null, true],
  ]);
  assert.ok((TUI_READ_METHODS as readonly string[]).includes(AGENT_CLI_METHOD));
  assert.ok((TUI_READ_METHODS as readonly string[]).includes(AGENT_CLI_LATEST_METHOD));
  assert.equal(classify("tui", AGENT_CLI_METHOD), "read");
  assert.equal(classify("tui", AGENT_CLI_LATEST_METHOD), "read");
  assert.equal(classify("hc", AGENT_CLI_METHOD), "unknown");
});

test("agent.cliLatest asks npm once per agent per 24 h, writes a 0600 cache that survives a restart, and shares an in-flight call", async (t) => {
  const room = mkdtempSync(joinOf(tempRoot(), "hv-agent-cli-"));
  t.after(() => fs.rmSync(room, { recursive: true, force: true }));
  let clock = 1_700_000_000_000;
  const calls: Call[] = [];
  const make = (over: AgentCliOptions = {}) => createAgentCli({ run: runner({ calls }), now: () => clock, stateDir: room, ...over });
  const cli = make();
  const first = toAgentCliLatestReply(await cli.call(AGENT_CLI_LATEST_METHOD, {}));
  assert.equal(first?.checked, true);
  assert.deepEqual(first?.latest.map((r) => [r.agent, r.latest, r.at, r.lastAttemptAt]), [
    ["claude", "2.1.351", clock, clock], ["codex", "0.178.0", clock, clock], ["pi", "1.10.0", clock, clock],
  ]);
  assert.equal(calls.length, 3, "three npm view calls, one per agent");
  assert.deepEqual(calls.map((c) => [c.cmd, c.args, c.timeoutMs]), [
    ["npm", ["view", "@anthropic-ai/claude-code", "version"], 12_000],
    ["npm", ["view", "@openai/codex", "version"], 12_000],
    ["npm", ["view", "@earendil-works/pi-coding-agent", "version"], 12_000],
  ]);
  assert.equal(fs.statSync(joinOf(room, "agent-cli.json")).mode & 0o777, 0o600, "the cache is 0600");

  // The same day: nothing runs, the cache is read (also by a brand-new adapter = a restart).
  clock += 60_000;
  const second = toAgentCliLatestReply(await make().call(AGENT_CLI_LATEST_METHOD, {}));
  assert.equal(second?.checked, false);
  assert.equal(calls.length, 3, "no npm call the same day");
  assert.equal(second?.latest[0]?.latest, "2.1.351");

  // Concurrent callers share one in-flight request.
  clock += AGENT_CLI_DAY_MS;
  const fresh = make();
  const [a, b] = await Promise.all([fresh.latest(), fresh.latest()]);
  assert.equal(a, b, "the same in-flight promise answers both callers");
  assert.equal(calls.filter((c) => c.args[1] === "@anthropic-ai/claude-code").length, 2, "one more call, not two");
});

test("a failed registry read keeps the previous good version and its success time, and still consumes the daily slot", async (t) => {
  const room = mkdtempSync(joinOf(tempRoot(), "hv-agent-cli-fail-"));
  t.after(() => fs.rmSync(room, { recursive: true, force: true }));
  let clock = 1_000_000;
  let failClaude = false;
  const calls: Call[] = [];
  const run: CliRunner = async (cmd, args, timeout) => {
    calls.push({ cmd, args, timeoutMs: timeout });
    if (args[0] === "view" && args[1] === "@anthropic-ai/claude-code" && failClaude) throw new Error("npm error 503");
    return runner()(cmd, args, timeout);
  };
  const cli = () => createAgentCli({ run, now: () => clock, stateDir: room });
  const good = toAgentCliLatestReply(await cli().latest());
  const successAt = clock;
  clock += AGENT_CLI_DAY_MS;
  failClaude = true;
  const failed = toAgentCliLatestReply(await cli().latest());
  const claude = failed?.latest.find((r) => r.agent === "claude");
  assert.equal(claude?.latest, "2.1.351", "the previous good version stays");
  assert.equal(claude?.at, successAt, "its success time stays");
  assert.equal(claude?.lastAttemptAt, clock, "the failed attempt is recorded");
  assert.equal(failed?.checked, true, "a read ran");
  assert.equal(good?.latest.find((r) => r.agent === "claude")?.latest, "2.1.351");

  // Within 24 h of the failure: the slot is consumed, no npm call.
  const before = calls.length;
  clock += AGENT_CLI_DAY_MS - 1;
  const quiet = toAgentCliLatestReply(await cli().latest());
  assert.equal(calls.length, before, "a failed attempt consumes the daily slot");
  assert.equal(quiet?.checked, false);
  // And the cache on disk carries the failure time.
  const onDisk = parseCache(JSON.parse(JSON.stringify(JSON.parse(fs.readFileSync(joinOf(room, "agent-cli.json"), "utf8")))));
  assert.equal(onDisk.claude?.latest, "2.1.351");
  assert.equal(onDisk.claude?.lastAttemptAt, successAt + AGENT_CLI_DAY_MS);
});

test("a registry that never answered records null latest; a corrupt or hostile cache is ignored, not trusted", async (t) => {
  const room = mkdtempSync(joinOf(tempRoot(), "hv-agent-cli-bad-"));
  t.after(() => fs.rmSync(room, { recursive: true, force: true }));
  fs.writeFileSync(joinOf(room, "agent-cli.json"), JSON.stringify({ v: 1, agents: { claude: { latest: "rm -rf /", at: 1, lastAttemptAt: 1 }, codex: "nope" } }));
  assert.deepEqual(parseCache(JSON.parse(JSON.stringify({ v: 1, agents: { claude: { latest: "rm -rf /", at: 1 } } }))), {});
  let clock = 5_000;
  const cli = createAgentCli({ run: runner({ npm: { "@anthropic-ai/claude-code": null } }), now: () => clock, stateDir: room });
  const reply = toAgentCliLatestReply(await cli.latest());
  const claude = reply?.latest.find((r) => r.agent === "claude");
  assert.equal(claude?.latest, null);
  assert.equal(claude?.at, 0);
  assert.equal(claude?.lastAttemptAt, clock);
  assert.equal(reply?.latest.find((r) => r.agent === "codex")?.latest, "0.178.0");
  // The daily slot now blocks a retry for claude, even though it never had a good answer.
  clock += 1_000;
  assert.equal(toAgentCliLatestReply(await cli.latest())?.checked, false);
});

test("TuiBackend answers agent.cli itself (no Herdr socket) and refuses nothing on a read scope", async () => {
  const calls: Call[] = [];
  const backend = new TuiBackend({
    socketPath: null,
    agentCli: createAgentCli({ run: runner({ calls }), now: () => 42, stateDir: "/tmp/hv-agent-cli-never-written-2" }),
  });
  const reply = toAgentCliReply(await backend.rpc(AGENT_CLI_METHOD, {}));
  assert.equal(reply?.versions[0]?.installed, "2.1.348");
  assert.equal(reply?.readAt, 42);
  assert.equal(calls.length, 3, "no socket was dialled; the runner ran the three --version calls");
});

test("a persistence failure keeps the same-process daily slot, the previous good version, and logs no raw error or path", async (t) => {
  const outerRoom = mkdtempSync(joinOf(tempRoot(), "hv-agent-cli-blocked-"));
  t.after(() => fs.rmSync(outerRoom, { recursive: true, force: true }));
  // stateDir is a regular file: mkdir/write cannot succeed (ENOTDIR), even for root.
  const blocked = joinOf(outerRoom, "blocker");
  fs.writeFileSync(blocked, "not a directory");
  let clock = 2_000_000;
  let failClaude = false;
  const calls: Call[] = [];
  const logs: string[] = [];
  const run: CliRunner = async (cmd, args, timeout) => {
    calls.push({ cmd, args, timeoutMs: timeout });
    if (args[0] === "view" && args[1] === "@anthropic-ai/claude-code" && failClaude) throw new Error("npm ERR! /home/secret/.npmrc 503 EAI_AGAIN");
    return runner()(cmd, args, timeout);
  };
  const cli = () => createAgentCli({ run, now: () => clock, stateDir: blocked, log: (line) => logs.push(line) });
  const one = cli();
  const first = toAgentCliLatestReply(await one.latest());
  assert.equal(calls.length, 3, "first call asks npm for the three");
  assert.equal(first?.checked, true);
  assert.equal(first?.latest.find((r) => r.agent === "claude")?.latest, "2.1.351");
  // Same clock, same process: the daily slot held in memory, even though nothing could be written.
  const second = toAgentCliLatestReply(await one.latest());
  assert.equal(calls.length, 3, "no new lookup after a failed write");
  assert.equal(second?.checked, false);
  assert.equal(second?.latest.find((r) => r.agent === "claude")?.latest, "2.1.351", "previous good data kept in process");
  // A fresh adapter on the same blocked path cannot read a cache, so it asks once more; the failure still keeps data.
  clock += AGENT_CLI_DAY_MS;
  failClaude = true;
  const fresh = cli();
  const third = toAgentCliLatestReply(await fresh.latest());
  assert.equal(calls.length, 6, "a new process asks again (nothing on disk)");
  assert.equal(third?.latest.find((r) => r.agent === "claude")?.latest, null, "no previous good data in a fresh process");
  clock += 1_000;
  assert.equal(toAgentCliLatestReply(await fresh.latest())?.checked, false, "the failed attempt still consumes the slot in memory");
  assert.equal(calls.length, 6);
  // A failure after a good read in the same process keeps that good version and success time.
  const ok = createAgentCli({ run: async (cmd, args, timeout) => {
    if (args[0] === "view" && args[1] === "@anthropic-ai/claude-code" && failClaude) throw new Error("npm ERR! /home/secret/.npmrc 503");
    return runner()(cmd, args, timeout);
  }, now: () => clock, stateDir: blocked });
  failClaude = false;
  const good = toAgentCliLatestReply(await ok.latest());
  const goodAt = clock;
  clock += AGENT_CLI_DAY_MS;
  failClaude = true;
  const failed = toAgentCliLatestReply(await ok.latest());
  const claude = failed?.latest.find((r) => r.agent === "claude");
  assert.equal(claude?.latest, "2.1.351", "previous good version kept when the registry fails");
  assert.equal(claude?.at, goodAt, "its success time kept");
  assert.equal(claude?.lastAttemptAt, clock);
  assert.equal(good?.latest.find((r) => r.agent === "claude")?.latest, "2.1.351");
  // The logs name the agent and a fixed reason — never the child's message or a path.
  assert.ok(logs.length > 0, "the failure was logged");
  for (const line of logs) {
    assert.equal(line.includes("/home/secret"), false, `no path in the log: ${line}`);
    assert.equal(line.includes("npm ERR"), false, `no raw child output in the log: ${line}`);
    assert.equal(line.includes(outerRoom), false, `no state path in the log: ${line}`);
    assert.match(line, /^agent\.cli(Latest)?: /);
  }
});
