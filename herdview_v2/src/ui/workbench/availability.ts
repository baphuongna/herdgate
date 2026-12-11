import type { Backend, BackendStatus } from "../../lib/protocol/hv.ts";

type Host = { status: string; hello: { scope?: "read" | "act"; backends: readonly BackendStatus[] } | null };
export type CreationTarget = "hc" | "tui-tab" | "tui-ws" | "tui-worktree";

/**
 * A workbench operation, gated by what the connected runtime actually answers. herdr-core has no
 * workspace/tab/layout methods at all (`adapter/hc-backend.ts`): its panes are flat terminals, so
 * rename and kill are the only structural operations it has, and a layout edit on hc would be
 * `doc.set`, which the operator endpoint refuses. Herdr 0.9.5's socket API was read from
 * `herdr api schema --json` (protocol 22) when this list was written.
 */
export type WorkbenchOp =
  | "pane.rename"
  | "pane.close"
  | "pane.split"
  | "pane.move"
  | "pane.swap"
  | "pane.zoom"
  | "tab.rename"
  | "tab.move"
  | "tab.close"
  | "workspace.rename"
  | "workspace.move"
  | "workspace.close"
  | "layout.split_ratio"
  | "worktree.list"
  | "worktree.create"
  | "machine.add"
  | "machine.connect"
  | "machine.rename"
  | "machine.rm"
  // S7b: the composer's five herdr-core methods (operator decision 01/12). The two reads need only an
  // online hc; the three writes also need `act` and a current inventory, like every other write here.
  | "file.read"
  | "templates.list"
  | "terminal.put"
  | "file.write"
  | "file.edit"
  | "agent.start";

interface Gate {
  backend: Backend;
  /** The TUI socket method that answers the op; absent when the runtime has no such method. */
  method?: string;
  /** A write needs scope `act` and a current inventory; a read only needs the backend online. */
  write: boolean;
  reason?: string;
}

const TUI_ONLY = "Herdr TUI only: herdr-core terminals have no tabs, workspace order or split tree here.";
const HC_ONLY = "herdr-core only: Herdr 0.9.5's socket API has no file or template method.";
export const WORKBENCH_OPS: Readonly<Record<WorkbenchOp, Gate>> = {
  "pane.rename": { backend: "tui", method: "pane.rename", write: true },
  "pane.close": { backend: "tui", method: "pane.close", write: true },
  "pane.split": { backend: "tui", method: "pane.split", write: true },
  "pane.move": { backend: "tui", method: "pane.move", write: true },
  "pane.swap": { backend: "tui", method: "pane.swap", write: true },
  "pane.zoom": { backend: "tui", method: "pane.zoom", write: true },
  "tab.rename": { backend: "tui", method: "tab.rename", write: true },
  "tab.move": { backend: "tui", method: "tab.move", write: true },
  "tab.close": { backend: "tui", method: "tab.close", write: true },
  "workspace.rename": { backend: "tui", method: "workspace.rename", write: true },
  "workspace.move": { backend: "tui", method: "workspace.move", write: true },
  "workspace.close": { backend: "tui", method: "workspace.close", write: true },
  "layout.split_ratio": { backend: "tui", method: "layout.set_split_ratio", write: true },
  "worktree.list": { backend: "tui", method: "worktree.list", write: false },
  "worktree.create": { backend: "tui", method: "worktree.create", write: true },
  // S6c: the hc core's own machine management, on the hc backend only. `machine.exec` is not
  // offered at all (the operator endpoint refuses it; a shell is a terminal, not a fleet edit).
  "machine.add": { backend: "hc", method: "machine.add", write: true },
  "machine.connect": { backend: "hc", method: "machine.connect", write: true },
  "machine.rename": { backend: "hc", method: "machine.rename", write: true },
  "machine.rm": { backend: "hc", method: "machine.rm", write: true },
  // Not a write, but gated as one: it reaches any path on the host (src/lib/protocol/hv.ts, F16).
  "file.read": { backend: "hc", method: "file.read", write: true },
  "templates.list": { backend: "hc", method: "templates.list", write: false },
  "terminal.put": { backend: "hc", method: "terminal.put", write: true },
  "file.write": { backend: "hc", method: "file.write", write: true },
  "file.edit": { backend: "hc", method: "file.edit", write: true },
  "agent.start": { backend: "tui", method: "agent.start", write: true },
};

export function backendOnline(host: Host, backend: Backend): boolean {
  return host.status === "online" && !!host.hello?.backends.some((item) => item.backend === backend && item.online);
}

/**
 * Whether the connected host can perform `op` now. A read needs only an online backend; a write
 * also needs `act` and `ready` (the caller passes `session.canAct`, which already covers both).
 * `runtime` names the backend the target belongs to, so an hc pane is never offered tab actions.
 */
export function opAvailable(host: Host, op: WorkbenchOp, canAct: boolean, runtime: Backend): "ok" | { reason: string } {
  const gate = WORKBENCH_OPS[op];
  if (runtime !== gate.backend) return { reason: gate.backend === "hc" ? HC_ONLY : TUI_ONLY };
  if (host.status !== "online") return { reason: "Not connected to a host." };
  if (!backendOnline(host, gate.backend)) return { reason: gate.backend === "hc" ? "herdr-core is not connected." : "The Herdr TUI session is not connected." };
  if (host.hello?.scope !== "act") return { reason: "This connection is read only." };
  if (gate.write && !canAct) return { reason: `Unavailable until the ${gate.backend === "hc" ? "herdr-core" : "Herdr TUI"} inventory is current.` };
  return "ok";
}

/** Ordered by default preference. A tab is not a valid target without a workspace. */
export function creationTargets(host: Host, workspaceCount: number): CreationTarget[] {
  const targets: CreationTarget[] = [];
  if (backendOnline(host, "hc")) targets.push("hc");
  if (backendOnline(host, "tui")) {
    if (workspaceCount > 0) targets.push("tui-tab");
    targets.push("tui-ws");
  }
  return targets;
}
