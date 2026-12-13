"use client";

/*
 * Operator session expiry countdown banner (ticket 19; v1 `feedback/ExpiryBanner.tsx`).
 * Appears only when a timed share window has ≤10 min left (or its expiry could not be verified),
 * never on local bridges or resident operator sessions. Logout posts `/__operator/logout`.
 * Base: button.
 */
import { Button } from "@tavrix/components/button";
import { useEffect, useState, useSyncExternalStore } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { expiryView, readShareWindow, subscribeShareWindow } from "@/lib/client/session-expiry";
import { useT } from "@/lib/i18n";

const TICK_MS = 15_000;

function logoutOperator(): void {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/__operator/logout";
  document.body.appendChild(form);
  form.submit();
}

export function ExpiryBanner() {
  const { t } = useT();
  const snap = useSyncExternalStore(subscribeShareWindow, readShareWindow, readShareWindow);
  const [now, setNow] = useState(() => Date.now());

  const timed = snap.known && snap.value.kind === "at" ? snap.value.at : null;
  const unreadable = snap.known && snap.value.kind === "unreadable" && snap.value.why !== "expired";

  useEffect(() => {
    if (timed === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, [timed]);

  const view = expiryView(now, timed);
  if (view.phase === "off" && !unreadable) return null;

  const urgent = view.phase === "urgent" || unreadable;
  return (
    <div
      role="status"
      data-testid={TESTID.shell.expiry}
      data-phase={unreadable ? "unreadable" : view.phase}
      className={`flex min-h-8 shrink-0 items-center justify-between gap-2 border-b px-3 py-1 text-(length:--aui-text-12) ${
        urgent
          ? "border-(--aui-danger)/40 bg-(--aui-danger-soft) text-(--aui-danger)"
          : "border-(--aui-warning)/40 bg-(--aui-warning-soft) text-(--aui-warning)"
      }`}
    >
      <span className="min-w-0 truncate font-medium">
        {unreadable ? t("session.unreadable") : t("session.expiresIn", { m: view.minutes })}{" "}
        <span className="font-normal text-(--aui-ink)">{t("session.expiryHelp")}</span>
      </span>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        data-testid={TESTID.shell.expiryLogout}
        onClick={logoutOperator}
      >
        {t("session.logout")}
      </Button>
    </div>
  );
}
