import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createMachineCatalog } from "../src/frontend/machine-catalog.ts";
import { createRemoteTrees } from "../src/frontend/remote-tree.ts";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const row = { id: "a".repeat(32), label: "Fixture laptop", target: "ssh-fixture.example.invalid", session: "fixtures", enabled: true };
const grant = sha(JSON.stringify([row.id, row.target, row.session]));

test("remote tree pins the saved profile, projects only UI fields, and refuses stale grants", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "hg-native-tree-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  mkdirSync(bin);
  const snapshot = { protocol: 22,
    workspaces: [{ workspace_id: "w1", label: "Project", worktree: { is_linked_worktree: true, checkout_path: "/path-canary" }, tokens: { private: "secret-canary" } }],
    tabs: [{ tab_id: "w1:t1", workspace_id: "w1", label: "Development" }],
    panes: [{ pane_id: "w1:p1", tab_id: "w1:t1", workspace_id: "w1", terminal_id: "terminal-canary", agent: "pi", agent_status: "working" }],
  };
  writeFileSync(join(bin, "herdr"), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const argv = process.argv.slice(2);
if (argv.join(' ') === 'machine list --json') {
  process.stdout.write(fs.readFileSync(path.join(process.env.HOME, 'catalog.json')));
} else if (argv.join(' ') === '--machine ${row.id} api snapshot') {
  const paths = JSON.parse(fs.readFileSync(path.join(process.env.XDG_STATE_HOME, 'herdr/client/endpoints.json')));
  if (JSON.stringify(paths.ssh[0]) !== ${JSON.stringify(JSON.stringify(row))} || paths.ssh.length !== 1 ||
      !fs.readFileSync(process.env.HERDR_CONFIG_PATH, 'utf8').includes('manage_ssh_config = false')) process.exit(21);
  console.log(JSON.stringify({result:{snapshot:${JSON.stringify(snapshot)}}}));
} else process.exit(20);`, { mode: 0o700 });
  const write = (r: typeof row) => writeFileSync(join(root, "catalog.json"), JSON.stringify([r]));
  write(row);
  const stop = new AbortController();
  const catalog = createMachineCatalog({ HOME: root, PATH: `${bin}:/usr/bin:/bin` }, stop.signal, () => clock, grant);
  let clock = 0;
  const remote = createRemoteTrees(catalog, stop.signal, () => clock);
  const id = sha(row.id);
  assert.deepEqual(await catalog(), [{ id, label: row.label, enabled: true, remote_read: true }]);
  await assert.rejects(remote("b".repeat(64), new AbortController().signal), { code: "remote_not_granted" });
  clock += 3000;
  assert.deepEqual(await remote(id, new AbortController().signal), { workspaces: [{ label: "Project", worktree: true,
    tabs: [{ label: "Development", agents: [{ label: "pi", status: "working" }] }] }] });
  await assert.rejects(remote(id, new AbortController().signal), { code: "remote_busy" });
  for (const changed of [{ ...row, enabled: false }, { ...row, target: "other.example.invalid" }, { ...row, session: "other" }]) {
    clock += 3000;
    write(changed);
    await assert.rejects(remote(id, new AbortController().signal), { code: "remote_not_granted" });
  }
});
