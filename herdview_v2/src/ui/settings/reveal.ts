/*
 * learn-09: the reveal both ways in — a picked search result and a `#settings/<section>?setting=<id>` deep link. The row
 * named in `lib/client/settings-meta.ts` is scrolled to the middle of its scroller, lit for `SETTING_FLASH_MS` with the
 * same ring find-in-chat uses, and its control takes the focus, so the reader can change the setting without hunting.
 *
 * The element keeps its own `data-testid` while it is lit only insofar as the flash names it `settings.highlight` (the
 * suites watch for that one); `data-setting-id` never changes, which is how a suite names the row either way.
 */
import { useEffect } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { jumpBehavior } from "@/ui/chat/follow-bottom";
import { flashHit, SETTING_FLASH_MS } from "@/ui/hit-flash";

/** A reveal request: the row's id and a stamp, so picking the same row twice reveals it twice. */
export interface SettingRevealRequest {
  readonly id: string;
  readonly at: number;
}

const reducedMotion = (): boolean =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The first control inside a row: what the reader would reach for. */
const CONTROL = 'input, select, textarea, button, [role="radio"], a[href]';

export function revealSetting(id: string): SettingRevealRequest {
  return { id, at: Date.now() };
}

/**
 * Reveal `target` inside `within` — the page and the layer both draw the same rows, and with the layer open over the page
 * the reader's row is the one inside the layer. Scoping by the surface's own testid is what keeps the light on it.
 */
export function useSettingReveal(target: SettingRevealRequest | null, within: string): void {
  useEffect(() => {
    if (!target) return;
    const row = document.querySelector<HTMLElement>(within)?.querySelector<HTMLElement>(`[data-setting-id="${CSS.escape(target.id)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: jumpBehavior(reducedMotion()) });
    row.querySelector<HTMLElement>(CONTROL)?.focus({ preventScroll: true });
    const own = row.getAttribute("data-testid");
    row.setAttribute("data-testid", TESTID.settings.highlight);
    const restore = (): void => {
      if (own === null) row.removeAttribute("data-testid");
      else row.setAttribute("data-testid", own);
    };
    const stop = flashHit(row, SETTING_FLASH_MS);
    const timer = setTimeout(restore, SETTING_FLASH_MS);
    return () => {
      stop();
      clearTimeout(timer);
      restore();
    };
  }, [target, within]);
}
