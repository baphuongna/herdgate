/*
 * Kit recipe 25 — Focus: where the keyboard is once a row has gone, or once one has arrived (learned
 * from `screens/settings-security/focus.ts` at TavrixUI `main` 7a8b511, whose other settings screens
 * import it from its chunk). A list whose rows own the control that removes them otherwise drops the
 * focus onto the page body, so the next Tab starts over at the top of the dialog.
 *
 * Call `focusAfterRemove` *before* the state change: it reads the row's position now and moves the
 * focus one task later, when React has re-rendered — the element that held the focus is gone by then.
 * Settings' touch key row (Settings → Keyboard) drops and adds rows; any screen with such a list may
 * call the same two helpers. `useReturnFocus` is the same idea for an inline form: it hands the focus
 * back to the control that opened the form once the form closes.
 */
import { useEffect, useRef } from "react";

/** The row a control lives in: an `<li>`, a `[role=row]`, a `[data-row]`, else its own parent. */
function rowOf(control: HTMLElement): HTMLElement | null {
  return control.closest<HTMLElement>("li, [role=row], [data-row]") ?? control.parentElement;
}

/** Focus the row at `index` (clamped to the last row), or the list itself once no row is left. */
export function focusRowAt(list: HTMLElement | null | undefined, index: number, selector = "button"): void {
  if (!list?.isConnected) return;
  const rows = [...list.children] as HTMLElement[];
  if (rows.length === 0) {
    // An empty list is not a tab stop of its own; it takes the focus once, so the keyboard is not lost.
    list.tabIndex = -1;
    list.focus({ preventScroll: true });
    return;
  }
  const row = rows[Math.max(0, Math.min(index, rows.length - 1))];
  const target = row?.querySelector<HTMLElement>(selector);
  (target ?? row)?.focus({ preventScroll: true });
}

/**
 * Call before a control takes its own row away: once it is gone, the same control in the row that
 * moved into its place gets the focus (the last row when the removed one was last; the list itself
 * when none is left; the first control of whatever replaced the whole list).
 */
export function focusAfterRemove(control: HTMLElement | null | undefined, selector = "button") {
  const row = control ? rowOf(control) : null;
  const list = row?.parentElement ?? null;
  if (!row || !list) return;
  const index = [...list.children].indexOf(row);
  const parent = list.parentElement;
  const position = parent ? [...parent.children].indexOf(list) : -1;
  window.setTimeout(() => {
    if (!list.isConnected) {
      // The list went as a whole (its section unmounted): the control that took its place keeps the keyboard here.
      parent?.children[position]?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      return;
    }
    focusRowAt(list, index, selector);
  }, 0);
}

/**
 * Hands the focus back when an inline form closes: `refFor(key)` registers the control that opened
 * it; once `open` turns falsy, the control registered under the previous key gets the focus.
 */
export function useReturnFocus<K extends string>(open: K | false | null | undefined) {
  const controls = useRef<Partial<Record<K, HTMLElement | null>>>({});
  const previous = useRef(open);
  useEffect(() => {
    if (!open && previous.current) controls.current[previous.current]?.focus({ preventScroll: true });
    previous.current = open;
  }, [open]);
  return (key: K) => (el: HTMLElement | null) => {
    controls.current[key] = el;
  };
}
