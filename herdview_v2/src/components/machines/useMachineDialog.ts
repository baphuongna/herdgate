"use client";

/*
 * The writes of the herdr-core machine dialog, over the model in `lib/client/machine-dialog-model.ts`. Each mode is one
 * write; the host session refuses it without an `act` connection and the refusal stays on the dialog (`error`), it is not
 * swallowed. The model is built once per open by the component that mounts this hook, and it owns the draft, the new
 * name, `added`, `busy` and `error` — the hook only dispatches and performs the RPC.
 */
import { useState, useSyncExternalStore } from "react";
import type { HostSession } from "@/lib/client/hosts";
import {
  openMachineForm,
  type MachineDialogRequest, type MachineDraft, type MachineFormModel, type MachineFormState,
} from "@/lib/client/machine-dialog-model";
import { parseMachine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";

export type { MachineDialogRequest, MachineDraft };

type Translate = ReturnType<typeof useT>["t"];

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Validates the draft and sends `machine.add`; returns what hc answered. */
async function addMachine(host: HostSession, draft: MachineDraft, t: Translate): Promise<HcMachineView | null> {
  const target = draft.target.trim();
  const via = draft.via.trim();
  const name = draft.name.trim();
  const session = draft.session.trim();
  if (!target && !via) throw new Error(t("machines.needTarget"));
  if (via && !name && !target) throw new Error(t("machines.viaNeedsName"));
  if (!host.canAct) throw new Error(t("machines.addNeedsAct"));
  return parseMachine(await host.addMachine({
    ...(name ? { name } : {}), ...(session ? { session } : {}),
    ...(target ? { target } : {}), temporary: draft.temporary, ...(via ? { via } : {}),
  }));
}

export interface MachineDialogState extends MachineFormState {
  setDraft(draft: MachineDraft): void;
  setNewName(text: string): void;
  dismiss(): void;
  submitAdd(): Promise<void>;
  submitRename(): Promise<void>;
  submitRemove(): Promise<void>;
}

interface DialogArgs {
  host: HostSession;
  /** The one request value the caller owns; non-null here, because the dialog is mounted only while it asks something. */
  request: MachineDialogRequest;
  onClose: () => void;
  onDone: () => void;
}

export function useMachineDialog({ host, request, onClose, onDone }: DialogArgs): MachineDialogState {
  const { t } = useT();
  const [model] = useState<MachineFormModel>(() => openMachineForm(request));
  const form = useSyncExternalStore(model.subscribe, model.getState, model.getState);

  /** One write at a time (the old `inFlight` ref): `beginWrite` answers false while one runs. */
  const run = async (action: () => Promise<void>): Promise<void> => {
    if (!model.beginWrite()) return;
    try {
      await action();
      model.endWrite();
    } catch (failure) {
      model.failWrite(message(failure));
    }
  };

  const dismiss = (): void => { if (form.busy) return; model.close(); onClose(); };

  const submitAdd = (): Promise<void> => run(async () => {
    model.setAdded(await addMachine(host, form.draft, t));
    onDone();
  });

  const submitRename = (): Promise<void> => run(async () => {
    const machine = form.machine;
    if (form.mode !== "rename" || !machine) return;
    const name = form.newName.trim();
    if (!name) throw new Error(t("machines.giveName"));
    if (name === machine.name) { model.close(); return onClose(); }
    if (!host.canAct) throw new Error(t("machines.renameNeedsAct"));
    await host.renameMachine(machine.name, name);
    onDone();
    model.close();
    onClose();
  });

  const submitRemove = (): Promise<void> => run(async () => {
    const machine = form.machine;
    if (form.mode !== "remove" || !machine) return;
    if (!host.canAct) throw new Error(t("machines.removeNeedsAct"));
    await host.removeMachine(machine.name);
    onDone();
    model.close();
    onClose();
  });

  return {
    ...form,
    setDraft: (draft) => model.setDraft(draft),
    setNewName: (text) => model.setNewName(text),
    dismiss,
    submitAdd,
    submitRename,
    submitRemove,
  };
}
