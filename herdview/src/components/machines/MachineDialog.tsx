import { useEffect, useRef, useState } from "react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { TextField } from "@tavrix/components/text-field/index";
import "@tavrix/components/text-field/index.css";
import {
  identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, parseMachine, targetLine,
  type HcMachineView,
} from "@/lib/client/s6-machines-rpc";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { Parts } from "@/components/machines/ConnectionLine";

/** Which machine dialog is open; `null` closes it. The remove mode asks again before it writes. */
export type MachineDialogRequest =
  | { mode: "add" }
  | { mode: "rename"; machine: HcMachineView }
  | { mode: "remove"; machine: HcMachineView };

interface Draft {
  name: string;
  session: string;
  target: string;
  via: string;
  temporary: boolean;
}
const blank: Draft = { name: "", session: "", target: "", via: "", temporary: false };

/**
 * S6c (E06): add an ssh machine to the connected herdr-core, rename it, or forget it. After
 * `machine.add` the dialog shows what hc answered — host, hc version, permanent id — with the
 * standing note that hc returns no fingerprint, before the user confirms. Every mode is a write:
 * the session wrapper refuses it without an interactive (act) connection.
 */
export function MachineDialog({ request, onClose, onDone }: {
  request: MachineDialogRequest | null;
  onClose: () => void;
  /** The write settled (or the dialog closed): the fleet is re-read from hc. */
  onDone: () => void;
}) {
  const session = useHost();
  const [draft, setDraft] = useState<Draft>(blank);
  const { t } = useT();
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  /** The Machine hc answered for an add, shown as identity before "Confirm" closes the dialog. */
  const [added, setAdded] = useState<HcMachineView | null>(null);

  const open = request !== null;
  useEffect(() => {
    if (open) return;
    setDraft(blank);
    setNewName("");
    setError(null);
    setAdded(null);
  }, [open]);

  const dismiss = () => { if (!inFlight.current) onClose(); };
  const fail = (err: unknown) => setError(err instanceof Error ? err.message : String(err));

  const submitAdd = async () => {
    if (inFlight.current) return;
    const target = draft.target.trim();
    const via = draft.via.trim();
    const name = draft.name.trim();
    if (!target && !via) return void setError(t("machines.needTarget"));
    if (via && !name && !target) return void setError(t("machines.viaNeedsName"));
    if (!session.canAct) return void setError(t("machines.addNeedsAct"));
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const view = parseMachine(await session.addMachine({ name: name || undefined, session: draft.session.trim() || undefined, target: target || undefined, temporary: draft.temporary, via: via || undefined }));
      setAdded(view);
      onDone();
    } catch (err) {
      fail(err);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const submitRename = async () => {
    if (inFlight.current || !request || request.mode !== "rename") return;
    const name = newName.trim();
    if (!name) return void setError(t("machines.giveName"));
    if (name === request.machine.name) return void onClose();
    if (!session.canAct) return void setError(t("machines.renameNeedsAct"));
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await session.renameMachine(request.machine.name, name);
      onDone();
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const submitRemove = async () => {
    if (inFlight.current || !request || request.mode !== "remove") return;
    if (!session.canAct) return void setError(t("machines.removeNeedsAct"));
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await session.removeMachine(request.machine.name);
      onDone();
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const title = request?.mode === "rename" ? t("machines.renameTitle", { name: request.machine.name })
    : request?.mode === "remove" ? t("machines.removeTitle", { name: request.machine.name }) : t("machines.addSsh");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title={title}
      size="sm"
      className="hv-s6c-dialog"
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      description={request?.mode === "remove" ? t("machines.removeDesc") : undefined}
      footer={
        added ? (
          <div className="flex justify-end gap-2">
            <Button variant="primary" size="sm" data-testid="s6c-confirm-identity" onClick={onClose}>{t("machines.confirmIdentity")}</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>{t("common.cancel")}</Button>
            {request?.mode === "add" && <Button variant="primary" size="sm" loading={busy} disabled={busy} onClick={() => void submitAdd()}>{t("machines.addMachine")}</Button>}
            {request?.mode === "rename" && <Button variant="primary" size="sm" loading={busy} disabled={busy} onClick={() => void submitRename()}>{t("machines.renameMachine")}</Button>}
            {request?.mode === "remove" && <Button variant="destructive" size="sm" loading={busy} disabled={busy} data-testid="s6c-remove-confirm" onClick={() => void submitRemove()}>{t("machines.removeMachine")}</Button>}
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {added ? (
          <>
            <p className="m-0">{t("machines.addedNote")}</p>
            <div className="hv-s6c-identity" data-testid="s6c-identity">
              {added.state && <p className="hv-s6c-note"><Parts text={`${machineStateWord(added.state)} · ${targetLine(added)}`} /></p>}
              {/* §9.2: facts join with hairlines, never a printed "·" (D07/G63). */}
              <p className="hv-s6c-identity-facts"><Parts text={identityFacts(added).join(" · ")} /></p>
              <p className="hv-s6c-identity-note">{NO_FINGERPRINT_NOTE}</p>
            </div>
            {added.temporary && <p className="hv-s6c-note">{t("machines.temporaryNote")}</p>}
          </>
        ) : request?.mode === "add" ? (
          <>
            <TextField label={t("machines.field.name")} optional placeholder={t("machines.namePlaceholder")} value={draft.name} disabled={busy}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            <TextField label={t("machines.field.target")} placeholder={t("machines.targetPlaceholder")} value={draft.target} disabled={busy}
              onChange={(event) => setDraft({ ...draft, target: event.target.value })} />
            <TextField label={t("machines.field.session")} optional placeholder={t("machines.sessionPlaceholder")} value={draft.session} disabled={busy}
              onChange={(event) => setDraft({ ...draft, session: event.target.value })} />
            <TextField label={t("machines.field.via")} optional placeholder={t("machines.viaPlaceholder")} value={draft.via} disabled={busy}
              onChange={(event) => setDraft({ ...draft, via: event.target.value })} />
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={draft.temporary} disabled={busy} onChange={(event) => setDraft({ ...draft, temporary: event.target.checked })} />
              {t("machines.temporaryCheckbox")}
            </label>
            <p className="hv-s6c-identity-note">{NO_FINGERPRINT_NOTE}</p>
          </>
        ) : request?.mode === "rename" ? (
          <>
            <TextField label={t("machines.field.newName")} value={newName} disabled={busy} placeholder={request.machine.name}
              onChange={(event) => setNewName(event.target.value)} />
            <p className="hv-s6c-note">{t("machines.renameNote")}</p>
          </>
        ) : request?.mode === "remove" ? (
          <>
            <p className="m-0">{t("machines.forgetAsk", { name: request.machine.name, target: targetLine(request.machine), version: request.machine.version, host: request.machine.host })}</p>
            <p className="hv-s6c-note">{t("machines.removeNote")}</p>
          </>
        ) : null}
        {error && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
      </div>
    </Dialog>
  );
}
