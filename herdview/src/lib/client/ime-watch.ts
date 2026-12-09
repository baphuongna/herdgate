/*
 * V2 (09/12/2026): the DOM half of the keyboard log (ime-log.ts) and the net under xterm's IME path.
 *
 * The log: every keyboard, composition and input event on xterm's textarea, each emission xterm
 * makes, the textarea's focus and the grid's size — metadata only, see ime-log.ts.
 *
 * The net: xterm.js 6 forwards an `input` whose inputType is `insertText` only when it saw no keydown
 * for it (`!ev.composed || !this._keyDownSeen`, CoreBrowserTerminal.ts `_inputEvent`), and a keydown
 * is forgotten by its keyup. A soft keyboard that reports `Unidentified` keys and no keyup (measured
 * in Chrome: keydown key=Unidentified kc=0, then insertText) leaves every such character in the
 * textarea, unforwarded. So an `insertText` that is new text (the textarea grew with it) and not
 * part of a composition is forwarded here when xterm has emitted nothing for it one task later:
 * xterm's own paths all run within the next macrotask (keydown at once, `_inputEvent` at once,
 * compositionend and "any textarea changes" in a 0 ms timeout), so a later silence means it was
 * missed. "Emitted nothing for it" is read against the counter taken before xterm's listener ran:
 * xterm does not cancel the events it handles (measured: defaultPrevented stays false), and a
 * listener on the textarea itself always runs after xterm's, so the mark is taken by capture
 * listeners on the textarea's parent. Never second-guessed: a composition (nothing is forwarded here
 * while one is open), and an `insertText` that added nothing — Safari ends a composition and then
 * reports the committed text once more as `insertText`; that text is already on its way.
 */
import type { Terminal } from "@xterm/xterm";
import { codePoints, imeEntryOf, imeNetTakes, recordIme } from "./ime-log.ts";

/** How long the net waits for xterm before forwarding a character xterm left behind. */
export const IME_NET_DELAY_MS = 120;

const EVENT_KINDS = [
  "keydown", "keyup", "keypress", "beforeinput", "input",
  "compositionstart", "compositionupdate", "compositionend",
] as const;

export interface ImeWatchOptions {
  /** Forward text to the pane the way xterm's own path would (same scope rules, same encoding). */
  forward(text: string): void;
  /** Whether typing into this terminal is allowed right now. */
  canType(): boolean;
}

/** Watch xterm's textarea; returns the function that stops watching. */
export function watchIme(term: Terminal, options: ImeWatchOptions): () => void {
  const textarea = term.textarea;
  // Without the textarea's parent there is no place to read the marks from before xterm: log only, no net.
  if (!textarea?.parentElement) return () => {};
  const parent = textarea.parentElement;
  let xtermEmitted = 0;
  let netEmitted = 0;
  let composing = false;
  let disposed = false;
  // xterm's own `input` count when the current input event reached the textarea's parent — i.e. before xterm saw it.
  let mark = 0;
  // The textarea before the change the current input event reports. Read again after every input, so an
  // input without a beforeinput counts as "nothing added".
  let valueBefore = textarea.value;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const at = (): number => Math.round(performance.now());
  const note = (event: Event): void => {
    if (disposed) return;
    recordIme(imeEntryOf(event, codePoints(textarea.value), xtermEmitted + netEmitted));
  };
  const onComposition = (event: Event): void => {
    composing = event.type === "compositionstart";
    note(event);
  };
  const onInput = (event: Event): void => {
    note(event);
    const input = event as InputEvent;
    // Only text that is new to the textarea; read again after every input, so an input without a beforeinput counts as "nothing added".
    const grew = textarea.value.length > valueBefore.length;
    valueBefore = textarea.value;
    if (disposed || !imeNetTakes({
      composing, isComposing: input.isComposing, inputType: input.inputType, data: input.data ?? "",
      prevented: event.defaultPrevented, grew, canType: options.canType(),
    })) return;
    const text = input.data ?? "";
    // One timer per event: a second character must not cancel the first one's check.
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (disposed || xtermEmitted !== mark || !options.canType()) return;
      options.forward(text);
      const chars = codePoints(text);
      netEmitted += chars;
      recordIme({ at: at(), kind: "emit", via: "net", chars, emitted: xtermEmitted + netEmitted });
    }, IME_NET_DELAY_MS);
    timers.add(timer);
  };
  const onFocus = (event: FocusEvent): void => {
    if (disposed) return;
    recordIme({ at: at(), kind: event.type === "focusin" ? "focus" : "blur", act: options.canType(), emitted: xtermEmitted + netEmitted });
  };
  // Before xterm's listeners (listeners on the textarea itself run in registration order, and xterm's came first).
  const onInputReaching = (): void => { mark = xtermEmitted; };
  const onBeforeInput = (): void => { valueBefore = textarea.value; };
  for (const kind of EVENT_KINDS) {
    if (kind === "compositionstart" || kind === "compositionend") textarea.addEventListener(kind, onComposition);
    else textarea.addEventListener(kind, kind === "input" ? onInput : note);
  }
  textarea.addEventListener("focusin", onFocus);
  textarea.addEventListener("focusout", onFocus);
  parent.addEventListener("input", onInputReaching, true);
  parent.addEventListener("beforeinput", onBeforeInput, true);
  const data = term.onData((text) => {
    if (disposed) return;
    const chars = codePoints(text);
    xtermEmitted += chars;
    recordIme({ at: at(), kind: "emit", via: "xterm", chars, emitted: xtermEmitted + netEmitted });
  });
  const resize = term.onResize(({ cols, rows }) => {
    if (disposed) return;
    recordIme({ at: at(), kind: "resize", cols, rows, emitted: xtermEmitted + netEmitted });
  });
  return () => {
    disposed = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    for (const kind of EVENT_KINDS) {
      textarea.removeEventListener(kind, kind === "input" ? onInput : kind === "compositionstart" || kind === "compositionend" ? onComposition : note);
    }
    textarea.removeEventListener("focusin", onFocus);
    textarea.removeEventListener("focusout", onFocus);
    parent.removeEventListener("input", onInputReaching, true);
    parent.removeEventListener("beforeinput", onBeforeInput, true);
    data.dispose();
    resize.dispose();
  };
}
