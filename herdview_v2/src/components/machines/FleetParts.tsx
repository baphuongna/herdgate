"use client";

/* The header and the member cards of the herdr-core fleet board. */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { DropdownMenu } from "@tavrix/components/dropdown-menu";
import { TESTID } from "../../../scripts/testids.ts";
import { identityFacts, machineStateWord, sinceLine, targetLine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";
import type { MachineDialogRequest } from "./useMachineDialog.ts";

const STATE_TONE: Record<string, BadgeTone> = { connected: "success", connecting: "info", needs_login: "warning", unreachable: "danger" };

interface HeaderProps {
  hcOnline: boolean;
  canAdd: boolean;
  reason: string | undefined;
  onReload: () => void;
  onAdd: () => void;
}

export function FleetHeader({ hcOnline, canAdd, reason, onReload, onAdd }: HeaderProps) {
  const { t } = useT();
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id="machines-fleet-title" className="text-lg font-semibold">{t("machines.hcFleet")}</h2>
        <p className="text-sm opacity-70">{t("machines.hcFleetDesc")}</p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" data-testid={TESTID.machines.fleetRefresh} disabled={!hcOnline} onClick={onReload}>{t("machines.refreshMachines")}</Button>
        <Button size="sm" variant="secondary" data-testid={TESTID.machines.fleetAdd} disabled={!canAdd} title={reason} onClick={onAdd}>{t("machines.addSsh")}</Button>
      </div>
    </header>
  );
}

interface RowProps {
  machine: HcMachineView;
  canWrite: boolean;
  onConnect: (machine: HcMachineView) => void;
  onRequest: (request: MachineDialogRequest) => void;
}

function FleetRow({ machine, canWrite, onConnect, onRequest }: RowProps) {
  const { t } = useT();
  const since = sinceLine(machine.sinceMs);
  return (
    <li data-testid={TESTID.machines.fleetRow} data-name={machine.name} data-state={machine.state}
      className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3">
      <div className="min-w-0 flex-1">
        <h3 data-testid={TESTID.machines.fleetName} className="truncate text-base font-medium">{machine.name}</h3>
        <p className="truncate text-sm opacity-70">{targetLine(machine)}</p>
        <p className="truncate text-xs opacity-60">{identityFacts(machine).join(" · ")}</p>
        {since && <p className="text-xs opacity-60">{since}</p>}
      </div>
      <Badge tone={STATE_TONE[machine.state] ?? "neutral"} dot>{machineStateWord(machine.state)}</Badge>
      {machine.temporary && <Badge tone="neutral">{t("machines.temporary")}</Badge>}
      <DropdownMenu
        align="end"
        aria-label={t("machines.rowMenu", { name: machine.name })}
        trigger={({ triggerProps }) => (
          <Button size="sm" variant="ghost" data-testid={TESTID.machines.fleetMenu} aria-label={t("machines.rowMenu", { name: machine.name })} {...triggerProps}>⋯</Button>
        )}
        items={[
          { label: t("machines.connectNow"), description: t("machines.connectNowHint"), onSelect: () => onConnect(machine) },
          { label: t("machines.rename"), disabled: !canWrite, onSelect: () => onRequest({ mode: "rename", machine }) },
          { label: t("machines.remove"), danger: true, disabled: !canWrite, divider: true, onSelect: () => onRequest({ mode: "remove", machine }) },
        ]}
      />
    </li>
  );
}

export function FleetList({ machines, ...handlers }: { machines: readonly HcMachineView[] } & Omit<RowProps, "machine">) {
  return (
    <ul className="flex flex-col gap-2">
      {machines.map((machine) => <FleetRow key={machine.id || machine.name} machine={machine} {...handlers} />)}
    </ul>
  );
}
