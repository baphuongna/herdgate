/*
 * The data every Insights tab reads, derived once per render from the session: the page's own
 * clock (how long each pane sat in its state while this page watched), a ticking `now`, and the
 * counts at the moment Insights opened (the "What's changed" baseline). Nothing here writes.
 *
 * Đợt 5: the fleet. With several hosts connected the rows are every host's — the counters, "Needs
 * you", every pane, the time split and the recap count the whole fleet — merged into one shape the
 * tabs already read: a pane of the host on seat n is keyed `n:<its own key>` (the same key on another
 * host is another pane), its events and machines are numbered the same way, and the clock keeps a row
 * per merged key. A row names its host through `where` — only while several are connected. With one
 * host the keys are merged too (the seat is 0), so a second host coming online moves no row.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { advanceClock, emptyClock, type Clock } from "@/lib/client/agent-clock";
import { countFleet, toFleetRows, type FleetCounts, type FleetRow } from "@/lib/client/insights-map";
import { hostLabelOf, useSession, type HostSession } from "@/lib/client/hosts";
import { type SessionState } from "@/lib/client/session";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { EVENT_ID_RANGE, mergedKey, splitMergedKey } from "@/lib/client/insights-merge";
import { useFleetStates } from "@/components/explorer/useMachineSources";
import { useT } from "@/lib/i18n";

/** How often the relative times and the time split refresh. */
const TICK_MS = 5_000;


export interface InsightsData {
  /** Every confirmed host's terminals, meta, machines and events, under the merged keys (the rest: the host on screen). */
  state: SessionState;
  clock: Clock;
  now: number;
  openedAt: number;
  baseline: FleetCounts;
  counts: FleetCounts;
  fleet: FleetRow[];
  /** Đợt 5: the hosts behind the merged rows, each with the seat its keys carry (one: the host itself). */
  sources: readonly InsightsSource[];
  /** The host a (merged or plain) key belongs to, or null when it names none. */
  hostOf: (key: string) => HostSession | null;
  /** The host's name for a merged key, or undefined with one host (a row then names no host). */
  where: (key: string) => string | undefined;
}

export interface InsightsSource {
  host: HostSession;
  /**
   * The host's place in the merged keys: given once, the first time this page sees the host, and
   * kept — the fleet's own order follows the screen (the host picked leads), and a key that moved
   * with it would start every row's clock over on each switch.
   */
  seat: number;
  /** Its confirmed state — the object the clock was advanced for. */
  state: SessionState;
  /** The host's own name; the local one by the word for it. */
  name: string;
}

