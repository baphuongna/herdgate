import { useEffect, useState } from "react";
/** A clock for one node: the current time, re-read every `intervalMs` while `running`. Only the node that calls it re-renders. */
export function useClock(intervalMs: number, running: boolean): number {
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setClock(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, running]);
  return clock;
}
