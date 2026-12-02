/*
 * S3c — the operator session banner (blueprint §8.8): one thin 28 px line above the status bar
 * while the operator's session has ten minutes or less left. "Extend" is honest: this endpoint
 * has no renewal API (the operator's ≤ 2 h lifetime is fixed at start), so the button returns to
 * `/__operator/login` to sign in again; "Log out" posts the existing logout form. The countdown
 * itself is `expiryView` (session-expiry.ts); the fetch and 60 s poll live in App.tsx.
 */
import { useT } from "@/lib/i18n";
import type { ExpiryView } from "@/lib/client/session-expiry.ts";
import "@/styles/s3c.css";

export function ExpiryBanner({ view, onExtend, onLogout }: { view: ExpiryView; onExtend: () => void; onLogout: () => void }) {
  const { t } = useT();
  if (view.phase === "off") return null;
  return (
    <div className="hv-expiry" role="status" data-phase={view.phase} data-testid="s3c-expiry">
      <span className="hv-expiry__text">{t("session.expiresIn", { m: view.minutes })}</span>
      <span className="hv-expiry__row">
        <button type="button" className="hv-expiry__extend" onClick={onExtend}>{t("session.extend")}</button>
        <button type="button" className="hv-expiry__logout" onClick={onLogout}>{t("session.logout")}</button>
      </span>
    </div>
  );
}
