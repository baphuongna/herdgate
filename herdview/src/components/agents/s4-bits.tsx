import { X } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { ALERT_KINDS, ALERT_WORDS, type Alert, type AlertKind } from "@/lib/client/alerts";
import { formatDuration, formatSince, type ClockTotals } from "@/lib/client/agent-clock";

/** "2m": how long a reported row has held its state. No stamp prints a dash, never a guess. */
export function TimeBadge({ since, label }: { since: number | null; label: string }) {
  return (
    <span className="hv-s4-badge hv-s4-time" title={`${label} for ${since === null ? "an unknown time" : formatSince(since)}`}>
      {since === null ? "—" : formatSince(since)}
    </span>
  );
}

/** One chip per alert: what changed, and which pane. Dismissing hides it on this device. */
export function AlertChips({ alerts, kinds, onDismiss, onToggleKind }: {
  alerts: Alert[];
  kinds: readonly AlertKind[];
  onDismiss: (id: string) => void;
  onToggleKind: (kind: AlertKind) => void;
}) {
  return (
    <section aria-labelledby="hv-s4-alerts" className="hv-s4-alerts">
      <div className="hv-s4-alert-head">
        <h2 id="hv-s4-alerts" className="hv-s4-h2">Alerts</h2>
        {ALERT_KINDS.map((kind) => (
          <button key={kind} type="button" className="hv-s4-badge hv-s4-kind" aria-pressed={kinds.includes(kind)}
            aria-label={`Alerts: ${ALERT_WORDS[kind]}`} onClick={() => onToggleKind(kind)}>
            {ALERT_WORDS[kind]}
          </button>
        ))}
      </div>
      <p className="hv-s4-note">
        {alerts.length === 0
          ? "No new waiting, finished or ended panes since this page started watching."
          : "From confirmed snapshots only, newest first. Filter the kinds above; mute stays in the workbench."}
      </p>
      {alerts.length > 0 && (
        <ul className="hv-s4-chips" aria-label="Recent alerts">
          {alerts.map((alert) => (
            <li key={alert.id} className="hv-s4-chip" data-kind={alert.kind}>
              <span className="font-medium">{ALERT_WORDS[alert.kind]}</span>
              <span className="hv-s4-chip-title">{alert.title}</span>
              <button type="button" aria-label={`Dismiss alert: ${alert.title}`} onClick={() => onDismiss(alert.id)}>
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Mark seen" / "Mark unread" on a herdr-core row: the label every Herdr client reads. */
export function SeenControls({ turn, busy, onMarkSeen, onMarkUnread }: {
  turn: number | null;
  busy: boolean;
  onMarkSeen: () => void;
  onMarkUnread: () => void;
}) {
  return (
    <span className="hv-s4-seen">
      <Button variant="ghost" size="sm" className="hv-s4-seen-btn" disabled={busy} onClick={onMarkSeen}
        aria-label={turn === null ? "Mark seen" : `Mark seen at turn ${turn}`}>Seen</Button>
      <Button variant="ghost" size="sm" className="hv-s4-seen-btn" disabled={busy} onClick={onMarkUnread}
        aria-label="Mark unread">Unread</Button>
    </span>
  );
}

/** C19: what this page watched — confirmed only, with the unconfirmed rows called out. */
export function SessionStats({ totals, rows }: { totals: ClockTotals; rows: number }) {
  return (
    <section aria-labelledby="hv-s4-stats" className="hv-s4-stats">
      <h2 id="hv-s4-stats" className="hv-s4-h2">This session</h2>
      <p className="hv-s4-note">
        Measured from confirmed snapshots since this page connected; time across a gap this page did not watch is not counted.
      </p>
      <dl className="hv-s4-summary">
        <div><dt className="inline">Rows: </dt><dd className="inline font-medium text-(--aui-ink)">{rows}</dd></div>
        <div><dt className="inline">Working time: </dt><dd className="inline font-medium text-(--aui-ink)">{formatDuration(totals.workingMs)}</dd></div>
        <div><dt className="inline">Turns finished: </dt><dd className="inline font-medium text-(--aui-ink)">{totals.turns}</dd></div>
        {totals.unconfirmed > 0 && (
          <div><dt className="inline">Awaiting confirmation: </dt><dd className="inline"><Badge size="sm">{totals.unconfirmed}</Badge></dd></div>
        )}
      </dl>
    </section>
  );
}
