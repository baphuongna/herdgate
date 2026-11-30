import type { MachineSummary, Terminal } from "../model.ts";
import type { Backend } from "../protocol/hv.ts";
import type { SessionState } from "./session.ts";

type Inventory = Pick<SessionState, "machines" | "terminals" | "inventory">;
export type Reachability = "Online" | "Offline" | "Unverified";
export interface RosterGroup {
  key: string;
  label: string;
  backend: Backend;
  source: string;
  reachability: Reachability;
  terminals: Terminal[];
}

function reportedState(machine: MachineSummary): Reachability {
  switch (machine.state) {
    case "connected": return "Online";
    case "disconnected":
    case "offline": return "Offline";
    default: return "Unverified";
  }
}

/** One view of the active host; never join sources by a display name or infer a physical TUI host. */
export function buildRoster(state: Inventory) {
  const machines = new Map<string, RosterGroup>();
  const groups = new Map<string, RosterGroup>();
  const knownTargets = { local: "Local", ssh: "SSH" } as const;
  // `revalidating` shows the rows of the last confirmed snapshot, so its reported reachability still applies.
  const confirmed = (backend: Backend): boolean => state.inventory[backend] === "current" || state.inventory[backend] === "revalidating";
  for (const machine of state.machines) {
    const previous = machines.get(machine.id);
    if (previous) {
      previous.reachability = "Unverified";
      continue;
    }
    const key = `hc:machine:${machine.id}`;
    const target = machine.target === "local" || machine.target === "ssh" ? knownTargets[machine.target] : "Target unverified";
    const group: RosterGroup = { key, label: machine.name || machine.id, backend: "hc", source: `${target} · ${machine.id}`,
      reachability: confirmed("hc") ? reportedState(machine) : "Unverified", terminals: [] };
    machines.set(machine.id, group);
    groups.set(key, group);
  }
  const sourceGroup = (backend: Backend): RosterGroup => {
    const key = `${backend}:source`;
    const existing = groups.get(key);
    if (existing) return existing;
    const freshness = state.inventory[backend];
    const group: RosterGroup = { key, backend, label: backend === "tui" ? "Herdr session" : "herdr-core source",
      source: backend === "tui" ? "Backend · physical host not reported" : "Backend · no machine reference",
      reachability: confirmed(backend) ? "Online" : freshness === "offline" ? "Offline" : "Unverified", terminals: [] };
    groups.set(key, group);
    return group;
  };
  if (state.inventory.tui !== "unavailable") sourceGroup("tui");
  if (state.inventory.hc !== "unavailable" && machines.size === 0) sourceGroup("hc");
  const openableKeys = new Set<string>();
  const waitingKeys = new Set<string>();
  /** Blocked in the last confirmed snapshot while that source is being re-checked: shown, never opened. */
  const recheckingKeys = new Set<string>();
  const seen = new Set<string>();
  for (const terminal of state.terminals) {
    // The host has no such source: nothing it once listed belongs in this view.
    if (!terminal.id || state.inventory[terminal.backend] === "unavailable" || seen.has(terminal.key)) continue;
    seen.add(terminal.key);
    let group = terminal.backend === "hc" && terminal.machineId ? machines.get(terminal.machineId) : sourceGroup(terminal.backend);
    if (!group) {
      const key = `hc:unverified:${terminal.machineId}`;
      group = groups.get(key) ?? { key, label: terminal.machineId!, backend: "hc", source: "Machine reference only", reachability: "Unverified", terminals: [] };
      groups.set(key, group);
    }
    group.terminals.push(terminal);
    if (state.inventory[terminal.backend] !== "current" || group.reachability === "Offline") {
      if (state.inventory[terminal.backend] === "revalidating" && group.reachability !== "Offline" && terminal.status?.state === "blocked") recheckingKeys.add(terminal.key);
      continue;
    }
    openableKeys.add(terminal.key);
    if (terminal.status?.state === "blocked") waitingKeys.add(terminal.key);
  }
  return { groups: [...groups.values()], openableKeys, waitingKeys, recheckingKeys };
}