/*
 * V2 (09/12/2026): what a soft keyboard actually sends to a pane — kept so Diagnostics can show it
 * and "Copy report" can carry it. Why: Vietnamese typed on a phone reached the pane in every
 * emulation (Chrome, IME through CDP) and still did not on the owner's, and nothing on this side
 * could say what his keyboard had sent. So the terminal's textarea is watched (ime-watch.ts) and
 * every keyboard, composition and input event around it is recorded here as metadata only: the
 * event's kind and inputType, the key's *name* (a single character is "<chr>"), its keyCode when
 * that names a key rather than a letter, whether a composition was open, how long the inserted text
 * and xterm's textarea were, whether xterm cancelled the event, and how much text had been forwarded
 * to the pane so far by every path. Never a character: a terminal takes passwords, and the report
 * is meant to be pasted to someone else. This file reads the DOM only in `imeEnv()`.
 */
import { useSyncExternalStore } from "react";
import { readInputMode } from "./input-mode.ts";
import { telexEnabled } from "./telex.ts";

/** Key codes that name a key. Any other code between 32 and 222 names a character, so it is masked. */
const NAMED_KEYCODES: ReadonlySet<number> = new Set([
  0, 8, 9, 13, 16, 17, 18, 19, 20, 27, 33, 34, 35, 36, 37, 38, 39, 40, 45, 46, 91, 92, 93, 224, 229,
  ...Array.from({ length: 12 }, (_, i) => 112 + i),
]);

export const IME_LOG_LIMIT = 80;
/** "60 dòng cuối": what the report carries. */
export const IME_REPORT_LIMIT = 60;

export type ImeKind =
  | "keydown" | "keyup" | "keypress"
  | "beforeinput" | "input"
  | "compositionstart" | "compositionupdate" | "compositionend"
  | "focus" | "blur" | "emit" | "resize";

export interface ImeEntry {
  /** Milliseconds since the page loaded (`performance.now()`), rounded. */
  at: number;
  kind: ImeKind;
  /** An InputEvent's `inputType`. */
  inputType?: string;
  /** The key's name; a single character is "<chr>". */
  key?: string;
  /** keyCode when it names a key; -1 when it would name a character. */
  keyCode?: number;
  /** Whether the browser reported a composition open for this event. */
  composing?: boolean;
  /** Code points this event inserted. */
  dataLen?: number;
  /** Code points in xterm's textarea after the event. */
  valueLen?: number;
  /** xterm (or an earlier listener) called preventDefault. */
  prevented?: boolean;
  /** Code points forwarded to the pane so far, by every path. */
  emitted?: number;
  /** `xterm` for xterm's own path, `net` for the V2 net (ime-watch.ts). */
  via?: "xterm" | "net";
  /** An emission's size. */
  chars?: number;
  cols?: number;
  rows?: number;
  /** focus/blur: whether typing was allowed at that moment. */
  act?: boolean;
  /** An `input` the net stopped before xterm saw it: the echo of a key xterm had already sent (ime-watch.ts). */
  stopped?: boolean;
}

/** The device and settings the events were typed under — nothing that names the user. */
export interface ImeEnv {
  coarse: boolean | null;
  hover: boolean | null;
  touchPoints: number | null;
  viewport: string;
  visual: string | null;
  inputMode: string;
  lang: string;
  platform: string;
  /** Telex is rewriting the letters on their way out (telex.ts). */
  telex: boolean;
}

export function codePoints(text: string): number {
  let count = 0;
  for (const _ of text) count += 1;
  return count;
}

/** A keyCode as the log may keep it: the number when it names a key, -1 when it would name a character. */
export function imeKeyCode(key: string | undefined, keyCode: number | undefined): number | undefined {
  if (keyCode === undefined) return undefined;
  if (key !== undefined && key.length === 1) return -1;
  return NAMED_KEYCODES.has(keyCode) ? keyCode : -1;
}

/**
 * One DOM event as an entry. `valueLen` is the textarea's length after the event, `emitted` the
 * counter of forwarded code points at that moment. Listeners run after xterm's own, so
 * `defaultPrevented` is xterm's decision.
 */
export function imeEntryOf(event: Event, valueLen: number | undefined, emitted: number, now = performance.now()): ImeEntry {
  const at = Math.round(now);
  const type = event.type as ImeKind;
  if (type === "keydown" || type === "keyup" || type === "keypress") {
    const keyboard = event as KeyboardEvent;
    return {
      at, kind: type,
      key: keyboard.key === undefined ? undefined : keyboard.key.length === 1 ? "<chr>" : keyboard.key,
      keyCode: imeKeyCode(keyboard.key, keyboard.keyCode),
      composing: keyboard.isComposing,
      valueLen, emitted, prevented: event.defaultPrevented || undefined,
    };
  }
  if (type === "input" || type === "beforeinput" || type === "compositionupdate" || type === "compositionstart" || type === "compositionend") {
    const input = event as InputEvent;
    const data = input.data ?? "";
    return {
      at, kind: type,
      inputType: input.inputType === undefined ? undefined : redact(input.inputType),
      composing: input.isComposing,
      dataLen: data ? codePoints(data) : undefined,
      valueLen, emitted, prevented: event.defaultPrevented || undefined,
    };
  }
  return { at, kind: type, valueLen, emitted, prevented: event.defaultPrevented || undefined };
}

