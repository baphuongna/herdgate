"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { langSettled, langSettledOnServer, subscribeLangReady } from "./lang-ready.ts";
import { useIndicatorMotion } from "../motion/use-indicator-motion";

/**
 * O8: the client-only boundary every view but Catalog mounts under. The server (and the hydrating client, so React
 * matches) holds a skeleton with no copy; the view itself, and every word it speaks, appears once the browser has run
 * AND the language this device stored is in memory — never English first on a Vietnamese device. After that first
 * settle a client-side navigation mounts the next view at once.
 */
export function ViewMount({ view, children }: { view: string; children: ReactNode }) {
  const ready = useSyncExternalStore(subscribeLangReady, langSettled, langSettledOnServer);
  const motion = useIndicatorMotion();
  if (ready) return <>{children}</>;
  return (
    <main data-view={view} data-skeleton="" aria-busy="true" className="p-8">
      <div className="hv-pulse h-6 w-48 rounded bg-white/10" data-motion={motion} />
      <div className="hv-pulse mt-4 h-4 w-80 max-w-full rounded bg-white/5" data-motion={motion} />
    </main>
  );
}
