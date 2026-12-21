/*
 * Đọc danh sách subagent (`agents.list` qua backend tui) của một host: mỗi `POLL_MS` một lần khi còn màn nào đang
 * hỏi, mỗi thao tác điều khiển xong thì đọc lại ngay. Danh sách là của host, dùng chung cho mọi màn đang mounted
 * (ShellFrame, side panel, chat view, trang Agents); một lần đọc đang đi thì mọi màn cùng chờ nó. Lần đọc thất bại
 * thì lần sau đợi lâu hơn (`backoffMs`). Không giữ gì ngoài bộ nhớ.
 *
 * Ví dụ: người dùng bấm "Ngắt" → act("agents.interrupt", {id}) → adapter gọi plugin → OK
 *   → store.refresh() → cây đổi trạng thái worker sang "Sẵn sàng" mà không chờ lượt poll kế tiếp.
 *
 * Spec 2026-12-19-herdview-v2-performance 01: trước đây mỗi màn tự poll mỗi 5 s và không lùi bước khi lỗi — với câu
 * trả lời `frame_too_large` đó là 4 lần hỏi mỗi 10 s, mỗi lần bridge đứng 1,4 s.
 * Ticket 06: lần đọc sau mang bản sửa đổi (`known`) của danh sách vừa hiện, để danh sách không đổi trả lời vài byte.
 */
import { useCallback, useEffect, useState } from "react";
import { useHost } from "@/lib/client/hosts";
import type { SubagentMethod } from "@/lib/protocol/subagents";
import { listStoreOf, readWholeList, type SubagentsLoad } from "./subagent-poller";

export { messageOf, type SubagentsLoad } from "./subagent-poller";

export interface SubagentsApi {
  load: SubagentsLoad;
  refresh: () => Promise<void>;
  act: (method: SubagentMethod, params: Record<string, unknown>) => Promise<unknown>;
}

export function useSubagents(online: boolean): SubagentsApi {
  const session = useHost();
  const store = listStoreOf(session, (known) => readWholeList((params) => session.rpc("tui", "agents.list", params), known));
  // A screen shows the list only while it is online: it takes what the others already have when it comes, and keeps
  // its last state when it goes (as the per-screen poll did).
  const [load, setLoad] = useState<SubagentsLoad>({ phase: "loading" });

  useEffect(() => {
    if (!online) return;
    setLoad(store.get());
    return store.attach(() => setLoad(store.get()));
  }, [online, store]);

  const refresh = useCallback((): Promise<void> => store.refresh(), [store]);

  /** Một thao tác ghi; lỗi ném lại cho nơi gọi hiện thông báo, danh sách luôn được đọc lại. */
  const act = useCallback(async (method: SubagentMethod, params: Record<string, unknown>): Promise<unknown> => {
    try {
      return await session.rpc("tui", method, params);
    } finally {
      void store.refresh();
    }
  }, [session, store]);

  return { load, refresh, act };
}

