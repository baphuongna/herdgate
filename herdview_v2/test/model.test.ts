/*
 * The view model: pure functions from both backends' records. `fromTuiSnapshot` runs over a sanitized
 * session snapshot (test/fixtures/tui-snapshot.ts, from Herdr server 0.9.5);
 * `fromHcList`/`fromHcDoc` run over records shaped as herdr-core's own API describes them
 * (adapter/hc/hc-api.generated.ts). Trees are compared as JSON — the model leaves optional keys
 * set to `undefined`, and JSON carries exactly the keys a payload would.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  displayTitle,
  fromHcDoc,
  fromHcList,
  fromHcListDetails,
  fromTuiSnapshot,
  fromTuiSnapshotDetails,
  type Terminal,
  type TreeNode,
} from "../src/lib/model.ts";
import { tuiSnapshot } from "./fixtures/tui-snapshot.ts";

/** deepEqual without the undefined-vs-missing-key trap: both sides as JSON would carry them. */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

// ---- herdr-core: terminal.list ----

/** One `terminal.list` answer, field for field as herdr-core's API sends them. */
const hcList = {
  hidden_finished: 0,
  machines: [
    { host: "bom-Inspiron-7559", id: "m1", name: "bom-laptop", session: null, since_ms: 86_400_000, state: "connected", target: "local", temporary: false, version: "0.1.21", via: false, why: null },
    { host: "10.0.0.9", id: "m2", name: "dbx-host", session: null, since_ms: 3_600_000, state: "connected", target: "ssh", temporary: false, version: "0.1.21", via: false, why: null },
  ],
  terminals: [
    {
      address: "term_1",
      argv: ["/bin/bash"],
      cols: 120,
      created_ms: 1_760_000_000_000,
      cwd: "/home/bom/source/herdgate",
      labels: { name: "build" },
      name: null,
      on: "m1",
      rows: 30,
      screen: "",
      state: "running",
      status: { app: "pi", kind: null, msg: "auditing", progress: 0.5, state: "working", title: "π" },
      title: "build",
    },
    { address: "term_2", labels: {}, name: "logs", title: "tail -f", state: "running", on: "m2", cwd: "/var/log" },
    { address: "term_3", labels: {}, title: "sh", status: { state: "done", progress: 1 } },
    { address: "term_4", labels: {}, state: "unknown" },
    { address: "term_5", labels: {} },
    { labels: {}, state: "running" }, // no address: not a terminal
  ],
};

test("fromHcList rows out herdr-core's terminals, machines resolved and labels preferred", () => {
  assert.deepEqual(fromHcList(hcList), [
    { key: "hc:term_1", backend: "hc", id: "term_1", label: "build", status: { state: "working", app: "pi", msg: "auditing", progress: 0.5 }, attachable: true, machineId: "m1", machine: "bom-laptop", cwd: "/home/bom/source/herdgate" },
    { key: "hc:term_2", backend: "hc", id: "term_2", label: "logs", status: null, attachable: true, machineId: "m2", machine: "dbx-host", cwd: "/var/log" },
    { key: "hc:term_3", backend: "hc", id: "term_3", label: "sh", status: { state: "done", progress: 1 }, attachable: true },
    { key: "hc:term_4", backend: "hc", id: "term_4", label: "term_4", status: { state: "unknown" }, attachable: true },
    { key: "hc:term_5", backend: "hc", id: "term_5", label: "term_5", status: null, attachable: true },
  ] satisfies Terminal[]);
});

/*
 * What herdr-core 0.1.21 actually sends for a remote machine's terminal (read live off its pipe on
 * 2026-12-03): no `on`/`machine` field — the machine is the address prefix `<machine name>/`.
 */
test("fromHcList puts a remote terminal on its machine by the address prefix", () => {
  const live = {
    hidden_finished: 0,
    machines: [
      { host: "home-tui-control", id: "c0f0", name: "home-tui", state: "connected", target: "ssh://u@h:2299", version: "0.1.21" },
      { host: "laptop", id: "4541", name: "laptop-tui", state: "connected", target: "ssh://u@h:2299", version: "0.1.21" },
    ],
    terminals: [
      { address: "t1", labels: {}, cwd: "C:\Users\bom", state: "live" },
      { address: "home-tui/t0952bf20bbf2", labels: {}, cwd: "/home/bom/source", state: "live" },
      { address: "laptop-tui/t77", labels: {}, state: "live" },
      { address: "gone-box/t9", labels: {}, state: "live" },
    ],
  };
  const rows = fromHcList(live);
  assert.deepEqual(rows.map((row) => [row.id, row.machineId ?? null, row.machine ?? null]), [
    ["t1", null, null],
    ["home-tui/t0952bf20bbf2", "c0f0", "home-tui"],
    ["laptop-tui/t77", "4541", "laptop-tui"],
    ["gone-box/t9", null, null],
  ]);
});

