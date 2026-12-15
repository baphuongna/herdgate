"use client";

/*
 * Sketch-A Machines screen (kit-first ticket 04, sketches/a-m.jpg):
 *   - Secondary top nav: `Machines · Activity · Settings` on the left, `+ Add machine` on the right.
 *   - Main column: summary line + `All / Online / Offline` filter, compact search (+ source filter when
 *     multiple sources exist + Refresh), and ONE unified machines table holding hosts (local / Cloud Gate /
 *     saved), herdr-core SSH machines, and Herdr TUI saved SSH machines — NO old-style sections underneath.
 *   - Right inspector panel (`MachineRightPanel`, 360px on desktop, stacked below on narrow screens):
 *     copyable address, one-line-per-source health bars (details behind click disclosure), pluralized spaces,
 *     paired devices (with search, connect, forget, and Pair a device), and machine actions.
 *
 * Data herdview does not have: per-row 1h latency sparkline history (adapter exposes current window p50/p95
 * per source, shown in the right panel — never invented in the table).
 */
import { Button } from "@tavrix/components/button";
import { DropdownMenu } from "@tavrix/components/dropdown-menu";
import { EmptyState } from "@tavrix/components/empty-state";
import { IconButton } from "@tavrix/components/icon-button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, PageFrame } from "@/components/kit";
import { PhoneDrawerButton, PhoneMoreMenu } from "@/components/shell/PhoneNavChrome";
import { SecondaryTopNav } from "@/components/shell/SecondaryTopNav";
import { usePhone } from "@/lib/client/use-phone";
import { type MessageKey, useT } from "@/lib/i18n";
import { ArrowDown01Icon, Icon, PlusSignIcon } from "@/screens/app-shell";
import { ConnectionDialog } from "./ConnectionDialog.tsx";
import { MachineDialog, type MachineDialogRequest } from "./MachineDialog.tsx";
import { MachineRightPanel } from "./MachineRightPanel.tsx";
import { HcMachineRow, HerdrSshRow, MachineRow, rowName } from "./MachineRow.tsx";
import { MACHINE_SORTS } from "@/lib/client/machines-table";
import {
  MACHINE_FILTERS,
  MACHINE_SOURCES,
  type MachineFilter,
  type MachineSourceFilter,
  useMachinesScreen,
} from "./useMachinesScreen.ts";

const SKELETON_ROWS = 3;
const SKELETON_ROW_HEIGHT = 48;
const SKELETON_ROW_RADIUS = 8;

type Screen = ReturnType<typeof useMachinesScreen>;

function SummaryLine({ stats }: { readonly stats: Screen["stats"] }) {
  const { t } = useT();
  const totalWord = t(stats.total === 1 ? "machines.summary.one" : "machines.summary.other", { n: stats.total });
  return (
    <div
      data-testid={TESTID.machines.stats}
      aria-label={t("machines.status")}
      className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-(length:--aui-text-13) text-(--aui-text)"
    >
      <span className="text-(length:--aui-text-15) font-semibold text-(--aui-ink) tabular-nums">{totalWord}</span>
      <span aria-hidden="true">·</span>
      <div data-testid={TESTID.machines.statConnected} className="inline-flex items-baseline gap-1">
        <strong className="font-medium text-(--aui-ink) tabular-nums">{stats.online}</strong>
        <span>{t("machines.filter.online").toLowerCase()}</span>
      </div>
      <span aria-hidden="true">·</span>
      <div data-testid={TESTID.machines.statSaved} className="inline-flex items-baseline gap-1">
        <strong className="font-medium text-(--aui-ink) tabular-nums">{stats.saved}</strong>
        <span>{t("machines.stat.saved").toLowerCase()}</span>
      </div>
      <span aria-hidden="true">·</span>
      <div data-testid={TESTID.machines.statUnreachable} className="inline-flex items-baseline gap-1">
        <strong className="font-medium text-(--aui-ink) tabular-nums">{stats.offline}</strong>
        <span>{t("machines.filter.offline").toLowerCase()}</span>
      </div>
    </div>
  );
}

