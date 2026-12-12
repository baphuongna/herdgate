"use client";

/* State and derived numbers of the Sketch-A Machines screen: sources, status filter, search, selected row, stat counts, and per-row actions. */
import { useMemo, useState } from "react";
import { toast } from "@/components/kit";
import { hostsConnected } from "@/lib/client/fleet-counts";
import { type HostSession, useHost } from "@/lib/client/hosts";
import { hostKey } from "@/lib/client/machines";
import { type MachineTableRow, machineTableRows, rowHealth } from "@/lib/client/machines-table";
import { useT } from "@/lib/i18n";
import { connectSaved, forgetSaved, retryHost, useMachineSources } from "@/ui/explorer/useMachineSources";
import { useGateRoster } from "@/ui/machines/useGateRoster";
import { rowName } from "./MachineRow.tsx";

export const MACHINE_FILTERS = ["all", "online", "offline"] as const;
export type MachineFilter = (typeof MACHINE_FILTERS)[number];

type Sources = ReturnType<typeof useMachineSources>;
type Roster = ReturnType<typeof useGateRoster>;

/** Counts for the summary strip / stat counters; a fleet node is not a host of its own. */
function machineStats(rows: readonly MachineTableRow[], roster: Roster) {
  const hostRows = rows.filter((row) => row.kind === "gate" || row.node.kind !== "fleet");
  const online = hostRows.filter((row) => rowHealth(row) === "online").length;
  return {
    total: hostRows.length,
    online,
    unreachable: hostRows.filter((row) => rowHealth(row) === "offline").length,
    saved: hostRows.filter((row) => row.kind === "node" && row.node.saved !== null).length,
    counted: hostsConnected(online, roster.checking ? null : hostRows.length),
  };
}

/** Connect, retry and forget for a row; a saved device that is gone says so in a toast. */
function useRowActions(sources: Sources) {
  const { t } = useT();
  const [forgetting, setForgetting] = useState<MachineTableRow | null>(null);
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
  return { forgetting, setForgetting, sessionOf, connect, retry, confirmForget };
}

function matchesFilter(row: MachineTableRow, filter: MachineFilter): boolean {
  if (filter === "all") return true;
  const health = rowHealth(row);
  if (filter === "online") return health === "online";
  return health === "offline" || health === "unknown";
}

export function useMachinesScreen() {
  const { t } = useT();
  const sources = useMachineSources();
  const activeHost = useHost();
  const roster = useGateRoster(sources.saved);
  const [filter, setFilter] = useState<MachineFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // The dialog is opened here, in the client screen: a server page cannot hand this screen a function.
  const [pairing, setPairing] = useState(false);
  const actions = useRowActions(sources);

  const rows = useMemo(() => machineTableRows(sources.nodes, sources.rows), [sources.nodes, sources.rows]);
  const needle = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesFilter(row, filter) &&
          (needle === "" || rowName(row, t).toLowerCase().includes(needle)),
      ),
    [rows, filter, needle, t],
  );
  const selectedRow = useMemo(() => {
    if (selectedKey !== null) {
      const hit = rows.find((row) => row.key === selectedKey);
      if (hit) return hit;
    }
    return shown[0] ?? rows[0] ?? null;
  }, [rows, shown, selectedKey]);
  const selectedHost = (selectedRow ? actions.sessionOf(selectedRow) : undefined) ?? activeHost;
  const failedGates = roster.probes.filter((probe) => !probe.ok);

  return {
    sources,
    activeHost,
    roster,
    filter,
    setFilter,
    query,
    setQuery,
    selectedKey,
    setSelectedKey,
    selectedRow,
    selectedHost,
    pairing,
    setPairing,
    rows,
    shown,
    failedGates,
    stats: machineStats(rows, roster),
    ...actions,
  };
}
