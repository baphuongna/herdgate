import { realHost } from "./host-identity.ts";

/** Herdr 0.9.5 accepts `recent`, not `scrollback`; neither source is a live stream. */
export type ReadSource = "visible" | "recent";
export const VISIBLE_POLL_MS = 3_000;
/** The focused mirror's pace: one read per 120 ms while the document is visible (see `TuiTerminalView`). */
export const FOCUSED_POLL_MS = 120;

/** `format: "ansi"` asks Herdr for the viewport as escape sequences (what xterm.js renders); `intervalMs` is the visible poll pace. */
type Watch = {
  source: ReadSource;
  format?: "ansi";
  intervalMs?: () => number;
  onRead(result: unknown): void;
  onError(error: Error): void;
  isVisible?: () => boolean;
};
/**
 * The subscribers of one `source`+`format` share one read: the peek beside an open terminal must not
 * start a second `pane.read` for the same bytes. Every subscriber keeps its own pace and visibility,
 * so the group polls while any of them is visible, at the shortest pace asked for.
 */
type Group = {
  source: ReadSource;
  format?: "ansi";
  watching: Set<Watch>;
  timer?: ReturnType<typeof setTimeout>;
};
type Pane = { groups: Map<string, Group>; pending: Set<Group>; reading?: Group };
type Read = (params: { pane_id: string; source: ReadSource; lines: number | undefined; format?: "ansi" }) => Promise<unknown>;

const groupKey = (source: ReadSource, format: Watch["format"]): string => `${source}:${format ?? "text"}`;

/**
 * At most one coordinated read per pane, including across source changes and unmount/remount.
 * Subscribers requesting the same frame share a read; distinct frames queue in arrival order.
 */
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
      if (ready) this.invalidate(id);
      else {
        pane.pending.clear();
        for (const group of pane.groups.values()) this.#cancelPoll(group);
      }
    }
  }

  watch(id: string, watch: Watch): () => void {
    const pane: Pane = this.#panes.get(id) ?? { groups: new Map(), pending: new Set() };
    this.#panes.set(id, pane);
    const key = groupKey(watch.source, watch.format);
    const group = pane.groups.get(key) ?? { source: watch.source, format: watch.format, watching: new Set<Watch>() };
    pane.groups.set(key, group);
    const subscriber = { ...watch };
    group.watching.add(subscriber);
    if (this.#ready && pane.reading !== group) {
      this.#queue(pane, group);
      this.#drain(id, pane);
    }
    return () => {
      if (!group.watching.delete(subscriber) || group.watching.size) return;
      this.#cancelPoll(group);
      pane.pending.delete(group);
      pane.groups.delete(key);
      if (!pane.reading && !pane.groups.size) this.#panes.delete(id);
    };
  }

  invalidate(id?: string): void {
    if (!this.#ready) return;
    if (id === undefined) {
      for (const id of this.#panes.keys()) this.invalidate(id);
      return;
    }
    const pane = this.#panes.get(id);
    if (!pane) return;
    for (const group of pane.groups.values()) this.#queue(pane, group);
    this.#drain(id, pane);
  }

  #cancelPoll(group: Group): void {
    clearTimeout(group.timer);
    group.timer = undefined;
  }

  #queue(pane: Pane, group: Group): void {
    this.#cancelPoll(group);
    pane.pending.add(group);
  }

  #drain(id: string, pane: Pane): void {
    if (!this.#ready || pane.reading) return;
    const group = pane.pending.values().next().value;
    if (!group) return;
    pane.pending.delete(group);
    pane.reading = group;
    void this.#run(id, pane, group);
  }

  async #run(id: string, pane: Pane, group: Group): Promise<void> {
    const generation = this.#generation;
    const current = () => generation === this.#generation && group.watching.size > 0;
    try {
      let result: unknown;
      let error: Error | undefined;
      try {
        // An ANSI viewport is the pane's whole screen: a line cap would cut it.
        result = await this.#read({
          pane_id: id,
          source: group.source,
          lines: group.source === "recent" ? 600 : group.format === "ansi" ? undefined : 200,
          ...(group.format === "ansi" ? { format: "ansi" as const } : {}),
        });
      } catch (cause) {
        error = cause instanceof Error ? cause : new Error(String(cause));
      }
      // A subscriber joining during the RPC shares its response. One that left gets nothing.
      for (const watch of [...group.watching]) {
        if (!current()) break;
        if (!group.watching.has(watch)) continue;
        if (error) watch.onError(error);
        else watch.onRead(result);
      }
    } finally {
      pane.reading = undefined;
      if (!pane.groups.size) this.#panes.delete(id);
      else {
        if (current() && !pane.pending.has(group)) this.#poll(id, pane, group);
        this.#drain(id, pane);
      }
    }
  }

  #poll(id: string, pane: Pane, group: Group): void {
    if (!this.#ready || group.source !== "visible") return;
    const pollers = [...group.watching].filter((watch) => watch.isVisible !== undefined);
    if (!pollers.length) return;
    const visible = pollers.filter((watch) => watch.isVisible?.());
    // While hidden keep a cheap wake-up check, without sending a read. History is never polled.
    const pace = visible.length ? Math.min(...visible.map((watch) => watch.intervalMs?.() ?? VISIBLE_POLL_MS)) : VISIBLE_POLL_MS;
    group.timer = setTimeout(() => {
      group.timer = undefined;
      if ([...group.watching].some((watch) => watch.isVisible?.())) {
        this.#queue(pane, group);
        this.#drain(id, pane);
      } else this.#poll(id, pane, group);
    }, pace);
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
/** Keyed by the host a handle names (a view may hold the facade that follows the host on screen). */
export function paneReadsFor(session: Reader): PaneReads {
  const key = realHost(session) as Reader;
  let reads = bySession.get(key);
  if (!reads) {
    reads = new PaneReads((params) => key.rpc("tui", "pane.read", params));
    bySession.set(key, reads);
  }
  return reads;
}