function UnifiedMachinesTable({
  screen,
  onPair,
  onFleetRequest,
}: {
  readonly screen: Screen;
  readonly onPair: () => void;
  readonly onFleetRequest: (request: MachineDialogRequest) => void;
}) {
  const { t } = useT();
  const { roster, allItems, shownItems, selectedItem, herdr } = screen;
  if (roster.checking && allItems.length === 0) {
    return (
      <Loading label={t("machines.loadingAria")} className="flex flex-col gap-2">
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <Skeleton key={i} height={SKELETON_ROW_HEIGHT} radius={SKELETON_ROW_RADIUS} />
        ))}
      </Loading>
    );
  }
  if (shownItems.length === 0) {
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
      <div className="hidden items-center gap-3 border-b border-(--aui-border) px-3.5 py-2 text-(length:--aui-text-11) font-medium text-(--aui-text) sm:flex">
        <span className="min-w-[180px] flex-1">{t("machines.table.colMachine")}</span>
        <span className="hidden w-24 shrink-0 xl:inline">{t("machines.table.colVersion")}</span>
        <span className="w-20 shrink-0">{t("machines.table.colPanes")}</span>
        <span className="w-24 shrink-0">{t("machines.table.colAgents")}</span>
        <span className="w-20 shrink-0">{t("machines.table.colState")}</span>
        <span className="hidden w-24 shrink-0 text-right md:inline">{t("machines.table.colLastSeen")}</span>
      </div>
      <ul
        data-testid={TESTID.machines.table}
        data-herdr-count={herdr.confirmed ? herdr.machines.length : "unconfirmed"}
        aria-label={t("machines.tableAria")}
        className="flex flex-col"
      >
        {shownItems.map((item) => {
          const isSelected = selectedItem?.key === item.key;
          if (item.kind === "host") {
            return (
              <MachineRow
                key={item.key}
                row={item.row}
                live={screen.sessionOf(item.row)}
                selected={isSelected}
                onSelect={() => screen.setSelectedKey(item.key)}
                onRetry={screen.retry}
                onConnect={screen.connect}
                onForget={screen.setForgetting}
              />
            );
          }
          if (item.kind === "hc") {
            return (
              <HcMachineRow
                key={item.key}
                machine={item.machine}
                panes={item.panes}
                selected={isSelected}
                canWrite={screen.canWriteFleet}
                onSelect={() => screen.setSelectedKey(item.key)}
                onConnect={(m) => void screen.connectHcNow(m)}
                onRequest={onFleetRequest}
              />
            );
          }
          return (
            <HerdrSshRow
              key={item.key}
              machine={item.machine}
              selected={isSelected}
              onSelect={() => screen.setSelectedKey(item.key)}
            />
          );
        })}
      </ul>
    </div>
  );
}