export function useInsights(): InsightsData {
  const { t } = useT();
  const active = useSession();
  const live = useFleetStates();
  // A host that has confirmed nothing yet contributes no rows: nothing is invented while it loads.
  const seats = useRef(new Map<string, number>()).current;
  const sources = useMemo<InsightsSource[]>(() => live
    .filter(({ state }) => state.snapshotAt !== null)
    .map(({ host, state }) => {
      let seat = seats.get(host.id);
      if (seat === undefined) seats.set(host.id, (seat = seats.size));
      return { host, seat, state, name: hostLabelOf(host, t("explorer4.localHost")) };
    }), [live, t, seats]);
  const several = sources.length > 1;
  const merged = useMemo(() => mergeStates(sources, active), [sources, active]);
  const bySeat = useMemo(() => new Map(sources.map((source) => [source.seat, source])), [sources]);
  const { terminals, metaByKey } = merged;
  const { state } = merged;
  const { snapshotAt } = state;
  const [clock, setClock] = useState<Clock>(emptyClock);
  const [now, setNow] = useState(() => Date.now());
  const openedAt = useRef(Date.now()).current;
  const counts = useMemo(() => countFleet(state.terminals, state.machines), [state.terminals, state.machines]);
  // The first counts this page saw with a settled snapshot; a pending inventory is not a baseline.
  const baseline = useRef<FleetCounts | null>(null);
  if (baseline.current === null && snapshotAt !== null) baseline.current = counts;

  // One clock step per host per new state object (so nothing is counted twice); the clocks are then
  // one clock under the merged keys. An unwatched gap accrues nothing, as on a host's own board.
  const clocks = useRef(new Map<string, { state: SessionState; clock: Clock }>()).current;
  useEffect(() => {
    const at = Date.now();
    // A host that left the fleet takes its clock with it.
    for (const id of clocks.keys()) if (!sources.some(({ host }) => host.id === id)) clocks.delete(id);
    for (const { host, seat, state: own } of sources) {
      let kept = clocks.get(host.id);
      if (kept?.state === own) continue;
      kept = {
        state: own,
        clock: advanceClock(kept?.clock ?? emptyClock(), {
          at: own.snapshotAt,
          inventory: own.inventory,
          terminals: own.terminals.map((terminal) => ({ key: mergedKey(seat, terminal.key), backend: terminal.backend, status: terminal.status })),
        }, at),
      };
      clocks.set(host.id, kept);
    }
    setClock(mergeClocks(sources.flatMap(({ host }) => clocks.get(host.id)?.clock ?? [])));
    setNow(at);
    // The state objects are what changed; `sources` moves with them.
  }, [sources, clocks]);

  useEffect(() => {
    const every = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(every);
  }, []);

  const hostOf = (key: string): HostSession | null => bySeat.get(splitMergedKey(key)?.n ?? -1)?.host ?? null;
  const where = (key: string): string | undefined => (several ? bySeat.get(splitMergedKey(key)?.n ?? -1)?.name : undefined);
  const fleet = useMemo(() => toFleetRows(terminals, metaByKey, clock)
    // With several hosts the chip beside a pane's name says its agent and its host ("pi · Second TUI").
    .map((row) => (several ? { ...row, model: [row.model, where(row.id)].filter(Boolean).join(" · ") || undefined } : row)), [terminals, metaByKey, clock, several, where]);
  return { state, clock, now, openedAt, baseline: baseline.current ?? counts, counts, fleet, sources, hostOf, where };
}

/** Several clocks under one: the latest step's stamp, every host's rows. */
function mergeClocks(kept: readonly Clock[]): Clock {
  const rows: Clock["rows"] = {};
  let at: number | null = null;
  for (const clock of kept) {
    Object.assign(rows, clock.rows);
    if (clock.at !== null && (at === null || clock.at > at)) at = clock.at;
  }
  return { at, rows };
}

/** Every confirmed host's panes, meta, machines and events under the merged keys; the rest is the host on screen's. */
function mergeStates(sources: readonly InsightsSource[], active: SessionState): { state: SessionState; terminals: Terminal[]; metaByKey: Record<string, TerminalMeta> } {
  const terminals: Terminal[] = [];
  const metaByKey: Record<string, TerminalMeta> = {};
  const machines: SessionState["machines"] = [];
  const events: SessionState["events"] = [];
  sources.forEach(({ seat, name, state: own }) => {
    for (const terminal of own.terminals) {
      const key = mergedKey(seat, terminal.key);
      terminals.push({ ...terminal, key });
      const meta = own.metaByKey[terminal.key];
      if (meta !== undefined) metaByKey[key] = meta;
    }
    machines.push(...own.machines.map((machine) => ({ ...machine, id: mergedKey(seat, machine.id), host: machine.host ?? name })));
    events.push(...own.events.map((event) => ({ ...event, id: event.id + seat * EVENT_ID_RANGE, target: event.target === undefined ? undefined : mergedKey(seat, event.target) })));
  });
  // Oldest first, as a session keeps them — by time, since each host's ids live in a range of their own.
  events.sort((a, b) => a.at - b.at);
  return { state: { ...active, terminals, metaByKey, machines, events }, terminals, metaByKey };
}

/** Prefs hold strings; a JSON list stored by this view is read back defensively. */
export function parseJsonList<T>(raw: string, isItem: (value: unknown) => value is T): T[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isItem) : [];
  } catch {
    // A hand-edited or truncated pref is an empty list, not a crash.
    return [];
  }
}

/** Same, for a `{ key: value }` record. */
export function parseJsonRecord<T>(raw: string, isValue: (value: unknown) => value is T): Record<string, T> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, T] => isValue(entry[1])));
  } catch {
    return {};
  }
}
