"use client";

/*
 * The herdr-core fleet board (ticket 06, jobs 3-5, 7): the connected host's own machines, from `machine.list`.
 * Layout borrowed from base `agent-fleet` (T3, read not imported): a titled board of one card per member with a
 * state badge and a quiet facts line. Kept: card-per-member, state first. Dropped: step timelines and run controls,
 * a machine has neither. Built from base badge, button, dropdown-menu, empty-state; dialog is `MachineDialog`.
 * Never mixed with the Gate roster above it: this is hc's list for ONE host, named in the heading.
 * Reads are honest: an hc that does not answer says so with its own words; a write the session refuses is disabled
 * with the reason on the control, not hidden.
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { DropdownMenu } from "@tavrix/components/dropdown-menu";
import { EmptyState } from "@tavrix/components/empty-state";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { MachineDialog, type MachineDialogRequest } from "./MachineDialog.tsx";
import { useHost, useSession } from "@/lib/client/hosts";
import { identityFacts, machineStateWord, parseMachine, sinceLine, targetLine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";
import { useHcMachines } from "@/ui/machines/useHcMachines";
import { opAvailable } from "@/ui/workbench/availability";

const STATE_TONE: Record<string, BadgeTone> = { connected: "success", connecting: "info", needs_login: "warning", unreachable: "danger" };

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function FleetSection() {
  const { t } = useT();
  const host = useHost();
  const state = useSession();
  const { machines, error, loading, reload } = useHcMachines(host, state);
  const [request, setRequest] = useState<MachineDialogRequest | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const gate = opAvailable(state, "machine.add", host.canAct, "hc");
  const hcOnline = state.status === "online" && state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) === true;
  const reason = gate === "ok" ? undefined : gate.reason;

  /** `machine.connect`: hc answers the machine's line; it is drawn as hc said it. */
  const connectNow = async (machine: HcMachineView): Promise<void> => {
    setAnswer(null);
    try {
      const view = parseMachine(await host.connectMachine(machine.name));
      setAnswer(view ? `${machine.name}: ${machineStateWord(view.state)}${view.why ? ` — ${view.why}` : ""}` : machine.name);
      reload();
    } catch (failure) {
      setAnswer(t("machines.dialError", { name: machine.name, error: message(failure) }));
    }
  };

  return (
    <section data-testid={TESTID.machines.fleet} aria-labelledby="machines-fleet-title" className="flex flex-col gap-3">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="machines-fleet-title" className="text-lg font-semibold">{t("machines.hcFleet")}</h2>
          <p className="text-sm opacity-70">{t("machines.hcFleetDesc")}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" data-testid={TESTID.machines.fleetRefresh} disabled={!hcOnline} onClick={reload}>{t("machines.refreshMachines")}</Button>
          <Button size="sm" variant="secondary" data-testid={TESTID.machines.fleetAdd} disabled={gate !== "ok"} title={reason} onClick={() => setRequest({ mode: "add" })}>{t("machines.addSsh")}</Button>
        </div>
      </header>

      {reason && <p data-testid={TESTID.machines.fleetGate} className="text-sm opacity-80">{t("machines.gateUnavailable", { reason })}</p>}
      {error && <p role="alert" data-testid={TESTID.machines.fleetError} className="text-sm">{t("machines.listError", { error })}</p>}
      {answer && <p role="status" data-testid={TESTID.machines.fleetAnswer} className="text-sm">{answer}</p>}

      {!hcOnline ? (
        <div data-testid={TESTID.machines.fleetNone}><EmptyState title={t("machines.noHc")} /></div>
      ) : machines.length === 0 && !error && !loading ? (
        <div data-testid={TESTID.machines.fleetEmpty}><EmptyState title={t("machines.fleetEmpty")} /></div>
      ) : (
        <ul className="flex flex-col gap-2">
          {machines.map((machine) => (
            <li key={machine.id || machine.name} data-testid={TESTID.machines.fleetRow} data-name={machine.name} data-state={machine.state}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3">
              <div className="min-w-0 flex-1">
                <h3 data-testid={TESTID.machines.fleetName} className="truncate text-base font-medium">{machine.name}</h3>
                <p className="truncate text-sm opacity-70">{targetLine(machine)}</p>
                <p className="truncate text-xs opacity-60">{identityFacts(machine).join(" · ")}</p>
                {sinceLine(machine.sinceMs) && <p className="text-xs opacity-60">{sinceLine(machine.sinceMs)}</p>}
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
                  { label: t("machines.connectNow"), description: t("machines.connectNowHint"), onSelect: () => void connectNow(machine) },
                  { label: t("machines.rename"), disabled: gate !== "ok", onSelect: () => setRequest({ mode: "rename", machine }) },
                  { label: t("machines.remove"), danger: true, disabled: gate !== "ok", divider: true, onSelect: () => setRequest({ mode: "remove", machine }) },
                ]}
              />
            </li>
          ))}
        </ul>
      )}

      <MachineDialog host={host} request={request} onClose={() => setRequest(null)} onDone={reload} />
    </section>
  );
}
