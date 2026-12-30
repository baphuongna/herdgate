// Tests for src/skills/skills.mjs: third-party skills reach only the agents found on the machine, a skill
// Herdgate did not install is renamed aside instead of being overwritten, a locally edited copy is
// left alone, and Claude Code gets its plugin (installed when missing, updated when present).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  applyCollisions, detectAgents, describeClaudePlugin, folderDigest, manifest, parseJsonLine, planCollisions, planInstall,
  removeAgentSkills, renameFrontmatter, syncAgentSkills, syncClaudePlugin, installAgentSkills, trySyncAgentSkills, rejectsJson,
} from "../src/skills/skills.mjs";

// The manifest's own ref, not a copy of it: a fixture built at a different commit than the pin reads as
// outdated, which silently turns the plan tests into assertions about the wrong state.
const REF: string = manifest().ref;
const OTHER = "a".repeat(40);
const skill = (name: string, text = `---\nname: ${name}\ndescription: fixture\n---\n# ${name}\n`) => text;

function fixture() {
  const home = mkdtempSync(join(tmpdir(), "hg agent skills "));
  const root = join(home, ".agents", "skills");
  mkdirSync(root, { recursive: true });
  const env = { HOME: home, XDG_CONFIG_HOME: undefined, XDG_STATE_HOME: undefined, CLAUDE_CONFIG_DIR: undefined, PI_CODING_AGENT_DIR: undefined, HERDGATE_NO_SKILLS: undefined };
  const put = (name: string, text = skill(name)) => {
    mkdirSync(join(root, name), { recursive: true });
    writeFileSync(join(root, name, "SKILL.md"), text);
  };
  const lock = (skills: object) => writeFileSync(join(home, ".agents", ".skill-lock.json"), JSON.stringify({ version: 3, skills }));
  const stubLib = ({ names = manifest().skills, installed, failed = [], commit = REF, calls = [] as Record<string, unknown>[] }: { names?: string[]; installed?: string[]; failed?: { message: string; [key: string]: string }[]; commit?: string; calls?: Record<string, unknown>[] } = {}) => ({
    calls,
    resolveSource: async (source: string, options: unknown) => {
      calls.push({ resolveSource: source, options });
      return { skills: names.map(name => ({ name })), dispose: async () => { calls.push({ dispose: true }); } };
    },
    installSkills: async (_source: unknown, options: Record<string, unknown>) => {
      calls.push({ installSkills: options });
      // Like the real library: a failed skill is neither written nor tracked.
      const file = join(home, ".agents", ".skill-lock.json");
      const entries = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).skills : {};
      if (!failed.length) {
        for (const name of options.skills as string[]) {
          put(name);
          entries[name] = { source: manifest().source, commit };
        }
        writeFileSync(file, JSON.stringify({ version: 3, skills: entries }));
      }
      return { installed: (installed ?? options.skills as string[]).map(name => ({ skill: name, agent: (options.agents as string[])[0] })), failed, source: { commit } };
    },
    removeSkills: async (names: string[], options: unknown) => {
      calls.push({ removeSkills: names, options });
      for (const name of names) rmSync(join(root, name), { recursive: true, force: true });
      return { removed: names, notFound: [], failed: [] };
    },
  });
  return { home, root, env, put, lock, stubLib };
}

test("the manifest pins a release and lists only valid, unique skill names", () => {
  const m = manifest();
  assert.equal(m.source, "mattpocock/skills");
  assert.match(m.ref, /^[0-9a-f]{40}$/);
  assert.equal(m.skills.length, 40);
  assert.equal(new Set(m.skills).size, m.skills.length);
  for (const name of m.skills) assert.match(name, /^[a-z0-9][a-z0-9._-]*$/);
  for (const [from, to] of Object.entries(m.collisionRenames)) {
    assert.ok(m.skills.includes(from), `${from} is installed, so its rename matters`);
    assert.match(to as string, /^[a-z0-9][a-z0-9._-]*$/);
    assert.ok(!m.skills.includes(to as string), `${to} does not collide with an installed skill`);
  }
  assert.equal(m.claudePlugin.plugin, "mattpocock-skills");
  assert.equal(m.claudePlugin.marketplace, "claude-plugins-official");
  assert.ok(m.claudePlugin.marketplaceSource);
});

