/*
 * The attention store (learn-07): one place that reads the fleet's statuses and holds a mark per pane
 * (`attention.ts` decides which), the mute lists and the `seen` records. It is a module singleton started once
 * with the fleet (`startAttention`), subscribes to every host itself, and hands out immutable snapshots for
 * `useSyncExternalStore`. The reductions are pure functions of a snapshot, so the unit tests drive them without a
 * host: nothing here asks a backend anything, the marks come from the status stream the sidebar already reads.
 *
 * Identities: a pane is `${hostId}:${paneKey}`; its machine and space are the tree's own ids (the row menu mutes by
 * them): the machine node id, already scoped by host, and `${hostId}|${workspaceId}` for a space.
 */
import { buildMachineNodes } from "./explorer-model.ts";
import { hostActive } from "./machines.ts";
import { hosts, type HostSession } from "./hosts.ts";
import { clearPref, getPref, prefKeys, setPref, subscribePrefs } from "./prefs.ts";
import { buildRoster } from "./roster.ts";
import {
  nextMark, seenCovers, seenFrom, seenKey, SEEN_KEEP, SEEN_PREFIX,
  type AttentionMark, type AttentionReason, type AttentionSeen,
} from "./attention.ts";

export const MUTED_MACHINES_KEY = "attention.mutedMachines";
export const MUTED_SPACES_KEY = "attention.mutedSpaces";
/** How long a pane must stay selected before its presence counts as having seen it. */
export const VIEWED_MS = 2_000;

export interface AttentionPane {
  readonly hostId: string;
  readonly paneKey: string;
  /** The last informative status a backend sent for it (a later `unknown` does not replace it); null before the first one. */
  readonly state: string | null;
  /** The tree's machine node id (scoped by host); the mute list holds these. */
  readonly machineId: string;
  /** The tree's space id (`${hostId}|${workspaceId}`), or null for a loose terminal. */
  readonly spaceId: string | null;
  readonly mark: AttentionMark | null;
}

export interface AttentionSnapshot {
  /** Key `${hostId}:${paneKey}`; replaced (never mutated) on every change. */
  readonly panes: ReadonlyMap<string, AttentionPane>;
  readonly mutedMachines: readonly string[];
  readonly mutedSpaces: readonly string[];
  /** Key `${hostId}:${paneKey}`; what this device has seen, loaded from the prefs at start. */
  readonly seen: ReadonlyMap<string, AttentionSeen>;
}

export const EMPTY_SNAPSHOT: AttentionSnapshot = { panes: new Map(), mutedMachines: [], mutedSpaces: [], seen: new Map() };

export const paneIdOf = (hostId: string, paneKey: string): string => `${hostId}:${paneKey}`;
export const spaceIdOf = (hostId: string, workspaceId: string): string => `${hostId}|${workspaceId}`;

/** Where a pane sits in the tree, as the row menu names it. */
export interface PanePlace {
  machineId: string;
  spaceId: string | null;
}

export interface PaneInput {
  paneKey: string;
  state: string | null;
  place: PanePlace;
}

/** `machineId` is in the mute list, or the pane's space is. */
export function isMuted(snapshot: AttentionSnapshot, pane: AttentionPane): boolean {
  return snapshot.mutedMachines.includes(pane.machineId) || (pane.spaceId !== null && snapshot.mutedSpaces.includes(pane.spaceId));
}

/** The reason a surface draws for a pane: the mark, less a mute and presence (a wait survives both). */
export function reasonFor(snapshot: AttentionSnapshot, hostId: string, paneKey: string): AttentionReason | null {
  const pane = snapshot.panes.get(paneIdOf(hostId, paneKey));
  if (!pane) return null;
  return pane.mark?.reason === "waiting" ? "waiting" : isMuted(snapshot, pane) ? null : pane.mark?.reason ?? null;
}

export function finishedCount(snapshot: AttentionSnapshot): number {
  let n = 0;
  for (const pane of snapshot.panes.values()) if (reasonFor(snapshot, pane.hostId, pane.paneKey) === "finished") n++;
  return n;
}

