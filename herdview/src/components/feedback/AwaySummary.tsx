/*
 * S3c — the away summary card (blueprint §8.8): one Peek-style card on returning to a tab that
 * was hidden longer than five minutes while something waited. The lines are computed by
 * `away-summary.ts` (at most three, then "+N more"); this component only draws and closes it.
 * Escape closes the card (unless a dialog owns the key), as does its ×, and "Open Agents" is
 * the one action the summary offers.
 */
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { AwaySummaryView } from "@/lib/client/away-summary.ts";
import "@/styles/s3c.css";

export function AwaySummary({ summary, onClose, onHold, onOpenAgents }: {
  summary: AwaySummaryView;
  onClose: () => void;
  /** A pointer on the card keeps it past the 12 s auto-hide. */
  onHold: () => void;
  onOpenAgents: () => void;
}) {
  const { t } = useT();
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // A modal owns Escape while it is open; the summary waits its turn.
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div ref={card} className="hv-away" role="region" aria-label={t("away.title")} data-testid="s3c-away"
      onPointerEnter={onHold}>
      <div className="hv-away__head">
        <span className="hv-away__title">{t("away.title")}</span>
        <button type="button" className="hv-away__close" aria-label={t("kit.toaster.dismiss")} onClick={onClose}>
          <X size={12} aria-hidden="true" />
        </button>
      </div>
      <ul className="hv-away__lines">
        {summary.lines.map((line) => <li key={line}>{line}</li>)}
        {summary.more > 0 && <li className="hv-away__more">{t("away.more", { n: summary.more })}</li>}
      </ul>
      <div className="hv-away__row">
        <button type="button" className="hv-away__agents" onClick={onOpenAgents}>{t("away.openAgents")}</button>
      </div>
    </div>
  );
}