test("agents are detected through their configuration directories, never through a binary", () => {
  const home = mkdtempSync(join(tmpdir(), "hg agents "));
  assert.deepEqual(detectAgents({ XDG_CONFIG_HOME: undefined, CLAUDE_CONFIG_DIR: undefined, PI_CODING_AGENT_DIR: undefined } as NodeJS.ProcessEnv, home), { pi: false, opencode: false, claudeCode: false });
  mkdirSync(join(home, ".pi", "agent"), { recursive: true });
  mkdirSync(join(home, "custom", "opencode"), { recursive: true });
  mkdirSync(join(home, "elsewhere"), { recursive: true });
  const found = detectAgents({ XDG_CONFIG_HOME: join(home, "custom"), CLAUDE_CONFIG_DIR: join(home, "elsewhere"), PI_CODING_AGENT_DIR: undefined } as NodeJS.ProcessEnv, home);
  assert.deepEqual(found, { pi: true, opencode: true, claudeCode: true });
  assert.equal(detectAgents({ PI_CODING_AGENT_DIR: "/pi/profile" } as NodeJS.ProcessEnv, home).pi, true, "a custom Pi profile counts as Pi");
});

test("only the name line of the leading frontmatter is rewritten", () => {
  const text = "---\nname: tdd\ndescription: keeps \"tdd\" in its text\n---\n# tdd\nname: tdd\n";
  assert.equal(renameFrontmatter(text, "tdd", "tdd-basic"), "---\nname: tdd-basic\ndescription: keeps \"tdd\" in its text\n---\n# tdd\nname: tdd\n");
  assert.equal(renameFrontmatter("\uFEFF---\r\nname: 'tdd'\r\n---\r\nbody", "tdd", "tdd-basic"), "\uFEFF---\r\nname: tdd-basic\r\n---\r\nbody");
  assert.equal(renameFrontmatter("---\nname: other\n---\n", "tdd", "tdd-basic"), "---\nname: other\n---\n", "a frontmatter name that differs from the folder is the author's choice");
  assert.equal(renameFrontmatter("no frontmatter mentions tdd\n", "tdd", "tdd-basic"), "no frontmatter mentions tdd\n");
});

test("a skill skills.sh does not track for this source is renamed aside; a tracked one is left in place", () => {
  const { root, put, lock } = fixture();
  put("tdd");
  put("review");
  mkdirSync(join(root, "real", "review"), { recursive: true });
  writeFileSync(join(root, "real", "review", "SKILL.md"), skill("review"));
  rmSync(join(root, "review"), { recursive: true });
  symlinkSync(join(root, "real", "review"), join(root, "review"));
  put("wait-what");
  lock({ "wait-what": { source: "mattpocock/skills", commit: OTHER } });
  const plan = planCollisions({ root, names: ["tdd", "review", "wait-what", "pr"], lock: JSON.parse(readFileSync(join(root, "..", ".skill-lock.json"), "utf8")).skills });
  assert.deepEqual(plan.map(({ name, toName, symlink }) => [name, toName, symlink]), [["tdd", "tdd-basic", false], ["review", "review-local", true]]);
  const applied = applyCollisions(plan);
  assert.deepEqual(applied, [{ name: "tdd", toName: "tdd-basic" }, { name: "review", toName: "review-local" }]);
  assert.equal(readFileSync(join(root, "tdd-basic", "SKILL.md"), "utf8"), skill("tdd").replace("name: tdd", "name: tdd-basic"));
  assert.equal(readFileSync(join(root, "real", "review", "SKILL.md"), "utf8"), skill("review"), "the target of a symlinked skill is never edited");
  assert.ok(readdirSync(root).includes("wait-what"));
  assert.ok(!readdirSync(root).includes("tdd"));
});

