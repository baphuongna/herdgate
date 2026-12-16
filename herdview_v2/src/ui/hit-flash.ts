/*
 * The one flash a revealed row wears, shared by find-in-chat (learn-05) and Settings search (learn-09): the kit's
 * `--aui-focus` ring plus a soft fill, for a moment, on the element the reader was sent to. Tokens only (K8), one
 * class per entry because `classList.toggle` takes no whitespace.
 *
 * Two durations, not one argument: the chat's match stays lit 1 200 ms — a reader steps through matches and the next
 * flash has to be distinguishable from the last — while a Settings row is a destination, not a step, and keeps its ring
 * for 2 000 ms so it is still lit when the eye arrives after the scroll.
 */

export const HIT_FLASH_CLASSES: readonly string[] = ["rounded-(--aui-radius-md)", "bg-(--aui-subtle)", "ring-2", "ring-(--aui-focus)"];
/** Find in chat: how long a match stays lit. */
export const HIT_FLASH_MS = 1200;
/** Settings search and the `?setting=` deep link: how long the row a reader was sent to stays lit. */
export const SETTING_FLASH_MS = 2000;

/** Add or remove the flash on one element. */
export function setHitFlash(el: Element, on: boolean): void {
  for (const token of HIT_FLASH_CLASSES) el.classList.toggle(token, on);
}

/** Flash `el` for `durationMs`; the returned function ends it early (call it from an effect's cleanup). */
export function flashHit(el: Element, durationMs: number): () => void {
  setHitFlash(el, true);
  const timer = setTimeout(() => setHitFlash(el, false), durationMs);
  return () => {
    clearTimeout(timer);
    setHitFlash(el, false);
  };
}
