import assert from "node:assert/strict";
import { test } from "node:test";
import { branchFrom, branchOf, branchesVersion, subscribeBranches, TTL_MS } from "../src/components/shell/branch-cache.ts";

const LIST = {
  type: "worktree_list",
  worktrees: [
    { path: "/s/herdgate", branch: "main", is_linked_worktree: false, label: "herdgate" },
    { path: "/s/herdgate-kit", branch: "kit", is_linked_worktree: true, label: "herdgate" },
  ],
};

test("ticket 16: the branch is the work tree's that holds the folder", () => {
  assert.equal(branchFrom(LIST, "/s/herdgate/herdview_v2"), "main");
  assert.equal(branchFrom(LIST, "/s/herdgate-kit"), "kit");
  assert.equal(branchFrom(LIST, "/elsewhere"), null);
  assert.equal(branchFrom({}, "/s/herdgate"), null);
});

test("ticket 16: a folder is read once per minute, a non-git folder is remembered as none, listeners hear a new branch", async () => {
  const calls: unknown[] = [];
  const host = {
    rpc: async (_backend: "tui", _method: "worktree.list", params: Record<string, unknown>) => {
      calls.push(params);
      if (params["cwd"] === "/home") throw new Error("Herdr worktree actions require a path inside a Git work tree");
      return LIST;
    },
  };
  let heard = 0;
  subscribeBranches(host, () => { heard++; });
  const before = branchesVersion(host);
  const t0 = 1_000_000;
  assert.equal(branchOf(host, "/s/herdgate", t0), null); // unknown until the read lands
  assert.equal(branchOf(host, "/s/herdgate", t0 + 10), null); // in flight: no second read
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(heard, 1);
  assert.notEqual(branchesVersion(host), before);
  assert.equal(branchOf(host, "/s/herdgate", Date.now()), "main");
  assert.equal(calls.length, 1);

  assert.equal(branchOf(host, "/home", t0), null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(branchOf(host, "/home", Date.now()), null);
  assert.equal(calls.length, 2); // remembered, not asked again within the minute
  branchOf(host, "/home", Date.now() + TTL_MS + 1); // stale: asked again
  assert.equal(calls.length, 3);
});
