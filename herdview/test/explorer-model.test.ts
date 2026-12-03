/*
 * Vòng 4 (§13.3): Explorer Machine → Space → Tab → Pane. Hàm thuần trên SessionState giả.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMachineNodes, buildSpaces, findMachineNode, fleetNodeId, hostNodeId, totalWaiting, type ExplorerInput,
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
