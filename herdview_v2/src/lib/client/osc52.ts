/*
 * B13: a program inside the terminal asks the browser to put text on the clipboard with OSC 52
 * (`ESC ] 52 ; c ; base64 BEL`). A shell can rewrite the clipboard of whoever is watching, so the
 * web client gates it: `ask` (default) shows a chip in the composer and writes only from that
 * press; `allow` writes straight away; `deny` drops the request. Nothing is written without a
 * decision, and a request never touches the terminal's input path.
 */

import { OSC52_POLICIES, OSC52_PREF, storedChoice, type Osc52Policy } from "./input-mode.ts";
import { setPref } from "./prefs.ts";

/** Real terminals cap a clipboard payload; anything larger is refused rather than truncated. */
export const MAX_OSC52_BYTES = 100_000;

export type Osc52Parse = { kind: "set"; text: string } | { kind: "query" } | { kind: "error"; reason: string };

/** The text of an OSC 52 payload (`c;base64`), or why it cannot be used. */
export function parseOsc52(data: string): Osc52Parse {
  const separator = data.indexOf(";");
  if (separator < 0) return { kind: "error", reason: "missing selection" };
  const selection = data.slice(0, separator);
  if (!/^[cpqs0-7]*$/.test(selection)) return { kind: "error", reason: "unknown selection" };
  const payload = data.slice(separator + 1);
  if (!payload) return { kind: "query" };
  if (payload === "?") return { kind: "query" };
  let decoded: string;
  try {
    const binary = globalThis.atob(payload);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    if (bytes.byteLength > MAX_OSC52_BYTES) return { kind: "error", reason: "too large" };
    decoded = new TextDecoder().decode(bytes);
  } catch {
    return { kind: "error", reason: "invalid base64" };
  }
  // Control characters would let a program drive the page's own UI through the clipboard.
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(decoded)) return { kind: "error", reason: "control characters" };
  return { kind: "set", text: decoded };
}

export type Osc52Request = {
  /** The text the program wants written. */
  text: string;
  /** Write it (only from a decision or the `allow` policy). */
  accept(): void;
  decline(): void;
};

let pending: Osc52Request | null = null;
const listeners = new Set<(request: Osc52Request | null) => void>();

export function osc52Policy(): Osc52Policy {
  return storedChoice<Osc52Policy>(OSC52_PREF, OSC52_POLICIES, "ask");
}

export function setOsc52Policy(policy: Osc52Policy): void {
  setPref(OSC52_PREF, policy);
}

/** The request waiting for a decision, if any. */
export function pendingOsc52(): Osc52Request | null {
  return pending;
}

export function subscribeOsc52(listener: (request: Osc52Request | null) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(): void {
  for (const listener of listeners) listener(pending);
}

/** The decision on the waiting request: write it, or drop it. */
export function resolveOsc52(allow: boolean): void {
  const request = pending;
  pending = null;
  publish();
  if (!request) return;
  if (allow) request.accept();
  else request.decline();
}

/**
 * A program asked to copy: `allow` writes now, `deny` drops it, `ask` waits for the composer's
 * chip. `write` is the clipboard call the pane already has; a rejected write is reported to the
 * caller, never retried.
 */
export function offerOsc52(text: string, write: (text: string) => Promise<void>, onError?: (error: unknown) => void): void {
  const policy = osc52Policy();
  if (policy === "deny") return;
  const accept = (): void => { void write(text).catch((error: unknown) => onError?.(error)); };
  if (policy === "allow") {
    accept();
    return;
  }
  pending = { text, accept, decline: () => undefined };
  publish();
}
