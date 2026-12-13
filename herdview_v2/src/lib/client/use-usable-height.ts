"use client";
import { useEffect, type RefObject } from "react";

/**
 * Ticket 12, as v1's App.tsx: a soft keyboard often shrinks only the visual viewport, and `100dvh` does not
 * follow it (iOS Safari, Android Chrome's default `resizes-visual`), so the frame kept its full height and
 * the composer and key row sat under the keyboard. On a phone the visual viewport's height is published as
 * `--hv-usable-height` on the frame and on <body> (sheets and dialogs are portalled beside the frame), and
 * the frame takes `height: var(--hv-usable-height, 100dvh)`. Pinch zoom (scale ≠ 1) is not a keyboard.
 * `data-keyboard="1"` marks the frame while a text field holds the focus and the viewport is well below the
 * tallest height seen at this width.
 */
const KEYBOARD_SHARE = 0.8;

function isTextEntry(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable || element instanceof HTMLTextAreaElement) return true;
  return element instanceof HTMLInputElement && !["button", "checkbox", "radio", "range", "submit", "reset", "file", "color"].includes(element.type);
}

export function useUsableHeight(frame: RefObject<HTMLElement | null>, phone: boolean): void {
  useEffect(() => {
    const el = frame.current;
    const viewport = window.visualViewport;
    if (!phone || !el || !viewport) return;
    let tallest = { width: viewport.width, height: viewport.height };
    const fit = () => {
      if (viewport.width !== tallest.width) tallest = { width: viewport.width, height: viewport.height };
      else if (viewport.height > tallest.height) tallest = { ...tallest, height: viewport.height };
      for (const host of [el, document.body]) {
        // Never taller than the window: a stale or toolbar-grown visual viewport must not push the frame past the screen.
        if (viewport.scale === 1) host.style.setProperty("--hv-usable-height", `${Math.min(viewport.height, window.innerHeight)}px`);
        else host.style.removeProperty("--hv-usable-height");
      }
      const keyboard = viewport.scale === 1 && isTextEntry(document.activeElement) && viewport.height < tallest.height * KEYBOARD_SHARE;
      if (keyboard) el.dataset.keyboard = "1";
      else delete el.dataset.keyboard;
      // iOS pans the page to keep the field in view; the frame now fits the visible part, so undo the pan.
      if (viewport.scale === 1 && window.scrollY !== 0) window.scrollTo(0, 0);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    document.addEventListener("focusin", fit);
    document.addEventListener("focusout", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      document.removeEventListener("focusin", fit);
      document.removeEventListener("focusout", fit);
      el.style.removeProperty("--hv-usable-height");
      document.body.style.removeProperty("--hv-usable-height");
      delete el.dataset.keyboard;
    };
  }, [frame, phone]);
}
