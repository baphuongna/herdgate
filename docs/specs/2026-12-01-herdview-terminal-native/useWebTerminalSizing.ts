import { useEffect, useState } from "react";

/** Herdr 0.9.5 locks PTY geometry for a native controller. Viewing a pane must not take that lock. */
export function useWebTerminalSizing(available: boolean, connection: object | null, target: string) {
  const [lease, setLease] = useState<{ connection: object | null; target: string } | null>(null);
  const enabled = available && lease !== null && lease.connection === connection && lease.target === target;
  useEffect(() => {
    if (!enabled) {
      if (lease) setLease(null);
      return;
    }
    const release = () => setLease(null);
    const onVisibility = () => { if (document.hidden) release(); };
    window.addEventListener("blur", release);
    window.addEventListener("pagehide", release);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", release);
      window.removeEventListener("pagehide", release);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, lease]);
  return available ? {
    enabled,
    toggle: () => setLease(enabled ? null : { connection, target }),
  } : undefined;
}

export type WebTerminalSizing = NonNullable<ReturnType<typeof useWebTerminalSizing>>;
