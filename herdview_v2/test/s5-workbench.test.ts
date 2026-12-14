import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  PREF_KEYS,
  applyOrder,
  branchOf,
  closePrompt,
  dragRatio,
  folderChoices,
  layoutDividers,
  mergeOrder,
  moveKey,
  normalizeFolder,
  pinnedFirst,
  previewSplitRect,
  pushRecent,
  restoredPane,
  windowName,
  workspaceGroups,
  worktreesFrom,
} from "../src/ui/workbench/s5.ts";
import { groupByRepository, isBackground, rowMarks, splitBackground } from "../src/ui/workbench/treeMarks.ts";
import { orderSpaces } from "../src/lib/client/explorer-model.ts";
import { WORKBENCH_OPS, opAvailable } from "../src/ui/workbench/availability.ts";
import { classify } from "../src/lib/protocol/hv.ts";
import { statusOf, type TreeNode } from "../src/lib/model.ts";

/** A localStorage stand-in for the preference store (same shape as test/prefs.test.ts). */
function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage;
}
function withStorage(t: TestContext): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
}

const host = (hc: boolean, tui: boolean, scope: "read" | "act" = "act", status = "online") => ({
  status,
  hello: { scope, backends: [{ backend: "hc" as const, online: hc }, { backend: "tui" as const, online: tui }] },
});

// ---- C11: workspace order is the device's own, and survives a workspace that came or went ----

test("S5 workspace order: a saved order applies, unknown ids sink, and a removed id is forgotten", () => {
  const ids = ["ws:a", "ws:b", "ws:c"];
  assert.deepEqual(applyOrder(ids, ["ws:c", "ws:a"]), ["ws:c", "ws:a", "ws:b"]);
  assert.deepEqual(applyOrder(ids, []), ids, "no saved order keeps the inventory's order");
  assert.deepEqual(applyOrder(ids, ["ws:gone", "ws:b"]), ["ws:b", "ws:a", "ws:c"], "an id that left the inventory is ignored");
  assert.deepEqual(mergeOrder(ids, ["ws:gone", "ws:c", "ws:a"]), ["ws:c", "ws:a", "ws:b"], "the merged order drops what is gone");
});

test("S5 workspace order: the arrow buttons move a single row by one place and stop at the ends", () => {
  const ids = ["ws:a", "ws:b", "ws:c"];
  assert.deepEqual(moveKey(ids, ids, "ws:b", -1), ["ws:b", "ws:a", "ws:c"]);
  assert.deepEqual(moveKey(ids, ids, "ws:b", 1), ["ws:a", "ws:c", "ws:b"]);
  assert.deepEqual(moveKey(ids, ids, "ws:a", -1), ids, "the first row does not move up");
  assert.deepEqual(moveKey(ids, ids, "ws:c", 1), ids, "the last row does not move down");
  assert.deepEqual(moveKey(ids, ids, "ws:gone", 1), ids, "an unknown row changes nothing");
});

test("S5 pins keep their relative order and lead the list", () => {
  const rows = [{ id: "1" }, { id: "2" }, { id: "3" }, { id: "4" }];
  assert.deepEqual(pinnedFirst(rows, (row) => row.id, ["4", "2"]).map((row) => row.id), ["2", "4", "1", "3"]);
  assert.deepEqual(pinnedFirst(rows, (row) => row.id, []).map((row) => row.id), ["1", "2", "3", "4"]);
});

test("S5 pins are a device preference: a pinned workspace leads the tree, nothing else moves", () => {
  const tree: TreeNode[] = [
    { id: "hc", label: "herdr-core" },
    { id: "ws:a", label: "Alpha" },
    { id: "ws:b", label: "Beta" },
  ];
  const options = { pinned: ["ws:b"], activity: new Map(), savedOrder: [], number: new Map() };
  assert.deepEqual(orderSpaces(tree, options).map((node) => node.id), ["hc", "ws:b", "ws:a"]);
  assert.deepEqual(orderSpaces(tree.slice(1), options).map((node) => node.id), ["ws:b", "ws:a"]);
});

