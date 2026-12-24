import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, DEFAULT_PROMPT, configSig, kindOf, parse, ready, serialize } from "./config.js";

test("an empty file leaves everything at its default and names what is missing", () => {
  const r = parse(null);
  assert.deepEqual(r.problems, ["site"]);
  assert.equal(r.ready, false);
  assert.equal(r.config.site, "");
  assert.deepEqual(Object.keys(r.config).sort(), Object.keys(DEFAULTS).sort());
  assert.equal(r.config.prompt, DEFAULT_PROMPT);
});

test("a Cloud site is read from a bare host, its type from the host, and it needs an email", () => {
  const r = parse({ site: "Example.Atlassian.Net/", email: "me@example.co", project: "web" });
  assert.equal(r.config.site, "https://Example.Atlassian.Net");
  assert.equal(r.config.project, "WEB");
  assert.equal(r.config.email, "me@example.co");
  assert.equal(kindOf(r.config), "cloud");
  assert.deepEqual(r.problems, []);
  assert.equal(r.ready, true);
  const noEmail = parse({ site: "example.atlassian.net" });
  assert.deepEqual(noEmail.problems, ["email"]);
  assert.equal(noEmail.ready, false);
});

test("a server keeps its context path, needs no email, and is Server by its host", () => {
  const r = parse({ site: "https://jira.corp.example/jira/" });
  assert.equal(r.config.site, "https://jira.corp.example/jira");
  assert.equal(kindOf(r.config), "server");
  assert.equal(r.ready, true);
  // An explicit type wins over the host.
  assert.equal(kindOf(parse({ site: "https://jira.corp.example", type: "cloud" }).config), "cloud");
  assert.equal(kindOf(parse({ site: "x.atlassian.net", type: "server" }).config), "server");
  assert.match(parse({ site: "x", type: "gogole" }).problems[0], /^type: /);
});

test("an address that would leak or break the request is refused, and says why", () => {
  for (const site of ["https://me:secret@jira.example", "https://jira.example/?x=1", "https://jira example", "ftp://jira.example", "jira.example:port"]) {
    const r = parse({ site });
    assert.equal(r.config.site, "", site);
    assert.equal(r.problems[0].startsWith("site:"), true, site);
  }
  // A bare host with a port is a server.
  assert.equal(parse({ site: "jira.example:8080" }).config.site, "https://jira.example:8080");
});

test("http needs allowInsecure, which is honoured only for http", () => {
  const plain = parse({ site: "http://jira.corp.local" });
  assert.equal(plain.config.site, "");
  assert.match(plain.problems[0], /clear text; set allowInsecure/);
  const allowed = parse({ site: "http://jira.corp.local", allowInsecure: true });
  assert.equal(allowed.config.site, "http://jira.corp.local");
  assert.equal(allowed.ready, true);
  assert.equal(parse({ site: "http://jira.corp.local", allowInsecure: "yes" }).ready, false);
});

test("bad values fall back to the defaults and are listed", () => {
  const r = parse({
    site: "x.atlassian.net", email: "not an address", project: "1abc", tokenEnv: "1-BAD", tokenCommand: "secret-tool lookup",
    refreshSeconds: -5, branch: "no-key-here", prompt: "Do the work",
  });
  assert.equal(r.config.email, "");
  assert.equal(r.config.project, "");
  assert.equal(r.config.tokenEnv, DEFAULTS.tokenEnv);
  assert.deepEqual(r.config.tokenCommand, []);
  assert.equal(r.config.refreshSeconds, DEFAULTS.refreshSeconds);
  assert.equal(r.config.branch, DEFAULTS.branch);
  assert.match(r.problems.join("\n"), /email: an address/);
  assert.match(r.problems.join("\n"), /project: a project key/);
  assert.match(r.problems.join("\n"), /tokenEnv: a variable/);
  assert.match(r.problems.join("\n"), /tokenCommand: a program and its arguments/);
  assert.match(r.problems.join("\n"), /refreshSeconds: a number/);
  assert.match(r.problems.join("\n"), /branch: it needs a \{key\}/);
  assert.match(parse({ site: "x.atlassian.net", email: "a@b.co", prompt: "" }).problems.join(), /prompt: text/);
  assert.match(r.problems.join("\n"), /prompt: it needs a \{key\}/);
});

test("a token pasted where the token command belongs is refused; a keyring's program is not", () => {
  const pasted = parse({ site: "x.atlassian.net", email: "a@b.co", tokenCommand: ["AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"] });
  assert.deepEqual(pasted.config.tokenCommand, []);
  assert.match(pasted.problems.join(), /reads as a token/);
  for (const tokenCommand of [["security", "find-generic-password", "-s", "jira", "-w"], ["secret-tool", "lookup", "service", "jira", "user", "me@example.co"], ["/opt/tools/long-named-keyring-reader", "print"]]) {
    assert.deepEqual(parse({ site: "x.atlassian.net", email: "a@b.co", tokenCommand }).config.tokenCommand, tokenCommand);
  }
  assert.deepEqual(parse({ site: "x.atlassian.net", email: "a@b.co", tokenCommand: "secret-tool lookup" }).config.tokenCommand, []);
});

