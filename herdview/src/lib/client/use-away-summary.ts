/*
 * S3c — the away summary's wiring (blueprint §8.8): the pure lines come from `away-summary.ts`;
 * this hook answers when. It watches the session the way `AgentsView` already does — the same
 * `advanceAlerts` edges — but only collects the edges that happen while `document.hidden`, plus
 * the connection notices that arrived then. A tab that returns after more than five minutes with
 * at least one collected event gets one card, which leaves after 12 s unless a pointer holds it.
 */
import { useEffect, useRef, useState } from "react";
import { advanceAlerts, emptyAlerts, type AlertState } from "./alerts.ts";
import { awayEventsFromAlerts, awayNoticeEvents, summarizeAway, AWAY_HIDE_MS, type AwayEvent, type AwaySummaryView } from "./away-summary.ts";
import { useT } from "../i18n.ts";
import { displayTitle, type Terminal, type TerminalMeta } from "../model.ts";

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

export function useAwaySummary({ snapshotAt, inventory, terminals, metaByKey, notices }: AwaySessionInput): AwayController {
  const { t } = useT();
  const [summary, setSummary] = useState<AwaySummaryView | null>(null);
  const alerts = useRef<AlertState>(emptyAlerts());
  const hiddenAt = useRef<number | null>(null);
  const pending = useRef<AwayEvent[]>([]);
  const seenNotices = useRef<Set<string>>(new Set());
  const timer = useRef<number | null>(null);

  // The edges are computed whether the page is visible or not (so "before" is always known);
  // only the ones raised while hidden are kept for the summary.
  useEffect(() => {
    const before = new Set(alerts.current.alerts.map((alert) => alert.id));
    const next = advanceAlerts(alerts.current, {
      at: snapshotAt,
      inventory,
      terminals: terminals.map((terminal) => ({
        key: terminal.key,
        backend: terminal.backend,
        state: terminal.status?.state ?? null,
        title: displayTitle(terminal, metaByKey[terminal.key]),
      })),
      notices,
    }, Date.now());
    if (document.hidden) {
      const fresh = next.alerts.filter((alert) => !before.has(alert.id));
      pending.current.push(...awayEventsFromAlerts(fresh));
      for (const notice of notices) {
        if (notice.terminalKey || seenNotices.current.has(notice.id)) continue;
        seenNotices.current.add(notice.id);
        pending.current.push(...awayNoticeEvents([notice]));
      }
    }
    alerts.current = next;
  }, [snapshotAt, inventory, terminals, metaByKey, notices]);

  // Registering a notice once, so a later visible copy is not a second "while you were away" line.
  useEffect(() => {
    for (const notice of notices) seenNotices.current.add(notice.id);
  }, [notices]);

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
