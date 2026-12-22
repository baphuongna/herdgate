// In a pane, index.mjs prints a command's text by default and its full record with --json. A team command's
// record carries its own text as `output`, and that text used to be printed for --json too (before this fix:
// a member's `herdgate agents lead … --json` in its own shell read `Lead t1 started (…)`, found on real Herdr,
// 22/12). Herdr is a script here; the caller's pane is the one Herdr reports as current.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DEFAULTS, saveTeams } from "../plugin/agents/server/teams-config.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";

const CHARTER = "---\ngoal: src/auth/ok.txt says ok\nscope: [src/auth/**]\nout_of_scope: everything else\ndone_when:\n  - src/auth/ok.txt says ok\ntest: unit\n---\nKeep it small.\n";

test("in a pane, --json keeps a team command's record; without it, its text", t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-pane-json-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const socket = join(dir, "herdr.sock");
  const key = createHash("sha256").update(socket).digest("hex");
  const configDir = join(dir, "config");
  const baseState = join(dir, "state");
  const sessionState = join(baseState, "sessions", key);
  mkdirSync(configDir, { recursive: true });
  mkdirSync(sessionState, { recursive: true });
  writeFileSync(join(configDir, `session-${key}.json`), JSON.stringify({ v: 1, state: baseState }) + "\n");
  const store = new Store(databasePath(sessionState));
  saveTeams(store.db, sessionState, { ...DEFAULTS, enabled: true, test_commands: { unit: "test -f src/auth/ok.txt" } }, { by: "owner", now: Date.now() });
  store.close();
  const pluginRoot = join(import.meta.dirname, "../plugin/agents");
  const pane = { pane_id: "w1:p1", terminal_id: "term_1", workspace_id: "w1", tab_id: "w1:t1", cwd: dir, rect: { x: 0, y: 0, width: 80, height: 24 } };
  const fakeHerdr = join(dir, "herdr");
  writeFileSync(fakeHerdr, `#!/usr/bin/env node
const args = process.argv.slice(2).join(" ");
const pane = ${JSON.stringify(pane)};
const wrap = value => JSON.stringify({ id: "cli:test", result: value });
if (args === "plugin list --plugin dev.herdgate.agents --json") console.log(wrap({ plugins: [{ plugin_id: "dev.herdgate.agents", enabled: true, plugin_root: ${JSON.stringify(pluginRoot)}, actions: [{ id: "inbox-scan" }] }] }));
else if (args === "plugin config-dir dev.herdgate.agents") console.log(${JSON.stringify(configDir)});
else if (args === "api snapshot") console.log(wrap({ snapshot: { panes: [pane], agents: [], workspaces: [{ workspace_id: "w1" }] } }));
else if (args === "pane current --current") console.log(wrap({ pane }));
else { console.error("unexpected:", args); process.exit(1); }
`);
  chmodSync(fakeHerdr, 0o755);
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, HERDR_BIN_PATH: fakeHerdr, HERDR_SOCKET_PATH: socket,
    HERDR_ENV: "1", HERDR_PANE_ID: "w1:p1", HERDR_WORKSPACE_ID: "w1" };
  const charterFile = join(dir, "charter.md");
  writeFileSync(charterFile, CHARTER);
  const agents = (...args: string[]) => spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", join(pluginRoot, "server", "index.mjs"), ...args], { env, encoding: "utf8" });
  const charter = (name: string, extra: string[] = []) => agents("charter", "--name", name, ...extra, `@${charterFile}`);
  // Who asks is decided by the process tree (identity.mjs), which this test does not choose: the owner stores the
  // charter, anyone else is asked to confirm or refused. Either way the text is the text.
  const text = charter("t1");
  assert.ok(/^(charter hc-t1-[0-9a-f]{8} for t1: scope src\/auth\/\*\*; test unit|Needs the owner's confirmation|Refused)/.test(text.stdout), `${text.status} ${text.stdout} ${text.stderr}`);
  const json = charter("t2", ["--json"]);
  assert.equal(json.stderr, "", json.stderr);
  const record = JSON.parse(json.stdout);
  assert.equal(typeof record.output, "string", "the record carries the text it also prints");
  assert.equal(typeof record.ok, "boolean");
  if (record.ok === true && !record.pending) assert.match(record.charter.id, /^hc-t2-/);
  // The reads that were JSON already are unchanged, and --jq still prints the one field it picked, --json or not.
  assert.doesNotMatch(text.stdout, /^\s*\{/);
  const picked = agents("status", "--json", "--jq", "online");
  assert.equal(picked.status, 0, picked.stderr);
  assert.equal(picked.stdout.trim(), "true");
});