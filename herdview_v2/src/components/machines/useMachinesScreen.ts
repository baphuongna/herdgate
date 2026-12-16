"use client";

/*
 * Unified state for the Sketch-A Machines screen (kit-first ticket 04, sketches/a-m.jpg):
 * folds hosts (local + Cloud Gate + saved), herdr-core SSH machines (`machine.list`), and
 * Herdr TUI saved SSH machines (`server.machines`) into ONE table with status filter
 * (`All / Online / Offline`), source filter (`All / Hosts / herdr-core / SSH`), search,
 * and shared right-panel selection.
 */
import { useMemo, useState } from "react";
import { toast } from "@/components/kit";
import { hostsConnected } from "@/lib/client/fleet-counts";
import { type HostSession, useHost, useSession } from "@/lib/client/hosts";
import { herdrMachineState } from "@/lib/client/machine-directories";
import { hostKey } from "@/lib/client/machines";
import { type MachineSort, type MachineTableRow, machineTableRows, rowHealth, sortMachineRows } from "@/lib/client/machines-table";
import { machineStateWord, parseMachine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";
import type { HerdrMachine } from "@/lib/protocol/herdr-machines";
import { connectSaved, forgetSaved, retryHost, useMachineSources } from "@/ui/explorer/useMachineSources";
import { useGateRoster } from "@/ui/machines/useGateRoster";
import { useHcMachines } from "@/ui/machines/useHcMachines";
import { opAvailable } from "@/ui/workbench/availability";
import { rowName } from "./MachineRow.tsx";
import { useHerdrMachines } from "./useHerdrMachines.ts";

export const MACHINE_FILTERS = ["all", "online", "offline"] as const;
export type MachineFilter = (typeof MACHINE_FILTERS)[number];

export const MACHINE_SOURCES = ["all", "hosts", "hc", "ssh"] as const;
export type MachineSourceFilter = (typeof MACHINE_SOURCES)[number];

/** One entry in the unified Machines table (host, herdr-core SSH machine, or Herdr TUI SSH machine). */
export type UnifiedMachineItem =
  | { readonly kind: "host"; readonly key: string; readonly row: MachineTableRow }
  | { readonly kind: "hc"; readonly key: string; readonly machine: HcMachineView; readonly panes: number | null }
  | { readonly kind: "ssh"; readonly key: string; readonly machine: HerdrMachine };

type Sources = ReturnType<typeof useMachineSources>;
type Roster = ReturnType<typeof useGateRoster>;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function hostMatchesStatus(row: MachineTableRow, filter: MachineFilter): boolean {
  if (filter === "all") return true;
  const health = rowHealth(row);
  return filter === "online" ? health === "online" : health === "offline" || health === "unknown";
}

function hcMatchesStatus(machine: HcMachineView, filter: MachineFilter): boolean {
  if (filter === "all") return true;
  const online = machine.state === "connected";
  return filter === "online" ? online : !online;
}

function sshMatchesStatus(machine: HerdrMachine, filter: MachineFilter): boolean {
  if (filter === "all") return true;
  const online = herdrMachineState(machine) === "reachable";
  return filter === "online" ? online : !online;
}

function itemOnline(item: UnifiedMachineItem): boolean {
  if (item.kind === "host") return rowHealth(item.row) === "online";
  if (item.kind === "hc") return item.machine.state === "connected";
  return herdrMachineState(item.machine) === "reachable";
}

function itemOffline(item: UnifiedMachineItem): boolean {
  if (item.kind === "host") return rowHealth(item.row) === "offline";
  if (item.kind === "hc") return item.machine.state === "unreachable";
  return !itemOnline(item);
}

/** Counts for the summary line; keeps host-level connected/saved/unreachable breakdown alongside unified totals. */
function machineStats(hostRows: readonly MachineTableRow[], allItems: readonly UnifiedMachineItem[], roster: Roster) {
  const pureHosts = hostRows.filter((row) => row.kind === "gate" || row.node.kind !== "fleet");
  const hostsOnline = pureHosts.filter((row) => rowHealth(row) === "online").length;
  return {
    total: allItems.length,
    online: allItems.filter(itemOnline).length,
    offline: allItems.filter((item) => !itemOnline(item)).length,
    unreachable: allItems.filter(itemOffline).length,
    saved: pureHosts.filter((row) => row.kind === "node" && row.node.saved !== null).length,
    counted: hostsConnected(hostsOnline, roster.checking ? null : pureHosts.length),
  };
}

function useRowActions(sources: Sources, activeHost: HostSession, reloadHc: () => void) {
  const { t } = useT();
  const [forgetting, setForgetting] = useState<MachineTableRow | null>(null);
  const [hcAnswer, setHcAnswer] = useState<string | null>(null);

  const sessionOf = (row: MachineTableRow): HostSession | undefined =>
    row.kind === "node" ? sources.hosts.find((item) => item.host.id === row.node.hostId)?.host : undefined;
  const deviceGone = (): void => { toast({ tone: "danger", message: t("machines.deviceGone") }); };

  const connect = (row: MachineTableRow): void => {
    if (row.kind !== "node" || !row.node.saved) return;
    if (connectSaved(row.node.saved) === "gone") deviceGone();
  };
  const retry = (row: MachineTableRow): void => {
    const host = sessionOf(row);
    if (host && retryHost(host) === "gone") deviceGone();
  };
  const confirmForget = (): void => {
    if (forgetting?.kind !== "node" || !forgetting.node.saved) return;
    forgetSaved(forgetting.node.saved, hostKey(forgetting.node.saved));
    setForgetting(null);
  };
  const connectHcNow = async (machine: HcMachineView): Promise<void> => {
    setHcAnswer(null);
    try {
      const view = parseMachine(await activeHost.connectMachine(machine.name));
      setHcAnswer(view ? `${machine.name}: ${machineStateWord(view.state)}${view.why ? ` — ${view.why}` : ""}` : machine.name);
      reloadHc();
    } catch (failure) {
      setHcAnswer(t("machines.dialError", { name: machine.name, error: messageOf(failure) }));
    }
  };

  return { forgetting, setForgetting, sessionOf, connect, retry, confirmForget, hcAnswer, connectHcNow };
}

export function useMachinesScreen() {
  const { t } = useT();
  const sources = useMachineSources();
  const activeHost = useHost();
  const state = useSession();
  const roster = useGateRoster(sources.saved);
  const hcFleet = useHcMachines(activeHost, state);
  const herdr = useHerdrMachines(activeHost, state);

  const [filter, setFilter] = useState<MachineFilter>("all");
  const [sort, setSort] = useState<MachineSort>("source");
  const [sourceFilter, setSourceFilter] = useState<MachineSourceFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [pairing, setPairing] = useState(false);

  const actions = useRowActions(sources, activeHost, hcFleet.reload);

  const hcOnline = state.status === "online" && state.hello?.backends.some((b) => b.backend === "hc" && b.online) === true;
  const gate = opAvailable(state, "machine.add", activeHost.canAct, "hc");
  const canWriteFleet = gate === "ok";
  const fleetGateReason = gate === "ok" ? undefined : gate.reason;

  const rawHostRows = useMemo(() => machineTableRows(sources.nodes, sources.rows), [sources.nodes, sources.rows]);

  // Pane counts from fleet nodes, so folded hc rows show pane count when known without duplicating rows.
  const fleetPanesByName = useMemo(() => {
    const map = new Map<string, number>();
    for (const node of sources.nodes) {
      if (node.kind === "fleet" && node.fleetName) map.set(node.fleetName, node.summary.panes);
    }
    return map;
  }, [sources.nodes]);

  const hcNameSet = useMemo(() => new Set(hcFleet.machines.map((m) => m.name)), [hcFleet.machines]);

  const allItems = useMemo<UnifiedMachineItem[]>(() => {
    const items: UnifiedMachineItem[] = [];
    for (const row of rawHostRows) {
      // Avoid duplicate row when an hc fleet node is already represented by hcFleet.machines.
      if (row.kind === "node" && row.node.kind === "fleet" && row.node.fleetName && hcNameSet.has(row.node.fleetName)) continue;
      items.push({ kind: "host", key: `host:${row.key}`, row });
    }
    for (const machine of hcFleet.machines) {
      items.push({
        kind: "hc",
        key: `hc:${machine.id || machine.name}`,
        machine,
        panes: fleetPanesByName.get(machine.name) ?? null,
      });
    }
    for (const machine of herdr.machines) {
      items.push({ kind: "ssh", key: `ssh:${machine.id}`, machine });
    }
    return items;
  }, [rawHostRows, hcFleet.machines, herdr.machines, hcNameSet, fleetPanesByName]);

  const hasMultipleSources = useMemo(() => {
    const kinds = new Set(allItems.map((item) => item.kind));
    return kinds.size > 1;
  }, [allItems]);

  const needle = query.trim().toLowerCase();
  const shownItems = useMemo(() => {
    return allItems.filter((item) => {
      if (sourceFilter === "hosts" && item.kind !== "host") return false;
      if (sourceFilter === "hc" && item.kind !== "hc") return false;
      if (sourceFilter === "ssh" && item.kind !== "ssh") return false;
      if (item.kind === "host") {
        if (!hostMatchesStatus(item.row, filter)) return false;
        if (needle === "") return true;
        const hay = `${rowName(item.row, t)} ${item.row.kind === "node" ? item.row.node.address ?? "" : item.row.host.detail}`.toLowerCase();
        return hay.includes(needle);
      }
      if (item.kind === "hc") {
        if (!hcMatchesStatus(item.machine, filter)) return false;
        if (needle === "") return true;
        const hay = `${item.machine.name} ${item.machine.target} ${item.machine.host ?? ""}`.toLowerCase();
        return hay.includes(needle);
      }
      if (!sshMatchesStatus(item.machine, filter)) return false;
      if (needle === "") return true;
      const hay = `${item.machine.label} ${item.machine.target} ${item.machine.error ?? ""}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [allItems, filter, sourceFilter, needle, t]);

  // `source` keeps today's order (hosts, then fleet machines, then SSH); the menu offers name and state.
  const sortedItems = useMemo(
    () => sortMachineRows(shownItems, sort, (item) => (item.kind === "host" ? rowName(item.row, t) : item.kind === "hc" ? item.machine.name : item.machine.label), itemOnline),
    [shownItems, sort, t],
  );

  const selectedItem = useMemo<UnifiedMachineItem | null>(() => {
    if (selectedKey !== null) {
      const hit = allItems.find((item) => item.key === selectedKey);
      if (hit) return hit;
    }
    return shownItems[0] ?? allItems[0] ?? null;
  }, [allItems, shownItems, selectedKey]);

  const selectedHost = (selectedItem?.kind === "host" ? actions.sessionOf(selectedItem.row) : undefined) ?? activeHost;
  const failedGates = roster.probes.filter((probe) => !probe.ok);

  const reloadAll = (): void => {
    if (hcOnline) hcFleet.reload();
    if (herdr.tuiOnline) herdr.reload();
  };

  return {
    sources,
    activeHost,
    roster,
    hcFleet,
    herdr,
    hcOnline,
    canWriteFleet,
    fleetGateReason,
    filter,
    setFilter,
    sourceFilter,
    setSourceFilter,
    hasMultipleSources,
    query,
    setQuery,
    sort,
    setSort,
    selectedKey,
    setSelectedKey,
    selectedItem,
    selectedHost,
    pairing,
    setPairing,
    allItems,
    shownItems: sortedItems,
    failedGates,
    reloadAll,
    stats: machineStats(rawHostRows, allItems, roster),
    ...actions,
  };
}
