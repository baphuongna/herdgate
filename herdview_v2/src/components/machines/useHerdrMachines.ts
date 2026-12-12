"use client";

/*
 * Hook reading Herdr TUI's saved SSH machines (`herdr machine list` via `server.machines`).
 * Honest by construction: clears when Herdr TUI is offline rather than leaving stale rows.
 */
import { useCallback, useEffect, useState } from "react";
import { herdrMachinesNote, herdrMachinesNotice } from "@/lib/client/herdr-machines-state";
import type { HostSession } from "@/lib/client/hosts";
import type { SessionState } from "@/lib/client/session";
import { HERDR_MACHINE_METHOD, readHerdrMachines, type HerdrMachine } from "@/lib/protocol/herdr-machines";

/** `herdr --machine <label>` is Herdr's own way in; the label is what the user named it. */
export const herdrMachineCommand = (machine: Pick<HerdrMachine, "label">): string => `herdr --machine ${machine.label}`;

export function useHerdrMachines(host: HostSession, state: SessionState) {
  const [machines, setMachines] = useState<HerdrMachine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const tuiOnline = state.status === "online" && state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online) === true;

  useEffect(() => {
    if (!tuiOnline) { setMachines([]); setError(null); return; }
    let alive = true;
    setLoading(true);
    host.rpc("tui", HERDR_MACHINE_METHOD, {})
      .then((result) => { if (alive) { setMachines(readHerdrMachines(result)); setError(null); } })
      .catch((failure: unknown) => { if (alive) setError(failure instanceof Error ? failure.message : String(failure)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [host, tuiOnline, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const view = { machines: machines.length, error: error !== null, loading };
  const note = herdrMachinesNote(state, view);
  const notice = herdrMachinesNotice(note, view);
  const confirmed = notice.key === "herdr.notice.count";

  return { machines, error, loading, reload, note, notice, confirmed, tuiOnline };
}
