import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { extractValue, plan, printVarScript, read, validEnvName, winVarScript } from "./token.js";
import { DEFAULTS, parse } from "./config.js";

const config = (o = {}) => parse({ site: "x.atlassian.net", email: "a@b.co", ...o }).config;

// Herdr's exec and sh.js's sh, answering from scripts: a step is matched by its command and
// first argument. Every call is remembered.
function run(results, { throwFor = [] } = {}) {
  const calls = [];
  const exec = async (cmd, args, options) => {
    calls.push({ cmd, args, options });
    if (throwFor.includes(cmd)) throw new Error(`spawn ${cmd} ENOENT`);
    return results[`${cmd} ${args[0]}`] ?? { code: 1, stdout: "", stderr: "" };
  };
  const sh = async (args, options) => {
    calls.push({ cmd: "sh", args, options });
    return results[`sh ${args[0]}`] ?? { code: 1, stdout: "", stderr: "" };
  };
  return { calls, exec, sh };
}

test("a variable's name is checked before it goes anywhere near a shell", () => {
  assert.equal(validEnvName("JIRA_API_TOKEN"), true);
  assert.equal(validEnvName("A1_B"), true);
  assert.equal(validEnvName("a1_b"), false);
  for (const bad of ["1A", "A-B", "A B", "A;B", "$(x)", "", null, 42, "A\nB"]) assert.equal(validEnvName(bad), false, bad);
  assert.equal(printVarScript("JIRA_API_TOKEN"), "printf '\\036%s\\036' \"${JIRA_API_TOKEN}\"");
  assert.throws(() => printVarScript("X; rm -rf /"), /bad variable name/);
});

test("the value is what stands between the marks, whatever a profile prints around it", () => {
  assert.equal(extractValue("banner\n\x1e tok \x1e\nprompt> ", true), "tok");
  assert.equal(extractValue("\x1ea\x1eb\x1ec\x1e", true), "a\x1eb\x1ec");
  assert.equal(extractValue("\x1e\x1e", true), null);
  assert.equal(extractValue("nothing here", true), null);
  assert.equal(extractValue("", true), null);
  assert.equal(extractValue(null, true), null);
  assert.equal(extractValue("  tok\n", false), "tok");
  assert.equal(extractValue("", false), null);
  assert.equal(extractValue("   \n", false), null);
  assert.equal(extractValue(undefined, false), null);
});

