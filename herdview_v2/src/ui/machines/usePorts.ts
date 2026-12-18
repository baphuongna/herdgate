/*
 * The ports of one host for a page (learn-orca-paseo-3 ticket 04): the store's state through
 * `useSyncExternalStore`, one scan when the host is online and then every 30 s while the document is visible, a
 * 10 s tick so "read {ago}" stays honest between scans, and the two taps — copy the URL, probe the page. Nothing
 * is asked while the tab is hidden or the host is away.
 */
import { useState, useSyncExternalStore, useEffect, useCallback } from "react";
import { formatSince } from "@/lib/client/agent-clock";
import type { HostSession } from "@/lib/client/hosts";
import { portUrl, type Port } from "@/lib/protocol/ports";
import { PORTS_SCAN_MS, PORTS_TICK_MS, drawnPorts, portsStore, type PortsState } from "./ports-store";

export interface PortsView {
  readonly state: PortsState;
  readonly rows: readonly Port[];
  readonly reading: boolean;
  /** `read {ago}` is drawn by the section; this is the word for the elapsed time. */
  readonly ago: string;
  scan(): void;
  probe(port: Port): void;
}

export function usePorts(host: HostSession): PortsView {
  const id = host.id;
  const state = useSyncExternalStore(
    useCallback((listener: () => void) => portsStore.subscribe(id, listener), [id]),
    useCallback(() => portsStore.get(id), [id]),
    useCallback(() => portsStore.get(id), [id]),
  );
  const online = host.state.status === "online";
  const [clock, setClock] = useState<number>(() => Date.now());

  // "read {ago}" between scans
  useEffect(() => {
    const tick = setInterval(() => setClock(Date.now()), PORTS_TICK_MS);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!online) return;
    const tick = (): void => {
      if (document.visibilityState === "visible") void portsStore.scan(host);
    };
    tick();
    const timer = setInterval(tick, PORTS_SCAN_MS);
    const onVisible = (): void => {
      // back on a tab that was hidden through a scan or two: read now, not at the next tick
      if (document.visibilityState === "visible") void portsStore.scanIfStale(host);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [host, online]);

  const scan = useCallback((): void => { void portsStore.scan(host); }, [host]);
  const probe = useCallback((port: Port): void => {
    void portsStore.probe(host, { host: port.connectHost, port: port.port, protocol: port.protocol === "https" ? "https" : "http" });
  }, [host]);

  return {
    state,
    rows: drawnPorts(state),
    reading: state.status === "reading",
    ago: state.scannedAt === null ? "" : formatSince(Math.max(0, clock - state.scannedAt)),
    scan,
    probe,
  };
}

export const portLink = (port: Port): string => portUrl(port);
