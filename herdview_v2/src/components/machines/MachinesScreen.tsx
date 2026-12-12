"use client";

/*
 * Sketch-A Machines screen (kit-first ticket 04, sketches/a-m.jpg):
 *   - Secondary top nav: `Machines · Activity · Settings` on the left, `+ Add machine` on the right.
 *   - Main column: summary line (`N machines · online · offline`) + `All / Online / Offline` filter + search +
 *     dense machines table (status dot, name + address, herdr version, panes, agents waiting, health, last seen;
 *     offline machines stay listed, dimmed, marked stale, with last seen when known).
 *     Below the table: herdr-core SSH fleet (`FleetSection`), Herdr SSH machines (`HerdrSection`), and
 *     remembered pairings (`PairingsSection`) so every existing action keeps working.
 *   - Right inspector panel (`MachineRightPanel`, 360px on desktop, stacked below on narrow screens):
 *     selected machine's copyable address, health per source with p50/p95 bars + Check again, spaces with
 *     pane/waiting counts, paired devices + `Pair a device`, Rename, and Remove (asks twice).
 *
 * Data herdview does not have: per-row 1h latency sparkline history (adapter only exposes current window p50/p95
 * per source, shown in the right panel — never invented in the table).
 */
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { SecondaryTopNav } from "@/components/shell/SecondaryTopNav";
import { useSession } from "@/lib/client/hosts";
import { type MessageKey, useT } from "@/lib/i18n";
import { Icon, PlusSignIcon } from "@/screens/app-shell";
import { useHcMachines } from "@/ui/machines/useHcMachines";
import { opAvailable } from "@/ui/workbench/availability";
import { ConnectionDialog } from "./ConnectionDialog.tsx";
import { FleetSection } from "./FleetSection.tsx";
import { HerdrSection } from "./HerdrSection.tsx";
import { MachineDialog, type MachineDialogRequest } from "./MachineDialog.tsx";
import { MachineRightPanel } from "./MachineRightPanel.tsx";
import { MachineRow, rowName } from "./MachineRow.tsx";
import { PairingsSection } from "./PairingsSection.tsx";
import { MACHINE_FILTERS, type MachineFilter, useMachinesScreen } from "./useMachinesScreen.ts";

const SKELETON_ROWS = 3;
const SKELETON_ROW_HEIGHT = 48;
const SKELETON_ROW_RADIUS = 8;

type Screen = ReturnType<typeof useMachinesScreen>;

function SummaryLine({ stats }: { readonly stats: Screen["stats"] }) {
  const { t } = useT();
  const { counted } = stats;
  const connectedValue = counted.known === null ? `${counted.online} · ${t("fleet.unconfirmed")}` : `${counted.online}/${counted.known}`;
  return (
    <div
      data-testid={TESTID.machines.stats}
      aria-label={t("machines.status")}
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-(length:--aui-text-13) text-(--aui-text)"
    >
      <div data-testid={TESTID.machines.statConnected} className="inline-flex items-baseline gap-1">
        <strong className="font-semibold text-(--aui-ink) tabular-nums">{connectedValue}</strong>
        <span>{t("machines.stat.connected").toLowerCase()}</span>
      </div>
      <span aria-hidden="true">·</span>
      <div data-testid={TESTID.machines.statSaved} className="inline-flex items-baseline gap-1">
        <strong className="font-semibold text-(--aui-ink) tabular-nums">{stats.saved}</strong>
        <span>{t("machines.stat.saved").toLowerCase()}</span>
      </div>
      <span aria-hidden="true">·</span>
      <div data-testid={TESTID.machines.statUnreachable} className="inline-flex items-baseline gap-1">
        <strong className="font-semibold text-(--aui-ink) tabular-nums">{stats.unreachable}</strong>
        <span>{t("machines.stat.unreachable").toLowerCase()}</span>
      </div>
    </div>
  );
}

function MachinesTableCard({ screen, onPair }: { readonly screen: Screen; readonly onPair: () => void }) {
  const { t } = useT();
  const { roster, rows, shown, selectedRow } = screen;
  if (roster.checking && rows.length === 0) {
    return (
      <Loading label={t("machines.loadingAria")} className="flex flex-col gap-2">
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <Skeleton key={i} height={SKELETON_ROW_HEIGHT} radius={SKELETON_ROW_RADIUS} />
        ))}
      </Loading>
    );
  }
  if (shown.length === 0) {
    return (
      <div data-testid={TESTID.machines.empty} className="rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface) p-6">
        <EmptyState
          title={t("machines.empty")}
          action={<Button variant="secondary" onClick={onPair}>{t("machines.pairHost")}</Button>}
        />
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface)">
      {/* Column header matching sketches/a-m.jpg */}
      <div className="hidden items-center gap-3 border-b border-(--aui-border) px-3.5 py-2 text-(length:--aui-text-11) font-medium text-(--aui-text) sm:flex">
        <span className="min-w-[180px] flex-1">{t("machines.table.colMachine")}</span>
        <span className="hidden w-24 shrink-0 xl:inline">{t("machines.table.colVersion")}</span>
        <span className="w-18 shrink-0">{t("machines.table.colPanes")}</span>
        <span className="w-24 shrink-0">{t("machines.table.colAgents")}</span>
        <span className="w-20 shrink-0">{t("machines.table.colState")}</span>
        <span className="hidden w-24 shrink-0 text-right md:inline">{t("machines.table.colLastSeen")}</span>
      </div>
      <ul data-testid={TESTID.machines.table} aria-label={t("machines.tableAria")} className="flex flex-col">
        {shown.map((row) => (
          <MachineRow
            key={row.key}
            row={row}
            live={screen.sessionOf(row)}
            selected={selectedRow?.key === row.key}
            onSelect={(picked) => screen.setSelectedKey(picked.key)}
            onRetry={screen.retry}
            onConnect={screen.connect}
            onForget={screen.setForgetting}
          />
        ))}
      </ul>
    </div>
  );
}

