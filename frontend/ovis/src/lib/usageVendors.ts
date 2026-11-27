import { useEffect, useRef, useState } from "react";
import { apiFetch } from "./api-request-id.ts";
import { HERDGATE_FORK, subscribeUsageVendors, usageVendors, usageVendorsAskable, usageVendorsAttempt, usageVendorsLost, usageVendorsReachable, usageVendorsSettled, type UsageVendorsCapability } from "./fork.ts";

/**
 * The page's ask of the fork server for its Usage vendor lock (spec 2026-11-27-ovis-usage-vendors-lock.md, App
 * behavior): `GET /api/herdgate/fork`, through `apiFetch`, `no-store`. A newer ask, a lost connection or a server
 * identity change (usageVendorsLost) voids this one's answer while it is still in flight; a failed ask or a 404 from
 * an older server leaves the capability `unknown`, never `unlocked`. While the page's connection is down no ask leaves
 * (`usageVendorsAskable`): the server behind it may be another one when it returns. The pristine bundle never asks —
 * its capability is `unlocked` by construction (src/lib/fork.ts).
 */
export function refreshUsageVendors(): void {
  if (!usageVendorsAskable()) return;
  const attempt = usageVendorsAttempt();
  void apiFetch("/api/herdgate/fork", { cache: "no-store" })
    .then(async (response) => usageVendorsSettled(attempt, response.ok ? await response.json().catch(() => null) : null), () => usageVendorsSettled(attempt, null));
}

/** How long the page waits before asking again while the capability stays `unknown` (a page opened before the server answered, or one whose ask failed). */
const RETRY_MS = 15_000;

/**
 * The capability as this page knows it, and the ask that keeps it current: unknown is asked at once and retried, and
 * `usageVendorsLost` (a lost connection, another server) makes it unknown again with the next ask begun by whoever
 * noticed. While it is not `unlocked`, the components that hold a vendor control render nothing of it.
 */
export function useUsageVendors(): UsageVendorsCapability {
  const [capability, setCapability] = useState<UsageVendorsCapability>(usageVendors);
  useEffect(() => {
    setCapability(usageVendors());
    if (usageVendors() === "unknown") refreshUsageVendors();
    return subscribeUsageVendors(() => setCapability(usageVendors()));
  }, []);
  useEffect(() => {
    if (capability !== "unknown") return;
    const timer = setInterval(() => { if (usageVendors() === "unknown") refreshUsageVendors(); }, RETRY_MS);
    return () => clearInterval(timer);
  }, [capability]);
  return capability;
}

/** The page's own wiring of the store: the ask at mount, and the loss of the server it asked. */
export function useUsageVendorsConnection({ connected, bootId }: { connected: boolean; bootId: string | null }): void {
  // a lost connection says nothing about the lock, but the server behind it may be another one: unknown at once, and
  // no ask leaves and no answer settles until the connection is back (usageVendorsReachable holds both), when the ask
  // begins again — before any vendor control or request is allowed. The server's identity changing while connected is
  // not a lost connection: the ask begins again at once, with the old one's answer voided — the health poll's first
  // answer arriving is one such change (bootId null to real), so the mount ask must not be left as the only one.
  const seen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!HERDGATE_FORK) return;
    usageVendorsReachable(connected);
    if (!connected) return;
    if (seen.current === undefined) seen.current = bootId;
    else if (seen.current !== bootId) { seen.current = bootId; usageVendorsLost(); }
    refreshUsageVendors();
  }, [connected, bootId]);
}
