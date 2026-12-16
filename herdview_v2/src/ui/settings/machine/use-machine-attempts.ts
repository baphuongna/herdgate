"use client";

/*
 * learn-10: the connection attempts of one machine, kept while the page is open.
 *
 * The host's session is the only thing that knows what the link did, so the ring is filled from its state stream: a
 * status change is a `connect` attempt ending in that status, and the first snapshot after a connect is the `snapshot`
 * attempt ending `ready`. Nothing is invented — an entry exists because the session said so — and nothing else is
 * stored: `host-attempts.ts` keeps only a method and a code, both tokenised, so no path can travel.
 *
 * The list is read through the store on every write (`readAttempts`), not kept in a ref, so two tabs and a reload all
 * agree, and the device-local key means two machines never share a ring.
 */
import { useEffect, useState } from "react";
import type { HostSession } from "@/lib/client/hosts";
import { readAttempts, recordAttempt, type HostAttempt } from "@/lib/client/host-attempts";

export function useMachineAttempts(machineKey: string, host: HostSession | null): HostAttempt[] {
  const [list, setList] = useState<HostAttempt[]>(() => readAttempts(machineKey));

  // A different machine on screen, or none: show that machine's ring (or nothing) rather than the last one's.
  useEffect(() => {
    setList(readAttempts(machineKey));
  }, [machineKey]);

  useEffect(() => {
    if (!host) return;
    const first = host.state;
    let status = first.status;
    let hadSnapshot = first.snapshotAt !== null;
    return host.listen(() => {
      const state = host.state;
      let wrote = false;
      if (state.status !== status) {
        status = state.status;
        recordAttempt(machineKey, { at: Date.now(), method: "connect", code: state.status });
        wrote = true;
      }
      if (!hadSnapshot && state.snapshotAt !== null) {
        hadSnapshot = true;
        recordAttempt(machineKey, { at: Date.now(), method: "snapshot", code: "ready" });
        wrote = true;
      }
      if (wrote) setList(readAttempts(machineKey));
    });
  }, [host, machineKey]);

  return list;
}