test("a rename is refused as a whole when its target already exists, leaving both folders untouched", () => {
  const { root, put } = fixture();
  put("tdd");
  put("tdd-basic", skill("tdd-basic"));
  put("review");
  const plan = planCollisions({ root, names: ["tdd", "review"], lock: {} });
  assert.throws(() => applyCollisions(plan), /already exists; move it away before installing "tdd"/);
  assert.deepEqual(readdirSync(root).sort(), ["review", "tdd", "tdd-basic"]);
});

test("the plan is decided before any network access: fresh, current, outdated and locally edited copies", () => {
  const { root, put, lock } = fixture();
  lock({
    tdd: { source: "mattpocock/skills", commit: REF },
    pr: { source: "mattpocock/skills", commit: OTHER },
    "code-review": { source: "mattpocock/skills", commit: OTHER },
    grilling: { source: "someone/else", commit: REF },
  });
  put("tdd", skill("tdd", "edited after install"));
  put("pr");
  put("code-review");
  put("grilling");
  const state = { fingerprints: { tdd: "stale fingerprint", pr: folderDigest(join(root, "pr")), "code-review": "edited" } };
  const plan = planInstall({ lock: JSON.parse(readFileSync(join(root, "..", ".skill-lock.json"), "utf8")).skills, state, root, names: ["tdd", "pr", "code-review", "grilling", "retro"] });
  assert.deepEqual(plan.done, ["tdd"], "a copy at the pinned commit is not read again, whatever the user did to it");
  assert.deepEqual(plan.stale, ["pr", "grilling", "retro"]);
  assert.deepEqual(plan.modified, ["code-review"]);
  assert.deepEqual(plan.collisions.map(({ name, toName }) => [name, toName]), [["grilling", "grilling-local"]]);
});

test("an up-to-date machine contacts no source", async () => {
  const { home, env, put, lock, stubLib } = fixture();
  for (const name of manifest().skills) put(name);
  lock(Object.fromEntries(manifest().skills.map(name => [name, { source: "mattpocock/skills", commit: REF }])));
  const lib = stubLib();
  const result = await installAgentSkills({ agents: ["pi", "opencode"], env, home, lib });
  assert.deepEqual(result, { agents: ["pi", "opencode"], installed: [], collisions: [], modified: [], upToDate: true });
  assert.deepEqual(lib.calls, []);
});

test("installing renames the user's skill, writes global copies for the found agents and records fingerprints", async () => {
  const { home, root, env, put, stubLib } = fixture();
  put("tdd");
  const lib = stubLib();
  const logs: string[] = [];
  const result = await installAgentSkills({ agents: ["pi", "opencode"], env, home, lib: lib as never, log: (line: string) => logs.push(line) });
  assert.deepEqual(result.installed, manifest().skills);
  assert.deepEqual(result.collisions, [{ name: "tdd", toName: "tdd-basic" }]);
  assert.equal(result.first, true);
  assert.deepEqual(lib.calls[0], { resolveSource: "mattpocock/skills", options: { cwd: home, ref: REF } });
  const options = lib.calls[1].installSkills as Record<string, unknown>;
  assert.deepEqual({ ...options, onWarning: typeof options.onWarning }, {
    cwd: home, scope: "global", skills: manifest().skills, agents: ["pi", "opencode"], mode: "copy",
    lockfile: true, telemetry: false, duplicates: "error", symlinks: "reject", onWarning: "function",
  });
  assert.deepEqual(lib.calls[2], { dispose: true });
  assert.equal(readFileSync(join(root, "tdd", "SKILL.md"), "utf8"), skill("tdd"), "the pinned copy takes the name");
  assert.equal(readFileSync(join(root, "tdd-basic", "SKILL.md"), "utf8"), skill("tdd").replace("name: tdd", "name: tdd-basic"));
  const state = JSON.parse(readFileSync(join(home, ".agents", ".herdgate-skills.json"), "utf8"));
  assert.deepEqual(state.renames, { tdd: "tdd-basic" });
  assert.deepEqual(state.agents, ["pi", "opencode"]);
  assert.equal(Object.keys(state.fingerprints).length, manifest().skills.length);
  assert.equal(state.fingerprints.tdd, folderDigest(join(root, "tdd")));
  assert.deepEqual(logs, []);
});

