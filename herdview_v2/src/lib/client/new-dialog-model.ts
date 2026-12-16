/*
 * Ticket 12 (forms, the New… dialog): the dialog's state as a plain model, Paseo's form law applied — one instance per
 * open (`openNewForm`), commands that change it, late host data fed in by `applyHostState`, `close()` to end it. No React:
 * the component subscribes and dispatches, and nothing here touches the DOM.
 *
 * Why the shape is what it is (the audit's cells 1–5):
 *   - the kind, the four texts, `busy` and `error` live here, so a closed dialog can hold none of them (R1/R3: the old
 *     `useEffect` reset them after the commit that opened the dialog, so a reopen painted one frame with the last
 *     session's kind and text, and Enter in that frame submitted them);
 *   - the host is captured at open (`openedHost`) and submit is allowed only to it (`createTargetAllowed`), the same rule
 *     the dialog enforced with a ref;
 *   - "the host has not answered yet" is state (`resolution`), not a live read at submit time (R4): the old dialog offered
 *     whatever `hello === null` happened to allow and only found out at submit that there was nowhere to create;
 *   - the option list is the model's snapshot and the picked kind keeps its label (R5), so a host that stops offering the
 *     selected kind cannot blank the selection — the Create button says why instead.
 *
 * The host's answer arrives after the dialog is open, so `applyHostState` is the one input for it. It never touches what
 * the user typed or picked; the only thing it re-derives is the *seeded* kind, and only while the user has not picked one
 * and the dialog was opened before the host answered (the R4 symptom: opening on an idle host left the dialog on Space
 * for good).
 */
import type { MessageKey } from "../i18n.ts";
import { createTargetAllowed } from "./create-target.ts";
import { defaultKind, type NewKind } from "./new-defaults.ts";

export type NewView = "workbench" | "agents" | "machines" | "insights" | "catalog";
/** What the one dialog creates: `defaultKind`'s four, plus a worktree (which has its own branch/base fields). */
export type NewDialogKind = NewKind | "worktree";
/** How much of the host we have: `idle` = nothing asked yet, `pending` = asked, no answer, `complete` = the answer is in. */
export type NewResolution = "idle" | "pending" | "complete";

export interface NewKindOption {
  readonly value: NewDialogKind;
  readonly label: MessageKey;
}

/** The order the segmented control draws, as the dialog always has. */
export const NEW_DIALOG_KINDS: readonly NewDialogKind[] = ["space", "tab", "pane", "worktree", "terminal"];

const KIND_LABEL: Readonly<Record<NewDialogKind, MessageKey>> = {
  space: "shell.new.space",
  tab: "shell.new.tab",
  pane: "shell.new.pane",
  worktree: "shell.new.worktree",
  terminal: "shell.new.terminal",
};

/** Everything the form reads from the host, as one value. `resolution` is derived from the transport by `resolutionOf`. */
export interface NewHostOutlook {
  readonly hostId: string;
  /** `TransportStatus` of that host, as the session reports it. */
  readonly status: string;
  readonly canAct: boolean;
  /** Spaces the host reports; 0 means the Explorer is empty and a Space must come first. */
  readonly spaces: number;
  /** The focused pane is a Herdr pane this host can split right now. */
  readonly canSplit: boolean;
  readonly tuiOnline: boolean;
  readonly hcOnline: boolean;
  readonly resolution: NewResolution;
}

/** The declared inputs of one open: the outlook plus the view it was opened from (fixed for the life of the model). */
export interface NewFormSnapshot extends NewHostOutlook {
  readonly view: NewView;
}

export interface NewFormState {
  readonly view: NewView;
  /** The host the dialog opened on: submit goes there and nowhere else. */
  readonly openedHost: string;
  readonly kind: NewDialogKind;
  /** The kinds this host offers, in drawing order, with the picked one kept even after the host drops it (R5). */
  readonly options: readonly NewKindOption[];
  readonly label: string;
  readonly cwd: string;
  readonly branch: string;
  readonly base: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly resolution: NewResolution;
  readonly canSubmit: boolean;
  /** Why Create is off, as a key for the dialog to draw; null when it is on. */
  readonly refusal: MessageKey | null;
}

export interface NewFormModel {
  getState(): NewFormState;
  subscribe(listener: () => void): () => void;
  setKind(kind: NewDialogKind): void;
  setLabel(text: string): void;
  setCwd(text: string): void;
  setBranch(text: string): void;
  setBase(text: string): void;
  /** L9: the submit disables at once, before the first await. */
  beginSubmit(): void;
  /** A create the host refused or the network dropped: the words stay on the form. */
  failSubmit(error: string): void;
  /** The host's answer (or its absence) after the dialog opened. */
  applyHostState(outlook: NewHostOutlook): void;
  close(): void;
}

