/*
 * Does this pane own a port? (learn-orca-paseo-3 ticket 04) The pane menu's one item. The store's list covers every
 * pane at once, so the question costs at most one scan per 30 s however many panes are selected — asked 1.5 s after
 * the selection settles, only while the host is online and the pane is Herdr's. Never on a mount loop: the
 * store's `scanIfStale` decides.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { HostSession } from "@/lib/client/hosts";
import type { Terminal } from "@/lib/model";
import { portUrl } from "@/lib/protocol/ports";
import { ownedPort, portsStore } from "./ports-store";

export interface OwnedPort { readonly port: number; readonly url: string }

const SETTLE_MS = 1_500;

export function useOwnedPort(session: HostSession, terminal: Terminal | null): OwnedPort | null {
  const id = session.id;
  const paneId = session.kind === "local" && terminal?.backend === "tui" ? terminal.id : "";
  const state = useSyncExternalStore(
    (listener) => portsStore.subscribe(id, listener),
    () => portsStore.get(id),
    () => portsStore.get(id),
  );
  const online = session.state.status === "online";
  useEffect(() => {
    if (!paneId || !online) return;
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible") void portsStore.scanIfStale(session);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [session, paneId, online]);
  const port = paneId && ownedPort(state, paneId);
  return port ? { port: port.port, url: portUrl(port) } : null;
}