test("an outdated copy is replaced unless the user edited it; a missing skill in the source aborts before touching anything", async () => {
  const { home, root, env, put, lock, stubLib } = fixture();
  lock({ tdd: { source: "mattpocock/skills", commit: OTHER }, pr: { source: "mattpocock/skills", commit: OTHER }, review: { source: "mattpocock/skills", commit: OTHER } });
  put("tdd");
  put("pr", skill("pr", "locally edited"));
  put("review");
  writeFileSync(join(home, ".agents", ".herdgate-skills.json"), JSON.stringify({ renames: { review: "review-old" }, fingerprints: { tdd: folderDigest(join(root, "tdd")), pr: "before the edit", review: folderDigest(join(root, "review")) } }));
  const lib = stubLib();
  const result = await installAgentSkills({ agents: ["pi"], env, home, lib: lib as never });
  assert.deepEqual(result.installed, manifest().skills.filter(name => name !== "pr"), "every skill that is missing or outdated is written; the edited one is not");
  assert.deepEqual(result.modified, ["pr"]);
  assert.equal(result.first, false);
  const state = JSON.parse(readFileSync(join(home, ".agents", ".herdgate-skills.json"), "utf8"));
  assert.deepEqual(state.renames, { review: "review-old" }, "earlier renames are remembered");
  assert.equal(state.fingerprints.pr, "before the edit", "the edited copy keeps its old fingerprint so it is still reported");
  rmSync(join(root, "tdd"), { recursive: true });
  put("grill-me", skill("grill-me", "user copy that must survive"));
  const unknown = stubLib({ names: manifest().skills.filter(name => name !== "tdd") });
  await assert.rejects(installAgentSkills({ agents: ["pi"], env, home, lib: unknown as never }), /does not publish tdd; update skills\.manifest\.json/);
  assert.equal(readFileSync(join(root, "grill-me", "SKILL.md"), "utf8"), skill("grill-me", "user copy that must survive"));
  assert.deepEqual(unknown.calls.at(-1), { dispose: true }, "the fetched source is released on failure too");
  const failing = stubLib({ failed: [{ skill: "tdd", agent: "pi", message: "disk full" }] });
  await assert.rejects(installAgentSkills({ agents: ["pi"], env, home, lib: failing as never }), /disk full/);
  const moved = stubLib({ commit: OTHER });
  await assert.rejects(installAgentSkills({ agents: ["pi"], env, home, lib: moved as never }), /expected mattpocock\/skills@/);
});

