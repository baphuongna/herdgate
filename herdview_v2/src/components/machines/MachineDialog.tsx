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
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { Dialog } from "@tavrix/components/dialog";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import type { HostSession } from "@/lib/client/hosts";
import { identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, parseMachine, targetLine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { useT } from "@/lib/i18n";

export type MachineDialogRequest =
  | { mode: "add" }
  | { mode: "rename"; machine: HcMachineView }
  | { mode: "remove"; machine: HcMachineView };

interface Draft { name: string; session: string; target: string; via: string; temporary: boolean }
const BLANK: Draft = { name: "", session: "", target: "", via: "", temporary: false };

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function MachineDialog({ host, request, onClose, onDone }: {
  host: HostSession;
  request: MachineDialogRequest | null;
  onClose: () => void;
  /** A write settled: the fleet is re-read from hc. */
  onDone: () => void;
}) {
  const { t } = useT();
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<HcMachineView | null>(null);
  const inFlight = useRef(false);
  const open = request !== null;

  useEffect(() => {
    if (open) return;
    setDraft(BLANK);
    setNewName("");
    setError(null);
    setAdded(null);
  }, [open]);

  const dismiss = (): void => { if (!inFlight.current) onClose(); };

  /** One write at a time; the error stays on the dialog so a refused write says why. */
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

  const submitAdd = (): Promise<void> => write(async () => {
    const target = draft.target.trim();
    const via = draft.via.trim();
    const name = draft.name.trim();
    if (!target && !via) throw new Error(t("machines.needTarget"));
    if (via && !name && !target) throw new Error(t("machines.viaNeedsName"));
    if (!host.canAct) throw new Error(t("machines.addNeedsAct"));
    const view = parseMachine(await host.addMachine({
      ...(name ? { name } : {}), ...(draft.session.trim() ? { session: draft.session.trim() } : {}),
      ...(target ? { target } : {}), temporary: draft.temporary, ...(via ? { via } : {}),
    }));
    setAdded(view);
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

  const title = request?.mode === "rename" ? t("machines.renameTitle", { name: request.machine.name })
    : request?.mode === "remove" ? t("machines.removeTitle", { name: request.machine.name }) : t("machines.addSsh");
  const field = (key: keyof Omit<Draft, "temporary">) => ({ value: draft[key], disabled: busy, onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }) });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title={title}
      size="sm"
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      closeLabel={t("common.close")}
      description={request?.mode === "remove" ? t("machines.removeDesc") : undefined}
      data-testid={TESTID.machines.dialog}
      data-mode={request?.mode}
      footer={added ? (
        <Button variant="primary" size="sm" data-testid={TESTID.machines.dialogConfirmIdentity} onClick={onClose}>{t("machines.confirmIdentity")}</Button>
      ) : (
        <>
          <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>{t("common.cancel")}</Button>
          {request?.mode === "add" && <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.machines.dialogSubmit} onClick={() => void submitAdd()}>{t("machines.addMachine")}</Button>}
          {request?.mode === "rename" && <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.machines.dialogSubmit} onClick={() => void submitRename()}>{t("machines.renameMachine")}</Button>}
          {request?.mode === "remove" && <Button variant="destructive" size="sm" loading={busy} data-testid={TESTID.machines.dialogRemoveConfirm} onClick={() => void submitRemove()}>{t("machines.removeMachine")}</Button>}
        </>
      )}
    >
      <div className="flex flex-col gap-3 text-sm">
        {added ? (
          <div data-testid={TESTID.machines.dialogIdentity} className="flex flex-col gap-2">
            <p>{t("machines.addedNote")}</p>
            {added.state && <p className="opacity-80">{`${machineStateWord(added.state)} · ${targetLine(added)}`}</p>}
            <p>{identityFacts(added).join(" · ")}</p>
            <p className="text-xs opacity-70">{NO_FINGERPRINT_NOTE}</p>
            {added.temporary && <p className="text-xs opacity-70">{t("machines.temporaryNote")}</p>}
          </div>
        ) : request?.mode === "add" ? (
          <>
            <TextField label={t("machines.field.name")} optional placeholder={t("machines.namePlaceholder")} {...field("name")} />
            <TextField label={t("machines.field.target")} placeholder={t("machines.targetPlaceholder")} {...field("target")} />
            <TextField label={t("machines.field.session")} optional placeholder={t("machines.sessionPlaceholder")} {...field("session")} />
            <TextField label={t("machines.field.via")} optional placeholder={t("machines.viaPlaceholder")} {...field("via")} />
            <Checkbox label={t("machines.temporaryCheckbox")} checked={draft.temporary} disabled={busy} onChange={(event) => setDraft({ ...draft, temporary: event.target.checked })} />
            <p className="text-xs opacity-70">{NO_FINGERPRINT_NOTE}</p>
          </>
        ) : request?.mode === "rename" ? (
          <>
            <TextField label={t("machines.field.newName")} value={newName} disabled={busy} placeholder={request.machine.name} onChange={(event) => setNewName(event.target.value)} />
            <p className="text-xs opacity-70">{t("machines.renameNote")}</p>
          </>
        ) : request?.mode === "remove" ? (
          <>
            <p data-testid={TESTID.machines.dialogRemoveAsk}>{t("machines.forgetAsk", { name: request.machine.name, target: targetLine(request.machine), version: request.machine.version, host: request.machine.host })}</p>
            <p className="text-xs opacity-70">{t("machines.removeNote")}</p>
          </>
        ) : null}
        {error && <p role="alert" data-testid={TESTID.machines.dialogError} className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
      </div>
    </Dialog>
  );
}