test("S5 background workspaces: only the device's own mark or a reported role=background leaves the list", () => {
  const tree: TreeNode[] = [
    { id: "ws:a", label: "Alpha" },
    { id: "ws:b", label: "Build", meta: "role=background" },
    { id: "ws:c", label: 'Gamma role="background"' },
    { id: "ws:d", label: "Delta" },
  ];
  const view = splitBackground(tree, ["ws:d"]);
  assert.deepEqual(view.map((node) => node.id), ["ws:a", "s5:background"], "the three background rows leave the normal list");
  assert.deepEqual(view.at(-1)?.children?.map((node) => node.id), ["ws:b", "ws:c", "ws:d"], "every background row is kept, not hidden");
  assert.equal(isBackground(tree[1]!, []), true, "the label alone marks it");
  assert.equal(isBackground(tree[2]!, []), true, "quoted and spaced spellings are read too");
  assert.equal(isBackground(tree[0]!, []), false);
  const plain: TreeNode[] = [{ id: "ws:a", label: "Alpha" }, { id: "ws:d", label: "Delta" }];
  assert.deepEqual(splitBackground(plain, []).map((node) => node.id), ["ws:a", "ws:d"], "no mark and no role: no change");
});

test("S5 row marks: a workspace row's branch and a pane's not-restored reason come from the inventory only", () => {
  const worktrees = worktreesFrom({ worktrees: [
    { path: "/r/w1", label: "w1", branch: "hv/S5", repo_key: "/r", repo_name: "repo", open_workspace_id: "w1", is_linked_worktree: false },
  ] });
  const row = rowMarks({ id: "ws:w1", label: "one" }, { pinned: ["ws:w1"], background: [] }, worktrees);
  assert.deepEqual(row, { pinned: true, background: false, branch: "hv/S5", notRestored: null });
  const other = rowMarks({ id: "ws:w2", label: "two" }, { pinned: [], background: [] }, worktrees);
  assert.equal(other.branch, null, "no worktree reported, no branch invented");
  // C20: the not-restored reason is Herdr's own `restore_error`, read from the snapshot, never a guess.
  assert.equal(rowMarks({ id: "tui:p9", label: "gone" }, { pinned: [], background: [] }, worktrees, { p9: "pty could not be restored" }).notRestored, "pty could not be restored");
  assert.equal(rowMarks({ id: "tui:p9", label: "fine" }, { pinned: [], background: [] }, worktrees).notRestored, null);
});

// ---- C13/C14/C21: the split tree Herdr addresses, and a drag's ratio ----

test("S5 layout dividers: a two-pane split is one root divider with Herdr's ratio", () => {
  const dividers = layoutDividers({
    width: 100, height: 40,
    panes: [
      { paneId: "p1", x: 0, y: 0, width: 60, height: 40 },
      { paneId: "p2", x: 60, y: 0, width: 40, height: 40 },
    ],
  });
  assert.equal(dividers.length, 1);
  assert.deepEqual(dividers[0]!.path, [], "the root split is []");
  assert.equal(dividers[0]!.direction, "right");
  assert.equal(dividers[0]!.ratio, 0.6);
  assert.equal(dividers[0]!.boundary, 60);
});

test("S5 layout dividers: nested splits get the path Herdr's set_split_ratio takes", () => {
  const dividers = layoutDividers({
    width: 100, height: 40,
    panes: [
      { paneId: "p1", x: 0, y: 0, width: 50, height: 40 },
      { paneId: "p2", x: 50, y: 0, width: 50, height: 20 },
      { paneId: "p3", x: 50, y: 20, width: 50, height: 20 },
    ],
  });
  const byPath = new Map(dividers.map((divider) => [divider.path.map((side) => (side ? "1" : "0")).join("") || "root", divider]));
  assert.deepEqual([...byPath.keys()].sort(), ["1", "root"]);
  assert.equal(byPath.get("root")!.ratio, 0.5);
  assert.equal(byPath.get("root")!.direction, "right");
  assert.equal(byPath.get("1")!.direction, "down");
  assert.equal(byPath.get("1")!.ratio, 0.5, "the second half's own split is 20 of 40 rows");
});

