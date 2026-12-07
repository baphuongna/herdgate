/*
 * ReviewQueueSection (O9-2, D11-C1): mục hàng chờ duyệt trong view Agents (s4-panel) — chủ sở hữu
 * của dữ liệu (useReviewQueue: lazy, chỉ gọi `agents.review` khi mục này mount, tức khi view Agents
 * đang mở ở chế độ bảng) và của lựa chọn hàng (ReviewRequestSheet mở đúng request của hàng đang chọn,
 * đóng khi đổi hàng). Offline: mục không vẽ gì (view đã nói mất kết nối — đúng §4: không queue khi
 * reconnect). Không poll, không socket mới, không RPC ghi.
 */
import { useState } from "react";
import { useSession } from "@/lib/client/hosts";
import type { ReviewSummary } from "@/lib/protocol/subagents";
import { useReviewQueue } from "./use-review-queue";
import { ReviewQueue, ReviewQueueState } from "./ReviewQueue";
import { ReviewRequestSheet } from "./ReviewRequestSheet";
import "./review.css";

export function ReviewQueueSection() {
  const online = useSession().status === "online";
  const { load, more, reload } = useReviewQueue(online);
  const [selected, setSelected] = useState<ReviewSummary | null>(null);
  if (!online) return null;
  if (load.phase !== "ready") return <ReviewQueueState load={load} onRetry={reload} />;
  return (
    <>
      <ReviewQueue rows={load.rows} nextCursor={load.nextCursor} skipped={load.sourceState.skipped}
        selection={selected?.requestRef.requestId ?? null} onOpen={(row) => setSelected(row)} onNext={load.nextCursor != null ? more : undefined} />
      <ReviewRequestSheet row={selected} onClose={() => setSelected(null)} />
    </>
  );
}
