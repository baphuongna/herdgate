/*
 * Ticket 12 (forms): the herdr-core machine dialog's state as a plain model — add, rename or remove one machine. No
 * React: the component subscribes and dispatches.
 *
 * `request` stays one value owned by the caller (the 2f471ce5 fix recorded at `MachineDialog.tsx:11-12`: a menu pick that
 * opens remove right after a rename closed must not be wiped by that dialog's own close) and it is this model's only
 * constructor input. What changes is `added`: it was a flag outside the mode that outranked it in the body and the footer
 * (`MachineDialogBody.tsx:62,81`), so a rename picked in that window drew the identity panel instead of its field. Here it
 * is part of one state machine — `mode` decides which form is drawn, `phase` says whether an add has settled — and only
 * an add can leave `phase: "form"`. A rename request therefore cannot draw the identity panel at all.
 *
 * `busy` and `error` live here too, and a write is started once (`beginWrite` answers false while one is running), so no
 * instance carries a half-finished write into the next open.
 */
import type { HcMachineView } from "./s6-machines-rpc.ts";

export type MachineDialogRequest =
  | { mode: "add" }
  | { mode: "rename"; machine: HcMachineView }
  | { mode: "remove"; machine: HcMachineView };

export type MachineMode = MachineDialogRequest["mode"];
/** `form` while the mode's fields are drawn; `added` once `machine.add` answered and its identity is shown. */
export type MachinePhase = "form" | "added";

export interface MachineDraft {
  name: string;
  session: string;
  target: string;
  via: string;
  temporary: boolean;
}

/** The add form starts blank, every time: the model hands out its own copy so no open can inherit another's edits. */
export const BLANK_MACHINE_DRAFT: MachineDraft = { name: "", session: "", target: "", via: "", temporary: false };

export interface MachineFormState {
  readonly mode: MachineMode;
  readonly phase: MachinePhase;
  /** The machine a rename or remove asks about, captured from the request; null for add. */
  readonly machine: HcMachineView | null;
  readonly draft: MachineDraft;
  /** The new name typed into a rename; empty on open, so the field starts blank with the current name as its placeholder. */
  readonly newName: string;
  readonly busy: boolean;
  readonly error: string | null;
  /** What hc answered to `machine.add`; drawn only while `phase` is `added`. */
  readonly added: HcMachineView | null;
}

export interface MachineFormModel {
  getState(): MachineFormState;
  subscribe(listener: () => void): () => void;
  setDraft(draft: MachineDraft): void;
  setNewName(text: string): void;
  /** True when this call started the write, false when one is already running (the old `inFlight` ref). */
  beginWrite(): boolean;
  failWrite(error: string): void;
  endWrite(): void;
  /** `machine.add` answered: the identity panel replaces the form. Ignored outside add mode, and for an answer hc left unreadable. */
  setAdded(added: HcMachineView | null): void;
  close(): void;
}

export function openMachineForm(request: MachineDialogRequest): MachineFormModel {
  const machine = request.mode === "add" ? null : request.machine;
  let draft: MachineDraft = { ...BLANK_MACHINE_DRAFT };
  let newName = "";
  let phase: MachinePhase = "form";
  let added: HcMachineView | null = null;
  let busy = false;
  let error: string | null = null;
  let ended = false;
  const listeners = new Set<() => void>();

  const build = (): MachineFormState => ({ mode: request.mode, phase, machine, draft, newName, busy, error, added });
  let state = build();

  const commit = (change: () => void): void => {
    if (ended) return;
    change();
    state = build();
    for (const listener of listeners) listener();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      if (ended) return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setDraft(next) { commit(() => { draft = next; }); },
    setNewName(text) { commit(() => { newName = text; }); },
    beginWrite() {
      if (ended || busy) return false;
      commit(() => { busy = true; error = null; });
      return true;
    },
    failWrite(message) { commit(() => { busy = false; error = message; }); },
    endWrite() { commit(() => { busy = false; }); },
    setAdded(view) {
      // Only an add has an identity to show: a rename or remove request keeps its own form.
      if (request.mode !== "add" || !view) return;
      commit(() => { added = view; phase = "added"; });
    },
    close() {
      ended = true;
      listeners.clear();
    },
  };
}