export function MachinesScreen() {
  const { t } = useT();
  const phone = usePhone();
  const screen = useMachinesScreen();
  const { activeHost, sources, forgetting, selectedItem, selectedHost, hcFleet, herdr, hcOnline, canWriteFleet, fleetGateReason } = screen;
  const [dialogRequest, setDialogRequest] = useState<MachineDialogRequest | null>(null);

  const onPair = (): void => screen.setPairing(true);
  const onAddMachine = (): void => {
    if (hcOnline && canWriteFleet) setDialogRequest({ mode: "add" });
    else if (!hcOnline) onPair();
  };

  const addDisabled = hcOnline && !canWriteFleet;
  const canRefresh = hcOnline || herdr.tuiOnline;
  const selectedHostName = selectedHost.name || sources.active.where;

  const topRight = (
    <Button
      size="sm"
      variant="secondary"
      icon={<Icon icon={PlusSignIcon} size={14} />}
      data-testid={TESTID.machines.addMachine}
      disabled={addDisabled}
      title={addDisabled ? fleetGateReason : undefined}
      onClick={onAddMachine}
    >
      {t("machines.addMachine")}
    </Button>
  );

  return (
    <PageFrame
      testId={TESTID.machines.screen}
      title={t("view.machines")}
      leading={phone ? <PhoneDrawerButton /> : undefined}
      actions={
        <>
          {topRight}
          {phone && <PhoneMoreMenu current="machines" />}
        </>
      }
      toolbar={
        <>
          {/* The links to Machines / Activity / Settings are the only pointer route to this page: one band, as before. */}
          <div className="hidden shrink-0 sm:flex">
            <SecondaryTopNav inline current="machines" />
          </div>
          <div data-testid={TESTID.machines.filter} className="shrink-0">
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
          <div className="min-w-40 flex-1">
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
          </div>
          {screen.hasMultipleSources ? (
            <div data-testid={TESTID.machines.sourceFilter} className="max-w-full shrink-0">
              <SegmentedControl<MachineSourceFilter>
                aria-label={t("machines.sourceFilterLabel")}
                size="sm"
                options={MACHINE_SOURCES.map((value) => ({
                  value,
                  label: t(`machines.source.${value}` as MessageKey),
                }))}
                value={screen.sourceFilter}
                onChange={screen.setSourceFilter}
              />
            </div>
          ) : null}
          {canRefresh ? (
            <Button
              size="sm"
              variant="ghost"
              className="shrink-0"
              data-testid={TESTID.machines.refresh}
              onClick={screen.reloadAll}
            >
              {t("machines.refreshMachines")}
            </Button>
          ) : null}
          <DropdownMenu
            align="end"
            title={t("machines.sortAria")}
            items={MACHINE_SORTS.map((value) => ({
              label: t(`machines.sort.${value}` as MessageKey),
              checked: screen.sort === value,
              onSelect: () => screen.setSort(value),
            }))}
            trigger={({ toggle, triggerProps }) => (
              <IconButton
                data-testid={TESTID.machines.sort}
                icon={<Icon icon={ArrowDown01Icon} size={15} />}
                label={t("machines.sortAria")}
                size="sm"
                {...triggerProps}
                onClick={() => toggle()}
              />
            )}
          />
        </>
      }
    >
      <div className="flex w-full min-h-0 flex-col lg:h-full lg:flex-row">
        {/* Main unified table column */}
        <main className="flex min-w-0 flex-1 flex-col gap-4 px-(--page-gutter) py-4 lg:overflow-y-auto">

          <SummaryLine stats={screen.stats} />

          {screen.failedGates.map((probe) => !probe.ok && (
            <p key={probe.gate} role="alert" data-testid={TESTID.machines.gateError} className="rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 text-(length:--aui-text-13)">
              {t("machines.gate.probeFailed", { gate: probe.gate, error: probe.error })}
            </p>
          ))}

          {hcOnline && fleetGateReason ? (
            <p data-testid={TESTID.machines.fleetGate} className="text-(length:--aui-text-12) text-(--aui-text)">
              {t("machines.gateUnavailable", { reason: fleetGateReason })}
            </p>
          ) : null}

          {hcFleet.error ? (
            <p role="alert" data-testid={TESTID.machines.fleetError} className="rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 text-(length:--aui-text-13)">
              {t("machines.listError", { error: hcFleet.error })}
            </p>
          ) : null}

          {screen.hcAnswer ? (
            <p role="status" data-testid={TESTID.machines.fleetAnswer} className="rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) px-3 py-2 text-(length:--aui-text-13)">
              {screen.hcAnswer}
            </p>
          ) : null}

          {herdr.error ? (
            <div role="alert" data-testid={TESTID.machines.herdrError} className="flex flex-wrap items-center justify-between gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-3 text-(length:--aui-text-13)">
              <span>{t("herdr.machines.readFailed")}. {herdr.error}</span>
              <Button size="sm" variant="secondary" onClick={herdr.reload}>{t("herdr.machines.reread")}</Button>
            </div>
          ) : null}

          <UnifiedMachinesTable screen={screen} onPair={onPair} onFleetRequest={setDialogRequest} />

          <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("machines.table.offlineFootnote")}</p>
        </main>

        {/* Sketch-A right inspector panel */}
        <MachineRightPanel
          selectedItem={selectedItem}
          selectedHost={selectedHost}
          selectedHostName={selectedHostName}
          savedDevices={sources.saved}
          liveHosts={sources.hosts}
          canWriteFleet={canWriteFleet}
          onPair={onPair}
          onConnect={screen.connect}
          onRetry={screen.retry}
          onForget={screen.setForgetting}
          onConnectHc={(m) => void screen.connectHcNow(m)}
          onFleetRequest={setDialogRequest}
        />
      </div>

      <ConnectionDialog open={screen.pairing} onOpenChange={screen.setPairing} />
      <MachineDialog
        host={activeHost}
        request={dialogRequest}
        onClose={() => setDialogRequest(null)}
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
    </PageFrame>
  );
}
