"use client";

/*
 * herdr-core's own machines (`machine.list`) for one host session. Read once per inventory snapshot and on `reload`;
 * a host whose hc is offline has no rows, because a fleet seen earlier is not a claim about now.
 */
import { useEffect, useState } from "react";
import type { HostSession } from "@/lib/client/hosts";
import { parseMachineList, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import type { SessionState } from "@/lib/client/session";

export interface HcMachines {
  machines: HcMachineView[];
  /** hc's own message when `machine.list` failed; null otherwise. */
  error: string | null;
  /** True until the first answer (or failure) of the current read. */
  loading: boolean;
  reload: () => void;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function useHcMachines(host: HostSession, state: Pick<SessionState, "status" | "hello" | "snapshotAt">): HcMachines {
  const [machines, setMachines] = useState<HcMachineView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const hcOnline = state.status === "online" && state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) === true;
  useEffect(() => {
    if (!hcOnline) {
      setMachines([]);
      setError(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    host.rpc("hc", "machine.list").then(
      (result) => { if (alive) { setMachines(parseMachineList(result)); setError(null); setLoading(false); } },
      (failure: unknown) => { if (alive) { setError(message(failure)); setLoading(false); } },
    );
    return () => { alive = false; };
  }, [host, hcOnline, state.snapshotAt, tick]);
  return { machines, error, loading, reload: () => setTick((n) => n + 1) };
}