/** An `inputType` from the spec's names; anything else is "other" (a browser could send text here). */
const INPUT_TYPES: ReadonlySet<string> = new Set([
  "insertText", "insertCompositionText", "insertReplacementText", "insertFromPaste", "insertFromDrop", "insertFromYank",
  "insertLineBreak", "insertParagraph", "insertTranspose", "insertLink", "deleteWordBackward", "deleteWordForward",
  "deleteSoftLineBackward", "deleteSoftLineForward", "deleteEntireSoftLine", "deleteHardLineBackward", "deleteHardLineForward",
  "deleteByDrag", "deleteByCut", "deleteContent", "deleteContentBackward", "deleteContentForward", "historyUndo", "historyRedo",
  "formatBold", "formatItalic", "formatUnderline", "formatStrikeThrough", "formatSuperscript", "formatSubscript",
  "formatJustifyFull", "formatJustifyCenter", "formatJustifyRight", "formatJustifyLeft", "formatIndent", "formatOutdent",
  "formatRemove", "formatSetBlockTextDirection", "formatSetInlineTextDirection", "formatBackColor", "formatFontColor",
  "formatFontName",
]);
function redact(inputType: string): string {
  return INPUT_TYPES.has(inputType) ? inputType : "other";
}

/** One entry as one short line; what the report and the Keyboard tab show. */
export function imeLine(entry: ImeEntry): string {
  const parts = [`+${entry.at}ms`, entry.inputType ? `${entry.kind}:${entry.inputType}` : entry.kind];
  if (entry.key !== undefined) parts.push(`key=${entry.key}`);
  if (entry.keyCode !== undefined) parts.push(`kc=${entry.keyCode}`);
  if (entry.composing !== undefined) parts.push(`comp=${entry.composing ? "yes" : "no"}`);
  if (entry.dataLen !== undefined) parts.push(`data=${entry.dataLen}`);
  if (entry.valueLen !== undefined) parts.push(`value=${entry.valueLen}`);
  if (entry.prevented !== undefined) parts.push(`prevented=${entry.prevented ? "yes" : "no"}`);
  if (entry.via) parts.push(`via=${entry.via}`);
  if (entry.chars !== undefined) parts.push(`chars=${entry.chars}`);
  if (entry.cols !== undefined && entry.rows !== undefined) parts.push(`grid=${entry.cols}x${entry.rows}`);
  if (entry.act !== undefined) parts.push(`act=${entry.act ? "yes" : "no"}`);
  if (entry.stopped) parts.push("echo=stopped");
  parts.push(`emitted=${entry.emitted ?? 0}`);
  return parts.join(" ");
}

/** What the net (ime-watch.ts) is told about one `input` event. */
export interface ImeNetEvent {
  /** A composition is open (a compositionstart was seen, compositionend not yet). */
  composing: boolean;
  /** The event's own `isComposing`. */
  isComposing: boolean;
  inputType: string;
  data: string;
  /** xterm (or an earlier listener) called preventDefault. */
  prevented: boolean;
  /** The textarea grew with this event: the text is new, not a composition's committed text reported again. */
  grew: boolean;
  /** Typing into this terminal is allowed right now. */
  canType: boolean;
}

/**
 * Whether the net may forward this `input` event's text if xterm stays silent: only `insertText`
 * outside a composition, new to the textarea, not cancelled, and typing is allowed. xterm's
 * composition path is never second-guessed, and a committed text reported once more (Safari) is
 * already on its way.
 */
export function imeNetTakes(event: ImeNetEvent): boolean {
  return !event.composing && !event.isComposing && event.inputType === "insertText" && !!event.data
    && !event.prevented && event.grew && event.canType;
}

/** The device and settings the events were typed under. */
export function imeEnv(): ImeEnv {
  const media = (query: string): boolean | null => {
    try { return globalThis.matchMedia?.(query).matches ?? null; } catch { return null; }
  };
  let visual: string | null = null;
  try {
    const viewport = globalThis.visualViewport;
    if (viewport) visual = `${Math.round(viewport.width)}x${Math.round(viewport.height)}`;
  } catch { visual = null; }
  let inputMode: string;
  try { inputMode = readInputMode(); } catch { inputMode = "?"; }
  return {
    coarse: media("(pointer: coarse)"), hover: media("(hover: none)"),
    touchPoints: typeof navigator === "undefined" ? null : navigator.maxTouchPoints,
    viewport: typeof innerWidth === "number" ? `${innerWidth}x${innerHeight}` : "?",
    visual, inputMode,
    lang: typeof navigator === "undefined" ? "?" : navigator.language,
    platform: typeof navigator === "undefined" ? "?" : navigator.platform,
    telex: telexEnabled(),
  };
}

export function imeEnvLine(env: ImeEnv): string {
  return `device: pointer=${env.coarse === null ? "?" : env.coarse ? "coarse" : "fine"} hover=${env.hover === null ? "?" : env.hover ? "none" : "hover"}`
    + ` touch=${env.touchPoints ?? "?"} viewport=${env.viewport} visual=${env.visual ?? "?"} input=${env.inputMode} lang=${env.lang} platform=${env.platform} telex=${env.telex ? "on" : "off"}`;
}

let entries: readonly ImeEntry[] = [];
const listeners = new Set<() => void>();

/** Keep the newest `IME_LOG_LIMIT` entries. */
export function recordIme(entry: ImeEntry): void {
  entries = [...entries.slice(-(IME_LOG_LIMIT - 1)), entry];
  for (const listener of listeners) listener();
}

export function imeEntries(): readonly ImeEntry[] {
  return entries;
}

export function clearImeLog(): void {
  entries = [];
  for (const listener of listeners) listener();
}

export function subscribeImeLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The log as React state — for a surface that is open; a closed dialog must not re-render per keystroke. */
export function useImeLog(): readonly ImeEntry[] {
  return useSyncExternalStore(subscribeImeLog, imeEntries, imeEntries);
}
