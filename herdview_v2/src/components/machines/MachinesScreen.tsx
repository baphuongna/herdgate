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
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { Loading, Skeleton } from "@tavrix/components/skeleton";
import { StatCard } from "@tavrix/components/stat-card";
import { TextField } from "@tavrix/components/text-field";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { ConnectionDialog } from "./ConnectionDialog.tsx";
import { FleetSection } from "./FleetSection.tsx";
import { HealthSection } from "./HealthSection.tsx";
import { PairingsSection } from "./PairingsSection.tsx";
import { HerdrSection } from "./HerdrSection.tsx";
import { MachineRow, rowName } from "./MachineRow.tsx";
import { useMachinesScreen } from "./useMachinesScreen.ts";

const SKELETON_ROWS = 3;
const SKELETON_ROW_HEIGHT = 48;
const SKELETON_ROW_RADIUS = 8;

type Screen = ReturnType<typeof useMachinesScreen>;

/** The base StatCard fills missing props with demo data (a sparkline, "up 16.5%"): NaN says there is no change, an empty chart replaces the sparkline and its slot is hidden. */
function Stat({ label, value }: { label: string; value: number | string }) {
  return <StatCard label={label} value={value} change={Number.NaN} changeLabel="" chart={<span />} className="[&_.ui-statc__chart]:hidden" />;
}

function StatsRow({ stats }: { stats: Screen["stats"] }) {
  const { t } = useT();
  const { counted } = stats;
  return (
    <section data-testid={TESTID.machines.stats} aria-label={t("machines.status")} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div data-testid={TESTID.machines.statConnected}>
        <Stat label={t("machines.stat.connected")} value={counted.known === null ? `${counted.online} · ${t("fleet.unconfirmed")}` : `${counted.online}/${counted.known}`} />
      </div>
      <div data-testid={TESTID.machines.statSaved}><Stat label={t("machines.stat.saved")} value={stats.saved} /></div>
      <div data-testid={TESTID.machines.statUnreachable}><Stat label={t("machines.stat.unreachable")} value={stats.unreachable} /></div>
    </section>
  );
}

function MachinesBody({ screen, onPair }: { screen: Screen; onPair: () => void }) {
  const { t } = useT();
  const { roster, rows, shown } = screen;
  if (roster.checking && rows.length === 0) {
    return (
      <Loading label={t("machines.loadingAria")} className="flex flex-col gap-2">
        {Array.from({ length: SKELETON_ROWS }, (_, i) => <Skeleton key={i} height={SKELETON_ROW_HEIGHT} radius={SKELETON_ROW_RADIUS} />)}
      </Loading>
    );
  }
  if (shown.length === 0) {
    return (
      <div data-testid={TESTID.machines.empty}>
        <EmptyState title={t("machines.empty")} action={<Button variant="secondary" onClick={onPair}>{t("machines.pairHost")}</Button>} />
      </div>
    );
  }
  return (
    <ul data-testid={TESTID.machines.table} aria-label={t("machines.tableAria")} className="flex flex-col gap-2">
      {shown.map((row) => (
        <MachineRow key={row.key} row={row} live={screen.sessionOf(row)} onRetry={screen.retry} onConnect={screen.connect} onForget={screen.setForgetting} />
      ))}
    </ul>
  );
}

export function MachinesScreen() {
  const { t } = useT();
  const screen = useMachinesScreen();
  const { activeHost, sources, forgetting } = screen;
  const onPair = (): void => screen.setPairing(true);

  return (
    <main data-testid={TESTID.machines.screen} className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{t("view.machines")}</h1>
          <p className="text-sm opacity-70">{t("machines.desc")}</p>
        </div>
        <Button data-testid={TESTID.machines.pair} variant="primary" onClick={onPair}>{t("machines.pairHost")}</Button>
      </header>

      <StatsRow stats={screen.stats} />

      {screen.failedGates.map((probe) => !probe.ok && (
        <p key={probe.gate} role="alert" data-testid={TESTID.machines.gateError} className="rounded-md border border-[var(--aui-border)] p-3 text-sm">
          {t("machines.gate.probeFailed", { gate: probe.gate, error: probe.error })}
        </p>
      ))}

      <TextField data-testid={TESTID.machines.search} type="search" aria-label={t("machines.pairs.search")} placeholder={t("machines.pairs.search")} value={screen.query} onChange={(event) => screen.setQuery(event.target.value)} clearable onClear={() => screen.setQuery("")} />

      <MachinesBody screen={screen} onPair={onPair} />

      <PairingsSection />
      <HealthSection host={activeHost} hostName={activeHost.name || sources.active.where} />
      <FleetSection />
      <HerdrSection />

      <ConnectionDialog open={screen.pairing} onOpenChange={screen.setPairing} />
      <ConfirmGate
        open={forgetting !== null}
        onOpenChange={(open) => { if (!open) screen.setForgetting(null); }}
        title={t("explorer4.detail.forgetTitle", { name: forgetting ? rowName(forgetting, t) : "" })}
        description={t("explorer4.detail.forgetBody")}
        confirmLabel={t("explorer4.detail.forget")}
        danger
        onConfirm={screen.confirmForget}
      />
    </main>
  );
}
