/*
 * S3c — the away summary's wiring (blueprint §8.8): the pure lines come from `away-summary.ts`;
 * this hook answers when. It watches the sessions the way `AgentsView` already does — the same
 * `advanceAlerts` edges — but only collects the edges that happen while `document.hidden`, plus
 * the connection notices that arrived then. A tab that returns after more than five minutes with
 * at least one collected event gets one card, which leaves after 12 s unless a pointer holds it.
 *
 * Đợt 5: one watch per host of the fleet, each with its own "before" — a pane that started waiting
 * on a host the screen was not showing is still something that waited. A host names itself on its
 * lines only while several are connected.
 */
import { useEffect, useRef, useState } from "react";
import { advanceAlerts, emptyAlerts, type AlertState } from "./alerts.ts";
import { awayEventsFromAlerts, awayNoticeEvents, summarizeAway, AWAY_HIDE_MS, type AwayEvent, type AwaySummaryView } from "./away-summary.ts";
import { useT } from "../i18n.ts";
import { displayTitle, type Terminal, type TerminalMeta } from "../model.ts";

export interface AwaySource extends AwaySessionInput {
  /** The host's id in the fleet; its own key for the "before" and for the notices already counted. */
  id: string;
  /** The host's name, when several are connected (one host's card names no host). */
  label?: string;
}

export interface AwaySessionInput {
  snapshotAt: number | null;
  inventory: Readonly<Record<string, string>>;
  terminals: readonly Terminal[];
  metaByKey: Record<string, TerminalMeta>;
  notices: ReadonlyArray<{ id: string; title: string; at: number; terminalKey?: string; badge: string }>;
}

export interface AwayController {
  summary: AwaySummaryView | null;
  dismiss: () => void;
  /** A pointer on the card keeps it (§8.8: it leaves only "if not interacted with"). */
  hold: () => void;
}

export function useAwaySummary(sources: readonly AwaySource[]): AwayController {
  const { t } = useT();
  const [summary, setSummary] = useState<AwaySummaryView | null>(null);
  const alerts = useRef(new Map<string, AlertState>());
  const hiddenAt = useRef<number | null>(null);
  const pending = useRef<AwayEvent[]>([]);
  const seenNotices = useRef<Set<string>>(new Set());
  const timer = useRef<number | null>(null);
  const several = sources.length > 1;

  // The edges are computed whether the page is visible or not (so "before" is always known);
  // only the ones raised while hidden are kept for the summary. A host that left the fleet takes
  // its "before" with it: coming back, it starts from nothing rather than from stale edges.
  useEffect(() => {
    const live = new Set(sources.map((source) => source.id));
    for (const id of alerts.current.keys()) if (!live.has(id)) alerts.current.delete(id);
    const now = Date.now();
    for (const source of sources) {
      const before = new Set((alerts.current.get(source.id) ?? emptyAlerts()).alerts.map((alert) => alert.id));
      const next = advanceAlerts(alerts.current.get(source.id) ?? emptyAlerts(), {
        at: source.snapshotAt,
        inventory: source.inventory,
        terminals: source.terminals.map((terminal) => ({
          key: terminal.key,
          backend: terminal.backend,
          state: terminal.status?.state ?? null,
          title: displayTitle(terminal, source.metaByKey[terminal.key]),
        })),
        notices: source.notices,
      }, now);
      if (document.hidden) {
        const fresh = next.alerts.filter((alert) => !before.has(alert.id));
        pending.current.push(...awayEventsFromAlerts(fresh, several ? source.label : undefined));
        for (const notice of source.notices) {
          const key = `${source.id}|${notice.id}`;
          if (notice.terminalKey || seenNotices.current.has(key)) continue;
          seenNotices.current.add(key);
          pending.current.push(...awayNoticeEvents([notice], several ? source.label : undefined));
        }
      }
      alerts.current.set(source.id, next);
    }
  }, [sources, several]);

  // Registering a notice once, so a later visible copy is not a second "while you were away" line.
  useEffect(() => {
    for (const source of sources) for (const notice of source.notices) seenNotices.current.add(`${source.id}|${notice.id}`);
  }, [sources]);

  useEffect(() => {
    const clear = () => { if (timer.current !== null) window.clearTimeout(timer.current); timer.current = null; };
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
        return;
      }
      const started = hiddenAt.current;
      hiddenAt.current = null;
      if (started === null) return;
      const events = pending.current;
      pending.current = [];
      const view = summarizeAway(events, Date.now() - started, t);
      if (view === null) return;
      setSummary(view);
      clear();
      timer.current = window.setTimeout(() => setSummary(null), AWAY_HIDE_MS);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { document.removeEventListener("visibilitychange", onVisibility); clear(); };
  }, [t]);

  return {
    summary,
    dismiss: () => { if (timer.current !== null) window.clearTimeout(timer.current); timer.current = null; setSummary(null); },
    hold: () => { if (timer.current !== null) window.clearTimeout(timer.current); timer.current = null; },
  };
}
