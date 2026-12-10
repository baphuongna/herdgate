"use client";

/*
 * Machines: the list screen (ticket 06, jobs 1, 3-remove, 7-10, 11).
 * Layout borrowed from the base's `agent-fleet` + `data-table` screens (T3, read not imported): a header, a row of stat
 * cards, then one dense list that collapses to stacked rows at phone width. Kept: the stat-then-list order and the
 * quiet row density. Dropped: the demo data, the per-row sparklines (a host has no history we can honestly draw).
 * Built from T2: base stat-card, text-field, badge, button, empty-state, skeleton; kit ConfirmGate.
 * D14: the data is client-side. Before the first snapshot the list is a skeleton; a host with only a cache is drawn
 * "Offline", dimmed, with when it was last seen; nothing from a cache is ever "Online".
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { StatCard } from "@tavrix/components/stat-card";
import { TextField } from "@tavrix/components/text-field";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, MACHINE_LOOK, toast } from "@/components/kit";
import { hostsConnected } from "@/lib/client/fleet-counts";
import { type HostHealth, hostKey } from "@/lib/client/machines";
import { type MachineTableRow, machineTableRows, rowHealth } from "@/lib/client/machines-table";
import { type MessageKey, useT } from "@/lib/i18n";
import { type HostSession, useHost } from "@/lib/client/hosts";
import { lastSeenLine, machineShortLabel, STATE_WORD } from "@/ui/explorer/labels";
import { connectSaved, disconnectHost, forgetSaved, retryHost, useMachineSources } from "@/ui/explorer/useMachineSources";
import { ConnectionDialog } from "./ConnectionDialog.tsx";
import { FleetSection } from "./FleetSection.tsx";
import { HealthSection } from "./HealthSection.tsx";
import { PairingsSection } from "./PairingsSection.tsx";
import { HerdrSection } from "./HerdrSection.tsx";
import { useGateRoster } from "@/ui/machines/useGateRoster";

const HEALTH_WORD: Record<HostHealth, MessageKey> = {
  online: "machines.health.online",
  offline: "machines.health.offline",
  checking: "machines.health.checking",
  unknown: "explorer4.state.saved",
};

const SKELETON_ROWS = 3;

/** The base StatCard fills missing props with demo data (a sparkline, "up 16.5%"): NaN says there is no change, an empty chart replaces the sparkline and its slot is hidden. */
function Stat({ label, value }: { label: string; value: number | string }) {
  return <StatCard label={label} value={value} change={Number.NaN} changeLabel="" chart={<span />} className="[&_.ui-statc__chart]:hidden" />;
}

/** Every row a person can act on is a node; a Gate-only host is shown, never opened from here. */
function rowName(row: MachineTableRow, t: ReturnType<typeof useT>["t"]): string {
  return row.kind === "gate" ? row.host.label : machineShortLabel(row.node, t);
}