/** Panes that ask the person a question: a wait survives a mute and presence (see `reasonOf`). */
export function waitingCount(snapshot: AttentionSnapshot): number {
  let n = 0;
  for (const pane of snapshot.panes.values()) if (reasonFor(snapshot, pane.hostId, pane.paneKey) === "waiting") n++;
  return n;
}

/**
 * One more status for every pane of one host: each mark moves by `nextMark`, a `seen` record covers a fresh
 * finish, and a pane the host no longer lists is dropped. The result is a new snapshot only when something
 * changed, so a repeated observation of the same statuses re-renders nothing.
 */
export function observe(snapshot: AttentionSnapshot, hostId: string, panes: readonly PaneInput[], now: number): AttentionSnapshot {
  let changed = false;
  const next = new Map<string, AttentionPane>();
  for (const input of panes) {
    const id = paneIdOf(hostId, input.paneKey);
    const prev = snapshot.panes.get(id);
    // A pane the tree does not place right now (a source being re-read) keeps the place it had.
    const machineId = input.place.machineId || prev?.machineId || "";
    const spaceId = input.place.spaceId ?? prev?.spaceId ?? null;
    // No state is no information: the edge is read against the last state a backend did send.
    const known = input.state === null || input.state === "unknown" ? prev?.state ?? null : input.state;
    const mark = nextMark(prev?.mark ?? null, prev?.state ?? null, input.state, false, now);
    const seen = snapshot.seen.get(id);
    const covered = seenCovers(seen, input.state, mark);
    const kept: AttentionPane = { hostId, paneKey: input.paneKey, state: known, machineId, spaceId, mark: covered ? null : mark };
    next.set(id, kept);
    if (!prev || prev.state !== kept.state || prev.mark !== kept.mark || prev.machineId !== kept.machineId || prev.spaceId !== kept.spaceId) changed = true;
  }
  // Other hosts' panes stay as they were; a pane of this host the snapshot no longer lists is dropped.
  for (const [id, pane] of snapshot.panes) {
    if (pane.hostId !== hostId) { next.set(id, pane); continue; }
    if (!next.has(id)) changed = true;
  }
  return changed ? { ...snapshot, panes: next } : snapshot;
}

/** The pane was seen: its `finished` goes (a wait stays, the status still says so) and the fact is remembered. */
export function viewed(snapshot: AttentionSnapshot, hostId: string, paneKey: string, now: number, save: (id: string, seen: AttentionSeen) => void): AttentionSnapshot {
  const id = paneIdOf(hostId, paneKey);
  const pane = snapshot.panes.get(id);
  const seen: AttentionSeen = { at: now, state: pane?.state ?? "" };
  const panes = new Map(snapshot.panes);
  if (pane && pane.mark !== null && pane.mark.reason !== "waiting") panes.set(id, { ...pane, mark: null });
  const seenNext = new Map(snapshot.seen);
  seenNext.set(id, seen);
  save(id, seen);
  return { ...snapshot, panes, seen: seenNext };
}

/** What this device remembers of seen panes; the prefs implementation stores each record as JSON under `attention.seen.<id>`. */
export interface SeenStore {
  load(): Map<string, AttentionSeen>;
  save(id: string, seen: AttentionSeen): void;
}

export function prefSeenStore(): SeenStore {
  return {
    load() {
      const records = new Map<string, AttentionSeen>();
      for (const key of prefKeys()) {
        if (!key.startsWith(SEEN_PREFIX)) continue;
        const seen = seenFrom(parseJson(getPref(key, "")));
        if (seen) records.set(key.slice(SEEN_PREFIX.length), seen);
      }
      return records;
    },
    save(id, seen) {
      setPref(seenKey(id), JSON.stringify(seen));
      // At most SEEN_KEEP records on the device: the oldest go.
      const keys = prefKeys().filter((key) => key.startsWith(SEEN_PREFIX));
      if (keys.length <= SEEN_KEEP) return;
      const all = keys.map((key) => ({ key, seen: seenFrom(parseJson(getPref(key, ""))) }))
        .filter((item): item is { key: string; seen: AttentionSeen } => item.seen !== null);
      const keep = new Set([...all].sort((a, b) => b.seen.at - a.seen.at).slice(0, SEEN_KEEP).map((item) => item.key));
      for (const item of all) if (!keep.has(item.key)) clearPref(item.key);
    },
  };
}