test("Claude Code: update when the plugin is installed, install when missing, recover from a stale marketplace", () => {
  const id = "mattpocock-skills@claude-plugins-official";
  const install = ["plugin", "install", id, "-y", "--json"];
  const run = (script: Record<string, [string, number?]>) => (args: string[]) => {
    const answer = script[args.join(" ")];
    if (!answer) throw new Error(`unexpected claude call ${args.join(" ")}`);
    const [stdout, status = 0] = answer;
    return { stdout, stderr: status ? "claude: failed" : "", status };
  };
  const listed = JSON.stringify([{ id, version: "1.3.1" }]);
  assert.deepEqual(syncClaudePlugin({ run: run({ "plugin list --json": [listed], [`plugin update ${id} --json`]: ['{"outcome":"ok","updateOutcome":"updated","oldVersion":"1.3.1","newVersion":"1.3.2"}'] }) }),
    { action: "update", outcome: "updated", version: "1.3.2", previous: "1.3.1" });
  assert.equal(describeClaudePlugin({ action: "update", outcome: "up_to_date", version: "1.3.1", previous: "1.3.1" }), "", "nothing to report when nothing changed");
  const ok: [string] = ['{"command":"install","outcome":"ok","pluginId":"mattpocock-skills@claude-plugins-official"}\n✔ installed'];
  assert.deepEqual(syncClaudePlugin({ run: run({ "plugin list --json": ["[]"], [install.join(" ")]: ok }) }), { action: "install" });
  const notFound = ['{"outcome":"failed","failureCode":"not_found","message":"Plugin not found"}', 1] as [string, number?];
  const afterRefresh = run({
    "plugin list --json": ["[]"],
    "plugin marketplace update claude-plugins-official": ["", 1],
    "plugin marketplace add anthropics/claude-plugins-official": ["✔ added"],
    [install.join(" ")]: ok,
  });
  let attempt = 0;
  const staleMarketplace = (args: string[]) => (args.join(" ") === install.join(" ") && attempt++ === 0)
    ? { stdout: notFound[0], stderr: "", status: notFound[1] ?? 1 }
    : afterRefresh(args);
  assert.deepEqual(syncClaudePlugin({ run: staleMarketplace }), { action: "install" }, "a marketplace that cannot refresh is added from its official source, then the install is retried once");
  let refreshed = 0;
  const knownMarketplace = run({
    "plugin list --json": ["[]"],
    "plugin marketplace update claude-plugins-official": ["", 0],
    [install.join(" ")]: ok,
  });
  const refreshOnly = (args: string[]) => {
    if (args.join(" ") === install.join(" ") && refreshed === 0) return { stdout: notFound[0], stderr: "", status: notFound[1] ?? 1 };
    if (args[1] === "marketplace" && args[2] === "update") refreshed++;
    return knownMarketplace(args);
  };
  assert.deepEqual(syncClaudePlugin({ run: refreshOnly }), { action: "install" });
  assert.equal(refreshed, 1, "a configured marketplace is refreshed, never re-added");
  assert.deepEqual(syncClaudePlugin({ run: () => null }), { skipped: "claude CLI not found" });
  assert.deepEqual(syncClaudePlugin({ run: run({ "plugin list --json": ["[]"], [install.join(" ")]: ['{"outcome":"failed","failureCode":"other","message":"refused"}'] }) }), { error: "refused" });
  assert.deepEqual(syncClaudePlugin({ run: run({ "plugin list --json": ["[", 1] }) }), { error: "claude: failed" });
  assert.deepEqual(parseJsonLine("[\n  {\n    \"id\": \"x\",\n    \"version\": \"1.3.1\"\n  }\n]\n"), [{ id: "x", version: "1.3.1" }], "a pretty JSON document, as `claude plugin list --json` prints, parses whole");
  assert.deepEqual(parseJsonLine("warning: something\n{\"a\":1}\n✔ installed"), { a: 1 }, "the result line is found around other output");
  assert.equal(parseJsonLine("nothing here"), null);
  assert.equal(parseJsonLine(""), null);
});

test("Claude Code: a CLI that refuses `--json` on update|install still gets the work done, and nothing is guessed from a list it cannot print", () => {
  const id = "mattpocock-skills@claude-plugins-official";
  const refusal = { stdout: "", stderr: "error: unknown option '--json'", status: 1 };
  const listed = JSON.stringify([{ id, version: "1.3.1" }]);
  // `plugin list --json` has existed since the subcommand did; `update --json` only from 2.1.27x — the Windows shim on a
  // machine can sit between the two, which is the report this answers.
  const calls: string[][] = [];
  const oldCli = (args: string[]) => {
    calls.push(args);
    if (args[1] === "list") return { stdout: listed, stderr: "", status: 0 };
    if (args.includes("--json")) return refusal;
    return { stdout: `✔ ${id} is already at the latest version.`, stderr: "", status: 0 };
  };
  assert.equal(rejectsJson(refusal), true, "commander's own refusal is recognised");
  assert.equal(rejectsJson({ stdout: "", stderr: "error: unknown option '--verbose'", status: 1 }), false, "another unknown option is not ours to retry");
  assert.equal(rejectsJson({ stdout: '{"outcome":"failed"}', stderr: "", status: 1 }), false, "a result line that says failed is the command's answer, not a refusal");
  assert.equal(rejectsJson({ stdout: "", stderr: "error: unknown option '--json'", status: 0 }), false, "exit 0 is never a refusal");
  assert.deepEqual(syncClaudePlugin({ run: oldCli }), { action: "update", outcome: "unknown" }, "exit 0 with no result line is a completed update whose detail the CLI did not print");
  assert.deepEqual(calls, [["plugin", "list", "--json"], ["plugin", "update", id, "--json"], ["plugin", "update", id]], "the flag is dropped and the same command runs once more");
  assert.equal(describeClaudePlugin({ action: "update", outcome: "unknown" }), "", "nothing is claimed about versions the CLI did not report");

  // A list without JSON cannot be read as "missing": that would record an install Herdgate did not make.
  const tableOnly = (args: string[]) => args[1] === "list" ? { stdout: "Installed plugins:\n  mattpocock-skills@claude-plugins-official 1.3.1", stderr: "", status: 0 } : { stdout: "", stderr: "", status: 0 };
  const result = syncClaudePlugin({ run: tableOnly });
  assert.ok("error" in result, JSON.stringify(result));
  assert.match(result.error, /prints no JSON for `plugin list`/, "it says what to run by hand instead of installing over the user's plugin");
  assert.ok(!("action" in result), "no install action is reported, so nothing is recorded as installed by Herdgate");
});