/** What a session state means for this form: nothing asked yet, asked but unanswered, or the answer is in. */
export function resolutionOf(status: string, helloed: boolean): NewResolution {
  if (status === "online" && helloed) return "complete";
  return status === "idle" || status === "offline" ? "idle" : "pending";
}

const outlookOf = (snapshot: NewFormSnapshot): NewHostOutlook => ({
  hostId: snapshot.hostId,
  status: snapshot.status,
  canAct: snapshot.canAct,
  spaces: snapshot.spaces,
  canSplit: snapshot.canSplit,
  tuiOnline: snapshot.tuiOnline,
  hcOnline: snapshot.hcOnline,
  resolution: snapshot.resolution,
});

/** The kinds this host offers: Pane needs a splittable Herdr pane, Worktree a writable Herdr, Terminal a live hc. */
function offeredKinds(outlook: NewHostOutlook): NewDialogKind[] {
  return NEW_DIALOG_KINDS.filter((kind) =>
    (kind !== "pane" || outlook.canSplit)
    && (kind !== "worktree" || (outlook.tuiOnline && outlook.canAct))
    && (kind !== "terminal" || outlook.hcOnline));
}

const optionOf = (kind: NewDialogKind): NewKindOption => ({ value: kind, label: KIND_LABEL[kind] });

/**
 * Opening the dialog: every value comes from the snapshot, and the kind from `defaultKind` — the rule is the same one the
 * dialog used, so where the operator stands still decides what it opens on.
 */
export function openNewForm(snapshot: NewFormSnapshot): NewFormModel {
  const view = snapshot.view;
  let outlook = outlookOf(snapshot);
  /** Fixed at open: the host the operator opened this on, never re-read from the fleet. */
  const openedHost = snapshot.hostId;
  let kind: NewDialogKind = defaultKind({ view, spaces: outlook.spaces, canSplit: outlook.canSplit, hcOnline: outlook.hcOnline });
  /** True once the operator chose a kind: from then on no late host data may re-seed it. */
  let picked = false;
  /** True once the kind has been seeded against a host that has answered. */
  let seeded = outlook.resolution === "complete";
  let label = "";
  let cwd = "";
  let branch = "";
  let base = "";
  let busy = false;
  let error: string | null = null;
  let ended = false;
  const listeners = new Set<() => void>();

  const optionsNow = (): NewKindOption[] => {
    const offered = offeredKinds(outlook);
    // R5: the picked kind keeps its option (and so its label) even when the host stops offering it; the refusal names it.
    return NEW_DIALOG_KINDS.filter((value) => value === kind || offered.includes(value)).map(optionOf);
  };

  const refusalNow = (): MessageKey | null => {
    if (outlook.resolution !== "complete") return "shell.new.waitingHost";
    if (!createTargetAllowed(openedHost, outlook.hostId, outlook.status, outlook.canAct)) return "explorer.creationStale";
    if (!offeredKinds(outlook).includes(kind)) return "shell.new.kindGone";
    if (kind === "tab" && outlook.spaces === 0) return "explorer.emptyNothingBody";
    return null;
  };

  const build = (): NewFormState => {
    const refusal = refusalNow();
    return {
      view,
      openedHost,
      kind,
      options: optionsNow(),
      label,
      cwd,
      branch,
      base,
      busy,
      error,
      resolution: outlook.resolution,
      canSubmit: !busy && refusal === null,
      refusal,
    };
  };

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
    setKind(next) {
      // A pick outlives every later host answer, and it is what makes the seed final.
      commit(() => { kind = next; picked = true; error = null; });
    },
    setLabel(text) { commit(() => { label = text; }); },
    setCwd(text) { commit(() => { cwd = text; }); },
    setBranch(text) { commit(() => { branch = text; }); },
    setBase(text) { commit(() => { base = text; }); },
    beginSubmit() { commit(() => { busy = true; error = null; }); },
    failSubmit(message) { commit(() => { busy = false; error = message; }); },
    applyHostState(next) {
      commit(() => {
        outlook = next;
        if (next.resolution !== "complete" || seeded) return;
        seeded = true;
        // The seed was made from a host that had not answered; if the operator has not picked since, it is re-derived
        // once, from the host's real answer. Typed text is never touched.
        if (!picked) kind = defaultKind({ view, spaces: next.spaces, canSplit: next.canSplit, hcOnline: next.hcOnline });
      });
    },
    close() {
      ended = true;
      listeners.clear();
    },
  };
}

/** The one way late host data enters an open form: everything the dialog reads from the host, applied as a value. */
export function applyHostState(model: NewFormModel, outlook: NewHostOutlook): void {
  model.applyHostState(outlook);
}
