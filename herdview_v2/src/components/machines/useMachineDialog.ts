"use client";

/*
 * State and writes of the herdr-core machine dialog. Each mode is one write; the host session refuses it without an
 * `act` connection and the refusal stays on the dialog (`error`), it is not swallowed.
 */
import { useEffect, useRef, useState } from "react";
import type { HostSession } from "@/lib/client/hosts";
import { parseMachine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";

export type MachineDialogRequest =
  | { mode: "add" }
  | { mode: "rename"; machine: HcMachineView }
  | { mode: "remove"; machine: HcMachineView };

export interface Draft { name: string; session: string; target: string; via: string; temporary: boolean }
const BLANK: Draft = { name: "", session: "", target: "", via: "", temporary: false };

type Translate = ReturnType<typeof useT>["t"];

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** One write at a time; the error stays on the dialog so a refused write says why. */
function useWriteGuard() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const write = async (action: () => Promise<void>): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(message(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return { busy, error, setError, inFlight, write };
}

/** Validates the draft and sends `machine.add`; returns what hc answered. */
async function addMachine(host: HostSession, draft: Draft, t: Translate): Promise<HcMachineView | null> {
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

interface DialogArgs {
  host: HostSession;
  request: MachineDialogRequest | null;
  onClose: () => void;
  onDone: () => void;
}

export function useMachineDialog({ host, request, onClose, onDone }: DialogArgs) {
  const { t } = useT();
  const guard = useWriteGuard();
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [newName, setNewName] = useState("");
  const [added, setAdded] = useState<HcMachineView | null>(null);
  const open = request !== null;
  const { setError, inFlight, write } = guard;

  useEffect(() => {
    if (open) return;
    setDraft(BLANK);
    setNewName("");
    setError(null);
    setAdded(null);
  }, [open]);

  const dismiss = (): void => { if (!inFlight.current) onClose(); };

  const submitAdd = (): Promise<void> => write(async () => {
    setAdded(await addMachine(host, draft, t));
    onDone();
  });

  const submitRename = (): Promise<void> => write(async () => {
    if (request?.mode !== "rename") return;
    const name = newName.trim();
    if (!name) throw new Error(t("machines.giveName"));
    if (name === request.machine.name) return onClose();
    if (!host.canAct) throw new Error(t("machines.renameNeedsAct"));
    await host.renameMachine(request.machine.name, name);
    onDone();
    onClose();
  });

  const submitRemove = (): Promise<void> => write(async () => {
    if (request?.mode !== "remove") return;
    if (!host.canAct) throw new Error(t("machines.removeNeedsAct"));
    await host.removeMachine(request.machine.name);
    onDone();
    onClose();
  });

  return { busy: guard.busy, error: guard.error, draft, setDraft, newName, setNewName, added, dismiss, submitAdd, submitRename, submitRemove };
}

export type MachineDialogState = ReturnType<typeof useMachineDialog>;
