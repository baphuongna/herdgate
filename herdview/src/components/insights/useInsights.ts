/*
 * The data every Insights tab reads, derived once per render from the session: the page's own
 * clock (how long each pane sat in its state while this page watched), a ticking `now`, and the
 * counts at the moment Insights opened (the "What's changed" baseline). Nothing here writes.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { advanceClock, emptyClock, type Clock } from "@/lib/client/agent-clock";
import { countFleet, toFleetRows, type FleetCounts, type FleetRow } from "@/lib/client/insights-map";
import { useSession } from "@/lib/client/hosts";
import { type SessionState } from "@/lib/client/session";

/** How often the relative times and the time split refresh. */
const TICK_MS = 5_000;

export interface InsightsData {
  state: SessionState;
  clock: Clock;
  now: number;
  openedAt: number;
  baseline: FleetCounts;
  counts: FleetCounts;
  fleet: FleetRow[];
}

export function useInsights(): InsightsData {
  const state = useSession();
  const { terminals, metaByKey, machines, snapshotAt, inventory } = state;
  const [clock, setClock] = useState<Clock>(emptyClock);
  const [now, setNow] = useState(() => Date.now());
  const openedAt = useRef(Date.now()).current;
  const counts = useMemo(() => countFleet(terminals, machines), [terminals, machines]);
  // The first counts this page saw with a settled snapshot; a pending inventory is not a baseline.
  const baseline = useRef<FleetCounts | null>(null);
  if (baseline.current === null && snapshotAt !== null) baseline.current = counts;

  useEffect(() => {
    const at = Date.now();
    setClock((prev) => advanceClock(prev, {
      at: snapshotAt,
      inventory,
      terminals: terminals.map((terminal) => ({ key: terminal.key, backend: terminal.backend, status: terminal.status })),
    }, at));
    setNow(at);
  }, [snapshotAt, terminals, inventory]);

  useEffect(() => {
    const every = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(every);
  }, []);

  const fleet = useMemo(() => toFleetRows(terminals, metaByKey, clock), [terminals, metaByKey, clock]);
  return { state, clock, now, openedAt, baseline: baseline.current ?? counts, counts, fleet };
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
