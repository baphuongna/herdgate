"use client";

/*
 * The status bar (ticket 11, matrix `ux-frame`): one quiet line at the foot of every view. The base has no status-bar
 * idiom (T2 gap, recorded in the ticket), so this is a plain `<footer>` over base tokens, not a base component. It
 * says only what the fleet reports: the host on screen and its connection word, how many hosts are live, how many
 * panes wait for the user, and whether the browser itself is offline. A word is never "online" unless the session is.
 */
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useHosts } from "@/lib/client/hosts";
import { useFleetWaiting } from "@/ui/explorer/useMachineSources";
import { useT, type MessageKey } from "@/lib/i18n";

const WORD: Readonly<Record<string, MessageKey>> = {
  connecting: "status.connecting",
  reconnecting: "status.reconnecting",
};

export function StatusBar() {
  const { t } = useT();
  const fleet = useHosts();
  const waiting = useFleetWaiting();
  const [browserOffline, setBrowserOffline] = useState(false);
  useEffect(() => {
    const sync = (): void => setBrowserOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);

  const active = fleet.active;
  const status = active.state.status;
  const word = status === "online" ? (active.canAct ? "status.interactive" : "status.readOnly") : (WORD[status] ?? "status.offline");
  const live = fleet.hosts.filter((host) => host.state.status === "online").length;
  const name = active.name || (active.kind === "local" ? t("explorer4.localHost") : active.address) || t("explorer4.localHost");

  return (
    <footer data-testid={TESTID.shell.statusBar} className="flex min-h-7 shrink-0 flex-wrap items-center gap-x-4 gap-y-0 border-t border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">
      <span data-testid={TESTID.shell.statusHosts} data-status={status} className="min-w-0 truncate">{name} · {t(word)} · {live}/{fleet.hosts.length}</span>
      <span data-testid={TESTID.shell.statusWaiting} data-waiting={waiting}>{waiting > 0 ? t("nav.needsYou", { n: waiting }) : t("shell5.needsYou.none")}</span>
      {browserOffline ? <span role="status">{t("shell.offline")}</span> : null}
    </footer>
  );
}