test("S5 layout dividers: a vertical root split is read as rows, and one pane has none", () => {
  const dividers = layoutDividers({
    width: 80, height: 24,
    panes: [
      { paneId: "p1", x: 0, y: 0, width: 80, height: 16 },
      { paneId: "p2", x: 0, y: 16, width: 80, height: 8 },
    ],
  });
  assert.equal(dividers.length, 1);
  assert.equal(dividers[0]!.direction, "down");
  assert.equal(dividers[0]!.ratio, 16 / 24);
  assert.deepEqual(layoutDividers({ width: 80, height: 24, panes: [{ paneId: "p1", x: 0, y: 0, width: 80, height: 24 }] }), []);
  // A three-level guillotine layout reads back on every level.
  const nested = layoutDividers({
    width: 100, height: 40,
    panes: [
      { paneId: "p1", x: 0, y: 0, width: 50, height: 20 },
      { paneId: "p2", x: 50, y: 0, width: 50, height: 20 },
      { paneId: "p3", x: 0, y: 20, width: 30, height: 20 },
      { paneId: "p4", x: 30, y: 20, width: 70, height: 20 },
    ],
  });
  assert.deepEqual(nested.map((divider) => `${divider.path.map((side) => (side ? "1" : "0")).join("") || "root"}:${divider.direction}`), ["root:down", "0:right", "1:right"]);
  // A pinwheel floor plan is not a guillotine split: no boundary spans the tab, so no path is guessed.
  assert.deepEqual(layoutDividers({
    width: 100, height: 100,
    panes: [
      { paneId: "p1", x: 0, y: 0, width: 60, height: 33 },
      { paneId: "p2", x: 60, y: 0, width: 40, height: 66 },
      { paneId: "p3", x: 0, y: 33, width: 30, height: 33 },
      { paneId: "p4", x: 30, y: 33, width: 30, height: 33 },
      { paneId: "p5", x: 0, y: 66, width: 60, height: 34 },
    ],
  }), [], "an ambiguous layout yields no divider rather than a wrong path");
});

test("S5 live resize uses Herdr paths for aligned nested splits and leaves the other subtree alone", () => {
  const area = { x: 0, y: 0, width: 100, height: 40 };
  const panes = [
    { paneId: "a", x: 0, y: 0, width: 50, height: 20 },
    { paneId: "b", x: 50, y: 0, width: 50, height: 20 },
    { paneId: "c", x: 0, y: 20, width: 50, height: 20 },
    { paneId: "d", x: 50, y: 20, width: 50, height: 20 },
  ];
  const dividers = layoutDividers({ ...area, panes, splits: [
    { path: [], direction: "down", ratio: 0.5, area },
    { path: [false], direction: "right", ratio: 0.5, area: { ...area, height: 20 } },
    { path: [true], direction: "right", ratio: 0.5, area: { ...area, y: 20, height: 20 } },
  ] });
  assert.deepEqual(dividers.map(({ path, direction }) => [path, direction]), [[[], "down"], [[false], "right"], [[true], "right"]]);
  const resized = panes.map((pane) => previewSplitRect(pane, { divider: dividers[1]!, ratio: 0.8 }));
  assert.deepEqual(resized.map(({ x, width }) => [x, width]), [[0, 80], [80, 20], [0, 50], [50, 50]]);
});

test("S5 drag ratio: clamped to Herdr's 0.1–0.9 and rounded to two decimals", () => {
  const area = { x: 0, y: 0, width: 100, height: 40 };
  assert.equal(dragRatio(area, "right", { x: 61, y: 0 }), 0.61);
  assert.equal(dragRatio(area, "right", { x: -20, y: 0 }), 0.1);
  assert.equal(dragRatio(area, "right", { x: 400, y: 0 }), 0.9);
  assert.equal(dragRatio({ x: 10, y: 5, width: 80, height: 20 }, "down", { x: 0, y: 15 }), 0.5, "the area's own origin is respected");
  assert.equal(dragRatio({ x: 0, y: 0, width: 0, height: 40 }, "right", { x: 5, y: 0 }), 0.5, "a degenerate area is not a division by zero");
});

// ---- C09: the confirmation is worded from what would stop ----

test("S5 close prompts: each level names what it holds and whether an agent is running", () => {
  const plain = closePrompt("pane", { title: "shell", id: "w1:p1" });
  assert.equal(plain.title, "Close pane?");
  assert.match(plain.description, /w1:p1/);
  assert.doesNotMatch(plain.description, /agent/);

  const agent = closePrompt("pane", { title: "pi", id: "w1:p2", activeAgents: 1 });
  assert.equal(agent.title, "Close pane with a running agent?");
  assert.match(agent.description, /An agent is running there and will stop\./);
  assert.equal(agent.danger, true);

  const tab = closePrompt("tab", { title: "build", id: "t1", panes: 3, activeAgents: 2 });
  assert.equal(tab.title, "Close tab with a running agent?");
  assert.match(tab.description, /holds 3 panes that will stop/);
  assert.match(tab.description, /2 agents are running there/);

  const single = closePrompt("tab", { title: "one", id: "t2", panes: 1 });
  assert.match(single.description, /holds 1 pane that will stop/, "a single pane is not pluralised");
  assert.equal(single.title, "Close tab?");

  const workspace = closePrompt("workspace", { title: "main", id: "w1", tabs: 2, panes: 4 });
  assert.equal(workspace.title, "Close workspace?");
  assert.match(workspace.description, /holds 2 tabs and 4 panes that will stop/);
  assert.equal(workspace.confirmLabel, "Close workspace");
});