test("one sync covers every agent found, never overwrites silently, and reports both parts' failures together", async () => {
  const { home, root, env, put, stubLib } = fixture();
  assert.deepEqual(await syncAgentSkills({ env: { ...env, HERDGATE_NO_SKILLS: "1" } as NodeJS.ProcessEnv, home }), { skipped: "HERDGATE_NO_SKILLS=1" });
  assert.deepEqual(await syncAgentSkills({ env: { ...env, HERDGATE_NO_PI_SKILLS: "1" } as NodeJS.ProcessEnv, home }), { skipped: "HERDGATE_NO_PI_SKILLS=1" }, "the older opt-out covers these skills too, since Pi reads them");
  assert.deepEqual(await syncAgentSkills({ env, home }), { skipped: "no supported agent found" });
  mkdirSync(join(home, ".pi", "agent"), { recursive: true });
  mkdirSync(join(home, ".claude"), { recursive: true });
  put("tdd");
  const lib = stubLib();
  const calls: string[][] = [];
  const claude = (args: string[]) => {
    calls.push(args);
    return args[1] === "list" ? { stdout: "[]", stderr: "", status: 0 } : { stdout: '{"outcome":"ok","pluginId":"x"}', stderr: "", status: 0 };
  };
  const result = await syncAgentSkills({ env, home, lib: lib as never, run: claude } as never);
  assert.ok(!("skipped" in result), JSON.stringify(result));
  assert.deepEqual(result.agents, ["pi"]);
  const installed = result.installed;
  assert.ok(installed && !("error" in installed), JSON.stringify(result));
  assert.deepEqual(installed.installed, manifest().skills);
  assert.ok(result.claude && "action" in result.claude, JSON.stringify(result.claude));
  assert.equal(result.claude.action, "install");
  assert.deepEqual(calls, [["plugin", "list", "--json"], ["plugin", "install", "mattpocock-skills@claude-plugins-official", "-y", "--json"]]);
  assert.equal(readdirSync(join(home, ".agents")).includes(".herdgate-skills.lock"), false, "the sync lock is released");
  assert.equal(JSON.parse(readFileSync(join(home, ".agents", ".herdgate-skills.json"), "utf8")).claudePlugin.id, "mattpocock-skills@claude-plugins-official", "a plugin Herdgate installed is remembered");
  rmSync(join(root, "tdd"), { recursive: true });
  const broken = stubLib({ failed: [{ message: "skills.sh refused" }] });
  const failing = (args: string[]) => args[1] === "list" ? { stdout: "[]", stderr: "", status: 0 } : { stdout: '{"outcome":"failed","message":"plugin refused"}', stderr: "", status: 1 };
  await assert.rejects(syncAgentSkills({ env, home, lib: broken as never, run: failing } as never),
    /skills: skills\.sh refused; Claude Code plugin mattpocock-skills: plugin refused/);
  // The automatic hook: best-effort, and blind inside a `node --test` child, so a test that drives the
  // installer with the real HOME can never install skills on the developer's machine.
  const automatic = await trySyncAgentSkills({ env: { NODE_TEST_CONTEXT: "child-v8", HERDGATE_NO_SKILLS: undefined } as NodeJS.ProcessEnv, home: "/nonexistent" });
  assert.deepEqual(automatic, { skipped: "inside a test" });
  mkdirSync(join(home, ".pi", "agent"), { recursive: true });
  const before = readdirSync(join(home, ".agents"));
  assert.deepEqual(await trySyncAgentSkills({ env, home, lib: broken as never, run: failing } as never), { error: "skills: skills.sh refused; Claude Code plugin mattpocock-skills: plugin refused" }, "every failing part is reported, never thrown");
  assert.deepEqual(readdirSync(join(home, ".agents")), before);
});