test("fromHcList names a terminal by its address when hc sends an empty title", () => {
  const rows = fromHcList({ terminals: [
    { address: "t1", labels: {}, title: "", state: "live" },
    { address: "t2", labels: { name: "  " }, name: "build", state: "live" },
  ] });
  assert.deepEqual(rows.map((row) => row.label), ["t1", "build"]);
});

test("fromHcList is nothing without a terminal array", () => {
  assert.deepEqual(fromHcList(null), []);
  assert.deepEqual(fromHcList("nope"), []);
  assert.deepEqual(fromHcList({}), []);
  assert.deepEqual(fromHcList({ terminals: "not an array" }), []);
  assert.deepEqual(fromHcList({ terminals: [{ labels: {} }] }), []); // no address, no row
  assert.deepEqual(fromHcList({ terminals: [] }), []);
});

// ---- Herdr TUI: session.snapshot ----

test("fromTuiSnapshot rows out the session's panes, with the agents' status", () => {
  const { terminals } = fromTuiSnapshot(tuiSnapshot);
  assert.equal(terminals.length, 4);
  assert.deepEqual(terminals.find((row) => row.id === "w8:p5V"), {
    key: "tui:w8:p5V",
    backend: "tui",
    id: "w8:p5V",
    label: "pi",
    status: { state: "idle" },
    attachable: false,
    workspaceId: "w8",
    tabId: "w8:t1",
    cwd: "/home/demo/projects",
  } satisfies Terminal);

  const working = terminals.find((row) => row.id === "w8:p1")!;
  assert.equal(working.key, "tui:w8:p1");
  assert.equal(working.attachable, false); // the TUI API has no live attach
  assert.deepEqual(working.status, { state: "working" }); // from the agent, not the pane
  assert.equal(working.label, "pi"); // the pane's agent name becomes its row label
  assert.equal(working.workspaceId, "w8");
  assert.equal(working.tabId, "w8:t1");

  const plainPane = terminals.find((row) => row.id === "w2:pEG")!;
  assert.equal(plainPane.label, "w2:pEG"); // no agent and no title → the id
  assert.deepEqual(plainPane.status, { state: "unknown" }); // the pane's own agent_status
  assert.equal(plainPane.focused, undefined); // only the focused pane carries it
  assert.equal(terminals.find((row) => row.id === "wR:p1")!.focused, true); // focused_pane_id of the snapshot
});

test("fromTuiSnapshot builds the workspace → tab → pane tree with stable ids", () => {
  const { tree } = fromTuiSnapshot(tuiSnapshot);
  assert.deepEqual(plain(tree), [
    {
      id: "ws:w2",
      label: "sandbox",
      meta: "unknown",
      children: [{ id: "tab:w2:t3E", label: "1", meta: "unknown", children: [{ id: "tui:w2:pEG", label: "w2:pEG", meta: "unknown" }] }],
    },
    {
      id: "ws:w8",
      label: "source",
      meta: "working",
      children: [
        {
          id: "tab:w8:t1",
          label: "1",
          meta: "working",
          children: [
            { id: "tui:w8:p1", label: "pi", meta: "working" },
            { id: "tui:w8:p5V", label: "pi", meta: "idle" },
          ],
        },
      ],
    },
    {
      id: "ws:wR",
      label: "sample-app",
      meta: "working",
      children: [{ id: "tab:wR:t1", label: "1", meta: "working", children: [{ id: "tui:wR:p1", label: "pi", meta: "idle" }] }],
    },
  ] satisfies TreeNode[]);
});

test("fromTuiSnapshot is nothing without a snapshot's arrays", () => {
  assert.deepEqual(fromTuiSnapshot(null), { terminals: [], tree: [] });
  assert.deepEqual(fromTuiSnapshot(9), { terminals: [], tree: [] });
  assert.deepEqual(fromTuiSnapshot({ type: "session_snapshot" }), { terminals: [], tree: [] });
  assert.deepEqual(fromTuiSnapshot({ snapshot: { workspaces: "no", tabs: "no", panes: "no" } }), { terminals: [], tree: [] });
  // a pane without a pane_id is no tree node; a tab of no workspace hangs nowhere
  const { terminals, tree } = fromTuiSnapshot({
    snapshot: {
      workspaces: [{ workspace_id: "w1", label: "one" }],
      tabs: [{ tab_id: "w1:t1", workspace_id: "w1", label: "tab" }, { tab_id: "wZ:t9", label: "stray" }],
      panes: [{ tab_id: "w1:t1", workspace_id: "w1", agent_status: "idle" }],
    },
  });
  assert.deepEqual(terminals, [], "a missing pane ID must not create a selectable tui: row");
  assert.deepEqual(plain(tree), [{ id: "ws:w1", label: "one", children: [{ id: "tab:w1:t1", label: "tab", children: [] }] }]);
});