// ---- C22: a window's pane comes back only from a confirmed inventory ----

test("S5 last pane: restored only when the inventory is current and the pane still exists", () => {
  const valid = ["tui:p1", "tui:p2"];
  assert.equal(restoredPane("tui:p1", valid, "current"), "tui:p1");
  assert.equal(restoredPane("tui:p1", valid, "revalidating"), null, "a re-checked inventory does not restore");
  assert.equal(restoredPane("tui:p1", valid, "stale"), null);
  assert.equal(restoredPane("tui:p9", valid, "current"), null, "a pane that is gone is not reopened");
  assert.equal(restoredPane(null, valid, "current"), null);
});

test("S5 window name: ?w= names the window, otherwise the stored session id, otherwise one default", () => {
  assert.equal(windowName("?w=left", null), "left");
  assert.equal(windowName("?w=left", "tab-123"), "left", "the URL wins over the stored id");
  assert.equal(windowName("", "tab-123"), "tab-123");
  assert.equal(windowName("", null), "default");
  assert.equal(windowName("?w=bad name", null), "default", "a name with a space is not a storage key");
  assert.equal(windowName("?w=", "tab-ok"), "tab-ok");
});

// ---- C05: recent folders and the folder chips of the New terminal dialog ----

test("S5 recent folders: newest first, deduplicated case-insensitively, capped", () => {
  let list: string[] = [];
  for (const path of ["/a", "/b", "/a ", "/c", "/d", "/e", "/f", "/g"]) list = pushRecent(list, path);
  assert.deepEqual(list, ["/g", "/f", "/e", "/d", "/c", "/a"], "six kept, /b fell out, /a came back to the front");
  assert.deepEqual(pushRecent(["/home/Me"], "/HOME/me/"), ["/HOME/me"], "a trailing separator is dropped and the newest spelling wins");
  assert.equal(normalizeFolder("   "), null);
  assert.equal(PREF_KEYS.recentFolders, "s5.recentFolders");
});

test("S5 folder chips: the recent list first, then the cwds already open here, never invented", () => {
  const terminals = [
    { key: "tui:p1", backend: "tui" as const, id: "p1", label: "one", status: null, attachable: false, cwd: "/work/one" },
    { key: "hc:t2", backend: "hc" as const, id: "t2", label: "two", status: null, attachable: true },
    { key: "tui:p3", backend: "tui" as const, id: "p3", label: "three", status: null, attachable: false, cwd: "/work/one" },
  ];
  const meta = { "hc:t2": { key: "hc:t2", foregroundCwd: "/work/two" } };
  assert.deepEqual(folderChoices(["/work/one"], terminals, meta), ["/work/one", "/work/two"], "the cwd a terminal reports is offered once");
  assert.deepEqual(folderChoices([], [], {}), [], "nothing to offer, nothing shown");
  assert.deepEqual(folderChoices(["/a", "/b"], [], {}, 1), ["/a"], "the cap holds");
});

// ---- C16/D13: worktrees, repositories and a workspace's branch ----

