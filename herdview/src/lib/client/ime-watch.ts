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
 * xterm's own paths all run within the next macrotask (keydown and keypress at once, `_inputEvent`
 * at once, compositionend in a 0 ms timeout), so a later silence means it was missed. "Emitted
 * nothing for it" is read from the start of the key: the mark is taken when the keydown reaches the
 * textarea's parent — before xterm's listeners (listeners on the textarea itself run after xterm's,
 * and a listener on the textarea would always be too late for a key xterm sends at keydown or
 * keypress: measured 10/12, a space key event then sent the space twice, the owner's phone typed
 * "ismobile  still") — and again after every input event, so a commit with no key event is judged
 * on its own.
 *
 * The echo: a phone keyboard may deliver a space as a key event *and* let the browser insert it, so
 * an `input` follows carrying the very character xterm just sent. xterm leaves it (it saw the
 * keydown) — but after a keyup it would send it again (measured: keydown, keyup, commit → twice,
 * before this net existed). Such an echo — the same character as a keydown xterm emitted for, the
 * first input after it, or any input before its keyup — is stopped here, before xterm sees it.
 * Never second-guessed: a composition (nothing is forwarded or stopped here while one is open),
 * a key xterm sent nothing for, and an `insertText` that added nothing — Safari ends a composition
 * and then reports the committed text once more as `insertText`; that text is already on its way.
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
  // xterm's own emission count before xterm saw the last keydown, and again after every input event: the
  // point the next input is judged from.
  let mark = 0;
  // The last keydown: its `key`, the count before xterm saw it (so "xterm sent for this key" is known
  // later), whether its keyup came, and whether the echo a keyboard may add after the keyup was
  // already stopped.
  let key: { name: string; before: number; open: boolean; afterUp: boolean } | null = null;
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
    key = null;
    note(event);
  };
  const onKeyDown = (event: Event): void => {
    // Runs after xterm's keydown: `key` names what was pressed, whether or not xterm sent for it.
    if (!disposed) key = { name: (event as KeyboardEvent).key, before: mark, open: true, afterUp: false };
    note(event);
  };
  const onKeyUp = (event: Event): void => {
    if (key) key.open = false;
    note(event);
  };
  const afterInput = (): void => {
    mark = xtermEmitted;
    key = null;
    valueBefore = textarea.value;
  };
  const onInput = (event: Event): void => {
    note(event);
    const input = event as InputEvent;
    // Only text that is new to the textarea; read again after every input, so an input without a beforeinput counts as "nothing added".
    const grew = textarea.value.length > valueBefore.length;
    const from = mark;
    afterInput();
    if (disposed || !imeNetTakes({
      composing, isComposing: input.isComposing, inputType: input.inputType, data: input.data ?? "",
      prevented: event.defaultPrevented, grew, canType: options.canType(),
    })) return;
    const text = input.data ?? "";
    // One timer per event: a second character must not cancel the first one's check.
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (disposed || xtermEmitted !== from || !options.canType()) return;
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
  const onKeyDownReaching = (): void => { mark = xtermEmitted; key = null; };
  const onInputReaching = (event: Event): void => {
    const input = event as InputEvent;
    if (disposed || !key || key.before === xtermEmitted || composing || input.isComposing || input.inputType !== "insertText") return;
    // The echo of a key xterm already sent: as often as it comes before the keyup (a keyboard may send
    // the key event *and* commit the character), and once after it.
    if (input.data !== key.name || (!key.open && key.afterUp)) return;
    key.afterUp = !key.open;
    event.stopImmediatePropagation();
    recordIme({ ...imeEntryOf(event, codePoints(textarea.value), xtermEmitted + netEmitted), stopped: true });
    mark = xtermEmitted;
    valueBefore = textarea.value;
  };
  const onBeforeInput = (): void => { valueBefore = textarea.value; };
  for (const kind of EVENT_KINDS) {
    if (kind === "compositionstart" || kind === "compositionend") textarea.addEventListener(kind, onComposition);
    else textarea.addEventListener(kind, kind === "input" ? onInput : kind === "keydown" ? onKeyDown : kind === "keyup" ? onKeyUp : note);
  }
  textarea.addEventListener("focusin", onFocus);
  textarea.addEventListener("focusout", onFocus);
  parent.addEventListener("keydown", onKeyDownReaching, true);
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
      textarea.removeEventListener(kind, kind === "input" ? onInput : kind === "keydown" ? onKeyDown : kind === "keyup" ? onKeyUp : kind === "compositionstart" || kind === "compositionend" ? onComposition : note);
    }
    textarea.removeEventListener("focusin", onFocus);
    textarea.removeEventListener("focusout", onFocus);
    parent.removeEventListener("keydown", onKeyDownReaching, true);
    parent.removeEventListener("input", onInputReaching, true);
    parent.removeEventListener("beforeinput", onBeforeInput, true);
    data.dispose();
    resize.dispose();
  };
}
