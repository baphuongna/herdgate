import test from "node:test";
import assert from "node:assert/strict";
import { configFiles, derive, isJira, literal, scan, serversOf, shortPath, tokenValue, tokenVar, tomlServers } from "./mcp.js";

const HOME = "/home/test";
// The shape the panel's Scan was asked for: mcp-atlassian with an object env.
const vetc = {
  command: "C:\\Users\\phuongnb\\.local\\bin\\uvx.exe",
  args: ["mcp-atlassian"],
  env: { JIRA_URL: "https://tasks.vetc.com.vn", JIRA_PERSONAL_TOKEN: "", CONFLUENCE_URL: "https://docs.vetc.com.vn", CONFLUENCE_PERSONAL_TOKEN: "" },
};
const cloud = { command: "uvx", args: ["mcp-atlassian"], env: { JIRA_URL: "https://example.atlassian.net", JIRA_USERNAME: "ada@example.co", JIRA_API_TOKEN: "at-secret" } };

test("the config files, platform by platform, under the user's home", () => {
  const linux = configFiles("/home/test", "linux");
  assert.equal(linux[0], "/home/test/.pi/agent/mcp.json");
  assert.ok(linux.includes("/home/test/.claude.json"));
  assert.ok(linux.includes("/home/test/.config/Claude/claude_desktop_config.json"));
  assert.ok(linux.includes("/home/test/.codex/config.toml"));
  assert.ok(configFiles("/Users/test", "darwin").includes("/Users/test/Library/Application Support/Claude/claude_desktop_config.json"));
  const win = configFiles("C:\\Users\\phuongnb", "windows");
  assert.equal(win[0], "C:/Users/phuongnb/.pi/agent/mcp.json");
  assert.ok(win.includes("C:/Users/phuongnb/AppData/Roaming/Claude/claude_desktop_config.json"));
  assert.deepEqual(configFiles("", "linux"), []);
  assert.equal(shortPath("/home/test/.pi/agent/mcp.json", "/home/test"), "~/.pi/agent/mcp.json");
  assert.equal(shortPath("C:/Users/x/.pi/agent/mcp.json", "C:\\Users\\x"), "~/.pi/agent/mcp.json");
});

