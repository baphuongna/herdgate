// Đợt 4d: màn Machines dùng đúng danh sách máy của sidebar — mỗi máy một hàng, pane riêng của nó.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { hostNodeId, type MachineNode } from "../src/lib/client/explorer-model.ts";
import type { HostRow } from "../src/lib/client/machines.ts";
import {
  isPinnedRow, machineTableRows, nodePaneKeys, rowHealth, tableRowHidden, toggleTableHidden, visibleTableRows,
} from "../src/lib/client/machines-table.ts";

const leaf = (key: string) => ({ key, label: key, detail: null, untitled: false, backend: "tui" as const, state: null, waiting: false });

function node(over: Partial<MachineNode> & Pick<MachineNode, "id" | "kind">): MachineNode {
  return {
    name: "", transport: null, address: null, state: "online", lastKnown: false, lastSeenAt: null, waiting: 0,
    spaces: [], terminals: [], summary: { spaces: 0, panes: 0, waiting: 0 }, versions: [], saved: null, fleetName: null, hostId: null,
    ...over,
  };
}

const local = node({ id: hostNodeId("local:127.0.0.1:7480"), kind: "herdr", transport: "local",
  spaces: [{ id: "w1", label: "herdgate", tabs: [], panes: [leaf("tui:w1:p1"), leaf("tui:w1:p2")], waiting: 0 }],
  terminals: [{ ...leaf("hc:local-1"), backend: "hc" }] });
const homeTui = node({ id: "fleet:m1", kind: "fleet", name: "home-tui", fleetName: "home-tui",
  terminals: [{ ...leaf("hc:t1"), backend: "hc" }, { ...leaf("hc:t2"), backend: "hc" }] });
const home = node({ id: hostNodeId("cloud:gate|dev-9"), kind: "saved", state: "saved" });

const activeHost = { kind: "active", key: "local:127.0.0.1:7480", label: "Local host", detail: "local bridge", health: "online" } as unknown as HostRow;
const savedHost = { kind: "saved", key: "cloud:gate|dev-9", label: "home", detail: "", health: "offline" } as unknown as HostRow;
const gateHost = { kind: "gate", key: "gate:r7", label: "office", detail: "", health: "online" } as unknown as HostRow;

describe("machineTableRows", () => {
  test("one row per sidebar machine, in the sidebar's order, then hosts only herdgate lists", () => {
    const rows = machineTableRows([local, homeTui, home], [activeHost, savedHost, gateHost]);
    assert.deepEqual(rows.map((row) => row.kind === "node" ? row.node.id : row.key), [local.id, "fleet:m1", home.id, "gate:r7"]);
  });

  test("a host row keeps its old key so saved order and hiding still apply; a fleet row uses its node id", () => {
    const rows = machineTableRows([local, homeTui, home], [activeHost, savedHost]);
    assert.deepEqual(rows.map((row) => row.key), ["local:127.0.0.1:7480", "fleet:m1", "cloud:gate|dev-9"]);
    assert.equal(rows[0]!.kind === "node" && rows[0]!.host, activeHost);
    assert.equal(rows[1]!.kind === "node" && rows[1]!.host, null);
  });
});

describe("nodePaneKeys", () => {
  test("only the machine's own panes: its spaces' panes and its own herdr-core terminals", () => {
    assert.deepEqual(nodePaneKeys(local), ["tui:w1:p1", "tui:w1:p2", "hc:local-1"]);
    assert.deepEqual(nodePaneKeys(homeTui), ["hc:t1", "hc:t2"]);
  });
});

describe("health", () => {
  test("a host follows its host row (session inventory or Gate presence); a fleet machine follows hc", () => {
    const rows = machineTableRows([local, { ...homeTui, state: "connecting" }, home], [{ ...activeHost, health: "checking" } as HostRow, savedHost, gateHost]);
    assert.deepEqual(rows.map(rowHealth), ["checking", "checking", "offline", "online"]);
  });

  test("a saved host with no Gate presence is unknown, never online from a cache", () => {
    const [row] = machineTableRows([home], []);
    assert.equal(rowHealth(row!), "unknown");
  });
});

describe("hiding", () => {
  const rows = machineTableRows([local, homeTui, home], [activeHost, savedHost]);

  test("the connected host is pinned: it cannot be hidden", () => {
    assert.equal(isPinnedRow(rows[0]!), true);
    assert.deepEqual(toggleTableHidden(rows, [], rows[0]!.key), []);
    assert.equal(tableRowHidden(rows[0]!, [rows[0]!.key]), false);
  });

  test("other machines toggle in and out of the hidden list", () => {
    const hidden = toggleTableHidden(rows, [], "fleet:m1");
    assert.deepEqual(hidden, ["fleet:m1"]);
    assert.deepEqual(visibleTableRows(rows, hidden).map((row) => row.key), ["local:127.0.0.1:7480", "cloud:gate|dev-9"]);
    assert.deepEqual(toggleTableHidden(rows, hidden, "fleet:m1"), []);
  });

  test("hiding every row still draws the first one", () => {
    const only = machineTableRows([homeTui], []);
    assert.equal(visibleTableRows(only, ["fleet:m1"]).length, 1);
  });
});
