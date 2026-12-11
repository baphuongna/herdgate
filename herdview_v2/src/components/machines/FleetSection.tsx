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
import { EmptyState } from "@tavrix/components/empty-state";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { MachineDialog, type MachineDialogRequest } from "./MachineDialog.tsx";
import { FleetHeader, FleetList } from "./FleetParts.tsx";
import { useHost, useSession } from "@/lib/client/hosts";
import { machineStateWord, parseMachine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";
import { useHcMachines } from "@/ui/machines/useHcMachines";
import { opAvailable } from "@/ui/workbench/availability";

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** `machine.connect`: hc answers the machine's line; it is drawn as hc said it. */
function useConnectNow(reload: () => void) {
  const { t } = useT();
  const host = useHost();
  const [answer, setAnswer] = useState<string | null>(null);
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
  return { answer, connectNow };
}

export function FleetSection() {
  const { t } = useT();
  const host = useHost();
  const state = useSession();
  const { machines, error, loading, reload } = useHcMachines(host, state);
  const [request, setRequest] = useState<MachineDialogRequest | null>(null);
  const { answer, connectNow } = useConnectNow(reload);
  const gate = opAvailable(state, "machine.add", host.canAct, "hc");
  const hcOnline = state.status === "online" && state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) === true;
  const reason = gate === "ok" ? undefined : gate.reason;

  return (
    <section data-testid={TESTID.machines.fleet} aria-labelledby="machines-fleet-title" className="flex flex-col gap-3">
      <FleetHeader hcOnline={hcOnline} canAdd={gate === "ok"} reason={reason} onReload={reload} onAdd={() => setRequest({ mode: "add" })} />

      {reason && <p data-testid={TESTID.machines.fleetGate} className="text-sm opacity-80">{t("machines.gateUnavailable", { reason })}</p>}
      {error && <p role="alert" data-testid={TESTID.machines.fleetError} className="text-sm">{t("machines.listError", { error })}</p>}
      {answer && <p role="status" data-testid={TESTID.machines.fleetAnswer} className="text-sm">{answer}</p>}

      {!hcOnline ? (
        <div data-testid={TESTID.machines.fleetNone}><EmptyState title={t("machines.noHc")} /></div>
      ) : machines.length === 0 && !error && !loading ? (
        <div data-testid={TESTID.machines.fleetEmpty}><EmptyState title={t("machines.fleetEmpty")} /></div>
      ) : (
        <FleetList machines={machines} canWrite={gate === "ok"} onConnect={(machine) => void connectNow(machine)} onRequest={setRequest} />
      )}

      <MachineDialog host={host} request={request} onClose={() => setRequest(null)} onDone={reload} />
    </section>
  );
}