test("JSON configs: mcpServers, Claude Code's projects, opencode's mcp, and a bare map of servers", () => {
  const pi = serversOf(JSON.stringify({ mcpServers: { "mcp-atlassian": vetc, other: { command: "x" } } }));
  assert.deepEqual(pi.map((s) => [s.name, s.command, s.args]), [["mcp-atlassian", vetc.command, ["mcp-atlassian"]], ["other", "x", []]]);
  assert.deepEqual(pi[0].env, vetc.env);
  const claude = serversOf(JSON.stringify({ mcpServers: {}, projects: { "/home/test/p": { mcpServers: { "mcp-atlassian": vetc } } } }));
  assert.deepEqual(claude.map((s) => [s.name, s.where]), [["mcp-atlassian", "/home/test/p"]]);
  const opencode = serversOf(JSON.stringify({ mcp: { "mcp-atlassian": { type: "local", command: ["uvx", "mcp-atlassian"], environment: { JIRA_URL: "https://jira.corp.example" } }, no: { enabled: false, command: "x" } } }));
  assert.deepEqual(opencode.map((s) => [s.name, s.command, s.args, s.env.JIRA_URL]), [["mcp-atlassian", "uvx", ["mcp-atlassian"], "https://jira.corp.example"]]);
  const bare = serversOf(JSON.stringify({ "mcp-atlassian": vetc }));
  assert.deepEqual(bare.map((s) => s.name), ["mcp-atlassian"]);
  // Pi's env as a list of names: the names, no values.
  const names = serversOf(JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", args: ["mcp-atlassian"], env: ["JIRA_URL", "JIRA_PERSONAL_TOKEN"] } } }));
  assert.deepEqual(names[0].env, { JIRA_URL: "", JIRA_PERSONAL_TOKEN: "" });
  assert.deepEqual(serversOf("not json"), []);
  assert.deepEqual(serversOf(JSON.stringify([1, 2])), []);
  assert.deepEqual(serversOf(JSON.stringify({ mcpServers: { empty: { env: {} } } })), []);
});

test("Codex's TOML: a section, an inline env table and an env table of its own", () => {
  const text = [
    'model = "gpt-5"',
    "[mcp_servers.mcp-atlassian]",
    'command = "uvx"',
    'args = ["mcp-atlassian"]',
    'env = { JIRA_URL = "https://tasks.vetc.com.vn", JIRA_PERSONAL_TOKEN = "tok-1" }',
    "",
    "[mcp_servers.other]",
    'command = "npx"',
    "args = ['-y', 'thing']",
    "",
    "[mcp_servers.other.env]",
    'K = "V"',
    "",
    "[mcp_servers.mcp-atlassian.env]",
    'EXTRA = "x"',
  ].join("\n");
  const list = tomlServers(text);
  assert.deepEqual(list.map((s) => s.name), ["mcp-atlassian", "other"]);
  assert.deepEqual(list[0].env, { JIRA_URL: "https://tasks.vetc.com.vn", JIRA_PERSONAL_TOKEN: "tok-1", EXTRA: "x" });
  assert.deepEqual(list[1].args, ["-y", "thing"]);
  assert.deepEqual(list[1].env, { K: "V" });
  assert.deepEqual(serversOf(text, "/home/test/.codex/config.toml"), list);
  // A file that is not JSON but is Codex's, wherever it sits.
  assert.deepEqual(serversOf(text, "/home/test/config.toml").map((s) => s.name), ["mcp-atlassian", "other"]);
});

test("a placeholder is not a token, and the first variable that holds one is the token's", () => {
  assert.equal(literal("tok-1"), "tok-1");
  assert.equal(literal("  padded  "), "padded");
  for (const ph of ["", "   ", "${JIRA_TOKEN}", "{env:JIRA_TOKEN}", "%JIRA_TOKEN%", "$JIRA_TOKEN"]) assert.equal(literal(ph), null, ph);
  assert.equal(tokenVar({ JIRA_PERSONAL_TOKEN: "", JIRA_API_TOKEN: "at" }), "JIRA_API_TOKEN");
  assert.equal(tokenVar({ JIRA_PERSONAL_TOKEN: "pt", JIRA_API_TOKEN: "at" }), "JIRA_PERSONAL_TOKEN");
  assert.equal(tokenVar({ JIRA_PERSONAL_TOKEN: "${JIRA_PERSONAL_TOKEN}" }), "JIRA_PERSONAL_TOKEN");
  assert.equal(tokenVar({}), "JIRA_API_TOKEN");
});

test("only Jira servers count, and a server with no JIRA_URL has nothing to fill", () => {
  assert.equal(isJira(serversOf(JSON.stringify({ mcpServers: { x: vetc } }))[0]), true);
  assert.equal(isJira(serversOf(JSON.stringify({ mcpServers: { x: { command: "uvx", args: ["mcp-atlassian"] } } }))[0]), true);
  assert.equal(isJira(serversOf(JSON.stringify({ mcpServers: { x: { command: "npx", args: ["firecrawl-mcp"] } } }))[0]), false);
  const confOnly = serversOf(JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", args: ["mcp-atlassian"], env: { CONFLUENCE_URL: "https://docs.example.com", CONFLUENCE_PERSONAL_TOKEN: "x" } } } }))[0];
  assert.equal(isJira(confOnly), true);
  assert.equal(derive(confOnly).site, "");
  assert.deepEqual(scan([{ path: "/p/mcp.json", text: JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", args: ["mcp-atlassian"], env: { CONFLUENCE_URL: "https://docs.example.com" } } } }) }]), []);
});

test("derive: site, account, token variable and an http site", () => {
  const server = serversOf(JSON.stringify({ mcpServers: { a: vetc, b: cloud, c: { command: "uvx", args: ["mcp-atlassian"], env: { JIRA_URL: "http://jira.corp.local:8080/jira", JIRA_PERSONAL_TOKEN: "pt" } } } }));
  assert.deepEqual(derive(server[0]), { site: "https://tasks.vetc.com.vn", email: "", tokenEnv: "JIRA_PERSONAL_TOKEN", allowInsecure: false });
  assert.deepEqual(derive(server[1]), { site: "https://example.atlassian.net", email: "ada@example.co", tokenEnv: "JIRA_API_TOKEN", allowInsecure: false });
  assert.deepEqual(derive(server[2]), { site: "http://jira.corp.local:8080/jira", email: "", tokenEnv: "JIRA_PERSONAL_TOKEN", allowInsecure: true });
});

test("scan reads every file, keeps the first of a duplicate, and ignores what does not parse", () => {
  const files = [
    { path: `${HOME}/.claude.json`, text: "{ broken" },
    { path: `${HOME}/.pi/agent/mcp.json`, text: JSON.stringify({ mcpServers: { "mcp-atlassian": vetc, firecrawl: { command: "npx", args: ["firecrawl-mcp"] } } }) },
    { path: `${HOME}/.claude.json`, text: JSON.stringify({ projects: { "/x": { mcpServers: { "mcp-atlassian": cloud } } } }) },
    { path: `${HOME}/.cursor/mcp.json`, text: JSON.stringify({ mcpServers: { "mcp-atlassian": vetc } }) },
  ];
  const found = scan(files);
  assert.equal(found.length, 2);
  assert.deepEqual(found[0], { path: `${HOME}/.pi/agent/mcp.json`, name: "mcp-atlassian", site: "https://tasks.vetc.com.vn", email: "", tokenEnv: "JIRA_PERSONAL_TOKEN", allowInsecure: false });
  assert.equal(found[1].site, "https://example.atlassian.net");
});

test("the token a server writes in its env, looked up by name, a placeholder refused", () => {
  const text = JSON.stringify({ mcpServers: { "mcp-atlassian": cloud, empty: { command: "x", env: { JIRA_API_TOKEN: "" } } } });
  assert.equal(tokenValue(text, "mcp-atlassian", "JIRA_API_TOKEN", "/h/.pi/agent/mcp.json"), "at-secret");
  assert.equal(tokenValue(text, "renamed", "JIRA_API_TOKEN", "/h/.pi/agent/mcp.json"), "at-secret");
  assert.equal(tokenValue(text, "mcp-atlassian", "JIRA_URL", "/h/.pi/agent/mcp.json"), "https://example.atlassian.net");
  const ph = JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", env: { JIRA_API_TOKEN: "${JIRA_API_TOKEN}" } } } });
  assert.equal(tokenValue(ph, "mcp-atlassian", "JIRA_API_TOKEN", "/h/mcp.json"), null);
  assert.equal(tokenValue(text, "mcp-atlassian", "bad name", "/h/mcp.json"), null);
  assert.equal(tokenValue(JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", env: { JIRA_PERSONAL_TOKEN: "pt" } } } }), "mcp-atlassian", "JIRA_API_TOKEN", "/h/mcp.json"), null);
  const toml = "[mcp_servers.mcp-atlassian]\nenv = { JIRA_PERSONAL_TOKEN = \"pt-9\" }\n";
  assert.equal(tokenValue(toml, "mcp-atlassian", "JIRA_PERSONAL_TOKEN", "/h/.codex/config.toml"), "pt-9");
});

test("the older Pi adapter file, opencode with comments, and mya's servers array", () => {
  const linux = configFiles("/home/test", "linux");
  assert.equal(linux[1], "/home/test/.pi/agent/mcp-adapter.json");
  const win = configFiles("C:\\Users\\phuongnb", "windows");
  assert.ok(win.includes("C:/Users/phuongnb/.pi/agent/mcp-adapter.json"));
  assert.ok(linux.includes("/home/test/.config/opencode/opencode.jsonc"));
  assert.ok(linux.includes("/home/test/.mya/agent/mcp.json"));
  const adapter = JSON.stringify({ mcpServers: { "mcp-atlassian": vetc } });
  assert.deepEqual(scan([{ path: `${HOME}/.pi/agent/mcp-adapter.json`, text: adapter }]).map((s) => s.site), ["https://tasks.vetc.com.vn"]);
  const jsonc = `{
    // opencode config
    "mcp": {
      /* the Jira one */
      "mcp-atlassian": { "type": "local", "command": ["uvx", "mcp-atlassian"], "environment": { "JIRA_URL": "https://jira.corp.example" }, },
    },
  }`;
  assert.deepEqual(serversOf(jsonc, "/h/opencode.jsonc").map((s) => [s.name, s.args[0], s.env.JIRA_URL]), [["mcp-atlassian", "mcp-atlassian", "https://jira.corp.example"]]);
  assert.equal(serversOf('{"mcpServers":{"a":{"command":"uvx","args":["https://x//y"]}}}')[0].args[0], "https://x//y");
  const mya = JSON.stringify({ servers: [{ id: "mcp-atlassian", command: "uvx", args: ["mcp-atlassian"], env: { JIRA_URL: "https://jira.corp.example", JIRA_PERSONAL_TOKEN: "pt" } }] });
  assert.deepEqual(scan([{ path: `${HOME}/.mya/agent/mcp.json`, text: mya }]).map((s) => [s.name, s.site, s.tokenEnv]), [["mcp-atlassian", "https://jira.corp.example", "JIRA_PERSONAL_TOKEN"]]);
});