test("remove takes back only what skills.sh tracks for this source and restores the renamed local skill", async () => {
  const { home, root, env, put, lock, stubLib } = fixture();
  lock({ tdd: { source: "mattpocock/skills", commit: REF }, pr: { source: "someone/else", commit: REF } });
  put("tdd");
  put("pr");
  put("tdd-basic", skill("tdd").replace("name: tdd", "name: tdd-basic"));
  writeFileSync(join(home, ".agents", ".herdgate-skills.json"), JSON.stringify({ renames: { tdd: "tdd-basic", gone: "gone-local" }, fingerprints: {}, claudePlugin: { id: "mattpocock-skills@claude-plugins-official" } }));
  const lib = stubLib();
  const logs: string[] = [];
  const calls: string[][] = [];
  const result = await removeAgentSkills({ env, home, lib: lib as never, log: (line: string) => logs.push(line), run: (args: string[]) => { calls.push(args); return { stdout: '{"outcome":"ok"}', stderr: "", status: 0 }; } });
  assert.deepEqual(result.removed, ["tdd"]);
  assert.deepEqual(result.restored, ["tdd-basic → tdd"]);
  assert.equal(result.uninstalled, true);
  assert.deepEqual(calls, [["plugin", "uninstall", "mattpocock-skills@claude-plugins-official", "--json"]], "only a plugin Herdgate installed is uninstalled");
  assert.match(logs[0], /uninstalled Claude Code plugin/);
  assert.equal(readFileSync(join(root, "tdd", "SKILL.md"), "utf8"), skill("tdd"), "the local copy is back under its own name");
  assert.ok(readdirSync(root).includes("pr"), "another source's skill stays");
  assert.deepEqual(readdirSync(join(home, ".agents")).filter(name => name.startsWith(".herdgate")), []);
  assert.match(logs.at(-1)!, /removed 1 skill\(s\)/);
});

test("the CLI reports status without a network, and an explicit sync exits nonzero on a bad request", () => {
  const home = mkdtempSync(join(tmpdir(), "hg skills cli "));
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: undefined, XDG_STATE_HOME: undefined, CLAUDE_CONFIG_DIR: undefined, PI_CODING_AGENT_DIR: undefined, HERDGATE_NO_SKILLS: undefined };
  const run = (args: string[]) => spawnSync(process.execPath, [join(import.meta.dirname, "..", "bin", "herdgate.mjs"), ...args], { env, encoding: "utf8", timeout: 20000 });
  const status = run(["skills", "status"]);
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stdout, /Pi: not found\s+OpenCode: not found\s+Claude Code: not found/);
  const bare = run(["skills"]);
  assert.equal(bare.status, 0, bare.stderr);
  assert.match(bare.stdout, /agent skills not synced \(no supported agent found\)/);
  const usage = run(["skills", "bogus"]);
  assert.equal(usage.status, 1);
  assert.match(usage.stderr, /usage: herdgate skills \[status \| remove\]/);
  assert.match(run(["--help"]).stdout, /herdgate skills \[status \| remove\]/);
});
