import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const dirty = functionsFrom(new URL("./dirty.js", import.meta.url), {}, ["DIRTY_EVERY", "enabled", "count", "label"]);

test("dirty status is opt-in and counts porcelain lines", () => {
  assert.equal(dirty.enabled(undefined), false);
  assert.equal(dirty.enabled({}), false);
  assert.equal(dirty.enabled({ space_dirty: false }), false);
  assert.equal(dirty.enabled({ space_dirty: true }), true);
  assert.equal(dirty.count(" M a.ts\n?? b.ts\n"), 2);
  assert.equal(dirty.count(""), 0);
  assert.equal(dirty.count(undefined), 0);
  assert.equal(dirty.label(0), "");
  assert.equal(dirty.label(1), "1 uncommitted file");
  assert.equal(dirty.label(3), "3 uncommitted files");
  assert.ok(dirty.DIRTY_EVERY >= 30000);
});

import { view } from "../../../../docs/tests/mod-view.mjs";

function setupMain(features) {
  const calls = [];
  const sharedMap = { "herdgate.features": features };
  const host = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    exec: async (cmd, args, opts) => {
      calls.push([cmd, args, opts]);
      if (args[0] === "rev-parse" && args.includes("--show-toplevel")) return { code: 0, stdout: "/repo\n", stderr: "" };
      if (args[0] === "rev-parse" && args.includes("--git-common-dir")) return { code: 0, stdout: "/repo/.git\n", stderr: "" };
      if (args[0] === "symbolic-ref") return { code: 0, stdout: "refs/heads/main\n", stderr: "" };
      if (args[0] === "rev-list") return { code: 0, stdout: "0\t0\n", stderr: "" };
      if (args[0] === "status") return { code: 0, stdout: " M a.ts\n?? b.ts\n", stderr: "" };
      return { code: 1, stdout: "", stderr: "" };
    },
    shared: (k) => sharedMap[k], setShared: () => {},
    pr: { enabled: () => false, githubRemotes: () => [], prBinding: () => null },
    watchFolder: async () => ({ cancel() {} }),
    spaces: () => [], machines: () => [], panes: () => [], agents: () => [], terminals: () => [],
    layoutOptions: () => ({}), layout: () => ({}), theme: () => ({}),
    dirty: functionsFrom(new URL("./dirty.js", import.meta.url), {}, ["DIRTY_EVERY", "enabled", "count", "label"]),
    model: { machineOf: () => null },
  };
  const panel = view(new URL("./main.js", import.meta.url), host);
  panel.git = {}; panel.checked = {}; panel.dirtyAt = {}; panel.unsure = new Set(); panel.pending = new Set();
  panel.pr = null; panel.watching = new Map();
  const cx = { notify() {} };
  return { panel, calls, sharedMap, cx };
}

test("check runs git status only when Dirty status is on and at most once a minute", async () => {
  const key = JSON.stringify(["box", "/repo"]);
  const off = setupMain({});
  await off.panel.check(key, off.cx);
  assert.equal(off.calls.filter(([, a]) => a[0] === "status").length, 0);
  assert.equal(off.panel.git[key].dirty, 0);

  const on = setupMain({ space_dirty: true });
  await on.panel.check(key, on.cx);
  assert.equal(on.calls.filter(([, a]) => a[0] === "status").length, 1);
  assert.equal(on.panel.git[key].dirty, 2);
  assert.ok(on.panel.dirtyAt[key] > 0);
  // A second look within the minute skips the worktree scan.
  await on.panel.check(key, on.cx);
  assert.equal(on.calls.filter(([, a]) => a[0] === "status").length, 1);
  // Once the minute has passed, it asks again.
  on.panel.dirtyAt[key] = Date.now() - 61000;
  await on.panel.check(key, on.cx);
  assert.equal(on.calls.filter(([, a]) => a[0] === "status").length, 2);
});
