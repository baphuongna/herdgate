/*
 * useReviewQueue (O9-2, D11-C1): đọc chỉ mục duyệt của host (`agents.review` qua backend tui) —
 * lazy: chỉ gọi khi phần hàng chờ đang mount (nó mount cùng view Agents), không poll, không socket
 * mới. Trang đầu đọc một lần khi mount và khi đổi host (host khác = chỉ mục khác); "Thêm" đọc trang
 * kế theo con trỏ của nguồn; "Đọc lại" đọc lại từ đầu. Hàng đã đọc giữ nguyên trong bộ nhớ của màn.
 *
 * Máy không có Herdgate Agents (hoặc bundle cũ chưa có chỉ mục) là "unavailable": một dòng, không
 * phải lỗi. Lỗi khác → phase error + message; không retry tự động.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useHost, useSession, type HostSession } from "@/lib/client/hosts";
import { realHost } from "@/lib/client/host-identity";
import { readReviewPage, type ReviewSourceState, type ReviewSummary } from "@/lib/protocol/subagents";
import { messageOf } from "../useSubagents";

/** Mã lỗi nghĩa là "máy này không có chỉ mục để hỏi" chứ không phải lỗi tạm thời. */
const UNAVAILABLE = new Set(["subagents_unavailable", "backend_unavailable", "unknown_method", "no_socket", "socket", "operator_method_denied"]);

export type ReviewQueueLoad =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "unavailable" }
  | { phase: "error"; message: string }
  | { phase: "ready"; rows: ReviewSummary[]; nextCursor: string | null; sourceState: ReviewSourceState };

const codeOf = (error: unknown): string | undefined => (error as { code?: unknown } | null)?.code as string | undefined;

export function useReviewQueue(online: boolean): {
  load: ReviewQueueLoad;
  /** Đọc trang kế theo con trỏ của nguồn; không làm gì khi hết trang hoặc đang đọc. */
  more: () => void;
  /** Đọc lại từ trang đầu (một lần bấm, không tự retry). */
  reload: () => void;
} {
  const session = useHost();
  const host = realHost(session);
  const [state, setState] = useState<{ host: HostSession; load: ReviewQueueLoad }>({ host: session, load: { phase: "idle" } });
  const [nonce, setNonce] = useState(0);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const read = useCallback(async (cursor: string | undefined, append: ReviewSummary[]): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    // Trang đầu (và “Đọc lại”) nói “đang đọc”; trang kế giữ nguyên các hàng đã đọc, nút “Thêm” tự khóa.
    if (append.length === 0) setState({ host, load: { phase: "loading" } });
    try {
      const raw = await session.rpc("tui", "agents.review", { ...(cursor !== undefined ? { cursor } : {}), limit: 50 });
      const page = readReviewPage(raw);
      if (!alive.current) return;
      const rows = append.length ? [...append, ...page.rows] : page.rows;
      // Trang rỗng sau một con trỏ hợp lệ vẫn là "ready": hết hàng, không phải lỗi.
      setState({ host, load: { phase: "ready", rows, nextCursor: page.nextCursor, sourceState: page.sourceState } });
    } catch (error) {
      if (!alive.current) return;
      setState({ host, load: UNAVAILABLE.has(codeOf(error) ?? "") ? { phase: "unavailable" } : { phase: "error", message: messageOf(error) } });
    } finally {
      busy.current = false;
    }
  }, [host, session]);

  useEffect(() => {
    if (!online) return;
    void read(undefined, []);
    // Chỉ đọc khi mount, khi đổi host và khi bấm "Đọc lại": không poll (đúng lệnh cấm socket/poll).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, host, nonce]);

  const load = state.host === host ? state.load : online ? { phase: "loading" as const } : { phase: "idle" as const };
  const ready = load.phase === "ready" ? load : null;
  const more = useCallback((): void => {
    if (ready != null && ready.nextCursor != null) void read(ready.nextCursor, ready.rows);
  }, [ready, read]);
  const reload = useCallback((): void => { setNonce((n) => n + 1); }, []);
  return { load, more, reload };
}