export function MachinesScreen() {
  const { t } = useT();
  const sources = useMachineSources();
  const activeHost = useHost();
  const roster = useGateRoster(sources.saved);
  const [query, setQuery] = useState("");
  const [forgetting, setForgetting] = useState<MachineTableRow | null>(null);
  // The dialog is opened here, in the client screen: a server page cannot hand this screen a function.
  const [pairing, setPairing] = useState(false);
  const onPair = (): void => setPairing(true);

  const rows = useMemo(() => machineTableRows(sources.nodes, sources.rows), [sources.nodes, sources.rows]);
  const needle = query.trim().toLowerCase();
  const shown = needle ? rows.filter((row) => rowName(row, t).toLowerCase().includes(needle)) : rows;
  const hostRows = rows.filter((row) => row.kind === "gate" || row.node.kind !== "fleet");
  const online = hostRows.filter((row) => rowHealth(row) === "online").length;
  const unreachable = hostRows.filter((row) => rowHealth(row) === "offline").length;
  const saved = hostRows.filter((row) => row.kind === "node" && row.node.saved !== null).length;
  const failedGates = roster.probes.filter((probe) => !probe.ok);
  const counted = hostsConnected(online, roster.checking ? null : hostRows.length);
  const sessionOf = (row: MachineTableRow): HostSession | undefined =>
    row.kind === "node" ? sources.hosts.find((item) => item.host.id === row.node.hostId)?.host : undefined;

  const connect = (row: MachineTableRow): void => {
    if (row.kind !== "node" || !row.node.saved) return;
    if (connectSaved(row.node.saved) === "gone") toast({ tone: "danger", message: t("machines.deviceGone") });
  };
  const retry = (row: MachineTableRow): void => {
    const host = sessionOf(row);
    if (host && retryHost(host) === "gone") toast({ tone: "danger", message: t("machines.deviceGone") });
  };
  const confirmForget = (): void => {
    if (forgetting?.kind !== "node" || !forgetting.node.saved) return;
    forgetSaved(forgetting.node.saved, hostKey(forgetting.node.saved));
    setForgetting(null);
  };

  return (
    <main data-testid={TESTID.machines.screen} className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{t("view.machines")}</h1>
          <p className="text-sm opacity-70">{t("machines.desc")}</p>
        </div>
        <Button data-testid={TESTID.machines.pair} variant="primary" onClick={onPair}>{t("machines.pairHost")}</Button>
      </header>

      <section data-testid={TESTID.machines.stats} aria-label={t("machines.status")} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div data-testid={TESTID.machines.statConnected}>
          <Stat label={t("machines.stat.connected")} value={counted.known === null ? `${counted.online} · ${t("fleet.unconfirmed")}` : `${counted.online}/${counted.known}`} />
        </div>
        <div data-testid={TESTID.machines.statSaved}><Stat label={t("machines.stat.saved")} value={saved} /></div>
        <div data-testid={TESTID.machines.statUnreachable}><Stat label={t("machines.stat.unreachable")} value={unreachable} /></div>
      </section>

      {failedGates.map((probe) => !probe.ok && (
        <p key={probe.gate} role="alert" data-testid={TESTID.machines.gateError} className="rounded-md border border-[var(--aui-border)] p-3 text-sm">
          {t("machines.gate.probeFailed", { gate: probe.gate, error: probe.error })}
        </p>
      ))}

      <TextField data-testid={TESTID.machines.search} type="search" aria-label={t("machines.pairs.search")} placeholder={t("machines.pairs.search")} value={query} onChange={(event) => setQuery(event.target.value)} clearable onClear={() => setQuery("")} />

      {roster.checking && rows.length === 0 ? (
        <Loading label={t("machines.loadingAria")} className="flex flex-col gap-2">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => <Skeleton key={i} height={48} radius={8} />)}
        </Loading>
      ) : shown.length === 0 ? (
        <div data-testid={TESTID.machines.empty}>
          <EmptyState title={t("machines.empty")} action={<Button variant="secondary" onClick={onPair}>{t("machines.pairHost")}</Button>} />
        </div>
      ) : (
        <ul data-testid={TESTID.machines.table} aria-label={t("machines.tableAria")} className="flex flex-col gap-2">
          {shown.map((row) => {
            const health = rowHealth(row);
            const node = row.kind === "node" ? row.node : null;
            const look = node ? MACHINE_LOOK[node.state] : { tone: "neutral" as const, live: false };
            const live = sessionOf(row);
            const cachedOnly = node?.lastKnown === true;
            return (
              <li
                key={row.key}
                data-testid={TESTID.machines.row}
                data-key={row.key}
                data-kind={node?.kind ?? "gate"}
                data-health={health}
                className={`flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3 ${cachedOnly ? "opacity-70" : ""}`}
              >
                <div className="min-w-0 flex-1">
                  <h2 data-testid={TESTID.machines.rowName} className="truncate text-base font-medium">
                    {node ? <Link href={`/machines/${encodeURIComponent(node.id)}`} className="underline-offset-2 hover:underline" aria-label={t("explorer4.detail.openDetail", { name: rowName(row, t) })}>{rowName(row, t)}</Link> : rowName(row, t)}
                  </h2>
                  <p data-testid={TESTID.machines.rowLine} className="truncate text-sm opacity-70">
                    {node ? (cachedOnly ? `${t("machines.cached")} · ${lastSeenLine(node, t)}` : node.address ?? t(STATE_WORD[node.state])) : t("machines.gate.notPaired")}
                  </p>
                </div>
                <Badge data-testid={TESTID.machines.rowHealth} tone={look.tone} live={look.live} dot>{t(HEALTH_WORD[health])}</Badge>
                <div className="flex gap-2">
                  {live && node?.state === "offline" && <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowRetry} onClick={() => retry(row)}>{t("machines.checkAgain")}</Button>}
                  {live && node?.state === "online" && <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowDisconnect} onClick={() => disconnectHost(live)}>{t("explorer4.disconnect")}</Button>}
                  {node?.saved && !live && <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowConnect} onClick={() => connect(row)}>{t("explorer4.connect")}</Button>}
                  {node?.saved && <Button size="sm" variant="ghost" data-testid={TESTID.machines.rowForget} onClick={() => setForgetting(row)}>{t("explorer4.detail.forget")}</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <PairingsSection />
      <HealthSection host={activeHost} hostName={activeHost.name || sources.active.where} />
      <FleetSection />
      <HerdrSection />

      <ConnectionDialog open={pairing} onOpenChange={setPairing} />
      <ConfirmGate
        open={forgetting !== null}
        onOpenChange={(open) => { if (!open) setForgetting(null); }}
        title={t("explorer4.detail.forgetTitle", { name: forgetting ? rowName(forgetting, t) : "" })}
        description={t("explorer4.detail.forgetBody")}
        confirmLabel={t("explorer4.detail.forget")}
        danger
        onConfirm={confirmForget}
      />
    </main>
  );
}
