"use client";

/*
 * Reads `agents.usage` once when the Usage fold opens (learn-usage 05) — no polling: the list changes only when a
 * request ends, and the detail learns that through its own `agents.report` read; closing and reopening the fold
 * asks again. The same shape as `useWorkerReport` (src/components/agents/useWorkerDetail.ts:26-33): an `alive` flag
 * drops the answer of a read the worker already moved past, a failure keeps its message, and `reload` asks again
 * (the fold's Retry). One call per open: the effect depends on the worker and the retry nonce only.
 */
import { useCallback, useEffect, useState } from "react";
import { useHost } from "@/lib/client/hosts";
import { readSubagentUsage, type SubagentUsageList } from "@/lib/protocol/subagents";
import { messageOf } from "@/ui/agents/useSubagents";

export type UsageLoad =
  | { phase: "loading" }
  | { phase: "ready"; list: SubagentUsageList }
  | { phase: "error"; message: string };

/** An error's own words; anything thrown that is not an Error is said as it prints. */

export interface WorkerUsage {
  load: UsageLoad;
  reload: () => void;
}

export function useWorkerUsage(workerId: string): WorkerUsage {
  const host = useHost();
  const [load, setLoad] = useState<UsageLoad>({ phase: "loading" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoad({ phase: "loading" });
    void host.rpc("tui", "agents.usage", { id: workerId }).then(
      (raw) => { if (alive) setLoad({ phase: "ready", list: readSubagentUsage(raw) }); },
      (error: unknown) => { if (alive) setLoad({ phase: "error", message: messageOf(error) }); },
    );
    return () => { alive = false; };
  }, [host, workerId, nonce]);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { load, reload };
}