function parseJson(raw: string): unknown {
  try { return JSON.parse(raw); } catch { return null; }
}

export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const browserTimers: Timers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface AttentionController {
  getSnapshot(): AttentionSnapshot;
  subscribe(listener: () => void): () => void;
  /** Every pane of one host with its latest status. */
  observeHost(host: HostSession, now?: number): void;
  /** The same from statuses a caller already has (tests, a host the tree does not draw). */
  observePanes(hostId: string, panes: readonly PaneInput[], now?: number): void;
  /** The workbench shows this pane (or none); `chat` means its conversation is open, which counts at once. */
  viewing(hostId: string | null, paneKey: string | null, chat: boolean): void;
  /** What `viewing` last named (learn-3 ticket 03's heartbeat reports it as the focus). */
  viewingPane(): { hostId: string; paneKey: string; chat: boolean } | null;
  /** The person has seen these panes' news (the Needs you page listed them). */
  acknowledge(keys: readonly Readonly<{ hostId: string; paneKey: string }>[],
  ): void;
  toggleMachine(machineId: string, on: boolean): void;
  toggleSpace(spaceId: string, on: boolean): void;
  /** Re-reads the mute lists (another tab wrote them). */
  rereadMutes(): void;
  stop(): void;
}

const toggled = (list: readonly string[], id: string, on: boolean): string[] => {
  const rest = list.filter((item) => item !== id);
  return on ? [...rest, id] : rest;
};

/** The store without its host wiring: tests create one with an in-memory `SeenStore`; the app starts the singleton. */
export function createAttention(options: { seen: SeenStore; timers?: Timers; now?: () => number }): AttentionController {
  const timers = options.timers ?? browserTimers;
  const now = options.now ?? (() => Date.now());
  const listeners = new Set<() => void>();
  let snapshot: AttentionSnapshot = { ...EMPTY_SNAPSHOT, mutedMachines: getPref<string[]>(MUTED_MACHINES_KEY, []), mutedSpaces: getPref<string[]>(MUTED_SPACES_KEY, []), seen: options.seen.load() };
  let viewingHost: string | null = null;
  let viewingPane: string | null = null;
  let viewingChat = false;
  let timer: unknown = null;

  const emit = (): void => { for (const listener of listeners) listener(); };
  const put = (next: AttentionSnapshot): void => { if (next !== snapshot) { snapshot = next; emit(); } };

  const controller: AttentionController = {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    viewingPane: () => (viewingHost === null || viewingPane === null ? null : { hostId: viewingHost, paneKey: viewingPane, chat: viewingChat }),
    observeHost(host, at) {
      const state = host.getState();
      if (state.snapshotAt === null) return;
      this.observePanes(host.id, placesOf(host), at);
    },
    observePanes(hostId, panes, at) {
      put(observe(snapshot, hostId, panes, at ?? now()));
    },
    viewing(hostId, paneKey, chat) {
      if (hostId === viewingHost && paneKey === viewingPane && chat === viewingChat) return;
      if (timer !== null) { timers.clearTimeout(timer); timer = null; }
      viewingHost = hostId;
      viewingPane = paneKey;
      viewingChat = chat;
      if (hostId === null || paneKey === null) return;
      if (chat) { put(viewed(snapshot, hostId, paneKey, now(), options.seen.save)); return; }
      timer = timers.setTimeout(() => {
        timer = null;
        if (viewingHost !== hostId || viewingPane !== paneKey || viewingChat) return;
        put(viewed(snapshot, hostId, paneKey, now(), options.seen.save));
      }, VIEWED_MS);
    },
    acknowledge(keys) {
      let next = snapshot;
      const at = now();
      for (const { hostId, paneKey } of keys) next = viewed(next, hostId, paneKey, at, options.seen.save);
      put(next);
    },
    toggleMachine(machineId, on) { setPref(MUTED_MACHINES_KEY, toggled(snapshot.mutedMachines, machineId, on)); },
    toggleSpace(spaceId, on) { setPref(MUTED_SPACES_KEY, toggled(snapshot.mutedSpaces, spaceId, on)); },
    rereadMutes() {
      const machines = getPref<string[]>(MUTED_MACHINES_KEY, []);
      const spaces = getPref<string[]>(MUTED_SPACES_KEY, []);
      if (machines.join("\n") !== snapshot.mutedMachines.join("\n") || spaces.join("\n") !== snapshot.mutedSpaces.join("\n")) {
        put({ ...snapshot, mutedMachines: machines, mutedSpaces: spaces });
      }
    },
    stop() {
      if (timer !== null) timers.clearTimeout(timer);
      timer = null;
      viewingHost = null;
      viewingPane = null;
    },
  };
  return controller;
}

