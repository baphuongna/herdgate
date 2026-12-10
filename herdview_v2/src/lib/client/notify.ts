/*
 * S3c — every failure gets one toast (blueprint §8.8): the helper the whole app reports through.
 * It is deliberately browser-free: the message mapping and the 10 s dedupe are pure functions
 * (unit-tested in test/notify.test.ts); the actual push goes through a toast sink the app wires
 * to `kit/Toaster.tsx`'s module-level `toast` once, so a lib file never imports a component.
 *
 * Copy: the sentence comes from `t()` — by the failure's own code or message when a key exists,
 * else the caller's `what` sentence, else the generic "Could not do that". The detail (the raw
 * backend message) stays where it already is: the one inline line each surface keeps.
 */
import { currentLang, translate, type MessageKey } from "../i18n.ts";

/** What a failure was, as a message key that is already a full sentence ("Could not rename the pane"). */
export type NotifyWhat = MessageKey;

export interface NotifyAction {
  label: string;
  onSelect: () => void;
}

/** The one call the app makes for a failure: a danger toast that stays 8 s (with its action). */
export interface NotifyErrorOptions {
  /** The app's own sentence for what failed; without it the failure's code/message key is used. */
  what?: NotifyWhat;
  /** A remedy when one exists (Retry); picking it also dismisses the toast. */
  action?: NotifyAction;
}

/** The toast payload this module emits — `Toaster.toast` accepts exactly this shape. */
export interface NotifyToast {
  tone: "ok" | "danger";
  message: string;
  action?: NotifyAction;
}

type ToastSink = (toast: NotifyToast) => unknown;

let sink: ToastSink | null = null;

/** The app wires the kit's `toast` once; until then (and in tests) reporting is a no-op. */
export function setToastSink(next: ToastSink | null): void {
  sink = next;
}

/** RPC/backend codes that map to a sentence of our own; everything else reads the generic. */
const CODE_KEYS: Record<string, MessageKey> = {
  timeout: "error.timeout",
  act_required: "error.act",
  operator_method_denied: "error.denied",
};

/** Messages the session builds itself, matched on a prefix so wording tweaks do not orphan keys. */
const MESSAGE_KEYS: ReadonlyArray<readonly [RegExp, MessageKey]> = [
  [/^Timed out waiting for/, "error.timeout"],
  [/needs scope act$/, "error.act"],
];

const errorCode = (err: unknown): string | undefined => {
  const code = (err as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code !== "" ? code : undefined;
};

const errorMessage = (err: unknown): string | undefined => {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : undefined;
  return message && message.trim() !== "" ? message : undefined;
};

/** The toast sentence for one failure, in the active language. */
export function notifyText(err: unknown, what?: NotifyWhat): string {
  const lang = currentLang();
  if (what !== undefined) return translate(lang, what);
  const code = errorCode(err);
  if (code !== undefined && code in CODE_KEYS) return translate(lang, CODE_KEYS[code]);
  const message = errorMessage(err);
  if (message !== undefined) {
    for (const [pattern, key] of MESSAGE_KEYS) if (pattern.test(message)) return translate(lang, key);
  }
  return translate(lang, "error.generic");
}

/** Repeats of one sentence inside this window collapse into a single toast (§8.8: no toast spam). */
export const DEDUPE_MS = 10_000;

export interface DedupeState {
  /** Message → when its toast was last shown (epoch ms). */
  shownAt: Map<string, number>;
}

export const emptyDedupe = (): DedupeState => ({ shownAt: new Map() });

/** Pure: does this sentence get a toast now? Prunes entries older than the window. */
export function admit(state: DedupeState, message: string, now: number, windowMs = DEDUPE_MS): boolean {
  const last = state.shownAt.get(message);
  if (last !== undefined && now - last < windowMs) return false;
  for (const [key, at] of state.shownAt) if (now - at >= windowMs) state.shownAt.delete(key);
  state.shownAt.set(message, now);
  return true;
}

const dedupe = emptyDedupe();

/** Report a failure: one danger toast, deduped by sentence for 10 s. Returns true when a toast went out. */
export function notifyError(err: unknown, options: NotifyErrorOptions = {}): boolean {
  const message = notifyText(err, options.what);
  if (!admit(dedupe, message, Date.now())) return false;
  sink?.({ tone: "danger", message, ...(options.action !== undefined ? { action: options.action } : {}) });
  return true;
}

/** Report a short success: an ok toast that settles after 3 s. */
export function notifyOk(message: string): boolean {
  if (!admit(dedupe, message, Date.now())) return false;
  sink?.({ tone: "ok", message });
  return true;
}