test("the refresh is clamped, and the other settings keep what they were given", () => {
  const r = parse({ site: "x.atlassian.net", email: "a@b.co", refreshSeconds: 5 });
  assert.equal(r.config.refreshSeconds, 30);
  assert.equal(parse({ site: "x.atlassian.net", email: "a@b.co", refreshSeconds: 99999 }).config.refreshSeconds, 3600);
  const b = parse({ site: "x.atlassian.net", email: "a@b.co", branch: "{key}-work", prompt: "Do {key}: {title}" });
  assert.equal(b.config.branch, "{key}-work");
  assert.equal(b.config.prompt, "Do {key}: {title}");
});

test("what the file holds is what was set, written the way a person would read it", () => {
  const { config } = parse({ site: "x.atlassian.net", email: "a@b.co", project: "WEB", tokenCommand: ["pass", "show", "jira"], refreshSeconds: 60, branch: "{key}" });
  const text = serialize(config);
  const back = JSON.parse(text);
  assert.deepEqual(back, { site: "https://x.atlassian.net", type: "", email: "a@b.co", project: "WEB", tokenEnv: "JIRA_API_TOKEN", tokenCommand: ["pass", "show", "jira"], refreshSeconds: 60, branch: "{key}" });
  assert.equal(text.endsWith("\n"), true);
  // Nothing set beyond the site: only the fields the form shows.
  const bare = JSON.parse(serialize(parse({ site: "x.atlassian.net", email: "a@b.co" }).config));
  assert.deepEqual(Object.keys(bare), ["site", "type", "email", "project", "tokenEnv"]);
  // A file written round-trips.
  assert.deepEqual(parse(back).config, { ...DEFAULTS, site: "https://x.atlassian.net", email: "a@b.co", project: "WEB", tokenCommand: ["pass", "show", "jira"], refreshSeconds: 60, branch: "{key}" });
});

test("ready says whether the panel can ask; the signature says whose the answers are", () => {
  const a = parse({ site: "x.atlassian.net", email: "a@b.co", project: "WEB" }).config;
  const b = parse({ site: "x.atlassian.net", email: "b@b.co", project: "WEB" }).config;
  assert.equal(ready(a, []), true);
  assert.equal(ready(a, ["email"]), false);
  assert.equal(ready({ ...a, site: "" }, []), false);
  assert.notEqual(configSig(a), configSig(b));
  assert.notEqual(configSig(a), configSig({ ...a, type: "server" }));
  assert.equal(configSig(a), configSig({ ...a, refreshSeconds: 60, tokenEnv: "OTHER" }));
});

test("the MCP server pointer is kept, checked and written", () => {
  const r = parse({ site: "x.atlassian.net", email: "a@b.co", mcp: { file: "/h/.pi/agent/mcp.json", server: "mcp-atlassian" } });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.config.mcp, { file: "/h/.pi/agent/mcp.json", server: "mcp-atlassian" });
  const back = JSON.parse(serialize(r.config));
  assert.deepEqual(back.mcp, { file: "/h/.pi/agent/mcp.json", server: "mcp-atlassian" });
  assert.deepEqual(parse(back).config.mcp, { file: "/h/.pi/agent/mcp.json", server: "mcp-atlassian" });
  for (const bad of ["file", [], { file: "/x" }, { server: "x" }, { file: " ", server: "x" }, { file: "/x", server: 1 }]) {
    const b = parse({ site: "x.atlassian.net", email: "a@b.co", mcp: bad });
    assert.equal(b.config.mcp, null, JSON.stringify(bad));
    assert.match(b.problems.join("\n"), /mcp: \{ file, server \}/);
  }
  assert.equal(parse({ site: "x.atlassian.net", email: "a@b.co" }).config.mcp, null);
  assert.equal(JSON.parse(serialize(parse({ site: "x.atlassian.net", email: "a@b.co" }).config)).mcp, undefined);
});

test("an empty type in the file is no type, as serialize() writes it", () => {
  const r = parse({ site: "jira.corp.example", type: "" });
  assert.deepEqual(r.problems, []);
  assert.equal(r.config.type, "");
  assert.equal(kindOf(r.config), "server");
  assert.equal(parse({ site: "jira.corp.example", type: "nope" }).config.type, "");
  assert.match(parse({ site: "jira.corp.example", type: "nope" }).problems[0], /^type: /);
});