test("S5 worktrees: rows are read defensively and grouped by repository, without inventing links", () => {
  const rows = worktreesFrom({ worktrees: [
    { path: "/src/repo", label: "main", branch: "main", repo_key: "/src/repo", repo_name: "repo", is_linked_worktree: false, open_workspace_id: "w1" },
    { path: "/src/repo-2", label: "hv/S5", branch: "hv/S5", repo_key: "/src/repo", repo_name: "repo", is_linked_worktree: true, open_workspace_id: "w2" },
    { path: "/src/other", label: "other", branch: null, repo_key: "/src/other", repo_name: "other", is_linked_worktree: false, open_workspace_id: null },
    { nope: true },
  ] });
  assert.equal(rows.length, 3, "a row without a path is dropped");
  assert.deepEqual(rows.map((row) => row.branch), ["main", "hv/S5", null]);
  const groups = workspaceGroups([{ id: "w1", label: "one" }, { id: "w2", label: "two" }, { id: "w3", label: "three" }], rows);
  assert.deepEqual(groups.map((group) => group.key), ["/src/repo", ""], "only a repository a workspace opened appears as a group");
  assert.deepEqual(groups.find((group) => group.key === "/src/repo")!.rows.map((row) => row.id), ["w1", "w2"]);
  assert.deepEqual(groups.at(-1)!.rows.map((row) => row.id), ["w3"], "a workspace with no reported worktree is listed on its own");
  assert.equal(branchOf("w2", rows), "hv/S5 (worktree)");
  assert.equal(branchOf("w1", rows), "main");
  assert.equal(branchOf("w3", rows), null);
  assert.deepEqual(worktreesFrom({ unexpected: 1 }), []);
  assert.deepEqual(worktreesFrom(null), []);
  // Herdr 0.9.5 puts repo_key/repo_name/repo_root on `source`, not on each worktree row.
  const herdr095 = worktreesFrom({
    type: "worktree_list",
    source: { repo_key: "/src/repo/.git", repo_name: "repo", repo_root: "/src/repo" },
    worktrees: [
      { path: "/src/repo", label: "repo", branch: "main", is_linked_worktree: false, open_workspace_id: "w1" },
      { path: "/src/wt-a", label: "repo", branch: "wt/a", is_linked_worktree: true, open_workspace_id: "w2" },
    ],
  });
  assert.deepEqual(herdr095.map((r) => [r.repoKey, r.repoName, r.isLinked]), [
    ["/src/repo/.git", "repo", false],
    ["/src/repo/.git", "repo", true],
  ]);
});

// ---- E17: the runtime gate, per method, with the schema's own names ----

test("S5 operation gate: herdr-core offers no tab, workspace order or split ratio; the TUI does", () => {
  const live = host(true, true);
  assert.equal(opAvailable(live, "layout.split_ratio", true, "tui"), "ok");
  assert.equal(opAvailable(live, "tab.move", true, "tui"), "ok");
  assert.equal(opAvailable(live, "workspace.rename", true, "tui"), "ok");
  assert.equal(opAvailable(live, "worktree.create", true, "tui"), "ok");
  const hc = opAvailable(live, "tab.rename", true, "hc");
  assert.notEqual(hc, "ok");
  assert.match((hc as { reason: string }).reason, /Herdr TUI only/);
  assert.equal(WORKBENCH_OPS["layout.split_ratio"].method, "layout.set_split_ratio", "the schema's method name, not a guessed one");
  assert.equal(WORKBENCH_OPS["worktree.create"].write, true, "git writes the filesystem: a write, not a read");
  assert.equal(WORKBENCH_OPS["worktree.list"].write, false);
});

test("S5 operation gate: a write waits for scope act and a current inventory; a read does not", () => {
  const readOnly = host(true, true, "read");
  assert.match((opAvailable(readOnly, "tab.move", true, "tui") as { reason: string }).reason, /read only/);
  const unsynced = host(true, true);
  assert.match((opAvailable(unsynced, "pane.rename", false, "tui") as { reason: string }).reason, /inventory is current/);
  assert.equal(opAvailable(unsynced, "worktree.list", false, "tui"), "ok", "listing branches is a read and needs no act");
  assert.match((opAvailable(host(true, false), "tab.move", true, "tui") as { reason: string }).reason, /not connected/);
  assert.match((opAvailable(host(false, false, "act", "offline"), "tab.move", true, "tui") as { reason: string }).reason, /Not connected/);
});

test("S5 protocol: each new Herdr method is a write on tui and unknown on hc", () => {
  for (const method of ["pane.move", "pane.swap", "pane.zoom", "layout.set_split_ratio", "workspace.move", "workspace.close", "tab.move", "tab.close", "worktree.create", "worktree.open"] as const) {
    assert.equal(classify("tui", method), "write", `${method} is a write`);
    assert.equal(classify("hc", method), "unknown", `${method} does not exist on herdr-core`);
  }
  for (const method of ["worktree.list", "pane.layout", "layout.export"] as const) {
    assert.equal(classify("tui", method), "read", `${method} is a read`);
    assert.equal(classify("hc", method), "unknown");
  }
});

