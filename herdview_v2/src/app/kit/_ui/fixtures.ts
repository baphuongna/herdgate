// Gallery data: made-up machines, panes and hosts, typed with the real herdview types so the kit is shown on the
// shapes it will get. Nothing here is read from a host.
import type { MachineNode, PaneLeaf, SpaceNode } from "../../../lib/client/explorer-model.ts";
import type { HostChoice, TabItem } from "../../../components/kit/index.ts";

const leaf = (key: string, label: string, state: string | null, waiting = false, detail: string | null = null): PaneLeaf => ({
  key,
  label,
  detail,
  untitled: false,
  backend: "tui",
  state,
  waiting,
});

const space = (id: string, label: string, panes: PaneLeaf[], tabs: SpaceNode["tabs"] = []): SpaceNode => ({
  id,
  label,
  tabs,
  panes,
  waiting: panes.filter((pane) => pane.waiting).length + tabs.reduce((sum, tab) => sum + tab.waiting, 0),
});

const machine = (id: string, name: string, state: MachineNode["state"], spaces: SpaceNode[]): MachineNode => ({
  id,
  kind: "herdr",
  name,
  transport: "local",
  address: null,
  state,
  lastKnown: state !== "online",
  lastSeenAt: null,
  waiting: spaces.reduce((sum, item) => sum + item.waiting, 0),
  spaces,
  terminals: [],
  summary: { spaces: spaces.length, panes: spaces.reduce((sum, item) => sum + item.panes.length, 0), waiting: 0 },
  versions: [],
  saved: null,
  fleetName: null,
  hostId: id,
});

export const MACHINES: readonly MachineNode[] = [
  machine("desk", "desk", "online", [
    space("api", "api", [leaf("p1", "pi-worker", "blocked", true, "~/api"), leaf("p2", "tests", "working", false, "~/api/test")]),
    space("web", "web", [], [
      { id: "t1", label: "build", waiting: 0, panes: [leaf("p3", "next build", "done"), leaf("p4", "shell", null)] },
      { id: "t2", label: "logs", waiting: 0, panes: [leaf("p5", "tail", "idle")] },
    ]),
  ]),
  machine("laptop", "laptop", "offline", [space("notes", "notes", [leaf("p1", "editor", "unknown")])]),
];

export const HOSTS: readonly HostChoice[] = [
  { id: "desk", name: "desk", state: "online", address: "127.0.0.1" },
  { id: "pi", name: "pi", state: "connecting", address: "192.168.1.20" },
  { id: "laptop", name: "laptop", state: "offline", address: null },
  { id: "cloud", name: "cloud box", state: "saved", address: "cloud.example.test" },
];

export const TABS: readonly TabItem[] = [
  { id: "shell", label: "shell", lane: "running", closable: true },
  { id: "agent", label: "pi-worker", lane: "waiting", count: 2, closable: true },
  { id: "done", label: "build", lane: "done", closable: true },
  { id: "git", label: "Git", closable: true },
  { id: "files", label: "Files" },
];
