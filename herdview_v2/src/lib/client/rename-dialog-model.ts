/*
 * Ticket 12 (forms): renaming a pane, a tab or a space, as a plain model. No React: the component renders and dispatches.
 *
 * The dialog used to reseed itself while rendering — `shownFor` compared the request object and reset `value` and `error`
 * (`RenameDialog.tsx:41,45-49`) — which reproduced a key for those two but left `busy` outside it, so a request that
 * arrived while a write hung started in a disabled state. Here the request is the model's constructor input: one open, one
 * instance, every value seeded from it, and `busy` lives with the rest so nothing carries across an open.
 *
 * The two rules the dialog computes stay exactly where they were, as one pure function: an empty name is refused with the
 * reason, and a name equal to the current one closes without a write. The reason is a value, not a formatted string, so the
 * model holds no words and the component owns every key.
 */
export type RenameKind = "pane" | "tab" | "space";

/** What the caller owns and hands in: the request is a finished value, not a list that arrives late. */
export interface RenameFormRequest {
  readonly kind: RenameKind;
  /** The name drawn now; the field starts on it. */
  readonly current: string;
  /** The write. A rejection is shown in the dialog. */
  readonly submit: (label: string) => Promise<unknown>;
}

/** An empty name, or a write the backend refused in its own words. */
export type RenameError = { readonly kind: "empty" } | { readonly kind: "refused"; readonly reason: string };

export interface RenameFormState {
  readonly kind: RenameKind;
  readonly current: string;
  readonly value: string;
  readonly error: RenameError | null;
  readonly busy: boolean;
}

/** What Enter does with the text in the field. */
export type RenameVerdict =
  | { readonly kind: "empty" }
  | { readonly kind: "unchanged" }
  | { readonly kind: "send"; readonly label: string };

export function renameVerdict(value: string, current: string): RenameVerdict {
  const label = value.trim();
  if (!label) return { kind: "empty" };
  if (label === current) return { kind: "unchanged" };
  return { kind: "send", label };
}

export interface RenameFormModel {
  getState(): RenameFormState;
  subscribe(listener: () => void): () => void;
  /** Typing clears a reason already shown, as the field always did. */
  setValue(text: string): void;
  /** True when this call started the write, false when one is already running. */
  beginWrite(): boolean;
  /** The empty-name refusal, with the reason derived at draw time from `current`. */
  refuseEmpty(): void;
  /** The backend's own words, kept on the form so it can be tried again. */
  failWrite(reason: string): void;
  endWrite(): void;
  close(): void;
}

export function openRenameForm(request: RenameFormRequest): RenameFormModel {
  const { kind, current } = request;
  let value = current;
  let error: RenameError | null = null;
  let busy = false;
  let ended = false;
  const listeners = new Set<() => void>();

  const build = (): RenameFormState => ({ kind, current, value, error, busy });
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
    setValue(text) {
      commit(() => { value = text; if (error) error = null; });
    },
    beginWrite() {
      if (ended || busy) return false;
      commit(() => { busy = true; error = null; });
      return true;
    },
    refuseEmpty() { commit(() => { error = { kind: "empty" }; }); },
    failWrite(reason) { commit(() => { busy = false; error = { kind: "refused", reason }; }); },
    endWrite() { commit(() => { busy = false; }); },
    close() {
      ended = true;
      listeners.clear();
    },
  };
}
