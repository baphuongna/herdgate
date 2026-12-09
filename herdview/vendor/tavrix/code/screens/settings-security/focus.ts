/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useRef } from "react";

/*
 * Settings Security's focus helpers, which upstream's other settings screens (Members, Models, Preferences, Privacy,
 * Subscription) import from its chunk. Kept free of CSS so importing them doesn't pull in the screen's styles.
 */

/**
 * Call before a button takes its row away: once it's gone, focus the button matching `selector` now at the same
 * position in that list (or the last one; the list itself when it's empty; when the whole list went, the first button
 * of whatever replaced it).
 */
export function focusAfterRemove(button: HTMLElement | null | undefined, selector = ".ui-ss-remove") {
  const list = button?.closest<HTMLElement>("[role=table], [role=list], section");
  if (!button || !list) return;
  const own = button.closest(selector) ?? button.closest("[role=row], [role=listitem], .ui-sg-row")?.querySelector(selector);
  const index = [...list.querySelectorAll(selector)].indexOf(own as Element);
  const parent = list.parentElement;
  const position = parent ? [...parent.children].indexOf(list) : -1;
  setTimeout(() => {
    if (!list.isConnected) {
      parent?.children[position]?.querySelector("button")?.focus();
      return;
    }
    const left = [...list.querySelectorAll<HTMLElement>(selector)];
    const next = left[Math.max(0, Math.min(index, left.length - 1))];
    if (next) return next.focus();
    list.tabIndex = -1;
    list.focus();
  });
}

/**
 * Hands focus back when an inline form closes: `refFor(key)` registers the button that opened it; once `open`
 * turns falsy, the button registered under the previous key gets focus.
 */
export function useReturnFocus<K extends string>(open: K | false | null | undefined) {
  const buttons = useRef<Partial<Record<K, HTMLElement | null>>>({});
  const previous = useRef(open);
  useEffect(() => {
    if (!open && previous.current) buttons.current[previous.current]?.focus();
    previous.current = open;
  }, [open]);
  return (key: K) => (el: HTMLElement | null) => {
    buttons.current[key] = el;
  };
}
