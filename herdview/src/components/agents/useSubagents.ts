/*
 * Đọc danh sách subagent (`agents.list` qua backend tui) mỗi 5 giây khi màn đang hiện và tab đang
 * được nhìn; mỗi thao tác điều khiển xong thì đọc lại ngay. Không giữ gì ngoài bộ nhớ của màn.
 *
 * Ví dụ: người dùng bấm "Ngắt" → act("agents.interrupt", {id}) → adapter gọi plugin → OK
 *   → refresh() → cây đổi trạng thái worker sang "Sẵn sàng" mà không chờ lượt poll kế tiếp.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { session } from "@/lib/client/session";
import { readSubagentList, type SubagentList, type SubagentMethod } from "@/lib/protocol/subagents";

const POLL_MS = 5_000;
/** Mã lỗi nghĩa là "máy này không có Herdgate Agents để hỏi" chứ không phải lỗi tạm thời. */
// `operator_method_denied`: an endpoint that does not open `agents.*` says so before any backend —
// the view then reads "unavailable" here, never the endpoint's sentence.
const UNAVAILABLE = new Set(["subagents_unavailable", "backend_unavailable", "unknown_method", "no_socket", "socket", "operator_method_denied"]);

export type SubagentsLoad =
  | { phase: "loading" }
  | { phase: "ready"; list: SubagentList }
  | { phase: "unavailable" }
  | { phase: "error"; message: string };

const codeOf = (error: unknown): string | undefined => (error as { code?: unknown } | null)?.code as string | undefined;
export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function useSubagents(online: boolean): { load: SubagentsLoad; refresh: () => Promise<void>; act: (method: SubagentMethod, params: Record<string, unknown>) => Promise<unknown> } {
  const [load, setLoad] = useState<SubagentsLoad>({ phase: "loading" });
  const busy = useRef(false);
  const alive = useRef(true);

  const refresh = useCallback(async (): Promise<void> => {
    if (busy.current || !online) return;
    busy.current = true;
    try {
      const raw = await session.rpc("tui", "agents.list", {});
      if (alive.current) setLoad({ phase: "ready", list: readSubagentList(raw) });
    } catch (error) {
      if (!alive.current) return;
      setLoad(UNAVAILABLE.has(codeOf(error) ?? "") ? { phase: "unavailable" } : { phase: "error", message: messageOf(error) });
    } finally {
      busy.current = false;
    }
  }, [online]);

  useEffect(() => {
    alive.current = true;
    if (!online) return () => { alive.current = false; };
    void refresh();
    const tick = (): void => { if (document.visibilityState === "visible") void refresh(); };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [online, refresh]);

  /** Một thao tác ghi; lỗi ném lại cho nơi gọi hiện thông báo, danh sách luôn được đọc lại. */
  const act = useCallback(async (method: SubagentMethod, params: Record<string, unknown>): Promise<unknown> => {
    try {
      return await session.rpc("tui", method, params);
    } finally {
      void refresh();
    }
  }, [refresh]);

  return { load, refresh, act };
}
