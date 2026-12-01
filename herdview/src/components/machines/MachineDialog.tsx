import { useEffect, useRef, useState } from "react";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import {
  identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, parseMachine, targetLine,
  type HcMachineView,
} from "@/lib/client/s6-machines-rpc";
import { session } from "@/lib/client/session";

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
  const [draft, setDraft] = useState<Draft>(blank);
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
    if (!target && !via) return void setError("Say how ssh reaches it: a target like user@host[:port], or a via command.");
    if (via && !name && !target) return void setError("A via command needs a name for the machine.");
    if (!session.canAct) return void setError("Adding a machine needs an interactive host connection (act scope).");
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
    if (!name) return void setError("Give it a new name.");
    if (name === request.machine.name) return void onClose();
    if (!session.canAct) return void setError("Renaming needs an interactive host connection (act scope).");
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
    if (!session.canAct) return void setError("Removing needs an interactive host connection (act scope).");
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

  const title = request?.mode === "rename" ? `Rename ${request.machine.name}`
    : request?.mode === "remove" ? `Remove ${request.machine.name}` : "Add SSH machine";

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
      description={request?.mode === "remove" ? "Its terminals keep running there; only this core stops knowing it." : undefined}
      footer={
        added ? (
          <div className="flex justify-end gap-2">
            <Button variant="primary" size="sm" data-testid="s6c-confirm-identity" onClick={onClose}>Confirm</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>Cancel</Button>
            {request?.mode === "add" && <Button variant="primary" size="sm" loading={busy} disabled={busy} onClick={() => void submitAdd()}>Add machine</Button>}
            {request?.mode === "rename" && <Button variant="primary" size="sm" loading={busy} disabled={busy} onClick={() => void submitRename()}>Rename machine</Button>}
            {request?.mode === "remove" && <Button variant="destructive" size="sm" loading={busy} disabled={busy} data-testid="s6c-remove-confirm" onClick={() => void submitRemove()}>Remove machine</Button>}
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {added ? (
          <>
            <p className="m-0">hc added the machine. It reports:</p>
            <div className="hv-s6c-identity" data-testid="s6c-identity">
              {added.state && <p className="hv-s6c-note">{machineStateWord(added.state)} · {targetLine(added)}</p>}
              <p className="hv-s6c-identity-facts">{identityFacts(added).join(" · ")}</p>
              <p className="hv-s6c-identity-note">{NO_FINGERPRINT_NOTE}</p>
            </div>
            {added.temporary && <p className="hv-s6c-note">Marked temporary: a short-lived sandbox, shown apart from machines that stay.</p>}
          </>
        ) : request?.mode === "add" ? (
          <>
            <TextField label="Name" optional placeholder="Default: the target's host" value={draft.name} disabled={busy}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            <TextField label="Target" placeholder="user@host[:port] or an ~/.ssh/config Host" value={draft.target} disabled={busy}
              onChange={(event) => setDraft({ ...draft, target: event.target.value })} />
            <TextField label="hc session there" optional placeholder="Default: that core's own default" value={draft.session} disabled={busy}
              onChange={(event) => setDraft({ ...draft, session: event.target.value })} />
            <TextField label="Via command" optional placeholder="Instead of ssh, e.g. ssh -p 2222 -i key user@ip" value={draft.via} disabled={busy}
              onChange={(event) => setDraft({ ...draft, via: event.target.value })} />
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={draft.temporary} disabled={busy} onChange={(event) => setDraft({ ...draft, temporary: event.target.checked })} />
              Temporary — a short-lived sandbox for a task, shown apart from machines that stay. hc treats it like any other; remove it with this dialog.
            </label>
            <p className="hv-s6c-identity-note">{NO_FINGERPRINT_NOTE}</p>
          </>
        ) : request?.mode === "rename" ? (
          <>
            <TextField label="New name" value={newName} disabled={busy} placeholder={request.machine.name}
              onChange={(event) => setNewName(event.target.value)} />
            <p className="hv-s6c-note">Only this core's name for it changes. Addresses with the old name stop working.</p>
          </>
        ) : request?.mode === "remove" ? (
          <>
            <p className="m-0">Forget {request.machine.name} ({targetLine(request.machine)}, hc {request.machine.version}, host {request.machine.host})?</p>
            <p className="hv-s6c-note">This runs only on an act connection, and only from this second button — the dialog is the second ask.</p>
          </>
        ) : null}
        {error && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
      </div>
    </Dialog>
  );
}
