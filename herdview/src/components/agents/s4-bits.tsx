import { X } from "lucide-react";
import { ALERT_WORD_KEY, type Alert } from "@/lib/client/alerts";
import { useT } from "@/lib/i18n";

/**
 * One chip per alert (S3b): what changed, and which pane — nothing else. The kinds a device wants
 * moved into the Options menu, and the explanation lines are gone (C: zero explanations); the
 * list itself only renders while at least one alert is shown.
 */
export function AlertChips({ alerts, onDismiss }: {
  alerts: Alert[];
  onDismiss: (id: string) => void;
}) {
  const { t } = useT();
  return (
    <ul className="hv-s4-chips" aria-label={t("agents4.detail.history")}>
      {alerts.map((alert) => (
        <li key={alert.id} className="hv-s4-chip" data-kind={alert.kind}>
          <span className="font-medium">{t(ALERT_WORD_KEY[alert.kind])}</span>
          <span className="hv-s4-chip-title">{alert.title}</span>
          <button type="button" aria-label={t("agents4.chip.dismiss", { pane: alert.title })} onClick={() => onDismiss(alert.id)}>
            <X size={12} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
