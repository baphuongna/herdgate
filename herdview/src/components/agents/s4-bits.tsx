import { X } from "lucide-react";
import { ALERT_WORDS, type Alert } from "@/lib/client/alerts";

/**
 * One chip per alert (S3b): what changed, and which pane — nothing else. The kinds a device wants
 * moved into the Options menu, and the explanation lines are gone (C: zero explanations); the
 * list itself only renders while at least one alert is shown.
 */
export function AlertChips({ alerts, onDismiss }: {
  alerts: Alert[];
  onDismiss: (id: string) => void;
}) {
  return (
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
  );
}
