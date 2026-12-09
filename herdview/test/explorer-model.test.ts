/*
 * Vòng 4 (§13.3): Explorer Machine → Space → Tab → Pane. Hàm thuần trên SessionState giả.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMachineNodes, buildSpaces, findMachineNode, fleetNodeId, hostNodeId, totalWaiting, type ExplorerInput,
  closeCascadeOf, isOnlyTabOfSpace,
  paneToSelectAfterClose, paneToSelectAfterClosingTab, paneToSelectAfterClosingSpace, type ClosablePane,
} from "../src/lib/client/explorer-model.ts";
import { activeHost, hostKey, type HostCacheEntry } from "../src/lib/client/machines.ts";
import type { SavedHost } from "../src/lib/client/cloudHosts.ts";
import type { Terminal } from "../src/lib/model.ts";
import { HV, LIMITS } from "../src/lib/protocol/hv.ts";

const LOCAL_URL = "ws://127.0.0.1:7474/ws";

function tui(id: string, workspaceId: string, tabId: string, state: "working" | "blocked" | "idle" | null = null): Terminal {
  return { key: `tui:${id}`, backend: "tui", id, label: id, status: state ? { state } : null, attachable: false, workspaceId, tabId };
}

function hc(id: string, machineId?: string, state: "working" | "blocked" | null = null): Terminal {
  return { key: `hc:${id}`, backend: "hc", id, label: id, status: state ? { state } : null, attachable: true, ...(machineId ? { machineId, machine: machineId } : {}) };
}

function input(patch: Partial<ExplorerInput> = {}): ExplorerInput {
  const status = patch.status ?? "online";
  return {
    status,
    hello: { hv: HV, kind: "hello", scope: "act", backends: [{ backend: "tui", online: true, detail: "herdr 0.9.5" }, { backend: "hc", online: true, detail: "hc 0.1.21" }], limits: LIMITS },
    terminals: [],
    workspaces: [],
    tabs: [],
    machines: [],
    metaByKey: {},
    waitingKeys: new Set(),
    active: activeHost({ url: LOCAL_URL, hello: null, status }),
    saved: [],
    cached: [],
    ...patch,
  };
}

const savedHost: SavedHost = { gate: "wss://gate.example/v1/device/ws", gateHost: "gate.example", deviceId: "dev-1", deviceName: "laptop-home", roomId: "room-1", scope: "act" };

function cacheFor(host: SavedHost, at: number): HostCacheEntry {
  return {
    key: hostKey(host), gate: host.gate, gateHost: host.gateHost, deviceId: host.deviceId, deviceName: host.deviceName,
    roomId: host.roomId, scope: "act", at,
    backendStates: [{ backend: "tui", online: true, detail: "herdr 0.9.4" }],
    machines: [],
    panes: [
      { key: "tui:p1", label: "main", id: "p1", backend: "tui", workspace: "api", status: "blocked" },
      { key: "tui:p2", label: "logs", id: "p2", backend: "tui", workspace: "api" },
    ],
    workspaces: [{ id: "w1", label: "api" }],
  };
}

test("the connected Herdr host lists its spaces, with tabs only when a space has more than one", () => {
  const nodes = buildMachineNodes(input({
    workspaces: [
      { id: "w1", label: "api", focused: true, paneCount: 2, tabCount: 2 },
      { id: "w2", label: "web", focused: false, paneCount: 1, tabCount: 1 },
    ],
    tabs: [
      { id: "t1", workspaceId: "w1", label: "1", focused: true, paneCount: 1 },
      { id: "t2", workspaceId: "w1", label: "2", focused: false, paneCount: 1 },
      { id: "t3", workspaceId: "w2", label: "1", focused: false, paneCount: 1 },
    ],
    terminals: [tui("p1", "w1", "t1", "working"), tui("p2", "w1", "t2", "blocked"), tui("p3", "w2", "t3")],
    waitingKeys: new Set(["tui:p2"]),
  }));
  assert.equal(nodes.length, 1);
  const [host] = nodes;
  assert.equal(host!.kind, "herdr");
  assert.equal(host!.state, "online");
  assert.equal(host!.lastKnown, false);
  assert.equal(host!.address, "127.0.0.1:7474");
  assert.equal(host!.spaces.length, 2);
  assert.deepEqual(host!.spaces[0]!.tabs.map((tab) => tab.id), ["t1", "t2"], "two tabs are shown");
  assert.deepEqual(host!.spaces[1]!.tabs, [], "a single tab is folded away");
  assert.equal(host!.spaces[1]!.panes.length, 1);
  assert.equal(host!.waiting, 1);
  assert.equal(host!.spaces[0]!.tabs[1]!.waiting, 1);
  assert.deepEqual(host!.summary, { spaces: 2, panes: 3, waiting: 1 });
  assert.deepEqual(host!.versions.map((v) => v.detail), ["herdr 0.9.5", "hc 0.1.21"]);
});

test("hc terminals group by machineId; terminals with no machine stay on the connected host", () => {
  const nodes = buildMachineNodes(input({
    machines: [{ id: "m-build", name: "build-box", target: "can@10.0.0.7", state: "connected", version: "0.1.21" }, { id: "m-idle", name: "idle-box", state: "unreachable" }],
    terminals: [hc("t1"), hc("t2", "m-build", "blocked"), hc("t3", "m-build"), hc("t4", "m-ghost")],
    waitingKeys: new Set(["hc:t2"]),
  }));
  assert.deepEqual(nodes.map((node) => node.kind), ["herdr", "fleet", "fleet", "fleet"]);
  assert.deepEqual(nodes[0]!.terminals.map((leaf) => leaf.key), ["hc:t1"]);
  const build = findMachineNode(nodes, fleetNodeId("m-build"))!;
  assert.equal(build.name, "build-box");
  assert.equal(build.state, "online");
  assert.equal(build.address, "can@10.0.0.7");
  assert.equal(build.waiting, 1);
  assert.equal(build.terminals.length, 2);
  assert.equal(build.fleetName, "build-box");
  assert.equal(findMachineNode(nodes, fleetNodeId("m-idle"))!.state, "offline");
  assert.equal(findMachineNode(nodes, fleetNodeId("m-ghost"))!.name, "m-ghost", "a machine only known from its terminals is still a row");
  assert.equal(totalWaiting(nodes), 1);
});

test("a saved host that is not connected is a collapsed last-known row with its time, never online", () => {
  const at = 1_700_000_000_000;
  const nodes = buildMachineNodes(input({ saved: [savedHost], cached: [cacheFor(savedHost, at)] }));
  const saved = nodes.find((node) => node.kind === "saved")!;
  assert.equal(saved.state, "saved");
  assert.equal(saved.lastKnown, true);
  assert.equal(saved.lastSeenAt, at);
  assert.equal(saved.name, "laptop-home");
  assert.deepEqual(saved.summary, { spaces: 1, panes: 2, waiting: 1 });
  assert.equal(saved.waiting, 0, "a cached wait is not a live badge");
  assert.equal(saved.spaces[0]!.panes.length, 2);
  assert.equal(saved.id, hostNodeId(hostKey(savedHost)));
  assert.equal(totalWaiting(nodes), 0);
});

test("a saved host without a cache has no last-seen time and empty counts", () => {
  const nodes = buildMachineNodes(input({ status: "idle", active: activeHost({ url: null, hello: null, status: "idle" }), saved: [savedHost] }));
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0]!.lastSeenAt, null);
  assert.deepEqual(nodes[0]!.summary, { spaces: 0, panes: 0, waiting: 0 });
});

test("the active cloud host is not drawn twice and keeps a stable id across connect", () => {
  const url = savedHost.gate;
  const active = { ...activeHost({ url, hello: null, status: "online" }), identity: savedHost.deviceId, device: savedHost.deviceName, roomId: savedHost.roomId };
  const nodes = buildMachineNodes(input({ active, saved: [savedHost], cached: [cacheFor(savedHost, 1)] }));
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0]!.kind, "herdr");
  assert.equal(nodes[0]!.name, "laptop-home");
  assert.equal(nodes[0]!.id, hostNodeId(hostKey(savedHost)));
  assert.equal(nodes[0]!.saved?.deviceId, "dev-1");
});

test("a lost connection keeps the last-known spaces, marked offline", () => {
  const nodes = buildMachineNodes(input({
    status: "offline",
    hello: null,
    workspaces: [{ id: "w1", label: "api", focused: true, paneCount: 1, tabCount: 1 }],
    tabs: [{ id: "t1", workspaceId: "w1", label: "1", focused: true, paneCount: 1 }],
    terminals: [tui("p1", "w1", "t1"), hc("t9", "m-build")],
    machines: [{ id: "m-build", name: "build-box", state: "connected" }],
  }));
  assert.equal(nodes[0]!.state, "offline");
  assert.equal(nodes[0]!.lastKnown, true);
  assert.equal(nodes[0]!.spaces.length, 1);
  assert.equal(nodes[1]!.state, "offline", "a fleet machine is not online while the session is not");
  assert.equal(nodes[1]!.lastKnown, true);
});

test("connecting is its own state; an idle session draws no host", () => {
  assert.equal(buildMachineNodes(input({ status: "reconnecting" }))[0]!.state, "connecting");
  assert.deepEqual(buildMachineNodes(input({ status: "idle" })), []);
});

test("buildSpaces drops panes that belong to no reported space", () => {
  const spaces = buildSpaces({
    workspaces: [{ id: "w1", label: "api", focused: true, paneCount: 1, tabCount: 1 }],
    tabs: [],
    terminals: [tui("p1", "w1", "t1"), tui("p2", "wX", "tX")],
    metaByKey: { "tui:p1": { key: "tui:p1", name: "named" } },
    waitingKeys: new Set(),
  });
  assert.equal(spaces.length, 1);
  assert.deepEqual(spaces[0]!.panes.map((pane) => pane.label), ["named"]);
});

test("findMachineNode returns null for an unknown or empty id", () => {
  assert.equal(findMachineNode([], "host:x"), null);
  assert.equal(findMachineNode([], undefined), null);
});

// ---- E3: which pane to open once a close lands ----

const pane = (id: string, tabId: string, workspaceId: string): ClosablePane => ({ key: `tui:${id}`, id, tabId, workspaceId });

test("E3 pane pick: a sibling of the same tab, the nearest one, never another tab", () => {
  const panes = [pane("p1", "t1", "w1"), pane("p2", "t1", "w1"), pane("p3", "t1", "w1"), pane("p4", "t2", "w1")];
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w1" }];
  assert.equal(paneToSelectAfterClose(pane("p2", "t1", "w1"), panes, tabs), "tui:p1", "the neighbour before it takes the slot");
  assert.equal(paneToSelectAfterClose(pane("p1", "t1", "w1"), panes, tabs), "tui:p2", "with nothing before it, the first after");
  assert.equal(paneToSelectAfterClose(pane("p3", "t1", "w1"), panes, tabs), "tui:p2");
  assert.equal(paneToSelectAfterClose(pane("p4", "t2", "w1"), panes, tabs), "tui:p1", "a lone pane falls back to the next tab (t2 is last, so it wraps to t1), not to a sibling it does not have");
});

test("E3 pane pick: a tab's last pane goes to the next tab of the space, wrapping once", () => {
  const panes = [pane("p1", "t1", "w1"), pane("p2", "t2", "w1"), pane("p3", "t3", "w1")];
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w1" }, { id: "t3", workspaceId: "w1" }];
  assert.equal(paneToSelectAfterClose(pane("p1", "t1", "w1"), panes, tabs), "tui:p2", "the next tab, not the previous");
  assert.equal(paneToSelectAfterClose(pane("p3", "t3", "w1"), panes, tabs), "tui:p1", "the last tab wraps to the first");
  assert.equal(paneToSelectAfterClose(pane("p2", "t2", "w1"), panes, tabs), "tui:p3");
});

test("E3 pane pick: the last pane of a space goes to the next space that holds one", () => {
  const panes = [pane("p1", "t1", "w1"), pane("p2", "t2", "w2"), pane("p3", "t3", "w3")];
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w2" }, { id: "t3", workspaceId: "w3" }];
  assert.equal(paneToSelectAfterClose(pane("p1", "t1", "w1"), panes, tabs), "tui:p2", "the next space in tab order");
  assert.equal(paneToSelectAfterClose(pane("p3", "t3", "w3"), panes, tabs), "tui:p1", "wrapping last → first");
  // w2 is a single-tab space and its only pane closes: the space after it, never a `ws:`/`tab:` key.
  assert.equal(paneToSelectAfterClose(pane("p2", "t2", "w2"), panes, tabs), "tui:p3");
  assert.equal(paneToSelectAfterClose(pane("p1", "t1", "w1"), [pane("p1", "t1", "w1")], tabs), null, "nothing left selects nothing");
});

test("E3 pane pick: closing a tab or a space never picks a pane that just went with it", () => {
  const panes = [pane("p1", "t1", "w1"), pane("p2", "t1", "w1"), pane("p3", "t2", "w2")];
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w2" }];
  assert.equal(paneToSelectAfterClosingTab("t1", panes, tabs), "tui:p3", "the tab's own panes are gone, so the next space answers");
  assert.equal(paneToSelectAfterClosingSpace("w2", panes, tabs), "tui:p1", "the space's panes are gone, so the first tab of the next answers");
  assert.equal(paneToSelectAfterClosingSpace("w1", panes, tabs), "tui:p3");
  // A session that reported no tabs at all still gives a pane, never a key that is not one.
  assert.equal(paneToSelectAfterClose(pane("p1", "t1", "w1"), panes, []), "tui:p2");
});

test("E3b cascade: a pane close reaches the tab, then the space, exactly as Herdr does", () => {
  const panes = [pane("p1", "t1", "w1"), pane("p2", "t1", "w1"), pane("p3", "t2", "w1"), pane("p4", "t3", "w2")];
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w1" }, { id: "t3", workspaceId: "w2" }];
  assert.equal(closeCascadeOf(pane("p1", "t1", "w1"), panes, tabs), "pane", "a sibling keeps the tab open");
  assert.equal(closeCascadeOf(pane("p3", "t2", "w1"), panes, tabs), "tab", "the tab's last pane takes the tab, and w1 has another tab");
  assert.equal(closeCascadeOf(pane("p4", "t3", "w2"), panes, tabs), "space", "the tab's last pane of the only tab closes the space (workspace.rs:1124-1145)");
  // A pane whose tab or space the snapshot never named is reported as a plain pane close.
  assert.equal(closeCascadeOf({ key: "tui:p9", id: "p9" }, panes, tabs), "pane");
});

test("E3b cascade: the survivor of a space-closing pane is a pane of the next space, never a ws: key", () => {
  const panes = [pane("p1", "t1", "w1"), pane("p2", "t2", "w2")];
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w2" }];
  assert.equal(closeCascadeOf(pane("p1", "t1", "w1"), panes, tabs), "space");
  assert.equal(paneToSelectAfterClose(pane("p1", "t1", "w1"), panes, tabs), "tui:p2", "the next space's pane answers a space close");
});

test("E3b last tab: a space with one tab reports it, so the close question can refuse it", () => {
  const tabs = [{ id: "t1", workspaceId: "w1" }, { id: "t2", workspaceId: "w1" }, { id: "t3", workspaceId: "w2" }];
  assert.equal(isOnlyTabOfSpace("t1", tabs), false, "w1 holds two tabs");
  assert.equal(isOnlyTabOfSpace("t3", tabs), true, "w2 holds one (tabs.rs:245-251 refuses this close)");
  assert.equal(isOnlyTabOfSpace("nope", tabs), false, "an unknown tab is not refused by this rule");
  assert.equal(isOnlyTabOfSpace("t1", []), false, "no tabs reported, nothing to refuse");
});