test("the marks survive a real shell", () => {
  const script = printVarScript("JIRA_API_TOKEN");
  const r = spawnSync("sh", ["-c", `echo profile noise; ${script}; echo more noise`], { env: { ...process.env, JIRA_API_TOKEN: "s e c r e t" }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(extractValue(r.stdout, true), "s e c r e t");
  const empty = spawnSync("sh", ["-c", script], { env: { PATH: process.env.PATH }, encoding: "utf8" });
  assert.equal(extractValue(empty.stdout, true), null);
});

test("the lookups, in order: the environment, a login shell, then the token command; nothing without a name or a command", () => {
  const steps = plan(config({ tokenEnv: "JIRA_TOKEN", tokenCommand: ["secret-tool", "lookup", "service", "jira"] }));
  assert.deepEqual(steps, [
    { cmd: "printenv", args: ["JIRA_TOKEN"], marked: false, source: "$JIRA_TOKEN" },
    { shell: true, args: ["-lc", "printf '\\036%s\\036' \"${JIRA_TOKEN}\""], marked: true, source: "$JIRA_TOKEN (login shell)" },
    { cmd: "secret-tool", args: ["lookup", "service", "jira"], marked: false, source: "secret-tool lookup service jira" },
  ]);
  assert.deepEqual(plan(config()).map((s) => s.source), [`$${DEFAULTS.tokenEnv}`, `$${DEFAULTS.tokenEnv} (login shell)`]);
  assert.deepEqual(plan({ tokenEnv: "bad name", tokenCommand: [] }), []);
  assert.deepEqual(plan({}), []);
  assert.deepEqual(plan({ tokenEnv: "OK", tokenCommand: "secret-tool lookup" }).map((s) => s.source), ["$OK", "$OK (login shell)"]);
});

test("the first place that prints something wins, and the panel is told which one", async () => {
  const env = run({ "printenv JIRA_API_TOKEN": { code: 0, stdout: "from-env\n" } });
  assert.deepEqual(await read(config(), env), { value: "from-env", source: "$JIRA_API_TOKEN" });
  assert.equal(env.calls.length, 1);
  const shell = run({ "sh -lc": { code: 0, stdout: "Welcome!\n\x1efrom-shell\x1e" } });
  assert.deepEqual(await read(config(), shell), { value: "from-shell", source: "$JIRA_API_TOKEN (login shell)" });
  assert.deepEqual(shell.calls.map((c) => [c.cmd, c.args[0]]), [["printenv", "JIRA_API_TOKEN"], ["sh", "-lc"]]);
  const cmd = run({ "security find-generic-password": { code: 0, stdout: "from-keyring" } });
  const c = config({ tokenCommand: ["security", "find-generic-password", "-s", "jira", "-w"] });
  assert.deepEqual(await read(c, cmd), { value: "from-keyring", source: "security find-generic-password -s jira -w" });
  assert.deepEqual(cmd.calls[2].args, ["find-generic-password", "-s", "jira", "-w"]);
  assert.deepEqual(await read(config(), run({})), null);
});

test("a program that is not there is skipped, a program that fails is not believed, and stderr is never read", async () => {
  const c = config({ tokenCommand: ["pass", "show", "jira"] });
  const r = run({ "pass show": { code: 0, stdout: "from-pass" } }, { throwFor: ["printenv", "sh"] });
  assert.deepEqual(await read(c, r), { value: "from-pass", source: "pass show jira" });
  assert.equal(r.calls.length, 3);
  const failing = run({ "printenv JIRA_API_TOKEN": { code: 1, stdout: "not-a-token" }, "sh -lc": { code: 0, stdout: "secret on stderr", stderr: "the real one" } });
  assert.deepEqual(await read(config({ tokenCommand: ["x"] }), failing), null);
  const nonzero = run({ "pass show": { code: 1, stdout: "half a token", stderr: "" } });
  assert.equal(await read(c, nonzero), null);
});

test("a token Jira refused is skipped for a newer one, but used when it is the only one", async () => {
  const c = config({ tokenCommand: ["pass", "show", "jira"] });
  const both = run({ "printenv JIRA_API_TOKEN": { code: 0, stdout: "old" }, "pass show": { code: 0, stdout: "new" } });
  assert.deepEqual(await read(c, { ...both, skip: new Set(["old"]) }), { value: "new", source: "pass show jira" });
  const only = run({ "printenv JIRA_API_TOKEN": { code: 0, stdout: "old" } });
  assert.deepEqual(await read(config(), { ...only, skip: new Set(["old"]) }), { value: "old", source: "$JIRA_API_TOKEN" });
  assert.equal(await read(config(), { ...run({}), skip: new Set(["old"]) }), null);
});

test("each lookup gets the timeout it was given", async () => {
  const r = run({ "printenv JIRA_API_TOKEN": { code: 0, stdout: "x" } });
  await read(config(), { ...r, timeout: 1234 });
  assert.deepEqual(r.calls.map((c) => c.options), [{ timeout: 1234 }]);
});

test("the MCP server in the settings is a token source after the others, read from its file", async () => {
  const c = config({ tokenEnv: "JIRA_PERSONAL_TOKEN", mcp: { file: "/h/.pi/agent/mcp.json", server: "mcp-atlassian" } });
  assert.deepEqual(plan(c).map((s) => s.source), ["$JIRA_PERSONAL_TOKEN", "$JIRA_PERSONAL_TOKEN (login shell)", "mcp-atlassian (mcp.json)"]);
  const text = JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", args: ["mcp-atlassian"], env: { JIRA_URL: "https://jira.corp.local", JIRA_PERSONAL_TOKEN: "from-mcp" } } } });
  const reads = [];
  const readFile = async (p) => { reads.push(p); return text; };
  assert.deepEqual(await read(c, { ...run({}), readFile }), { value: "from-mcp", source: "mcp-atlassian (mcp.json)" });
  assert.deepEqual(reads, ["/h/.pi/agent/mcp.json"]);
  const both = run({ "printenv JIRA_PERSONAL_TOKEN": { code: 0, stdout: "from-env" } });
  assert.equal((await read(c, { ...both, readFile })).source, "$JIRA_PERSONAL_TOKEN");
  assert.equal(await read(c, { ...run({}), readFile: async () => { throw new Error("ENOENT"); } }), null);
  assert.equal(await read(c, { ...run({}), readFile: async () => JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", env: { JIRA_PERSONAL_TOKEN: "${JIRA_PERSONAL_TOKEN}" } } } }) }), null);
  assert.equal(await read(c, run({})), null); // no readFile given: skipped
  const skipped = await read(c, { ...run({}), readFile, skip: new Set(["from-mcp"]) });
  assert.deepEqual(skipped, { value: "from-mcp", source: "mcp-atlassian (mcp.json)" });
});

test("on Windows the variable is also asked of PowerShell, process then user environment", async () => {
  const c = config({ tokenEnv: "JIRA_PERSONAL_TOKEN" });
  const steps = plan(c, "windows");
  assert.deepEqual(steps.map((s) => s.cmd ?? "sh"), ["printenv", "powershell.exe", "sh"]);
  assert.match(steps[1].args.at(-1), /GetEnvironmentVariable\('JIRA_PERSONAL_TOKEN','User'\)/);
  const w = run({ "powershell.exe -NoProfile": { code: 0, stdout: "from-win" } });
  assert.deepEqual(await read(c, { ...w, platform: "windows" }), { value: "from-win", source: "$JIRA_PERSONAL_TOKEN (Windows environment)" });
  assert.equal(printVarScript("JIRA_PERSONAL_TOKEN").startsWith("printf "), true);
  assert.throws(() => winVarScript("X; rm -rf /"), /bad variable name/);
});
