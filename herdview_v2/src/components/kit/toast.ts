/*
 * Kit toast: an adapter over the base `toaster` (`@tavrix/components/toaster`); it adds no UI, the base `<Toaster />`
 * draws it. Why a kit file at all: herdview code reports with `toast({ tone, message, action })` and holds the id to
 * `dismissToast` it (`ui/settings/shared`, `ui/files/useOpenFile`, copied unchanged under D6), and herdview has one
 * rule the base cannot know: a result settles after 3 s, one that asks for attention stays 8 s so it can be read.
 * Mount the base `<Toaster />` once at the app shell; this module only feeds its store.
 */
import { toast as baseToast, type ToastId } from "@tavrix/components/toaster";

export type ToastTone = "ok" | "info" | "warning" | "danger";

export interface ToastAction {
  label: string;
  onSelect: () => void;
}

export interface ToastOptions {
  tone?: ToastTone;
  message: string;
  /** One action, e.g. Undo; picking it also dismisses the toast (the base does that). */
  action?: ToastAction;
  /** Overrides the 3 s / 8 s default. */
  duration?: number;
}

export const SETTLE_MS = 3_000;
export const PERSIST_MS = 8_000;

/** How long a toast stays: ok and info settle, warning, danger and anything with an action persist. */
export function toastDuration(tone: ToastTone, hasAction: boolean): number {
  return hasAction || tone === "warning" || tone === "danger" ? PERSIST_MS : SETTLE_MS;
}

/** Push a toast; returns its id. Module-level so any component, hook or model can report without wiring. */
export function toast({ tone = "info", message, action, duration }: ToastOptions): number {
  const options = {
    duration: duration ?? toastDuration(tone, action !== undefined),
    ...(action ? { action: { label: action.label, onClick: () => action.onSelect() } } : {}),
  };
  switch (tone) {
    case "ok":
      return numericId(baseToast.success(message, options));
    case "danger":
      return numericId(baseToast.error(message, options));
    case "warning":
      return numericId(baseToast(message, { ...options, icon: "!" }));
    default:
      return numericId(baseToast.info(message, options));
  }
}

export function dismissToast(id: number): void {
  baseToast.dismiss(id);
}

/** The base types its id `string | number`; it only ever returns a string for an id the caller passed, and we pass none. */
function numericId(id: ToastId): number {
  if (typeof id !== "number") throw new TypeError(`kit toast: the base returned a non-numeric id ${String(id)}`);
  return id;
}
