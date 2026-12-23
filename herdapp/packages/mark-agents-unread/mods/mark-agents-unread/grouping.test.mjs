import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const { namePrefix, folderLabels, groupInfo, gatherGroups } = functionsFrom(
  new URL("./grouping.js", import.meta.url), {}, ["namePrefix", "folderLabels", "groupInfo", "gatherGroups"]);

test("a prefix is a code with a dash, capitals alone or lower case with a number", () => {
  assert.equal(namePrefix("PR-12 fix login"), "PR");
  assert.equal(namePrefix("api", "feature/INS-4 restore"), "INS");
  assert.equal(namePrefix("PLAT-work"), "PLAT");
  assert.equal(namePrefix("herdr-mods"), null);
  assert.equal(namePrefix("My Feature", "version 2"), null);
  assert.equal(namePrefix(""), null);
  assert.equal(namePrefix(null, "INS-4"), "INS");
});

test("folder labels follow the sidebar's nesting, order and machine", () => {
  const raw = { root: [
    { id: "f1", name: "Work", on: null, spaces: ["s1"] },
    { id: "f2", name: "Clients", on: null, spaces: ["s2"] },
    { id: "f3", name: "Other machine", on: "vps", spaces: ["vps/s1"] },
    "s3",
  ] };
  const parents = { f2: "f1", f3: "f1" }; // f3's parent is on another machine: dropped
  const map = folderLabels(raw, parents);
  assert.deepEqual({ ...map.get("s1") }, { id: "f1", label: "Work" });
  assert.deepEqual({ ...map.get("s2") }, { id: "f2", label: "Work / Clients" });
  assert.equal(map.get("s3"), undefined);
  // A folder that is its own parent loses the link.
  assert.deepEqual({ ...folderLabels(raw, { f2: "f2", x: "y" }).get("s2") }, { id: "f2", label: "Clients" });
});

test("groups gather by folder and by prefix, sorted, with ungrouped at the end", () => {
  const folders = folderLabels({ root: [
    { id: "b", name: "Beta", on: null, spaces: ["s-b"] },
    { id: "a", name: "Alpha", on: null, spaces: ["s-a"] },
  ] }, {});
  const list = [
    { address: "t1", space: "s-loose", space_name: "zeta" },
    { address: "t2", space: "s-b", space_name: "beta-api" },
    { address: "t3", space: "s-a", space_name: "alpha-web" },
    { address: "t4", space: "s-x", space_name: "PR-12 login" },
    { address: "t5", space: "s-y", space_name: "INS-4 sync" },
  ];
  const info = (a) => groupInfo(a, "folder", { folderOf: (id) => folders.get(id) });
  // Folder groups and unfiled spaces sort together by name; an unfiled space keeps its own group.
  assert.deepEqual(Array.from(gatherGroups(list, info, "folder"), (a) => a.address), ["t3", "t2", "t5", "t4", "t1"]);
  const pfx = (a) => groupInfo(a, "prefix", { tabName: (x) => x.space_name });
  assert.deepEqual(Array.from(gatherGroups(list, pfx, "prefix"), (a) => a.address), ["t5", "t4", "t1", "t2", "t3"]);
  // Grouped by space keeps the order it was given.
  const sp = (a) => groupInfo(a, "grouped");
  assert.deepEqual(Array.from(gatherGroups(list, sp, "grouped"), (a) => a.address), ["t1", "t2", "t3", "t4", "t5"]);
  assert.deepEqual({ ...groupInfo(list[3], "prefix", { tabName: (x) => x.space_name }) }, { id: "prefix-PR", label: "PR-" });
  assert.deepEqual({ ...groupInfo(list[1], "folder", { folderOf: (id) => folders.get(id) }) }, { id: "folder-b", label: "Beta" });
});

test("Grouped by main space merges worktrees with their main space and keeps ungrouped spaces", () => {
  const parents = {
    "s-main": { key: "repo-a", label: "app" },
    "s-wt": { key: "repo-a", label: "app" },
    "s-other": { key: "repo-b", label: "zeta" },
  };
  const list = [
    { address: "t1", space: "s-loose", space_name: "loose" },
    { address: "t2", space: "s-wt", space_name: "feat-login" },
    { address: "t3", space: "s-main", space_name: "app" },
    { address: "t4", space: "s-other", space_name: "zeta worktree" },
  ];
  const parentOf = (id) => parents[id] ?? null;
  const info = (a) => groupInfo(a, "parent", { parentOf });
  assert.deepEqual({ ...info(list[1]) }, { id: "repo-repo-a", label: "app" });
  assert.deepEqual({ ...info(list[3]) }, { id: "repo-repo-b", label: "zeta" });
  assert.deepEqual({ ...info(list[0]) }, { id: "sp-s-loose", label: "loose" });
  const order = Array.from(gatherGroups(list, info, "parent"), (a) => a.address);
  // Groups sort by label: app, loose, zeta — with the worktree agent next to the main one.
  assert.deepEqual(order, ["t2", "t3", "t1", "t4"]);
});