export function MachinesScreen() {
  const { t } = useT();
  const screen = useMachinesScreen();
  const state = useSession();
  const { activeHost, sources, forgetting, selectedRow, selectedHost } = screen;
  const hcFleet = useHcMachines(activeHost, state);
  const [panelDialog, setPanelDialog] = useState<MachineDialogRequest | null>(null);
  const gate = opAvailable(state, "machine.add", activeHost.canAct, "hc");
  const canWriteFleet = gate === "ok";

  const onPair = (): void => screen.setPairing(true);
  const onAddMachine = (): void => {
    if (canWriteFleet) setPanelDialog({ mode: "add" });
    else onPair();
  };

  // Match the selected row to an hc fleet entry when applicable (so Rename/Remove in the right panel work directly).
  const selectedFleetMatch =
    selectedRow?.kind === "node" && selectedRow.node.fleetName
      ? hcFleet.machines.find((m) => m.name === selectedRow.node.fleetName) ?? null
      : null;

  const selectedHostName = selectedHost.name || sources.active.where;

  const topRight = (
    <Button
      size="sm"
      variant="secondary"
      icon={<Icon icon={PlusSignIcon} size={14} />}
      data-testid={TESTID.machines.addMachine}
      onClick={onAddMachine}
    >
      {t("machines.addMachine")}
    </Button>
  );

  return (
    <div data-testid={TESTID.machines.screen} className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <SecondaryTopNav current="machines" right={topRight} />

      <div className="flex min-h-0 w-full flex-1 flex-col overflow-x-hidden overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Main table + fleet sections */}
        <main className="flex min-w-0 flex-1 flex-col gap-5 px-4 py-5 md:px-6 lg:overflow-y-auto">
          <h1 className="sr-only">{t("view.machines")}</h1>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SummaryLine stats={screen.stats} />
            <div data-testid={TESTID.machines.filter}>
              <SegmentedControl<MachineFilter>
                aria-label={t("machines.filterLabel")}
                size="sm"
                options={MACHINE_FILTERS.map((value) => ({
                  value,
                  label: t(`machines.filter.${value}` as MessageKey),
                }))}
                value={screen.filter}
                onChange={screen.setFilter}
              />
            </div>
          </div>

          {screen.failedGates.map((probe) => !probe.ok && (
            <p key={probe.gate} role="alert" data-testid={TESTID.machines.gateError} className="rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 text-(length:--aui-text-13)">
              {t("machines.gate.probeFailed", { gate: probe.gate, error: probe.error })}
            </p>
          ))}

          <TextField
            data-testid={TESTID.machines.search}
            type="search"
            size="sm"
            aria-label={t("machines.pairs.search")}
            placeholder={t("machines.pairs.search")}
            value={screen.query}
            onChange={(event) => screen.setQuery(event.target.value)}
            clearable
            onClear={() => screen.setQuery("")}
          />

          <MachinesTableCard screen={screen} onPair={onPair} />

          <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("machines.table.offlineFootnote")}</p>

          <PairingsSection />
          <FleetSection />
          <HerdrSection />
        </main>

        {/* Sketch-A right inspector panel */}
        <MachineRightPanel
          selectedRow={selectedRow}
          selectedHost={selectedHost}
          selectedHostName={selectedHostName}
          savedDevices={sources.saved}
          fleetMatch={selectedFleetMatch}
          canWriteFleet={canWriteFleet}
          onPair={onPair}
          onConnect={screen.connect}
          onRetry={screen.retry}
          onForget={screen.setForgetting}
          onFleetRequest={setPanelDialog}
        />
      </div>

      <ConnectionDialog open={screen.pairing} onOpenChange={screen.setPairing} />
      <MachineDialog
        host={activeHost}
        request={panelDialog}
        onClose={() => setPanelDialog(null)}
        onDone={hcFleet.reload}
      />
      <ConfirmGate
        open={forgetting !== null}
        onOpenChange={(open) => { if (!open) screen.setForgetting(null); }}
        title={t("explorer4.detail.forgetTitle", { name: forgetting ? rowName(forgetting, t) : "" })}
        description={t("explorer4.detail.forgetBody")}
        confirmLabel={t("explorer4.detail.forget")}
        danger
        onConfirm={screen.confirmForget}
      />
    </div>
  );
}
