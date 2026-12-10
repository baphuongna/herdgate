"use client";

/*
 * Chi tiết của một worker: `agents.report` (một request), `agents.history` (mốc + cạnh handoff).
 * Mỗi lần đổi worker/request là một lần đọc mới; kết quả của lần đọc cũ bị bỏ (cờ `alive`), nên không bao giờ
 * vẽ report của request A dưới tên request B. Lỗi giữ nguyên thông báo để người dùng đọc lại được.
 */
import { useEffect, useState } from "react";
import { useHost } from "@/lib/client/hosts";
import {
  readSubagentHandoffs, readSubagentHistory, readSubagentReport,
  type SubagentEvent, type SubagentHandoff, type SubagentReport,
} from "@/lib/protocol/subagents";

export type Load<T> = { phase: "loading" } | { phase: "ready"; data: T } | { phase: "error"; message: string };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function useRpcRead<T>(key: string | null, call: () => Promise<T>, nonce: number): Load<T> {
  const [state, setState] = useState<{ key: string; load: Load<T> }>({ key: "", load: { phase: "loading" } });
  useEffect(() => {
    if (key === null) return;
    let alive = true;
    call().then(
      (data) => { if (alive) setState({ key: `${key}#${nonce}`, load: { phase: "ready", data } }); },
      (error: unknown) => { if (alive) setState({ key: `${key}#${nonce}`, load: { phase: "error", message: messageOf(error) } }); },
    );
    return () => { alive = false; };
    // `call` is rebuilt every render; the key alone says when the question changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);
  return state.key === `${key}#${nonce}` ? state.load : { phase: "loading" };
}

export function useWorkerReport(workerId: string, requestId: string | null, nonce = 0): Load<SubagentReport> {
  const host = useHost();
  return useRpcRead(requestId === null ? null : `report:${workerId}:${requestId}`, async () => readSubagentReport(await host.rpc("tui", "agents.report", { id: workerId, requestId })), nonce);
}

export interface WorkerHistory { events: SubagentEvent[]; handoffs: SubagentHandoff[] }

export function useWorkerHistory(workerId: string, nonce = 0): Load<WorkerHistory> {
  const host = useHost();
  return useRpcRead(`history:${workerId}`, async () => {
    const raw = await host.rpc("tui", "agents.history", { id: workerId });
    return { events: readSubagentHistory(raw), handoffs: readSubagentHandoffs(raw) };
  }, nonce);
}
