"use client";

/*
 * herdr-core machine dialog: add an ssh machine, rename it, or remove it (ticket 06, jobs 3 and 5). Built on base
 * `dialog` + `text-field` + `checkbox`. Each mode is one write; the host session refuses it without an `act`
 * connection and the refusal is shown here, not swallowed. Remove is the second ask: the row's menu picks it, this
 * dialog names the machine, where it lives and says its terminals keep running there; `machine.rm` is sent only by
 * the confirm button. After `machine.add` the dialog shows what hc answered (host, hc version, id) with the standing
 * note that hc returns no fingerprint, before "Confirm" closes it.
 * Regression 2f471ce5: `onOpenChange(false)` of THIS dialog must never clear the request that the next ask set; the
 * caller owns one `request` value and closing is `onClose`, so a menu pick that opens remove right after a rename
 * closed cannot be wiped by the rename dialog's own close.
 * Ticket 12: the body is mounted only while a request is present and keyed by mode + machine, so one mode's draft,
 * name, error or "added" identity can never meet the next mode's form. The state itself is
 * `lib/client/machine-dialog-model.ts`.
 */
import { Dialog } from "@tavrix/components/dialog";
import { TESTID } from "../../../scripts/testids.ts";
import type { HostSession } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { MachineDialogBody, MachineDialogFooter } from "./MachineDialogBody";
import { useMachineDialog, type MachineDialogRequest } from "./useMachineDialog";

export type { MachineDialogRequest };

interface MachineDialogProps {
  host: HostSession;
  request: MachineDialogRequest | null;
  onClose: () => void;
  /** A write settled: the fleet is re-read from hc. */
  onDone: () => void;
}

export function MachineDialog({ host, request, onClose, onDone }: MachineDialogProps) {
  if (!request) return null;
  return <MachineFormDialog key={`${request.mode}:${request.mode === "add" ? "" : request.machine.name}`} host={host} request={request} onClose={onClose} onDone={onDone} />;
}

function MachineFormDialog({ host, request, onClose, onDone }: MachineDialogProps & { request: MachineDialogRequest }) {
  const { t } = useT();
  const state = useMachineDialog({ host, request, onClose, onDone });
  const { busy } = state;

  const title = request.mode === "rename" ? t("machines.renameTitle", { name: request.machine.name })
    : request.mode === "remove" ? t("machines.removeTitle", { name: request.machine.name }) : t("machines.addSsh");

  return (
    <Dialog
      open
      onOpenChange={(next) => { if (!next) state.dismiss(); }}
      title={title}
      size="sm"
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      closeLabel={t("common.close")}
      description={request.mode === "remove" ? t("machines.removeDesc") : undefined}
      data-testid={TESTID.machines.dialog}
      data-mode={request.mode}
      footer={<MachineDialogFooter request={request} state={state} onClose={onClose} />}
    >
      <MachineDialogBody request={request} state={state} />
    </Dialog>
  );
}
