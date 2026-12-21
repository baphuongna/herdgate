/*
 * Spec 2026-12-19-herdview-v2-performance 01: one read of the workers list per host session, whatever screens are
 * mounted, and a wait that grows after a read that failed.
 *
 * Measured before this module: every screen that showed workers polled `agents.list` on its own, every 5 s, with no
 * wait after a failure — and while the answer was `frame_too_large` that was four asks per 10 s, each stopping the
 * bridge for 1.4 s, for as long as a tab stayed open.
 */
import { readSubagentList, type SubagentList } from "@/lib/protocol/subagents";

export const POLL_MS = 5_000;
/** The longest wait between two automatic reads. */
export const MAX_POLL_MS = 60_000;

/** Mã lỗi nghĩa là "máy này không có Herdgate Agents để hỏi" chứ không phải lỗi tạm thời. */
// Keep handling `operator_method_denied` from old bridges during upgrades.
const UNAVAILABLE = new Set(["subagents_unavailable", "backend_unavailable", "unknown_method", "no_socket", "socket", "operator_method_denied"]);

export type SubagentsLoad =
  | { phase: "loading" }
  | { phase: "ready"; list: SubagentList }
  | { phase: "unavailable" }
  | { phase: "error"; message: string };

const codeOf = (error: unknown): string | undefined => (error as { code?: unknown } | null)?.code as string | undefined;
export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The wait after `failures` reads in a row that failed: none, POLL_MS; then 10 s, 20 s, 40 s, then MAX_POLL_MS. */
/** Spec 2026-12-19-herdview-v2-performance 02: a list may come in pages (the adapter packs them under its byte budget). */
export const LIST_MAX_PAGES = 256;

/**
 * Read the whole list, page by page: the first ask carries an empty cursor and, when known, the revision held,
 * every next one the `next` of the page before. A page that fails fails the read — a screen is never shown half a
 * list; the next read starts over. Ticket 06: an unchanged answer returns its verdict instead of a list.
 */
export async function readWholeList(
  rpc: (params: { cursor: string; known?: string }) => Promise<unknown>,
  known?: string,
): Promise<SubagentList> {
  const workers: SubagentList["workers"] = [];
  let online = true;
  let cursor = "";
  let revision: string | undefined;
  for (let page = 0; page < LIST_MAX_PAGES; page++) {
    const list = readSubagentList(await rpc({ cursor, ...(cursor === "" && known !== undefined ? { known } : {}) }));
    if (list.unchanged === true) return { online: list.online, workers: [], unchanged: true };
    if (cursor === "") revision = list.revision;
    online = online && list.online;
    workers.push(...list.workers);
    if (list.next === undefined) return { online, workers, ...(revision !== undefined ? { revision } : {}) };
    cursor = list.next;
  }
  throw new Error("the workers list did not end");
}

export const backoffMs = (failures: number): number => (failures <= 0 ? POLL_MS : Math.min(POLL_MS * 2 ** failures, MAX_POLL_MS));

export interface SubagentTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface SubagentListStore {
  /** What the last read said. */
  get(): SubagentsLoad;
  /** A screen that shows the list. The first one starts the cadence, the last one stops it. Returns the detach. */
  attach(listener: () => void): () => void;
  /** Read now (shared with a read that is already going); reads nothing while no screen is attached. */
  refresh(): Promise<void>;
}

const systemTimers: SubagentTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
const pageVisible = (): boolean => document.visibilityState === "visible";
const watchPage = (listener: () => void): (() => void) => {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};

export function createSubagentListStore(
  read: (known?: string) => Promise<SubagentList>,
  timers: SubagentTimers = systemTimers,
  visible: () => boolean = pageVisible,
  watch: (listener: () => void) => () => void = watchPage,
): SubagentListStore {
  let load: SubagentsLoad = { phase: "loading" };
  const listeners = new Set<() => void>();
  let mounted = 0;
  let inFlight: Promise<void> | null = null;
  let failures = 0;
  let timer: unknown = null;
  let unwatch: (() => void) | null = null;
  /** The revision of the last list shown; sent as `known` so an equal list answers a few bytes. */
  let known: string | undefined;

  const publish = (next: SubagentsLoad): void => {
    load = next;
    for (const listener of listeners) listener();
  };
  /** The next automatic read, `backoffMs(failures)` from now; nothing while no screen is attached. */
  const arm = (): void => {
    if (timer !== null) timers.clear(timer);
    timer = null;
    if (mounted === 0) return;
    timer = timers.set(() => {
      timer = null;
      if (visible()) void poll();
      else arm();
    }, backoffMs(failures));
  };
  const poll = (): Promise<void> => {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      try {
        const list = await read(known);
        failures = 0;
        // An unchanged answer leaves both the list and the screens alone; the revision we hold is still right.
        if (list.unchanged !== true) {
          known = list.revision;
          publish({ phase: "ready", list });
        }
      } catch (error) {
        failures += 1;
        known = undefined;
        publish(UNAVAILABLE.has(codeOf(error) ?? "") ? { phase: "unavailable" } : { phase: "error", message: messageOf(error) });
      } finally {
        inFlight = null;
        arm();
      }
    })();
    return inFlight;
  };
  const backOnPage = (): void => { if (visible()) void poll(); };

  return {
    get: () => load,
    attach(listener) {
      listeners.add(listener);
      mounted += 1;
      if (mounted === 1) {
        unwatch = watch(backOnPage);
        void poll();
      } else if (timer === null && inFlight === null) arm();
      return () => {
        if (!listeners.delete(listener)) return;
        mounted -= 1;
        if (mounted === 0) {
          if (timer !== null) timers.clear(timer);
          timer = null;
          unwatch?.();
          unwatch = null;
        }
      };
    },
    refresh: () => (mounted === 0 ? Promise.resolve() : poll()),
  };
}

const stores = new WeakMap<object, SubagentListStore>();

/** The one list store of a host session; the first caller says how a read is made. */
export function listStoreOf(session: object, read: (known?: string) => Promise<SubagentList>): SubagentListStore {
  let store = stores.get(session);
  if (!store) {
    store = createSubagentListStore(read);
    stores.set(session, store);
  }
  return store;
}