test("S5 status: the agent state Herdr reports is read as the same five states", () => {
  assert.equal(statusOf({ state: "working" })?.state, "working");
  assert.equal(statusOf({ agent_status: "blocked" })?.state, "blocked");
  assert.equal(statusOf({ state: "something-else" }), null);
});

// ---- The session's share of S5 (C20, C22/D15) ----

/** The session's own transport fake, in the shape `test/session.test.ts` uses. */
function fakeLink() {
  let handlers: {
    onPayload: (payload: never) => void;
    onHello: (hello: never) => void;
    onStatus: (status: string) => void;
  };
  const wire: Array<Record<string, unknown>> = [];
  const hello: { hv: 1; kind: "hello"; scope: "read" | "act"; limits: { frameBytes: number; msgPerS: number; burst: number }; backends: Array<{ backend: "hc" | "tui"; online: boolean }> } = { hv: 1 as const, kind: "hello" as const, scope: "act", limits: { frameBytes: 1, msgPerS: 1, burst: 1 }, backends: [{ backend: "hc" as const, online: true }, { backend: "tui" as const, online: true }] };
  let status = "idle";
  const inventory = (count: number) => ({
    panes: Array.from({ length: count }, (_, i) => ({ pane_id: `p${i}`, workspace_id: "w", tab_id: "t" })),
    workspaces: [{ workspace_id: "w" }],
    tabs: [{ tab_id: "t", workspace_id: "w" }],
  });
  const reply = (req: { id: string }, result: unknown) => (handlers.onPayload as (payload: unknown) => void)({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  return {
    hello, wire, inventory, reply,
    rpcs: (method?: string) => (wire as Array<{ kind: string; method?: string }>).filter((p) => p.kind === "rpc" && (method === undefined || p.method === method)),
    opener: (_url: string, _token: string | null, incoming: typeof handlers) => {
      handlers = incoming;
      status = "connecting";
      (handlers.onStatus as (s: string) => void)("connecting");
      return {
        get status() { return status; },
        close() { status = "idle"; },
        send(payload: never) {
          if (status !== "online") return false;
          (wire as unknown as never[]).push(payload);
          const req = payload as unknown as { kind: string; method?: string; id: string };
          if (req.kind === "rpc" && req.method === "session.snapshot") reply(req, current);
          else if (req.kind === "rpc" && req.method === "terminal.list") reply(req, { terminals: [] });
          else if (req.kind === "rpc") reply(req, {});
          return true;
        },
      };
    },
    set online(value: boolean) {
      status = value ? "online" : "idle";
      (handlers.onStatus as (s: string) => void)(status);
    },
    helloNow() { (handlers.onHello as (h: unknown) => void)(hello); },
    show(next: unknown) { current = next; },
  };
}
let current: unknown = { panes: [], workspaces: [], tabs: [] };

test("S5 session: the focused pane and a pane's restore_error come from the snapshot, nothing is inferred", async (t) => {
  const { Session } = await import("../src/lib/client/session.ts");
  const session = new Session();
  const link = fakeLink();
  t.after(() => session.disconnect());
  const base = { panes: [{ pane_id: "p0", workspace_id: "w", tab_id: "t" }, { pane_id: "p1", workspace_id: "w", tab_id: "t" }, { pane_id: "p2", workspace_id: "w", tab_id: "t", restore_error: "pty could not be restored" }], workspaces: [{ workspace_id: "w" }], tabs: [{ tab_id: "t", workspace_id: "w" }] };
  link.show({ ...base, focused_pane_id: "p1" });
  session.connect("ws://mock", null, link.opener as never);
  link.online = true;
  link.helloNow();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(session.state.focusedKey, "tui:p1", "the pane Herdr named");
  assert.deepEqual(session.state.restoreErrors, { p2: "pty could not be restored" }, "only the pane Herdr gave a reason for");
  link.show({ panes: base.panes.slice(0, 2), workspaces: base.workspaces, tabs: base.tabs });
  await session.refresh();
  assert.deepEqual(session.state.restoreErrors, {}, "no reason reported, none shown");
  assert.equal(session.state.focusedKey, null, "no focused pane named, nothing followed");
});

test("S5 session: a layout write needs scope act and a current inventory; a read scope sends none", async (t) => {
  const { Session } = await import("../src/lib/client/session.ts");
  const session = new Session();
  const link = fakeLink();
  t.after(() => session.disconnect());
  link.hello.scope = "read";
  link.show({ panes: [{ pane_id: "p0", workspace_id: "w", tab_id: "t" }], workspaces: [{ workspace_id: "w" }], tabs: [{ tab_id: "t", workspace_id: "w" }] });
  session.connect("ws://mock", null, link.opener as never);
  link.online = true;
  link.helloNow();
  await new Promise<void>((resolve) => setImmediate(resolve));
  await assert.rejects(session.moveTuiTab("t", 0), /current snapshot and an interactive host/);
  await assert.rejects(session.setSplitRatio("t", [], 0.5), /current snapshot and an interactive host/);
  assert.equal(link.rpcs("tab.move").length + link.rpcs("layout.set_split_ratio").length, 0, "read scope sends no write");
});

// ---- C16: workspaces grouped by the repository Herdr reports, never by a guessed path ----

test("S5 repository grouping: workspaces file under the repo worktree.list names, others stay on top", () => {
  const tree: TreeNode[] = [
    { id: "ws:w1", label: "Alpha" },
    { id: "ws:w2", label: "Beta" },
    { id: "ws:w3", label: "Loose" },
    { id: "hc", label: "herdr-core" },
  ];
  const worktrees = worktreesFrom({ worktrees: [
    { path: "/r/alpha", label: "alpha", branch: "hv/S5", repo_key: "/r/alpha", repo_name: "alpha-repo", open_workspace_id: "w1", is_linked_worktree: false },
    { path: "/r/beta", label: "beta", branch: "main", repo_key: "/r/beta", repo_name: "beta-repo", open_workspace_id: "w2", is_linked_worktree: true },
  ] });
  const grouped = groupByRepository(tree, worktrees);
  assert.deepEqual(grouped.map((node) => node.id), ["s5:repo:/r/alpha", "s5:repo:/r/beta", "ws:w3", "hc"]);
  assert.deepEqual(grouped[0]!.children?.map((node) => node.id), ["ws:w1"]);
  assert.equal(grouped[0]!.label, "alpha-repo");
  // Without a reported worktree list nothing is regrouped: a path is never guessed from a label.
  assert.deepEqual(groupByRepository(tree, []).map((node) => node.id), ["ws:w1", "ws:w2", "ws:w3", "hc"]);
  assert.deepEqual(groupByRepository(tree, worktreesFrom({ worktrees: [] })).map((node) => node.id), ["ws:w1", "ws:w2", "ws:w3", "hc"]);
});

// ---- S7b: the composer's five herdr-core methods in the same gate ----

test("S7b gate: file and template methods are herdr-core's, and the three writes still need act", () => {
  const live = host(true, true);
  // One read: an online hc is enough.
  assert.equal(opAvailable(live, "templates.list", false, "hc"), "ok");
  // `file.read` reaches any path on the host, so it is gated with the writes: `act` and a current
  // inventory, like every other write in this gate.
  for (const op of ["file.read", "terminal.put", "file.write", "file.edit"] as const) {
    assert.equal(WORKBENCH_OPS[op].write, true, `${op} changes something on the host`);
    assert.match((opAvailable(host(true, true, "read"), op, true, "hc") as { reason: string }).reason, /read only/);
    assert.match((opAvailable(live, op, false, "hc") as { reason: string }).reason, /inventory is current/);
    assert.equal(opAvailable(live, op, true, "hc"), "ok");
  }
  // They are not Herdr TUI methods (herdr 0.9.5, protocol 22), so a tui pane is never offered one.
  for (const op of ["file.read", "templates.list", "terminal.put", "file.write", "file.edit"] as const) {
    assert.equal(WORKBENCH_OPS[op].backend, "hc");
    assert.match((opAvailable(live, op, true, "tui") as { reason: string }).reason, /herdr-core only/);
  }
  // F26's `agent.start` is Herdr's own write, and it is on the tui side with the rest of the layout ops.
  assert.equal(WORKBENCH_OPS["agent.start"].backend, "tui");
  assert.equal(WORKBENCH_OPS["agent.start"].method, "agent.start");
  assert.match((opAvailable(live, "agent.start", false, "tui") as { reason: string }).reason, /inventory is current/);
  assert.match((opAvailable(live, "agent.start", true, "hc") as { reason: string }).reason, /Herdr TUI only/);
});
