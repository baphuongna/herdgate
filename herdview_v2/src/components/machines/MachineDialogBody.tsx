"use client";

/* The per-mode bodies and footer of the machine dialog (add / rename / remove, and the identity shown after add). */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { TextField } from "@tavrix/components/text-field";
import { TESTID } from "../../../scripts/testids.ts";
import { identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, targetLine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";
import type { MachineDraft } from "@/lib/client/machine-dialog-model";
import type { MachineDialogRequest, MachineDialogState } from "./useMachineDialog";

function IdentityPanel({ added }: { added: HcMachineView }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.machines.dialogIdentity} className="flex flex-col gap-2">
      <p>{t("machines.addedNote")}</p>
      {added.state && <p className="opacity-80">{`${machineStateWord(added.state)} · ${targetLine(added)}`}</p>}
      <p>{identityFacts(added).join(" · ")}</p>
      <p className="text-xs opacity-70">{NO_FINGERPRINT_NOTE}</p>
      {added.temporary && <p className="text-xs opacity-70">{t("machines.temporaryNote")}</p>}
    </div>
  );
}

function AddForm({ state }: { state: MachineDialogState }) {
  const { t } = useT();
  const { draft, busy, setDraft } = state;
  const field = (key: keyof Omit<MachineDraft, "temporary">) => ({ value: draft[key], disabled: busy, onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }) });
  return (
    <>
      <TextField label={t("machines.field.name")} optional placeholder={t("machines.namePlaceholder")} {...field("name")} />
      <TextField label={t("machines.field.target")} placeholder={t("machines.targetPlaceholder")} {...field("target")} />
      <TextField label={t("machines.field.session")} optional placeholder={t("machines.sessionPlaceholder")} {...field("session")} />
      <TextField label={t("machines.field.via")} optional placeholder={t("machines.viaPlaceholder")} {...field("via")} />
      <Checkbox label={t("machines.temporaryCheckbox")} checked={draft.temporary} disabled={busy} onChange={(event) => setDraft({ ...draft, temporary: event.target.checked })} />
      <p className="text-xs opacity-70">{NO_FINGERPRINT_NOTE}</p>
    </>
  );
}

function RenameForm({ machine, state }: { machine: HcMachineView; state: MachineDialogState }) {
  const { t } = useT();
  return (
    <>
      <TextField label={t("machines.field.newName")} value={state.newName} disabled={state.busy} placeholder={machine.name} onChange={(event) => state.setNewName(event.target.value)} />
      <p className="text-xs opacity-70">{t("machines.renameNote")}</p>
    </>
  );
}

function RemoveAsk({ machine }: { machine: HcMachineView }) {
  const { t } = useT();
  return (
    <>
      <p data-testid={TESTID.machines.dialogRemoveAsk}>{t("machines.forgetAsk", { name: machine.name, target: targetLine(machine), version: machine.version, host: machine.host })}</p>
      <p className="text-xs opacity-70">{t("machines.removeNote")}</p>
    </>
  );
}

function ModeBody({ request, state }: { request: MachineDialogRequest; state: MachineDialogState }) {
  // Ticket 12: the identity panel is part of the add mode's state machine, so a rename or remove never draws it.
  if (state.phase === "added" && state.added) return <IdentityPanel added={state.added} />;
  if (request.mode === "add") return <AddForm state={state} />;
  if (request.mode === "rename") return <RenameForm machine={request.machine} state={state} />;
  return <RemoveAsk machine={request.machine} />;
}

export function MachineDialogBody({ request, state }: { request: MachineDialogRequest; state: MachineDialogState }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <ModeBody request={request} state={state} />
      {state.error && <p role="alert" data-testid={TESTID.machines.dialogError} className="wrap-anywhere text-xs text-(--aui-danger)">{state.error}</p>}
    </div>
  );
}

export function MachineDialogFooter({ request, state, onClose }: { request: MachineDialogRequest; state: MachineDialogState; onClose: () => void }) {
  const { t } = useT();
  const { busy } = state;
  if (state.phase === "added") {
    return <Button variant="primary" size="sm" data-testid={TESTID.machines.dialogConfirmIdentity} onClick={onClose}>{t("machines.confirmIdentity")}</Button>;
  }
  return (
    <>
      <Button variant="ghost" size="sm" disabled={busy} onClick={state.dismiss}>{t("common.cancel")}</Button>
      {request.mode === "add" && <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.machines.dialogSubmit} onClick={() => void state.submitAdd()}>{t("machines.addMachine")}</Button>}
      {request.mode === "rename" && <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.machines.dialogSubmit} onClick={() => void state.submitRename()}>{t("machines.renameMachine")}</Button>}
      {request.mode === "remove" && <Button variant="destructive" size="sm" loading={busy} data-testid={TESTID.machines.dialogRemoveConfirm} onClick={() => void state.submitRemove()}>{t("machines.removeMachine")}</Button>}
    </>
  );
}