test("a pane is only nested under a tab of its reported space", () => {
  const snapshot = {
    workspaces: [{ workspace_id: "left", label: "Same label" }, { workspace_id: "right", label: "Same label" }],
    tabs: [
      { tab_id: "left:t1", workspace_id: "left" },
      { tab_id: "right:t1", workspace_id: "right" },
      { workspace_id: "right", label: "Missing ID" },
    ],
    panes: [
      { pane_id: "left:p1", tab_id: "left:t1", workspace_id: "left" },
      { pane_id: "right:p1", tab_id: "left:t1", workspace_id: "right" },
      { pane_id: "right:p2", tab_id: "right:t1", workspace_id: "right" },
    ],
  };
  const { terminals, tree } = fromTuiSnapshot(snapshot);
  assert.deepEqual(tree.map((space) => space.children?.map((tab) => [tab.id, tab.children?.map((pane) => pane.id)])), [
    [["tab:left:t1", ["tui:left:p1"]]],
    [["tab:right:t1", ["tui:right:p2"]]],
  ]);
  assert.ok(terminals.some((pane) => pane.id === "right:p1"), "a known pane remains addressable without inventing a tree parent");
});

// ---- herdr-core: doc.get ----

test("fromHcDoc reads a value's own tree, whatever shape it has", () => {
  const children = fromHcDoc({ value: [{ id: "split-1", label: "Split", state: "expanded", children: [{ name: "left" }, { title: "right" }] }], version: 3 });
  assert.deepEqual(plain(children), [{ id: "split-1", label: "Split", meta: "expanded", children: [{ id: "split-1.0", label: "left" }, { id: "split-1.1", label: "right" }] }] satisfies TreeNode[]);

  const tabs = fromHcDoc({ value: { id: "root", tabs: [{ id: "t0", label: "editor" }, { id: "t1" }] }, version: 1 });
  assert.deepEqual(plain(tabs), [{ id: "root", label: "root", children: [{ id: "t0", label: "editor" }, { id: "t1", label: "t1" }] }] satisfies TreeNode[]);

  const panes = fromHcDoc({ value: { name: "layout", panes: [{ title: "shell", status: "idle" }] }, version: 1 });
  assert.deepEqual(plain(panes), [{ id: "doc", label: "layout", children: [{ id: "doc.0", label: "shell", meta: "idle" }] }] satisfies TreeNode[]);

  const array = fromHcDoc({ value: [{ label: "a" }, { label: "b" }], version: 7 });
  assert.deepEqual(plain(array), [{ id: "doc.0", label: "a" }, { id: "doc.1", label: "b" }] satisfies TreeNode[]);
});

test("fromHcDoc is nothing without a value it can read", () => {
  assert.deepEqual(fromHcDoc(null), []);
  assert.deepEqual(fromHcDoc({}), []);
  assert.deepEqual(fromHcDoc({ value: 42, version: 1 }), []);
  assert.deepEqual(fromHcDoc({ value: "text", version: 1 }), []);
});

test("fromTuiSnapshotDetails & fromHcListDetails extract rich titles, agents, machines, and tab layouts", () => {
  const hcRows = fromHcList(hcList);
  const hcDetails = fromHcListDetails(hcList);
  assert.equal(hcDetails.machines.length, 2);
  assert.equal(hcDetails.machines[0]?.name, "bom-laptop");
  assert.equal(hcDetails.meta["hc:term_1"]?.cols, 120);
  assert.equal(hcDetails.meta["hc:term_1"]?.agentName, "pi");
  assert.equal(displayTitle(hcRows[0]!, hcDetails.meta["hc:term_1"]), "build");

  const { terminals: tuiRows } = fromTuiSnapshot(tuiSnapshot);
  const tuiDetails = fromTuiSnapshotDetails(tuiSnapshot);
  assert.equal(tuiDetails.workspaces.length, 3);
  assert.equal(tuiDetails.layouts.length, 3);
  assert.equal(tuiDetails.layouts[1]?.panes.length, 2);

  // Advisor worker pane carries explicit `name`, shell pane carries `terminal_title_stripped`
  const advisor = tuiRows.find((r) => r.id === "w8:p5V")!;
  assert.equal(displayTitle(advisor, tuiDetails.meta[advisor.key]), "example-assistant");
  assert.equal(tuiDetails.meta[advisor.key]?.agentName, "pi");
  assert.equal(tuiDetails.meta[advisor.key]?.workspaceLabel, "source");

  const shellPane = tuiRows.find((r) => r.id === "w2:pEG")!;
  assert.equal(displayTitle(shellPane, tuiDetails.meta[shellPane.key]), "demo@example: ~/projects/sandbox");
});
