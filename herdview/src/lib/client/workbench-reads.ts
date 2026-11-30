/** Herdr 0.9.5 accepts `recent`, not `scrollback`; neither source is a live stream. */
export type ReadSource = "visible" | "recent";
export const VISIBLE_POLL_MS = 3_000;

/** `format: "ansi"` asks Herdr for the viewport as escape sequences (what xterm.js renders); `intervalMs` is the visible poll pace. */
type Watch = {
  source: ReadSource;
  format?: "ansi";
  intervalMs?: () => number;
  onRead(result: unknown): void;
  onError(error: Error): void;
  isVisible?: () => boolean;
};
type Pane = {
  watch?: Watch;
  reading: boolean;
  dirty: boolean;
  timer?: ReturnType<typeof setTimeout>;
};
type Read = (params: { pane_id: string; source: ReadSource; lines: number | undefined; format?: "ansi" }) => Promise<unknown>;

/** At most one read per pane, including across source changes and unmount/remount. */
export class PaneReads {
  #panes = new Map<string, Pane>();
  #ready = false;
  #generation = 0;
  readonly #read: Read;

  constructor(read: Read) {
    this.#read = read;
  }

  setReady(ready: boolean): void {
    if (this.#ready === ready) return;
    this.#ready = ready;
    this.#generation++;
    for (const [id, pane] of this.#panes) {
      clearTimeout(pane.timer);
      if (ready && pane.watch) this.invalidate(id);
    }
  }

  watch(id: string, watch: Watch): () => void {
    const pane = this.#panes.get(id) ?? { reading: false, dirty: false };
    this.#panes.set(id, pane);
    pane.watch = watch;
    this.invalidate(id);
    return () => {
      if (pane.watch !== watch) return;
      pane.watch = undefined;
      clearTimeout(pane.timer);
      if (!pane.reading) this.#panes.delete(id);
    };
  }

  invalidate(id?: string): void {
    if (id === undefined) {
      for (const id of this.#panes.keys()) this.invalidate(id);
      return;
    }
    const pane = this.#panes.get(id);
    if (!pane?.watch || !this.#ready) return;
    clearTimeout(pane.timer);
    if (pane.reading) pane.dirty = true;
    else void this.#run(id, pane, pane.watch);
  }

  async #run(id: string, pane: Pane, watch: Watch): Promise<void> {
    pane.reading = true;
    pane.dirty = false;
    const generation = this.#generation;
    const current = () => pane.watch === watch && this.#generation === generation;
    try {
      // An ANSI viewport is the pane's whole screen: a line cap would cut it.
      const result = await this.#read({
        pane_id: id,
        source: watch.source,
        lines: watch.source === "recent" ? 600 : watch.format === "ansi" ? undefined : 200,
        ...(watch.format === "ansi" ? { format: "ansi" as const } : {}),
      });
      if (current()) watch.onRead(result);
    } catch (error) {
      if (current()) watch.onError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      pane.reading = false;
      if (!pane.watch) this.#panes.delete(id);
      else if (this.#ready && pane.dirty) this.invalidate(id);
      else this.#poll(id, pane);
    }
  }

  #poll(id: string, pane: Pane): void {
    const watch = pane.watch;
    if (!this.#ready || watch?.source !== "visible" || !watch.isVisible) return;
    // There is no general stdout event. Sample only mounted viewports, only in a visible document,
    // and wait at least this long after each read settles. History is never polled.
    pane.timer = setTimeout(() => {
      if (watch.isVisible?.()) this.invalidate(id);
      else this.#poll(id, pane);
    }, watch.intervalMs?.() ?? VISIBLE_POLL_MS);
  }
}

/** `pane.read` may return a nested `read` record on Herdr. */
export function paneText(result: unknown): string {
  const rec = (v: unknown): Record<string, unknown> | null =>
    typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null;
  const outer = rec(result);
  const inner = outer && (rec(outer["read"]) ?? rec(outer["result"]) ?? rec(outer["data"]));
  const text = outer?.["text"] ?? inner?.["text"];
  if (typeof text === "string") return text;
  if (Array.isArray(outer?.["lines"])) return outer["lines"].map(String).join("\n");
  return JSON.stringify(result, null, 2) ?? "";
}

// Keep view-only read coordination out of the public Session API.
type Reader = { rpc(backend: "tui", method: "pane.read", params: Record<string, unknown>): Promise<unknown> };
const bySession = new WeakMap<Reader, PaneReads>();
export function paneReadsFor(session: Reader): PaneReads {
  let reads = bySession.get(session);
  if (!reads) {
    reads = new PaneReads((params) => session.rpc("tui", "pane.read", params));
    bySession.set(session, reads);
  }
  return reads;
}