/** Where every pane of a host sits in the sidebar's tree, by pane key; a host the tree does not draw gives an empty map. */
function placesOf(host: HostSession): PaneInput[] {
  const state = host.getState();
  const roster = buildRoster(state);
  const place = new Map<string, PanePlace>();
  const nodes = buildMachineNodes({
    status: state.status, hello: state.hello, terminals: state.terminals, workspaces: state.workspaces, tabs: state.tabs,
    machines: state.machines, metaByKey: state.metaByKey, waitingKeys: roster.waitingKeys, active: hostActive(host),
    saved: [], cached: [], hostId: host.id,
  });
  for (const node of nodes) {
    const machineId = node.id;
    for (const space of node.spaces) {
      const spaceId = spaceIdOf(host.id, space.id);
      for (const leaf of space.panes) place.set(leaf.key, { machineId, spaceId });
    }
    for (const leaf of node.terminals) place.set(leaf.key, { machineId, spaceId: null });
  }
  return state.terminals.map((terminal) => ({
    paneKey: terminal.key,
    state: terminal.status?.state ?? null,
    place: place.get(terminal.key) ?? { machineId: terminal.machineId ?? terminal.backend, spaceId: terminal.workspaceId ? spaceIdOf(host.id, terminal.workspaceId) : null },
  }));
}

let singleton: AttentionController | null = null;
let singletonStop: (() => void) | null = null;

/** The app's store, started once with the fleet; later calls return it. */
export function attention(): AttentionController {
  if (singleton === null) throw new Error("startAttention() was not called");
  return singleton;
}

export function startAttention(): AttentionController {
  if (singleton) return singleton;
  const controller = createAttention({ seen: prefSeenStore() });
  const stops: (() => void)[] = [];
  let hostStops: (() => void)[] = [];
  let hostIds: string[] = [];
  const watch = (): void => {
    const list = hosts.snapshot().hosts;
    const ids = list.map((host) => host.id);
    if (ids.join("\n") === hostIds.join("\n")) return;
    hostIds = ids;
    for (const stop of hostStops) stop();
    hostStops = list.map((host) => host.listen(() => controller.observeHost(host)));
    for (const host of list) controller.observeHost(host);
  };
  stops.push(hosts.listen(watch));
  watch();
  stops.push(subscribePrefs(() => controller.rereadMutes()));
  const onStorage = (): void => controller.rereadMutes();
  globalThis.addEventListener?.("storage", onStorage);
  stops.push(() => globalThis.removeEventListener?.("storage", onStorage));
  singleton = controller;
  singletonStop = () => { for (const stop of stops) stop(); for (const stop of hostStops) stop(); controller.stop(); singleton = null; singletonStop = null; };
  return controller;
}

/** For tests and the diagnostics page: ends the singleton's wiring. */
export function stopAttention(): void {
  singletonStop?.();
}
