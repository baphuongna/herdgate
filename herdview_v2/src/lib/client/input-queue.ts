/*
 * Keystrokes leave in the order they were typed, one send in flight at a time, so a pane never
 * sees "Enter" before the text it submits. Text typed within a short window is one raw send
 * (25 ms by default: a burst of adjacent typed characters can share a round trip);
 * a named key flushes immediately, and a key of another kind never joins a text batch. Nothing is
 * ever retried: a send with an uncertain outcome is reported, and the rest of that batch is
 * dropped rather than replayed.
 */

import type { InputItem } from "./keys.ts";
export type { InputItem };

/** Composer submissions keep their delivery mode and remain a distinct queue item. */
export type QueuedInput = InputItem
  | { kind: "paste"; text: string; submit: true }
  | { kind: "text"; text: string; asAgentPrompt: true };

type Entry = { item: QueuedInput; done?: { resolve(): void; reject(error: Error): void } };

// B07: the composer shows "queued: N" while the terminal has not taken typed input yet. One
// module-level count keeps that readable without threading a new prop through the views.
let queuedTotal = 0;
const queuedListeners = new Set<() => void>();

function addQueued(delta: number): void {
  queuedTotal = Math.max(0, queuedTotal + delta);
  for (const listener of queuedListeners) listener();
}

/** Everything typed or pressed that no backend has taken yet (typed text, keys, a paste). */
export function queuedInputCount(): number {
  return queuedTotal;
}

/** Called on every change of `queuedInputCount` (for React's useSyncExternalStore). */
export function subscribeQueuedInput(listener: () => void): () => void {
  queuedListeners.add(listener);
  return () => { queuedListeners.delete(listener); };
}

export interface InputQueueOptions {
  /**
   * How long typed text may collect before it leaves as one send (25 ms: a fast typist's burst is
   * one round trip instead of one 140 ms round trip per key; a named key still flushes at once).
   */
  intervalMs?: number;
  /** Largest raw text in one send. */
  maxTextBytes?: number;
  onError?(error: Error, dropped: number): void;
  onDrop?(error: Error): void;
}

const encoder = new TextEncoder();
/** Typed text waits this long for the rest of its burst: one round trip per keystroke is 140 ms of lag each. */
const TEXT_FLUSH_MS = 25;

export class TerminalInputQueue {
  #items: Entry[] = [];
  #batch: Entry[] = [];
  #timer: ReturnType<typeof setTimeout> | undefined;
  #deadline = 0;
  #running = false;
  #disposed = false;
  readonly #send: (item: QueuedInput) => Promise<void>;
  readonly #options: InputQueueOptions;

  constructor(send: (item: QueuedInput) => Promise<void>, options: InputQueueOptions = {}) {
    this.#send = send;
    this.#options = options;
  }

  push(item: InputItem): void {
    if (this.#disposed) return;
    const tail = this.#items.at(-1);
    const last = tail?.done ? undefined : tail?.item;
    const max = this.#options.maxTextBytes ?? 8192;
    if (item.kind === "text" && last?.kind === "text" && encoder.encode(last.text + item.text).byteLength <= max) last.text += item.text;
    else if (item.kind === "keys" && last?.kind === "keys") last.keys.push(...item.keys);
    else {
      this.#items.push({ item: item.kind === "keys" ? { ...item, keys: [...item.keys] } : { ...item } });
      addQueued(1);
    }
    this.#schedule(item.kind === "keys" ? 0 : (this.#options.intervalMs ?? TEXT_FLUSH_MS));
  }

  /** Explicit composer/key-bar action: wait for actual delivery before clearing its draft. */
  enqueue(item: QueuedInput): Promise<void> {
    if (this.#disposed) return Promise.reject(new Error("Terminal input is closed"));
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    this.#items.push({ item, done: { resolve, reject } });
    addQueued(1);
    this.#schedule(0);
    return promise;
  }

  /** Unsent items are dropped; a send already in flight finishes on its own. */
  dispose(): number {
    this.#disposed = true;
    const pending = this.#takePending();
    if (pending.length) {
      const error = this.#dropError("Terminal input closed", pending.length);
      addQueued(-pending.length);
      for (const entry of pending) entry.done?.reject(error);
      if (this.#options.onDrop) this.#options.onDrop(error);
      else this.#options.onError?.(error, pending.length);
    }
    return pending.length;
  }

  #takePending(): Entry[] {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    return this.#batch.splice(0).concat(this.#items.splice(0));
  }

  #dropError(reason: string, count: number): Error {
    return new Error(`${reason} — dropped ${count} queued item${count === 1 ? "" : "s"}`);
  }

  #schedule(delay: number): void {
    if (this.#running || this.#disposed) return;
    const deadline = Date.now() + delay;
    if (this.#timer !== undefined && this.#deadline <= deadline) return;
    clearTimeout(this.#timer);
    this.#deadline = deadline;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      void this.#run();
    }, delay);
  }

  async #run(): Promise<void> {
    this.#running = true;
    this.#batch = this.#items.splice(0);
    try {
      for (let entry; (entry = this.#batch.shift()); ) {
        try {
          await this.#send(entry.item);
        } catch (cause) {
          const error = cause instanceof Error ? cause : new Error(String(cause));
          const dropped = this.#takePending();
          const dropError = this.#dropError("Previous send failed", dropped.length);
          addQueued(-(dropped.length + 1));
          entry.done?.reject(error);
          for (const item of dropped) item.done?.reject(dropError);
          this.#options.onError?.(error, dropped.length);
          break;
        }
        addQueued(-1);
        entry.done?.resolve();
      }
    } finally {
      this.#running = false;
      if (this.#items.length) this.#schedule(0);
    }
  }
}
